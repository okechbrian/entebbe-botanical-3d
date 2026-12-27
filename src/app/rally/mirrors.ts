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
      new RoundedBoxGeometry(width + 0.24, 1.24, 0.34, 4, 0.22),
      new T.MeshStandardMaterial({
        color: side ? paint : '#1c1f26',
        roughness: side ? 0.26 : 0.42,
        metalness: side ? 0.35 : 0.08,
      }),
    );
    frame.add(housing);
    const trim = new T.Mesh(
      new RoundedBoxGeometry(width + 0.12, 1.12, 0.14, 3, 0.11),
      new T.MeshStandardMaterial({ color: '#0d1015', roughness: 0.55 }),
    );
    trim.position.z = 0.118;
    frame.add(trim);
    const pane = new T.PlaneGeometry(width, 1);
    // A rear-facing camera reverses the vehicle's left and right. Reflect the view once.
    const uv = pane.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    const glass = new T.Mesh(pane, new T.MeshBasicMaterial({ map: target.texture, fog: false }));
    glass.position.z = 0.192;
    frame.add(glass);
    // Tapered A-pillar gusset mount (wing mirrors) or upper header ball-stalk (center mirror)
    const arm = new T.Mesh(
      new T.CylinderGeometry(side ? 0.11 : 0.085, side ? 0.22 : 0.11, side ? 1.28 : 1.5, 10),
      trim.material,
    );
    if (side) {
      arm.rotation.z = side * 1.26;
      arm.position.set(side * 1.12, -0.32, -0.06);
    } else {
      arm.rotation.x = -0.28;
      arm.position.set(0, 0.96, -0.08);
    }
    frame.add(arm);
    camera.updateMatrix();
    const local = camera.matrix.clone();
    return { side, target, camera, frame, local, last: -Infinity };
  });
  function layout(aspect: number) {
    for (const { side, frame } of items) {
      // Anchor center mirror cleanly to the upper windshield header and wing mirrors low at A-pillar corners.
      const size = side ? Math.min(0.112, aspect * 0.102) : Math.min(0.092, aspect * 0.094);
      frame.scale.setScalar(size * 0.72);
      frame.position
        .set(
          side ? side * (aspect * 0.485 - size * 0.92) : -0.08,
          side ? -0.065 : aspect < 1.32 ? 0.305 : 0.405,
          -0.915,
        )
        .multiplyScalar(0.73);
      frame.rotation.set(side ? 0.03 : 0.04, -side * 0.22, 0);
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
