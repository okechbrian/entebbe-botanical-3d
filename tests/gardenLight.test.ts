import * as T from 'three';
import { expect, it } from 'vitest';
import { createSunTracker } from '../src/components/scene/GardenLight';

it('anchors moving sun shadows to texels without changing direction', () => {
  const track = createSunTracker();
  const sun = new T.DirectionalLight();
  const camera = new T.PerspectiveCamera();
  const offset = new T.Vector3(32, 48, -19);
  const right = sun.up.clone().cross(offset).normalize();
  const up = offset.clone().cross(right).normalize();
  const { left, right: edge } = sun.shadow.camera;
  for (const size of [512, 1024, 2048, 0]) {
    camera.position.set(-131.23, 4.18, 76.56);
    track(sun, camera, offset, size);
    expect(sun.position.clone().sub(sun.target.position).distanceTo(offset)).toBeLessThan(1e-10);
    if (!size) {
      expect(sun.target.position.equals(camera.position)).toBe(true);
      continue;
    }
    const texel = (edge - left) / size;
    for (const axis of [right, up]) {
      const cell = sun.target.position.dot(axis) / texel;
      expect(cell).toBeCloseTo(Math.round(cell), 8);
      expect(Math.abs(cell - camera.position.dot(axis) / texel)).toBeLessThanOrEqual(.5);
    }
  }
});
