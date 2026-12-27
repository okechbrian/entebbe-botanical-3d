import * as T from 'three';
import type { Track } from './race';

// A small flock crosses the route at intervals. Wing tips trail the shoulder
// rotation and the flock alternates between short bursts and gliding.
export function flock(track: Track) {
  const pts: number[] = [];
  const face = (...v: number[]) => pts.push(...v);
  for (const s of [-1, 1]) {
    face(0, 0.08, -0.23, 0, -0.06, -0.18, s * 0.095, 0, 0.09);
    face(0, 0.08, -0.23, s * 0.095, 0, 0.09, 0, 0, 0.34);
    face(0, -0.06, -0.18, 0, 0, 0.34, s * 0.095, 0, 0.09);
    face(0, 0, 0.18, s * 0.14, 0, 0.39, 0, 0.02, 0.32);
    face(0, 0.04, -0.11, s * 0.43, 0.12, -0.09, s * 0.4, 0.09, 0.155);
    face(0, 0.04, -0.11, s * 0.4, 0.09, 0.155, 0, 0, 0.16);
    face(s * 0.43, 0.12, -0.09, s * 0.81, 0.075, 0.13, s * 0.4, 0.09, 0.155);
    face(s * 0.4, 0.09, 0.155, s * 0.81, 0.075, 0.13, s * 0.59, 0.043, 0.216);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  const mat = new T.MeshBasicMaterial({ color: '#253338', side: T.DoubleSide });
  const clock = { value: 0 };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.flightTime = clock;
    shader.vertexShader =
      'uniform float flightTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float phase=flightTime+float(gl_InstanceID)*.42;
      float flap=smoothstep(-.55,.25,sin(phase*1.78))*sin(phase*16.-abs(position.x)*1.5);
      float a=(.09+flap*.65)*smoothstep(.05,.34,abs(position.x));
      transformed.y+=abs(position.x)*sin(a);
      transformed.x*=cos(a);
    `,
      );
  };
  const birds = new T.InstancedMesh(geo, mat, 5);
  birds.frustumCulled = false;
  birds.layers.set(1);
  const pose = new T.Object3D();
  let anchor = -1;
  const center = new T.Vector3();
  let yaw = 0;
  function update(time: number, distance: number, day: number, rain: number) {
    const pass = Math.floor((time + 4) / 16);
    const age = time + 4 - pass * 16;
    birds.visible = time >= 0 && age < 10 && day > 0.48 && rain < 0.35;
    if (!birds.visible) return;
    if (pass !== anchor) {
      anchor = pass;
      const ahead = distance + 52;
      center.copy(track.at(ahead));
      yaw = track.heading(track.loop ? ahead : Math.min(ahead, track.length));
    }
    clock.value = time;
    for (let i = 0; i < 5; i++) {
      const x = (age - 5) * 8 - Math.ceil(i / 2) * 1.95,
        z = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.43;
      pose.position
        .set(
          x * Math.cos(yaw) + z * Math.sin(yaw),
          5.6 + i * 0.34 + Math.sin(time * 0.93 + i * 0.3) * 0.53,
          z * Math.cos(yaw) - x * Math.sin(yaw),
        )
        .add(center);
      pose.rotation.set(0.02, yaw - Math.PI / 2, 0.13 * Math.sin(time + i * 0.3));
      pose.scale.setScalar(0.64 + i * 0.036);
      pose.updateMatrix();
      birds.setMatrixAt(i, pose.matrix);
    }
    birds.instanceMatrix.needsUpdate = true;
  }
  return { birds, update };
}
