import * as T from 'three';

/**
 * Diegetic 3D Entebbe Botanical Service Pavilion Garage (High Pass-style garage bay).
 * Positioned around the hero car when session.garage is active: damp-sheen stone pad,
 * turntable ring, stacked laterite-stone side wall, timber beams, and bright overhead
 * linear LED strip lights that reflect physically across the car's clearcoat via CubeCamera.
 */
export function servicePavilion() {
  const group = new T.Group();
  group.name = 'rally-service-pavilion';

  // Damp-sheen dark stone concrete pad
  const padMat = new T.MeshStandardMaterial({
    color: '#252a2e',
    roughness: 0.28,
    metalness: 0.14,
    envMapIntensity: 1.4,
  });
  const pad = new T.Mesh(new T.BoxGeometry(9.2, 0.16, 11.4), padMat);
  pad.position.set(-0.4, -0.085, 0.2);
  pad.receiveShadow = true;
  group.add(pad);

  // Subtle brass/amber turntable ring centered under the car
  const ringMat = new T.MeshStandardMaterial({
    color: '#9c7c48',
    roughness: 0.34,
    metalness: 0.72,
  });
  const ring = new T.Mesh(new T.RingGeometry(2.42, 2.52, 64), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.008, 0);
  ring.receiveShadow = true;
  group.add(ring);

  // Stacked Ugandan laterite-stone side wall (left of car, leaving front & right open to the vista)
  const stoneMat = new T.MeshStandardMaterial({
    color: '#6b4c3b',
    roughness: 0.88,
    metalness: 0.04,
  });
  const mortarMat = new T.MeshStandardMaterial({
    color: '#3f352e',
    roughness: 0.92,
  });
  const wall = new T.Mesh(new T.BoxGeometry(0.42, 3.25, 10.6), stoneMat);
  wall.position.set(-4.35, 1.62, 0.1);
  wall.castShadow = true;
  wall.receiveShadow = true;
  group.add(wall);

  // Stone course ledges along the wall for architectural depth & shadows
  for (let row = 0; row < 5; row++) {
    const courseBar = new T.Mesh(new T.BoxGeometry(0.48, 0.07, 10.65), mortarMat);
    courseBar.position.set(-4.33, 0.45 + row * 0.62, 0.1);
    group.add(courseBar);
  }

  // Timber columns & roof fascia (open archway framing Entebbe forest & Lake Victoria)
  const timberMat = new T.MeshStandardMaterial({
    color: '#3d281c',
    roughness: 0.78,
    metalness: 0.05,
  });
  for (const [x, z] of [
    [-4.1, -4.8],
    [-4.1, 4.9],
    [3.8, 4.9],
    [3.8, -4.8],
  ]) {
    const post = new T.Mesh(new T.BoxGeometry(0.26, 3.5, 0.26), timberMat);
    post.position.set(x, 1.75, z);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
  }

  // Pavilion ceiling deck & transverse rafters
  const roofMat = new T.MeshStandardMaterial({
    color: '#1f2326',
    roughness: 0.72,
    metalness: 0.18,
  });
  const ceiling = new T.Mesh(new T.BoxGeometry(8.8, 0.18, 10.8), roofMat);
  ceiling.position.set(-0.2, 3.55, 0.05);
  ceiling.castShadow = true;
  group.add(ceiling);

  for (let i = -2; i <= 2; i++) {
    const beam = new T.Mesh(new T.BoxGeometry(8.4, 0.18, 0.16), timberMat);
    beam.position.set(-0.2, 3.38, i * 2.2);
    group.add(beam);
  }

  // Overhead warm-white linear LED light strips (creates High Pass-style glossy specular strips across the car!)
  const ledMat = new T.MeshBasicMaterial({ color: '#fff4df', toneMapped: false });
  const housingMat = new T.MeshStandardMaterial({ color: '#171a1e', roughness: 0.5, metalness: 0.5 });
  for (const xOff of [-1.45, 0, 1.45]) {
    const fixture = new T.Mesh(new T.BoxGeometry(0.16, 0.06, 5.4), housingMat);
    fixture.position.set(xOff, 3.28, -0.1);
    group.add(fixture);

    const strip = new T.Mesh(new T.PlaneGeometry(0.11, 5.25), ledMat);
    strip.rotation.x = Math.PI / 2;
    strip.position.set(xOff, 3.245, -0.1);
    group.add(strip);
  }

  // Soft overhead studio-warm fill light inside the pavilion
  const bayLight = new T.PointLight('#ffebd0', 8.5, 16, 1.6);
  bayLight.position.set(0.3, 3.05, -0.4);
  group.add(bayLight);

  const rimLight = new T.PointLight('#b8dcff', 3.2, 14, 1.8);
  rimLight.position.set(2.8, 2.2, -3.2);
  group.add(rimLight);

  function align(carPos: T.Vector3, yaw: number) {
    group.position.set(carPos.x, carPos.y - 0.01, carPos.z);
    group.rotation.set(0, Math.PI - yaw, 0);
  }

  return { group, align };
}
