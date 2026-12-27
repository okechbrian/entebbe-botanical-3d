import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function rearCamera(side: number) {
  const camera = new T.PerspectiveCamera(side ? 36 : 23, side ? 1.82 : 3.6, 0.13, 170);
  // The vehicle points down local -Z. Rear glass and wing mirrors look back along +Z.
  camera.position.set(side * 1.035, side ? 1.05 : 1.29, side ? -0.63 : 1.96);
  camera.rotation.set(-0.095, Math.PI + side * 0.45, 0, 'YXZ');
  return camera;
}

export function mirrors(root: T.Group, paint: string, scale = 1) {
  const items = [0, -1, 1].map((side) => {
    const camera = rearCamera(side);
    const target = new T.WebGLRenderTarget(
      Math.round(scale * (side ? 192 : 360)),
      Math.round(scale * (side ? 106 : 100)),
      {
        generateMipmaps: false,
      },
    );
    const frame = new T.Group();
    root.add(frame);
    const width = camera.aspect;
    const housing = new T.Mesh(
      new RoundedBoxGeometry(width + 0.19, 1.19, 0.28, 3, 0.135),
      new T.MeshStandardMaterial({ color: side ? paint : '#272830', roughness: 0.37 }),
    );
    frame.add(housing);
    const trim = new T.Mesh(
      new RoundedBoxGeometry(width + 0.1, 1.11, 0.12, 2, 0.055),
      new T.MeshStandardMaterial({ color: '#10141a' }),
    );
    trim.position.z = 0.104;
    frame.add(trim);
    const pane = new T.PlaneGeometry(width, 1);
    // A rear-facing camera reverses the vehicle's left and right. Reflect the view once.
    const uv = pane.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    const glass = new T.Mesh(pane, new T.MeshBasicMaterial({ map: target.texture, fog: false }));
    glass.position.z = 0.166;
    frame.add(glass);
    const arm = new T.Mesh(
      new T.BoxGeometry(side ? 0.92 : 0.19, side ? 0.18 : 1.35, 0.16),
      trim.material,
    );
    arm.position.set(side * 1.17, side ? -0.22 : 0.91, -0.08);
    frame.add(arm);
    camera.updateMatrix();
    const local = camera.matrix.clone();
    return { side, target, camera, frame, local, last: -Infinity };
  });
  function layout(aspect: number) {
    for (const { side, frame } of items) {
      // Mount the mirrors closer than the pillars and headliner.
      const size = side ? Math.min(0.118, aspect * 0.106) : Math.min(0.095, aspect * 0.096);
      frame.scale.setScalar(size * 0.73);
      frame.position
        .set(side * (aspect * 0.478 - size * 1.04), side ? 0.019 : aspect < 1.32 ? 0.31 : 0.421, -0.922)
        .multiplyScalar(0.73);
      frame.rotation.y = -side * 0.19;
    }
  }
  const rate = (side: number) => (scale < 1 ? (side ? 8 : 14) : side ? 15 : 24);
  function render(renderer: T.WebGLRenderer, world: T.Scene, car: T.Group, time: number) {
    const old = renderer.getRenderTarget(),
      shadows = renderer.shadowMap.autoUpdate;
    const visible = root.visible;
    try {
      root.visible = false;
      renderer.shadowMap.autoUpdate = false;
      car.updateWorldMatrix(true, false);
      // Populate the entire set on entry. Thereafter update the most overdue
      // view per frame so a slow device doesn't render four scenes each frame.
      const cold = items.some(
        (item) => !Number.isFinite(item.last) || time < item.last || time - item.last > 1,
      );
      const priority = (item: (typeof items)[number]) => (time - item.last) * rate(item.side);
      const next = items.reduce((a, b) => (priority(a) >= priority(b) ? a : b));
      for (const item of items) {
        if (!cold && item !== next) continue;
        const { camera, target, local, side } = item;
        if (time >= item.last && time - item.last < 1 / rate(side)) continue;
        item.last = time;
        camera.matrix.multiplyMatrices(car.matrixWorld, local);
        camera.matrix.decompose(camera.position, camera.quaternion, camera.scale);
        renderer.setRenderTarget(target);
        renderer.render(world, camera);
      }
    } finally {
      renderer.setRenderTarget(old);
      renderer.shadowMap.autoUpdate = shadows;
      root.visible = visible;
    }
  }
  return { layout, render, dispose: () => items.forEach((i) => i.target.dispose()) };
}
