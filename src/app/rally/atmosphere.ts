import * as T from 'three';
import { shadowAnchor } from './kitooroLight';
import { beamLevel, type Climate } from './weather';

/**
 * Pure helper computing the relative 3D rainfall vector experienced by a moving vehicle,
 * combining gusting Lake Victoria crosswind with opposing car velocity so streaks slant
 * naturally toward the windshield at speed.
 */
export function rainFallVector(
  vx: number,
  vz: number,
  time: number,
  fallSpeed = 18.5,
): { x: number; y: number; z: number } {
  const windX = -2.4 - 1.35 * Math.sin(time * 0.37) - 0.65 * Math.cos(time * 0.89);
  const windZ = -1.1 - 0.85 * Math.cos(time * 0.29);
  return {
    x: windX - vx * 0.44,
    y: -fallSpeed,
    z: windZ - vz * 0.44,
  };
}

/**
 * Pure check for whether a world-space point sits underneath the covered Service Pavilion roof
 * (8.8 m × 10.8 m ceiling at y + 3.55 m), keeping rain & splashes strictly outside the indoor bay.
 */
export function isInsidePavilionShelter(
  px: number,
  py: number,
  pz: number,
  cx: number,
  cy: number,
  cz: number,
  yaw: number,
): boolean {
  const rot = Math.PI - yaw;
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const dx = px - cx;
  const dz = pz - cz;
  // Inverse rotation into pavilion local frame
  const lx = dx * cosR - dz * sinR + 0.2;
  const lz = dx * sinR + dz * cosR - 0.05;
  const ly = py - cy;
  return Math.abs(lx) < 4.55 && Math.abs(lz) < 5.55 && ly < 3.65;
}

