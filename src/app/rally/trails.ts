import { roadHeight } from './city';
import { softDisc } from './light';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Race } from './race';

function tread() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff66';
  g.fillRect(3, 0, 58, 128);
  for (let y = -16; y < 144; y += 16) {
    for (const side of [-1, 1]) {
      g.strokeStyle = '#ffffffde';
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(32 + side * 3, y);
      g.lineTo(32 + side * 29, y + 9);
      g.stroke();
    }
  }
  for (let i = 0; i < 480; i++) g.clearRect(Math.random() * 64, Math.random() * 128, 2, 3);
  const map = new T.CanvasTexture(c);
  map.anisotropy = 4;
  return map;
}

function sprayPuffGeometry() {
  const a = new T.PlaneGeometry(1, 1);
  const b = new T.PlaneGeometry(1, 1);
  b.rotateY(Math.PI / 2);
  const merged = mergeGeometries([a, b], false)!;
  a.dispose();
  b.dispose();
  return merged;
}

export function trails(r: Race, root: T.Group) {
  const tracks = new T.InstancedMesh(
    new T.PlaneGeometry(0.31, 1),
    new T.MeshBasicMaterial({
      map: tread(),
      color: 0x2a1006,
      depthWrite: false,
      transparent: true,
      opacity: 0.72,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
    2048,
  );
  const spray = new T.InstancedMesh(
    sprayPuffGeometry(),
    new T.MeshLambertMaterial({
      map: softDisc(),
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    480,
  );
  tracks.count = spray.count = 0;
  tracks.frustumCulled = spray.frustumCulled = false;
  root.add(tracks, spray);
  const drops = Array.from({ length: 480 }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    size: 0,
    life: 0,
    mist: false,
  }));
  const wheels = r.drivers.map(() =>
    Array.from({ length: 4 }, () => ({ last: new T.Vector3(), active: false })),
  );
  const obj = new T.Object3D(),
    up = new T.Vector3(0, 1, 0),
    p = new T.Vector3(),
    diff = new T.Vector3(),
    color = new T.Color();
  let mark = 0,
    drop = 0;
  function wheel(i: number, k: number, group: T.Group, w: T.Group, dt: number) {
    const car = r.drivers[i],
      state = wheels[i][k],
      side = Math.sign(w.position.x);
    p.set(w.position.x, 0, w.position.z).applyQuaternion(group.quaternion).add(group.position);
    const relative = car.yaw + (car.street?.heading ?? r.track.heading(car.d));
    const d = car.d - w.position.z * Math.cos(relative) - w.position.x * Math.sin(relative);
    const lane = car.lane - w.position.z * Math.sin(relative) + w.position.x * Math.cos(relative);
    p.y = (r.track.city ? roadHeight(p.x, p.z) : r.track.at(d).y) + 0.012;
    const loose = car.earth[k] > .3;
    const scrub = car.slip + (car.scrub[k] - car.slip) * car.district;
    const onRoad = Math.abs(lane) < (car.street ? car.street.width / 2 + 0.8 : 6.2);
    if (car.street?.paved && loose) p.y -= .027 * car.earth[k];
    const length = diff.subVectors(p, state.last).length();
    if (!onRoad || !state.active || length > 6 || car.speed < 0.3) {
      state.active = onRoad;
      state.last.copy(p);
      return;
    }
    const wet = r.weather.wet,
      water = car.water[k];
    // Submerged tread is hidden by standing water. Resume on the far bank.
    if (water > 0.2 || (car.street?.paved && !loose && scrub < 0.45)) state.last.copy(p);
    else if (length > 0.36) {
      const n = mark++ % 2048;
      obj.position.lerpVectors(state.last, p, 0.5);

      // The strip's transverse axis stays horizontal even on a grade.
      obj.rotation.set(
        -Math.PI / 2 + Math.atan2(diff.y, Math.hypot(diff.x, diff.z)),
        Math.atan2(diff.x, diff.z) + Math.PI,
        0,
        'YXZ',
      );
      obj.scale.set(1 + scrub * 0.52, length + 0.022, 1);
      obj.updateMatrix();
      tracks.setMatrixAt(n, obj.matrix);
      tracks.count = Math.min(2048, mark);
      tracks.instanceMatrix.needsUpdate = true;
      state.last.copy(p);
    }

    const dryDirt = wet < 0.22 && (!car.street?.paved || loose) && (car.speed > 7 || scrub > 0.25);
    const wetSpray = wet >= 0.22 && car.speed > 3;
    if (!dryDirt && !wetSpray) return;

    const rate = wetSpray
      ? Math.min(car.speed, 34) * (wet * (0.65 + car.slip * 0.9) + water * 10)
      : Math.min(car.speed, 30) * (0.28 + car.slip * 0.95);
    const count = Math.floor(Math.random() + dt * rate);
    for (let j = 0; j < count; j++) {
      const n = drop++ % 480,
        a = drops[n],
        energy = Math.min(1, car.speed / 18);
      a.p.copy(p);
      a.p.y += 0.14;

      const fan = energy * (0.35 + Math.random() * (1.4 + water * 4.2));
      a.v
        .set(
          side * fan,
          energy * (0.65 + Math.random() * (1.8 + water * 4.4)),
          (car.forward < 0 ? -1 : 1) * (1.4 + Math.random() * 3.8),
        )
        .applyQuaternion(group.quaternion);
      a.v.x += car.vx * 0.48;
      a.v.z += car.vz * 0.48;
      a.mist = wetSpray;
      a.life = wetSpray ? 0.34 + Math.random() * 0.32 + water * 0.25 : 0.48 + Math.random() * 0.36;
      a.size = wetSpray
        ? 0.14 + Math.random() * (0.22 + 0.24 * water)
        : 0.22 + Math.random() * 0.34;
      if (wetSpray) {
        // Fine silver-white water rooster-tail mist, with light damp earth tint off-pavement
        const waterMist = water > 0.12 || car.street?.paved || Math.random() < 0.72;
        color.set(waterMist ? 0xcbdbe6 : 0x996444).multiplyScalar(0.75 + Math.random() * 0.3);
      } else {
        // Warm Entebbe laterite red-earth dust plume
        color.set(0xc97b4f).multiplyScalar(0.78 + Math.random() * 0.28);
      }
      spray.setColorAt(n, color);
    }
  }
  function update(dt: number) {
    spray.count = Math.min(480, drop);
    for (let i = 0; i < spray.count; i++) {
      const a = drops[i];
      if (a.life <= 0) {
        obj.scale.setScalar(0);
        obj.updateMatrix();
        spray.setMatrixAt(i, obj.matrix);
        continue;
      }
      a.v.y -= dt * (a.mist ? 9.5 : 3.2);
      a.v.multiplyScalar(Math.max(0, 1 - dt * (a.mist ? 1.8 : 2.6)));
      a.p.addScaledVector(a.v, dt);
      a.life -= dt;
      obj.position.copy(a.p);
      if (a.v.lengthSq() > 0.01) {
        obj.quaternion.setFromUnitVectors(up, diff.copy(a.v).normalize());
      }
      const fade = T.MathUtils.clamp(a.life * 3.5, 0, 1);
      const grow = 1 + (1 - fade) * 1.15;
      const size = a.size * grow * fade;
      obj.scale.set(size, (a.mist ? 1.65 : 1.15) * size, size);
      obj.updateMatrix();
      spray.setMatrixAt(i, obj.matrix);
    }
    spray.instanceMatrix.needsUpdate = true;
    if (spray.instanceColor) spray.instanceColor.needsUpdate = true;
  }
  return { wheel, update };
}
