import * as T from 'three';
import { beamLevel, type Climate } from './weather';

export function atmosphere(rainBudget = 1800, skies?: { noon: T.Texture; evening: T.Texture }) {
  const ambient = new T.HemisphereLight();
  const fallbackTex = new T.DataTexture(new Uint8Array([140, 175, 215, 255]), 1, 1);
  fallbackTex.needsUpdate = true;

  const uniforms = {
    sun: { value: new T.Vector3() },
    day: { value: 1 },
    gold: { value: 0 },
    overcast: { value: 0 },
    time: { value: 0 },
    haze: { value: new T.Color() },
    hasPhoto: { value: skies ? 1 : 0 },
    noonMap: { value: skies?.noon ?? fallbackTex },
    eveningMap: { value: skies?.evening ?? fallbackTex },
  };

  // Multi-kilometer sky dome (2200 m radius) matching High Pass's long horizon scale
  const sky = new T.Mesh(
    new T.SphereGeometry(2200, 48, 24),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 ray;
 void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 ray;
 uniform vec3 sun,haze;
 uniform float day,gold,overcast,time,hasPhoto;
 uniform sampler2D noonMap,eveningMap;
 float hash(vec2 p){
   vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
   q+=dot(q,q.yzx+19.19);
   return fract((q.x+q.y)*q.z);
 }
 float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){
 vec3 d=normalize(ray);
 float h=max(0.,d.y);
 // Photographic Poly Haven CC0 equirectangular sky sampling
 vec2 eqUv=vec2(atan(d.z,d.x)/(6.2831853)+0.5, asin(clamp(d.y,-1.,1.))/3.14159265+0.5);
 vec3 pNoon=texture2D(noonMap,eqUv).rgb;
 vec3 pEve=texture2D(eveningMap,eqUv).rgb;
 vec3 photoSky=mix(pNoon,pEve,clamp(gold*0.92,0.,1.));
 // Desaturate & soften photo sky under overcast/storm or night
 float luma=dot(photoSky,vec3(0.299,0.587,0.114));
 photoSky=mix(photoSky,vec3(luma)*0.72,overcast*0.65);
 photoSky*=mix(0.06,1.08,day);

 // Procedural fallback sky + night stars
 vec3 zen=mix(vec3(.004,.009,.04),vec3(.045,.23,.62),day);
 zen=mix(zen,vec3(.26,.16,.29),gold*.72);
 vec3 procCol=mix(haze,zen,smoothstep(0.,.47,h));
 vec3 col=mix(procCol,photoSky,hasPhoto*smoothstep(-0.02,0.09,d.y));

 float star=step(.997,hash(floor(d.xz/(h+.36)*385.)));
 col+=star*(1.-smoothstep(.0,.28,day))*(1.-overcast)*smoothstep(.03,.35,h)*.6;
 float facing=dot(d,sun);
 col+=vec3(1.,.72,.38)*(pow(max(facing,0.),18.)*.45+smoothstep(.9992,.9996,facing)*2.4)*day*(1.-overcast*0.8);
 col+=vec3(.69,.78,1.)*(.18*pow(max(-facing,0.),64.)+smoothstep(.999,.9996,-facing))*(1.-day);

 // Distant Lake Victoria peninsula & island ridgelines beyond the fogged horizon
 float land=1.-smoothstep(.23,.94,d.x);
 float canopy=.003*noise(d.xz*130.)+.006*noise(d.xz*56.);
 float ridgeA=.012+.012*noise(d.xz*11.)+land*(.021+.044*noise(d.xz*4.2))+canopy;
 float ridgeB=.005+.009*noise(d.xz*16.)+land*(.012+.032*noise(d.xz*6.8+6.))+canopy;
 vec3 forest=mix(vec3(.008,.017,.031),vec3(.065,.14,.11),day);
 float air=1.-.55*overcast;
 col=mix(col,mix(haze,forest,.32),air*(1.-smoothstep(ridgeA,ridgeA+.03,d.y)));
 col=mix(col,mix(haze,forest,.52),air*(1.-smoothstep(ridgeB,ridgeB+.014,d.y)));
 col=mix(haze,col,smoothstep(-.022,.106,d.y));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    }),
  );
  sky.renderOrder = -10;

  // Fixed world seeds keep the shower stationary as the car moves through it.
  const seeds = new Float32Array(rainBudget * 4);
  let state = 7351;
  for (let i = 0; i < seeds.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    seeds[i] = state / 4294967296;
  }
  const points = new Float32Array(rainBudget * 6);
  const geo = new T.BufferGeometry();
  const position = new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', position);
  const streaks = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({
      transparent: true,
      opacity: 0.24,
      color: '#d3eaff',
      depthWrite: false,
    }),
  );
  streaks.frustumCulled = false;

  const beams = [-1, 1].map((side) => {
    const beam = new T.SpotLight('#ffedc8', 0, 65, 0.36, 0.88, 1.28);
    beam.position.set(side * 0.69, 0.69, -2.28);
    return beam;
  });

  const night = new T.Color('#1c2c42'),
    blue = new T.Color('#b6cfe4'),
    mist = new T.Color('#a4b3c0'),
    gold = new T.Color('#f4a96c');
  const moon = new T.Color('#99baff'),
    warm = new T.Color('#ffb266'),
    white = new T.Color('#fff9ec');

  const bounced = new T.Color('#926845'),
    nightGround = new T.Color('#1e2228');
  function update(
    w: Climate,
    time: number,
    scene: T.Scene,
    center: T.Vector3,
    sun: T.DirectionalLight,
    road: T.MeshStandardMaterial,
  ) {
    const a = w.sky;
    const d = a.daylight,
      clouds = Math.max(a.rain, a.clouds * (0.77 - 0.48 * a.twilight));
    const elev = a.elevation;
    const direction = uniforms.sun.value
      .set(-Math.cos(a.angle), elev, 0.34 * Math.cos(a.angle))
      .normalize();
    uniforms.day.value = d;
    uniforms.gold.value = a.twilight;
    uniforms.overcast.value = clouds;
    uniforms.time.value = time;

    const horizon = uniforms.haze.value
      .copy(night)
      .lerp(blue, d)
      .lerp(gold, a.twilight * 0.85 * (1 - clouds * 0.65) * (0.52 + 0.48 * d))
      .lerp(mist, clouds * (0.06 + 0.72 * d));
    sky.position.copy(center);

    // Multi-kilometer aerial perspective fog in clear sun, tightening naturally in mist/rain
    if (scene.fog instanceof T.Fog) {
      scene.fog.color.copy(horizon);
      scene.fog.near = Math.max(4, 38 - a.mist * 24 - a.rain * 16);
      const clearRange = road.userData.wet ? 430 : 1150;
      scene.fog.far = T.MathUtils.lerp(clearRange, 106, Math.max(a.mist, a.rain * 0.86));
    }

    scene.environmentIntensity = 0.19 + 0.77 * d - 0.1 * clouds;
    sun.color
      .copy(moon)
      .lerp(white, d)
      .lerp(warm, Math.max(a.twilight, d * (1 - elev) * 0.42) * (1 - clouds * 0.7));
    const direct = T.MathUtils.smoothstep(Math.abs(elev), 0, 0.23);
    sun.intensity = (0.38 + 3.56 * d) * (1 - 0.76 * clouds) * direct;
    sun.position.copy(center).addScaledVector(direction, 48);
    sun.target.position.copy(center);
    sun.target.updateMatrixWorld();

    ambient.color.copy(horizon);
    // Warm light reflected by soil under the eaves, cooler diffuse sky above.
    ambient.groundColor.copy(nightGround).lerp(bounced, d * (0.78 - 0.26 * clouds));
    ambient.intensity = 0.27 + 0.78 * d + 0.34 * clouds * d;

    const lampPower = beamLevel(w);
    beams.forEach((b, i) => {
      b.intensity = lampPower * 34;
      b.target.position.set((i ? 0.55 : -0.55) * 0.9, -0.35, -24);
      b.target.updateMatrixWorld();
    });

    road.roughness = 0.86 - w.wet * 0.28;
    const drops = Math.floor(rainBudget * a.rain);
    streaks.visible = drops > 0;
    if (drops > 0) {
      for (let i = 0; i < drops; i++) {
        const s = i * 6;
        const k = i * 4;
        const fall = time * (12 + seeds[k + 3] * 6);
        const x = 44 * seeds[k] - time * 1.7;
        const z = 44 * seeds[k + 1] - time * 0.8;
        const y = 20 * seeds[k + 2] - fall;
        const length = 0.18 + 0.32 * seeds[k + 3];
        points[s] = x - 44 * Math.floor((x - center.x + 22) / 44);
        points[s + 1] = y - 20 * Math.floor((y - center.y + 2) / 20);
        points[s + 2] = z - 44 * Math.floor((z - center.z + 22) / 44);
        points[s + 3] = points[s] - length * 0.11;
        points[s + 4] = points[s + 1] - length;
        points[s + 5] = points[s + 2] - length * 0.054;
      }
      position.needsUpdate = true;
      geo.setDrawRange(0, drops * 2);
    }
  }

  return { ambient, sky, streaks, beams, update };
}