export function atmosphere(rainBudget = 1800, skies?: { noon: T.Texture; evening: T.Texture }) {
  const ambient = new T.HemisphereLight();
  const fallbackTex = new T.DataTexture(new Uint8Array([140, 175, 215, 255]), 1, 1);
  fallbackTex.needsUpdate = true;

  const uniforms = {
    sun: { value: new T.Vector3() },
    day: { value: 1 },
    gold: { value: 0 },
    overcast: { value: 0 },
    rain: { value: 0 },
    flash: { value: 0 },
    time: { value: 0 },
    haze: { value: new T.Color() },
    hasPhoto: { value: skies ? 1 : 0 },
    kitooro: { value: 0 },
    noonMap: { value: skies?.noon ?? fallbackTex },
    eveningMap: { value: skies?.evening ?? fallbackTex },
  };

  // Multi-kilometer sky dome (2200 m radius) with photographic clear/sunset skies
  // and layered equatorial cumulonimbus storm deck + horizon rain curtains in overcast/rain.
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
 uniform float day,gold,overcast,rain,flash,time,hasPhoto,kitooro;
 uniform sampler2D noonMap,eveningMap;
 float hash(vec2 p){
   vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
   q+=dot(q,q.yzx+19.19);
   return fract((q.x+q.y)*q.z);
 }
 float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 float fbm(vec2 p){
   float v=0.,a=0.52;
   mat2 rot=mat2(0.8,-0.6,0.6,0.8);
   for(int i=0;i<4;i++){
     v+=a*noise(p);
     p=rot*p*2.04+vec2(17.1,9.3);
     a*=0.5;
   }
   return v;
 }
 void main(){
 vec3 d=normalize(ray);
 float h=max(0.,d.y);
 // Photographic Poly Haven CC0 equirectangular sky sampling
 vec2 eqUv=vec2(atan(d.z,d.x)/(6.2831853)+0.5, asin(clamp(d.y,-1.,1.))/3.14159265+0.5);
 vec3 pNoon=texture2D(noonMap,eqUv).rgb;
 vec3 pEve=texture2D(eveningMap,eqUv).rgb;
 vec3 photoSky=mix(pNoon,pEve,clamp(gold*0.92,0.,1.));
 float luma=dot(photoSky,vec3(0.299,0.587,0.114));
 photoSky=mix(photoSky,vec3(luma)*0.64,overcast*0.85);
 photoSky*=mix(0.055,1.06,day);

 // Procedural fallback sky
 vec3 zen=mix(vec3(.004,.009,.04),vec3(.045,.23,.62),day);
 zen=mix(zen,vec3(.26,.16,.29),gold*.72);
 vec3 procCol=mix(haze,zen,smoothstep(0.,.47,h));
 vec3 col=mix(procCol,photoSky,hasPhoto*smoothstep(-0.02,0.09,d.y));

 // Layered equatorial cumulonimbus storm deck (occludes sunny blue sky in overcast/rain)
 float stormCover=smoothstep(0.16,0.86,overcast);
 if(stormCover>0.01 && d.y>-0.03){
   vec2 cloudUv=d.xz/(h+0.19)*1.38+vec2(time*0.012,time*0.007);
   float baseNoise=fbm(cloudUv);
   float billow=fbm(cloudUv*2.3-vec2(time*0.019,0.0));
   float density=smoothstep(0.24-stormCover*0.28,0.82,baseNoise*0.72+billow*0.36);
   vec3 cloudDark=mix(vec3(0.035,0.05,0.08),vec3(0.20,0.25,0.31),day);
   vec3 cloudMid=mix(vec3(0.07,0.095,0.14),vec3(0.46,0.53,0.60),day);
   vec3 cloudTop=mix(vec3(0.11,0.14,0.19),vec3(0.68,0.74,0.79),day);
   vec3 stormCol=mix(cloudDark,cloudMid,smoothstep(0.25,0.72,billow));
   stormCol=mix(stormCol,cloudTop,smoothstep(0.62,0.92,baseNoise)*(1.0-rain*0.55));
   // Subtle sheet-lightning glow illuminating storm cloud bellies
   float flashMask=smoothstep(0.42,0.88,billow)*smoothstep(0.04,0.35,h);
   stormCol+=vec3(0.58,0.72,0.95)*flash*flashMask*(0.45+0.55*(1.0-day));
   // Horizon rain-curtain shafts over Lake Victoria
   float curtain=smoothstep(0.32,0.0,h)*rain*(0.5+0.5*noise(vec2(atan(d.z,d.x)*14.0,time*0.18)));
   stormCol=mix(stormCol,haze*0.86,curtain*0.58);
   float deckMask=smoothstep(-0.01,0.16,d.y)*stormCover*mix(0.65,1.0,density);
   col=mix(col,stormCol,clamp(deckMask,0.0,0.98));
 }

 float star=step(.997,hash(floor(d.xz/(h+.36)*385.)));
 col+=star*(1.-smoothstep(.0,.28,day))*(1.-overcast)*smoothstep(.03,.35,h)*.6;
 float facing=dot(d,sun);
 col+=vec3(1.,.72,.38)*(pow(max(facing,0.),18.)*.45+smoothstep(.9992,.9996,facing)*2.4)*day*(1.-overcast*0.92);
 col+=vec3(.69,.78,1.)*(.18*pow(max(-facing,0.),64.)+smoothstep(.999,.9996,-facing))*(1.-day)*(1.-overcast*0.85);

 // Distant Lake Victoria peninsula & island ridgelines beyond the fogged horizon
 float land=1.-smoothstep(.23,.94,d.x);
 float canopy=.003*noise(d.xz*130.)+.006*noise(d.xz*56.);
 float ridgeA=.012+.012*noise(d.xz*11.)+land*(.021+.044*noise(d.xz*4.2))+canopy;
 float ridgeB=.005+.009*noise(d.xz*16.)+land*(.012+.032*noise(d.xz*6.8+6.))+canopy;
 vec3 forest=mix(vec3(.008,.017,.031),vec3(.065,.14,.11),day);
 float air=1.-.62*overcast;
 col=mix(col,mix(haze,forest,.32),air*(1.-smoothstep(ridgeA,ridgeA+.03,d.y)));
 col=mix(col,mix(haze,forest,.52),air*(1.-smoothstep(ridgeB,ridgeB+.014,d.y)));
 col=mix(haze,col,smoothstep(-.022,.106,d.y));
 // A low, broken treeline over the distant roofs. Keep the silhouette
 // angularly stable on turns and lose contrast in the rain.
 if(kitooro>0. && d.y>-.02 && d.y<.14){
   vec2 bearing=normalize(d.xz);
   float shoulder=.023+.041*noise(bearing*5.3+9.)+.012*noise(bearing*23.);
   float fringe=shoulder+.009*noise(bearing*151.)+.004*noise(bearing*352.);
   float visibility=kitooro*(1.-rain*.82)*smoothstep(-.018,.035,d.y);
   vec3 hill=mix(haze,forest,.52+.17*noise(bearing*64.));
   col=mix(col,hill,visibility*(1.-smoothstep(fringe-.002,fringe+.002,d.y)));
   float block=dot(bearing,vec2(113.,-96.));
   float townLine=shoulder-.009+.009*hash(vec2(floor(block),4.))-.004*abs(fract(block)-.5);
   vec3 roofs=mix(haze,vec3(.26,.14,.09)*day,.36);
   col=mix(col,roofs,.5*visibility*smoothstep(townLine-.006,townLine-.004,d.y)*
     (1.-smoothstep(townLine,townLine+.0015,d.y)));
 }
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    }),
  );
  sky.renderOrder = -10;

  // GPU-driven camera-billboarded 3D rain ribbons that slant dynamically with vehicle velocity & wind
  const streaks = new T.Group();
  const rainUniforms = {
    uCenter: { value: new T.Vector3() },
    uWind: { value: new T.Vector3(-2.4, -18.5, -1.1) },
    uVel: { value: new T.Vector3() },
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uColor: { value: new T.Color('#d2e4f2') },
    uShelterActive: { value: 0 },
    uShelterPos: { value: new T.Vector3() },
    uShelterYaw: { value: 0 },
  };

  const verts = rainBudget * 4;
  const positions = new Float32Array(verts * 3);
  const seeds = new Float32Array(verts * 4);
  const corners = new Float32Array(verts * 2);
  const indices = new Uint32Array(rainBudget * 6);
  let state = 7351;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < rainBudget; i++) {
    const sx = nextRand(),
      sz = nextRand(),
      sy = nextRand(),
      sw = nextRand();
    const vBase = i * 4;
    const cornerPairs: [number, number][] = [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ];
    for (let c = 0; c < 4; c++) {
      const v = vBase + c;
      seeds[v * 4] = sx;
      seeds[v * 4 + 1] = sz;
      seeds[v * 4 + 2] = sy;
      seeds[v * 4 + 3] = sw;
      corners[v * 2] = cornerPairs[c][0];
      corners[v * 2 + 1] = cornerPairs[c][1];
    }
    const idx = i * 6;
    indices[idx] = vBase;
    indices[idx + 1] = vBase + 1;
    indices[idx + 2] = vBase + 2;
    indices[idx + 3] = vBase;
    indices[idx + 4] = vBase + 2;
    indices[idx + 5] = vBase + 3;
  }

  const rainGeo = new T.BufferGeometry();
  rainGeo.setAttribute('position', new T.BufferAttribute(positions, 3));
  rainGeo.setAttribute('aSeed', new T.BufferAttribute(seeds, 4));
  rainGeo.setAttribute('aCorner', new T.BufferAttribute(corners, 2));
  rainGeo.setIndex(new T.BufferAttribute(indices, 1));
  const rainMesh = new T.Mesh(
    rainGeo,
    new T.ShaderMaterial({
      uniforms: rainUniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `attribute vec4 aSeed;
attribute vec2 aCorner;
uniform vec3 uCenter, uWind, uVel, uShelterPos;
uniform float uTime, uShelterActive, uShelterYaw;
varying vec2 vCorner;
varying float vDist;
varying float vSheltered;
void main() {
  float fallSpeed = 15.0 + aSeed.w * 7.5;
  float wx = 44.0 * aSeed.x + uWind.x * uTime;
  float wz = 44.0 * aSeed.y + uWind.z * uTime;
  float wy = 20.0 * aSeed.z - fallSpeed * uTime;
  vec3 head = vec3(
    wx - 44.0 * floor((wx - uCenter.x + 22.0) / 44.0),
    wy - 20.0 * floor((wy - uCenter.y + 2.0) / 20.0),
    wz - 44.0 * floor((wz - uCenter.z + 22.0) / 44.0)
  );
  vec3 fallVec = vec3(uWind.x - uVel.x * 0.44, -fallSpeed, uWind.z - uVel.z * 0.44);
  float relSpeed = length(fallVec);
  vec3 dir = fallVec / max(relSpeed, 0.001);
  float streakLen = (0.30 + 0.42 * aSeed.w) * clamp(relSpeed / 18.0, 0.85, 2.25);
  vec3 pos = head + dir * (streakLen * aCorner.y);
  vSheltered = 0.0;
  if (uShelterActive > 0.5) {
    float rot = 3.14159265 - uShelterYaw;
    float cr = cos(rot), sr = sin(rot);
    vec3 rel = pos - uShelterPos;
    float lx = rel.x * cr - rel.z * sr + 0.2;
    float lz = rel.x * sr + rel.z * cr - 0.05;
    if (abs(lx) < 4.55 && abs(lz) < 5.55 && rel.y < 3.65) {
      vSheltered = 1.0;
    }
  }
  vec3 toCam = normalize(cameraPosition - pos);
  vec3 side = cross(toCam, dir);
  float sLen = length(side);
  side = sLen > 0.001 ? side / sLen : vec3(1.0, 0.0, 0.0);
  float halfW = 0.011 + 0.008 * aSeed.w;
  pos += side * (aCorner.x * halfW);
  vCorner = aCorner;
  vDist = length(cameraPosition - pos);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}`,
      fragmentShader: `uniform float uOpacity;
uniform vec3 uColor;
varying vec2 vCorner;
varying float vDist;
varying float vSheltered;
void main() {
  if (vSheltered > 0.5) discard;
  float radial = 1.0 - abs(vCorner.x);
  float tip = sin(vCorner.y * 3.14159265);
  float nearFade = smoothstep(1.3, 4.4, vDist);
  float farFade = 1.0 - smoothstep(13.5, 22.5, vDist);
  float alpha = radial * radial * tip * nearFade * farFade * uOpacity;
  if (alpha < 0.008) discard;
  gl_FragColor = vec4(uColor, alpha);
}`,
    }),
  );
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 3;
  streaks.add(rainMesh);

  // Ground / puddle raindrop splash rings around the vehicle
  const splashCount = Math.min(140, Math.max(40, Math.floor(rainBudget / 12)));
  const splashGeo = new T.RingGeometry(0.05, 0.11, 12);
  splashGeo.rotateX(-Math.PI / 2);
  const splashMat = new T.MeshBasicMaterial({
    color: '#d4e4ef',
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const splashes = new T.InstancedMesh(splashGeo, splashMat, splashCount);
  splashes.frustumCulled = false;
  splashes.renderOrder = 2;
  streaks.add(splashes);
  const splashSeeds = Array.from({ length: splashCount }, () => ({
    x: (nextRand() - 0.5) * 32,
    z: (nextRand() - 0.5) * 32,
    phase: nextRand(),
    rate: 1.8 + nextRand() * 1.4,
  }));
  const splashObj = new T.Object3D();
  const shadowFocus = new T.Vector3();
  const stabilize = shadowAnchor();

  const beams = [-1, 1].map((side) => {
    const beam = new T.SpotLight('#ffedc8', 0, 65, 0.36, 0.88, 1.28);
    beam.position.set(side * 0.69, 0.69, -2.28);
    return beam;
  });

  const night = new T.Color('#142032'),
    blue = new T.Color('#b6cfe4'),
    mist = new T.Color('#7c8c99'),
    stormNight = new T.Color('#131b26'),
    gold = new T.Color('#f4a96c');
  const moon = new T.Color('#99baff'),
    warm = new T.Color('#ffb266'),
    white = new T.Color('#fff9ec');

  const bounced = new T.Color('#926845'),
    nightGround = new T.Color('#1a1f25');

  function update(
    w: Climate,
    time: number,
    scene: T.Scene,
    center: T.Vector3,
    sun: T.DirectionalLight,
    road: T.MeshStandardMaterial,
    velocity?: { x: number; z: number },
    options?: { forward?: T.Vector3; district?: number; shelter?: { active: boolean; yaw: number } },
  ) {
    const a = w.sky;
    const d = a.daylight,
      clouds = Math.max(a.rain, a.clouds * (0.82 - 0.42 * a.twilight));
    const elev = a.elevation;
    const direction = uniforms.sun.value
      .set(-Math.cos(a.angle), elev, 0.34 * Math.cos(a.angle))
      .normalize();

    // Rare, non-blinding distant sheet-lightning pulse during heavy tropical storms
    let flash = 0;
    if (a.rain > 0.72) {
      const cyclePos = (time * 0.19) % 1;
      if (cyclePos > 0.94) {
        const t = (cyclePos - 0.94) / 0.06;
        flash = Math.sin(t * Math.PI) * (0.55 + 0.45 * Math.sin(t * Math.PI * 5));
      }
    }

    uniforms.day.value = d;
    uniforms.gold.value = a.twilight;
    uniforms.overcast.value = clouds;
    uniforms.rain.value = a.rain;
    uniforms.flash.value = flash;
    uniforms.time.value = time;

    const stormFog = stormNight.clone().lerp(mist, d);
    const horizon = uniforms.haze.value
      .copy(night)
      .lerp(blue, d)
      .lerp(gold, a.twilight * 0.85 * (1 - clouds * 0.65) * (0.52 + 0.48 * d))
      .lerp(stormFog, clouds * 0.88);
    sky.position.copy(center);

    // Cohesive High Pass-style aerial perspective fog blending mid-ground canopy into distant ridges
    if (scene.fog instanceof T.Fog) {
      scene.fog.color.copy(horizon);
      scene.fog.near = Math.max(6, 34 - a.mist * 20 - a.rain * 14);
      const clearRange = road.userData.wet ? 420 : 880;
      scene.fog.far = T.MathUtils.lerp(clearRange, 132, Math.max(a.mist, a.rain * 0.82));
    }

    scene.environmentIntensity = 0.24 + 0.74 * d - 0.14 * clouds + flash * 0.18;
    sun.color
      .copy(moon)
      .lerp(white, d)
      .lerp(warm, Math.max(a.twilight, d * (1 - elev) * 0.42) * (1 - clouds * 0.75));
    const direct = T.MathUtils.smoothstep(Math.abs(elev), 0, 0.23);
    sun.intensity = (0.42 + 3.65 * d) * (1 - 0.7 * clouds) * direct + flash * 0.55;
    const district = options?.district ?? 0;
    uniforms.kitooro.value = district;
    const clear = district * d * (1 - clouds);
    // Reduce flat image-based fill on sunny streets while keeping soft
    // sky illumination under awnings and diffuse light in overcast weather.
    scene.environmentIntensity *= 1 - 0.23 * clear;
    sun.intensity *= 1 + clear * 0.12 - district * clouds * 0.34;
    sun.color.lerp(warm, clear * 0.16 * (1 - elev));

    // Focus shadow frustum 16 m ahead of the car so near & mid-distance track receive crisp shadows
    shadowFocus.copy(center);
    if (options?.forward) shadowFocus.addScaledVector(options.forward, 16);
    if (district > 0) stabilize(shadowFocus, direction, sun);
    sun.position.copy(shadowFocus).addScaledVector(direction, 54);
    sun.target.position.copy(shadowFocus);
    sun.target.updateMatrixWorld();

    ambient.color.copy(horizon);
    // Warm light reflected by soil under the eaves, cooler diffuse sky above.
    ambient.groundColor.copy(nightGround).lerp(bounced, d * (0.78 - 0.34 * clouds));
    ambient.intensity = 0.3 + 0.74 * d + 0.42 * clouds * (0.3 + 0.7 * d) + flash * 0.25;
    ambient.color.lerp(blue, clear * 0.32);
    ambient.groundColor.lerp(bounced, clear * 0.26);
    // Overcast sky maps are dark. Keep a broad, cool daylight source on
    // vertical surfaces without brightening the night or direct highlights.
    const cloudFill = district * clouds * d;
    ambient.color.lerp(blue, cloudFill * 0.45);
    ambient.groundColor.lerp(bounced, cloudFill * 0.38);
    ambient.intensity *= 1 + cloudFill * 0.52;

    // Shape the key/fill balance through sunset without washing out night lamps.
    const sunset = a.twilight * (1 - clouds) * d;
    sun.color.lerp(warm, sunset * .42);
    sun.intensity *= 1 + .32 * sunset;
    ambient.color.lerp(blue, sunset * .46);
    scene.environmentIntensity *= 1 - sunset * .32;
    if (options?.shelter?.active) {
      // Keep the workshop key and rim distinct from the open-sky fill.
      scene.environmentIntensity *= .79;
      ambient.intensity *= .84;
    }

    const lampPower = beamLevel(w);
    beams.forEach((b, i) => {
      b.intensity = lampPower * 34;
      b.target.position.set((i ? 0.55 : -0.55) * 0.9, -0.35, -24);
      b.target.updateMatrixWorld();
    });

    road.roughness = 0.86 - w.wet * 0.36;

    const activeDrops = Math.floor(rainBudget * a.rain);
    streaks.visible = activeDrops > 0;
    if (activeDrops > 0) {
      const shelterActive = Boolean(options?.shelter?.active);
      const shelterYaw = options?.shelter?.yaw ?? 0;
      const wind = rainFallVector(0, 0, time);
      rainUniforms.uCenter.value.copy(center);
      rainUniforms.uWind.value.set(wind.x, wind.y, wind.z);
      rainUniforms.uVel.value.set(velocity?.x ?? 0, 0, velocity?.z ?? 0);
      rainUniforms.uTime.value = time;
      rainUniforms.uOpacity.value = (0.28 + 0.24 * a.rain) * (0.55 + 0.45 * d);
      rainUniforms.uColor.value.set('#8ca6bf').lerp(new T.Color('#dceaf5'), d);
      rainUniforms.uShelterActive.value = shelterActive ? 1 : 0;
      rainUniforms.uShelterPos.value.copy(center);
      rainUniforms.uShelterYaw.value = shelterYaw;
      rainGeo.setDrawRange(0, activeDrops * 6);

      // Update expanding puddle/ground splash rings (excluding sheltered indoor pavilion pad)
      const activeSplashes = Math.floor(splashCount * a.rain);
      splashes.visible = activeSplashes > 0;
      splashes.count = activeSplashes;
      splashMat.opacity = (0.16 + 0.22 * a.rain) * (0.45 + 0.55 * d);
      for (let i = 0; i < activeSplashes; i++) {
        const sp = splashSeeds[i];
        const sx = center.x + sp.x;
        const sy = center.y + 0.04;
        const sz = center.z + sp.z;
        if (
          shelterActive &&
          isInsidePavilionShelter(sx, sy, sz, center.x, center.y, center.z, shelterYaw)
        ) {
          splashObj.scale.setScalar(0);
        } else {
          const age = (time * sp.rate + sp.phase) % 1;
          const scale = 0.35 + age * 2.1;
          splashObj.position.set(sx, sy, sz);
          splashObj.scale.set(scale, 1, scale);
        }
        splashObj.updateMatrix();
        splashes.setMatrixAt(i, splashObj.matrix);
      }
      splashes.instanceMatrix.needsUpdate = true;
    }
  }

  return { ambient, sky, streaks, beams, update };
}
