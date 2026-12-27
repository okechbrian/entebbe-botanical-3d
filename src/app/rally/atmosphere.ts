import * as T from 'three';
import { beamLevel, type Climate } from './weather';

export function atmosphere(rainBudget = 1800) {
  const ambient = new T.HemisphereLight();
  const uniforms = {
    sun: { value: new T.Vector3() },
    day: { value: 1 },
    gold: { value: 0 },
    overcast: { value: 0 },
    time: { value: 0 },
    haze: { value: new T.Color() },
  };
  const sky = new T.Mesh(
    new T.SphereGeometry(148, 36, 18),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
 void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 ray;
 uniform vec3 sun,haze;
 uniform float day,gold,overcast,time;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){
 vec3 d=normalize(ray);
 float h=max(0.,d.y);
 vec3 zen=mix(vec3(.004,.009,.04),vec3(.045,.23,.62),day);
 zen=mix(zen,vec3(.26,.16,.29),gold*.72);
 vec3 col=mix(haze,zen,smoothstep(0.,.47,h));
 float star=step(.997,hash(floor(d.xz/(h+.36)*385.)));
 col+=star*(1.-day)*smoothstep(.03,.35,h)*.82;
 float facing=dot(d,sun);
 col+=vec3(1.,.65,.28)*(pow(max(facing,0.),16.)*.52+smoothstep(.9992,.9996,facing)*3.)*day;
 col+=vec3(.69,.78,1.)*(.18*pow(max(-facing,0.),64.)+smoothstep(.999,.9996,-facing))*(1.-day);
 vec2 q=d.xz/(h+.14)*1.85+vec2(time*.019,0.);
 float cloud=noise(q)*.52+noise(q*2.5)*.26+noise(q*6.)*.14+noise(q*13.)*.08;
 vec3 vapor=mix(vec3(.042,.059,.095),vec3(.96,.94,.92),day)*(.47+cloud*.63)*(1.-overcast*.58);
 col=mix(col,vapor,smoothstep(.51-overcast*.43,.71-overcast*.38,cloud)*smoothstep(.01,.19,h));
 // Low, overlapping ridgelines beyond the fogged tree line. Keep the lake horizon lower.
 float land=1.-smoothstep(.23,.94,d.x);
 float ridgeA=.023+.022*noise(d.xz*13.)+land*(.045+.108*noise(d.xz*4.7));
 float ridgeB=.011+.016*noise(d.xz*18.)+land*(.022+.068*noise(d.xz*7.3+6.));
 float trees=noise(d.xz*218.)*.009+noise(d.xz*72.)*.013;
 vec3 forest=mix(vec3(.008,.017,.031),vec3(.052,.15,.103),day);
 float air=1.-.58*overcast;
 col=mix(col,mix(haze,forest,.39),air*(1.-smoothstep(ridgeA,ridgeA+.004,d.y)));
 col=mix(col,mix(haze,forest,.64),air*(1.-smoothstep(ridgeB+trees,ridgeB+trees+.002,d.y)));
 col=mix(haze,col,smoothstep(-.012,.034,d.y));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    }),
  );
  sky.renderOrder = -10;
  const points = new Float32Array(rainBudget * 6);
  const geo = new T.BufferGeometry();
  const position = new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', position);
  const streaks = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({ transparent: true, color: '#d3eaff', depthWrite: false }),
  );
  streaks.frustumCulled = false;
  const beams = [-1, 1].map((side) => {
    const beam = new T.SpotLight('#ffedc8', 0, 65, 0.36, 0.88, 1.28);
    beam.position.set(side * 0.69, 0.69, -2.28);
    return beam;
  });
  const night = new T.Color('#263953'),
    blue = new T.Color('#c1daee'),
    mist = new T.Color('#adb8c6'),
    gold = new T.Color('#fdad71');
  const moon = new T.Color('#99baff'),
    warm = new T.Color('#ffb369'),
    white = new T.Color('#fff8e4');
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
    // Use one direction for the sky disc, direct light and the shadow camera.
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
      .lerp(gold, a.twilight * 0.88 * (1 - clouds * 0.65) * (0.52 + 0.48 * d))
      .lerp(mist, clouds * (0.06 + 0.73 * d));
    sky.position.copy(center);
    if (scene.fog instanceof T.Fog) {
      scene.fog.color.copy(horizon);
      scene.fog.near = 31 - a.mist * 19 - a.rain * 8;
      scene.fog.far = 147 - a.mist * 52 - a.rain * 57;
    }
    scene.environmentIntensity = 0.14 + 0.72 * d - 0.09 * clouds;
    sun.color
      .copy(moon)
      .lerp(white, d)
      .lerp(warm, Math.max(a.twilight, d * (1 - elev) * 0.42) * (1 - clouds * 0.7));
    // Dim direct light at the horizon while swapping solar and lunar directions.
    const direct = T.MathUtils.smoothstep(Math.abs(elev), 0, 0.23);
    sun.intensity = (0.42 + 3.16 * d) * (1 - 0.79 * clouds) * direct;
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(direction, elev < 0 ? -48 : 48);
    ambient.color.copy(moon).lerp(blue, d);
    ambient.groundColor.set('#bea58c').lerp(moon, (1 - d) * 0.65);
    ambient.intensity = 0.49 + d * (1.22 - 0.32 * clouds) + 0.28 * (1 - direct);
    road.roughness = 0.91 - w.wet * 0.61;
    road.color.setRGB(1 - w.wet * 0.52, 1 - w.wet * 0.49, 1 - w.wet * 0.44);
    const power = beamLevel(w);
    beams.forEach((beam, i) => {
      beam.intensity = power * (w.lamp === 1 ? 680 : 345);
      beam.angle = w.lamp === 1 ? 0.226 : 0.332;
      beam.target.position.set((i ? 1 : -1) * 1.7, w.lamp === 1 ? -0.03 : -0.55, -17);
    });
    streaks.visible = a.rain > 0.005;
    if (streaks.visible) {
      const n = Math.floor(a.rain * rainBudget);
      geo.setDrawRange(0, n * 2);
      streaks.material.opacity = 0.19 + a.rain * 0.19;
      for (let i = 0; i < n; i++) {
        const x = center.x + ((i * 13.783 + time * 2 - center.x + 30000) % 28) - 14;
        const z = center.z + ((i * 4.723 + time - center.z + 30000) % 28) - 14;
        const y = center.y + ((i * 7.17 - time * 17 - center.y + 30000) % 14) - 4;
        position.setXYZ(i * 2, x, y, z);
        position.setXYZ(i * 2 + 1, x + 0.049, y - 0.39, z + 0.02);
      }
      position.needsUpdate = true;
    }
  }
  return { ambient, sky, streaks, beams, update };
}
