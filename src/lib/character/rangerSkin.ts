import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, ShaderChunk } from 'three';

// Tileable, seeded skin relief. R/G encode tangent slopes, B pigmentation
// and A local roughness. Mipmaps filter the same features at gameplay scale.
let detail: DataTexture | undefined;

export function skinDetailTexture() {
  if (detail) return detail;
  const size = 256;
  const pixels = new Uint8Array(size*size*4);
  const height = new Float32Array(size*size);
  const pigment = new Float32Array(size*size);
  let seed = 8012;
  function random() {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed/4294967296;
  }
  const at = (x:number,y:number) => (y & 255)*size + (x & 255);
  for (let i=0;i<height.length;i++) height[i]=(random()-.5)*.038;
  // Unevenly spaced pores with a shallow rim, plus wider pigment variation.
  for (let i=0;i<2850;i++) {
    const x=random()*size, y=random()*size;
    const pore=i>=100;
    const radius=pore ? .62+random()*.91 : 1.2+random()*6;
    const limit=Math.ceil(radius*2);
    const strength=pore ? .12+.18*random() : random()-.57;
    for(let j=-limit;j<=limit;j++) for(let k=-limit;k<=limit;k++) {
      const u=Math.floor(x)+k, v=Math.floor(y)+j;
      const d=((u-x)**2+.82*(v-y)**2)/(radius*radius);
      const weight=strength*Math.exp(-d);
      if(pore) height[at(u,v)]+=weight*(d-1);
      pigment[at(u,v)]+=pore ? -weight*.38 : weight;
    }
  }
  const byte = (v:number) => Math.max(0,Math.min(255,Math.round(v)));
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const i=at(x,y);
    pixels[4*i]=byte(128+340*(height[at(x-1,y)]-height[at(x+1,y)]));
    pixels[4*i+1]=byte(128+340*(height[at(x,y-1)]-height[at(x,y+1)]));
    pixels[4*i+2]=byte(128+158*pigment[i]);
    pixels[4*i+3]=byte(126-355*height[i]+42*(random()-.5));
  }
  detail=new DataTexture(pixels,size,size);
  detail.name='RangerSkinDetail';
  detail.wrapS=detail.wrapT=RepeatWrapping;
  detail.generateMipmaps=true;
  detail.minFilter=LinearMipmapLinearFilter;
  detail.magFilter=LinearFilter;
  detail.needsUpdate=true;
  return detail;
}

// Capture the UVs before normalization, skinning and morphs. The front of
// the face spans roughly 850 texels, independent of the outfit atlas.
export function mapRangerSkin(geometry:BufferGeometry, arms = false) {
  const p=geometry.getAttribute('position');
  const coords=new BufferAttribute(new Float32Array(3*p.count),3);
  const ramp=(x:number)=>Math.max(0,Math.min(1,x));
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    if (arms) {
      coords.setXYZ(i,28*(x+.39*z),28*(y+.41*z),.68);
      continue;
    }
    const face=ramp((y-.282)/.025)*ramp((.406-y)/.021)*ramp((z-.028)/.024)*ramp((.057-Math.abs(x))/.013);
    coords.setXYZ(i,32*(x+.24*(.08-z)*Math.sign(x)*ramp(Math.abs(x)*35)),32*y,face);
  }
  geometry.setAttribute('skinDetailUV',coords);
}

// Approximate scattering at the shadow boundary, preserving the engine's
// shadow attenuation and specular BRDF. The atlas uses warmer reds for skin.
export function shadeRangerSkin(material: MeshStandardMaterial) {
  const lambert = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
  const physical = ShaderChunk.lights_physical_pars_fragment.replace(lambert, `
    vec3 albedo = material.diffuseColor;
    float skinWeight = smoothstep(0.016,0.105,albedo.r-1.45*albedo.g)
                     * smoothstep(0.005,0.045,albedo.g-albedo.b);
    float incident = dot(geometryNormal,directLight.direction);
    vec3 wrap = vec3(.38,.18,.10);
    vec3 softDiffuse = max(vec3(incident)+wrap,vec3(0.0))/((1.0+wrap)*(1.0+wrap));
    vec3 diffuseLight = mix(irradiance,softDiffuse*directLight.color,skinWeight*.65);
    reflectedLight.directDiffuse += diffuseLight * BRDF_Lambert(albedo);
  `);
  material.onBeforeCompile = shader => {
    shader.uniforms.rangerDetail = { value: skinDetailTexture() };
    shader.vertexShader = 'attribute vec3 skinDetailUV; varying vec3 vDetailUV;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vDetailUV = skinDetailUV;
      `);
    shader.fragmentShader = 'uniform sampler2D rangerDetail; varying vec3 vDetailUV;\n' +
      shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',physical)
        .replace('#include <color_fragment>', `
          #include <color_fragment>
          vec4 pores = texture2D(rangerDetail,vDetailUV.xy) - vec4(.5);
          float complexion = vDetailUV.z;
          diffuseColor.rgb *= 1.0 + complexion*pores.b*vec3(.16,.21,.235);
        `)
        .replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor+pores.a*complexion*.24,.04,1.0);
        `)
        .replace('#include <normal_fragment_maps>', `
          #include <normal_fragment_maps>
          // The shared atlas has a UV split at the bridge. Crossfade
          // its coarse normals into the continuous face-space pore field.
          float bridge = (1.0-smoothstep(.04,.21,abs(vDetailUV.x)))
                       * smoothstep(11.3,11.9,vDetailUV.y)*complexion;
          normal = normalize(mix(normal,nonPerturbedNormal,bridge));
          vec3 dx = dFdx(-vViewPosition);
          vec3 dy = dFdy(-vViewPosition);
          vec2 du = dFdx(vDetailUV.xy);
          vec2 dv = dFdy(vDetailUV.xy);
          vec3 a = cross(dy,normal), b = cross(normal,dx);
          vec3 tangentSkin = a*du.x+b*dv.x;
          vec3 bitangentSkin = a*du.y+b*dv.y;
          float inv = inversesqrt(max(1.e-16,max(dot(tangentSkin,tangentSkin),dot(bitangentSkin,bitangentSkin))));
          normal = normalize(normal + .27*complexion*inv*(pores.r*tangentSkin+pores.g*bitangentSkin));
        `);
  };
  material.customProgramCacheKey = () => 'field-ranger-skin-v3';
  material.emissiveIntensity = .08;
  material.needsUpdate = true;
}
