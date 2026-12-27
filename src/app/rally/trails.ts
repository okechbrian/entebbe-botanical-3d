import { elevation } from './relief';
import * as T from 'three';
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
    new T.IcosahedronGeometry(1, 0),
    new T.MeshLambertMaterial({ transparent: true, opacity: 0.83, depthWrite: false }),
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
    p.y = (r.track.city ? elevation(p.z) : r.track.at(d).y) + 0.012;
    const onRoad = Math.abs(lane) < (car.street ? car.street.width / 2 + .8 : 6.2);
    const length = diff.subVectors(p, state.last).length();
    if (!onRoad || !state.active || length > 6 || car.speed < 0.3) {
      state.active = onRoad;
      state.last.copy(p);
      return;
    }
    const wet = r.weather.wet,
      water = car.water[k];
    // Submerged tread is hidden by standing water. Resume on the far bank.
    if (water > 0.2 || (car.street?.paved && car.slip < .45)) state.last.copy(p);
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
      obj.scale.set(1 + car.slip * 0.52, length + 0.022, 1);
      obj.updateMatrix();
      tracks.setMatrixAt(n, obj.matrix);
      tracks.count = Math.min(2048, mark);
      tracks.instanceMatrix.needsUpdate = true;
      state.last.copy(p);
    }
    if (car.speed < 2 || wet < 0.08) return;
    const count = Math.floor(
      Math.random() + dt * Math.min(car.speed, 32) * (wet * (0.52 + car.slip) + water * 11),
    );
    for (let j = 0; j < count; j++) {
      const n = drop++ % 480,
        a = drops[n],
        energy = Math.min(1, car.speed / 18);
      a.p.copy(p);
      a.p.y += 0.11;

      const fan = energy * (0.4 + Math.random() * (1.6 + water * 5));
      a.v
        .set(
          side * fan,
          energy * (0.5 + Math.random() * (2 + water * 5)),
          (car.forward < 0 ? -1 : 1) * (1 + Math.random() * 4),
        )
        .applyQuaternion(group.quaternion);
      a.v.x += car.vx * 0.52;
      a.v.z += car.vz * 0.52;
      a.life = 0.24 + Math.random() * 0.26 + water * 0.25;
      a.size = 0.012 + Math.random() ** 2 * (0.047 + 0.055 * water);
      color.set(Math.random() < water * 0.82 ? 0xbac8c6 : 0x763a1c).multiplyScalar(0.55 + Math.random());
      spray.setColorAt(n, color);
    }
  }
  function update(dt: number) {
    spray.count = Math.min(480, drop);
    for (let i = 0; i < spray.count; i++) {
      const a = drops[i];
      if (a.life <= 0) continue;
      a.v.y -= dt * 17;
      a.p.addScaledVector(a.v, dt);
      a.life -= dt;
      obj.position.copy(a.p);
      obj.quaternion.setFromUnitVectors(up, diff.copy(a.v).normalize());
      const size = a.size * T.MathUtils.clamp(a.life * 6, 0, 1);
      obj.scale.set(size, 2.4 * size, size);
      obj.updateMatrix();
      spray.setMatrixAt(i, obj.matrix);
    }
    spray.instanceMatrix.needsUpdate = true;
    if (spray.instanceColor) spray.instanceColor.needsUpdate = true;
  }
  return { wheel, update };
}
