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

  // Glossy wet-sealed stone workshop floor (High Pass-style clearcoat reflection & grounded AO)
  const padMat = new T.MeshPhysicalMaterial({
    color: '#202529',
    roughness: 0.2,
    metalness: 0.16,
    clearcoat: 0.88,
    clearcoatRoughness: 0.14,
    envMapIntensity: 2.05,
  });
  const pad = new T.Mesh(new T.BoxGeometry(9.2, 1.2, 11.4), padMat);
  pad.position.set(-0.4, -0.606, 0.2);

  // Grounded radial contact-shadow mat directly beneath the turntable bay
  const bayShadow = new T.Mesh(
    new T.CircleGeometry(2.38, 48),
    new T.MeshBasicMaterial({
      color: '#070a0d',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  bayShadow.rotation.x = -Math.PI / 2;
  bayShadow.position.set(0, 0.005, 0);
  group.add(bayShadow);
  // Expansion joints, paired workshop safety stripes and a recessed grate.
  const joint = new T.MeshStandardMaterial({ color: 0x101416, roughness: 0.8 });
  const stripe = new T.MeshStandardMaterial({ color: 0xd0912f, roughness: 0.64 });
  const seams = new T.InstancedMesh(new T.BoxGeometry(), joint, 29);
  const pose = new T.Object3D();
  let n = 0;
  function seam(x: number, z: number, w: number, d: number) {
    pose.position.set(x, -0.005, z);
    pose.scale.set(w, 0.004, d);
    pose.updateMatrix();
    seams.setMatrixAt(n++, pose.matrix);
  }
  for (let j = -3; j <= 3; j++) {
    seam(j * 1.35, 0, 0.016, 10.8);
    seam(-0.4, j * 1.5, 9.1, 0.016);
  }
  for (let j = 0; j < 15; j++) seam(-2.99, j * 0.22 - 1.5, 0.44, 0.14);
  group.add(seams);
  for (const side of [-1, 1]) {
    const line = new T.Mesh(new T.BoxGeometry(0.066, 0.005, 10.8), stripe);
    line.position.set(side * 2.7, -0.002, 0);
    group.add(line);
  }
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

  // Recessed tool drawers, steel worktop and slatted timber above the bench.
  const cabinet = new T.MeshStandardMaterial({ color: 0x952c1b, metalness: 0.32, roughness: 0.39 });
  const trim = new T.MeshStandardMaterial({ color: 0x82888c, metalness: 0.66, roughness: 0.27 });
  function fixture(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    m: T.Material,
  ) {
    const piece = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    piece.position.set(x, y, z);
    piece.castShadow = piece.receiveShadow = true;
    group.add(piece);
  }
  for (const z of [-2.2, -0.84, 0.52, 1.88]) {
    fixture(-3.69, 0.52, z, 0.78, 1, 1.32, cabinet);
    for (let j = 0; j < 5; j++) fixture(-3.29, 0.23 + j * 0.175, z, 0.056, 0.038, 1.19, trim);
  }
  fixture(-3.65, 1.06, -0.16, 0.91, 0.075, 5.49, trim);
  for (let j = 0; j < 27; j++) fixture(-4.045, 2.26, j * 0.23 - 3.2, 0.094, 1.96, 0.127, stoneMat);
  fixture(-3.93, 2.92, -0.18, 0.056, 0.046, 5.61, new T.MeshBasicMaterial({ color: 0xffdfab }));
  // Timber columns & roof fascia (open archway framing Entebbe forest & Lake Victoria)
  const timberMat = new T.MeshStandardMaterial({
    color: '#3d281c',
    roughness: 0.78,
    metalness: 0.05,
  });
  let entrancePost: T.Mesh | undefined;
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
    if (x > 0 && z < 0) {
      post.name = 'entrance-post';
      entrancePost = post;
    }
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
  const housingMat = new T.MeshStandardMaterial({
    color: '#171a1e',
    roughness: 0.5,
    metalness: 0.5,
  });
  for (const xOff of [-1.45, 0, 1.45]) {
    const fixture = new T.Mesh(new T.BoxGeometry(0.21, 0.06, 5.4), housingMat);
    fixture.position.set(xOff, 3.28, -0.1);
    group.add(fixture);

    const strip = new T.Mesh(new T.PlaneGeometry(0.15, 5.25), ledMat);
    strip.rotation.x = Math.PI / 2;
    strip.position.set(xOff, 3.245, -0.1);
    group.add(strip);
  }

  // Soft overhead studio-warm fill light inside the pavilion
  const bayLight = new T.PointLight('#ffe5c6', 10.8, 9, 1.85);
  bayLight.position.set(1.38, 3.12, -1.62);
  group.add(bayLight);

  const rimLight = new T.PointLight('#bddfff', 9.6, 9, 1.8);
  rimLight.position.set(-2.78, 2.8, 1.78);
  group.add(rimLight);

  function align(carPos: T.Vector3, yaw: number, aspect = 16 / 9) {
    // On compact viewports the garage camera moves outside the entrance.
    if (entrancePost) entrancePost.visible = aspect >= 1.55;
    group.position.set(carPos.x, carPos.y - 0.01, carPos.z);
    group.rotation.set(0, Math.PI - yaw, 0);
  }

  return { group, align };
}
