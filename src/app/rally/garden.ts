import { breeze, pennant, type Wind } from './breeze';
import { bananaLeaf, roadside } from './roadside';
import * as T from 'three';
import satelliteMeta from '@/data/satellite-meta.json';
import { pools } from './mud';
import {
  cards,
  foliage,
  frond,
  tuft,
  treeStem,
  barkMaterial,
  palmSpray,
  palmMaterial,
} from './plants';
import type { Track } from './race';

export function garden(track: Track, surfaces: T.Texture[], blades = 48, satellite?: T.Texture) {
  const world = new T.Group();
  const wind: Wind = { clock: { value: 0 }, strength: { value: 1 } };
  world.userData.wind = wind;
  const flag = pennant(),
    lantern = new T.CylinderGeometry(0.12, 0.14, 0.34, 8);
  const lampMaterial = new T.MeshLambertMaterial({
    color: '#ffdd99',
    emissive: '#ffb24c',
    emissiveIntensity: 0,
  });
  world.userData.lamps = lampMaterial;
  let seed = 773;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  // Clone the loader's cached textures so each course can dispose its own maps.
  const [dirt, verge, bark, fig, gravel] = surfaces.map((source) => {
    const texture = source.clone();
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapT = texture.wrapS = T.RepeatWrapping;
    texture.anisotropy = 16;
    texture.needsUpdate = true;
    return texture;
  });
  dirt.wrapS = T.ClampToEdgeWrapping;
  verge.repeat.set(3, 1.25);
  bark.repeat.set(2, 2);
  fig.wrapS = fig.wrapT = T.ClampToEdgeWrapping;
  fig.anisotropy = 2;
  gravel.repeat.set(5, 5.5);
  gravel.wrapS = gravel.wrapT = T.MirroredRepeatWrapping;
  const occupied = new Set<string>();
  const key = (x: number, z: number) => Math.floor(x / 4) + ',' + Math.floor(z / 4);
  for (const p of track.road)
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) occupied.add(key(p.x + i * 4, p.z + j * 4));
  const extend = (d: number, n: number) =>
    track
      .at(d)
      .addScaledVector(new T.Vector3(Math.sin(track.heading(d)), 0, Math.cos(track.heading(d))), n);
  function ribbon(width: number, map: T.Texture, color: string) {
    const pts: number[] = [],
      uv: number[] = [],
      tri: number[] = [];
    const path = track.loop
      ? track.road
      : [extend(0, -26), ...track.road, extend(track.length, 25)];
    const isDirt = map === dirt;
    // 9-station 3D crowned cross-section on the running road (crowned center, compacted twin wheel-rut troughs,
    // rolled gravel shoulders, and shallow drainage swale); 2-station wide turf apron underneath.
    const stations = isDirt ? [-1, -0.78, -0.56, -0.32, 0, 0.32, 0.56, 0.78, 1] : [-1, 1];
    const cols = stations.length;
    const crownProfile = (s: number) => {
      if (!isDirt) return -0.072;
      const a = Math.abs(s);
      const crown = 0.036 * (1 - a * a);
      const rut = -0.016 * Math.exp(-(((a - 0.32) / 0.14) ** 2));
      const swale = -0.056 * Math.pow(Math.max(0, (a - 0.68) / 0.32), 1.8);
      return crown + rut + swale;
    };
    path.forEach((p, i) => {
      const yaw = track.heading(
        Math.max(
          0,
          Math.min(
            track.length,
            ((track.loop ? i : i - 1) * track.length) / (track.road.length - 1),
          ),
        ),
      );
      const vCoord =
        (!track.loop && i === 0 ? -26 : !track.loop && i === path.length - 1 ? i + 24 : i) / 14;
      for (let c = 0; c < cols; c++) {
        const s = stations[c];
        pts.push(
          p.x - s * width * Math.cos(yaw),
          p.y + crownProfile(s),
          p.z + s * width * Math.sin(yaw),
        );
        uv.push((s + 1) / 2, vCoord);
      }
      if (i) {
        const row = i * cols;
        const prev = (i - 1) * cols;
        for (let c = 0; c < cols - 1; c++) {
          tri.push(prev + c, row + c, row + c + 1, prev + c, row + c + 1, prev + c + 1);
        }
      }
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(tri);
    geo.computeVertexNormals();
    const mesh = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        color,
        map,
        bumpMap: isDirt ? gravel : map,
        bumpScale: isDirt ? 0.046 : 0.024,
        roughness: 0.86,
        side: T.DoubleSide,
      }),
    );
    if (isDirt) {
      mesh.name = 'rally-dirt';
      pools(mesh.material, track);
    }
    mesh.receiveShadow = true;
    world.add(mesh);
  }
  ribbon(6.3, dirt, '#ffffff');
  ribbon(17, verge, '#5b7433');
  const shore = Math.max(...track.road.map((p) => p.x)) + 11;
  // Limit tessellation to the course and the visible horizon.
  const bounds = new T.Box3().setFromPoints(track.road).expandByScalar(175);
  const size = bounds.getSize(new T.Vector3());
  const center = bounds.getCenter(new T.Vector3());
  const meadow = new T.PlaneGeometry(size.x, size.z, Math.ceil(size.x / 8), Math.ceil(size.z / 8));
  meadow.translate(center.x, -center.z, 0);
  const groundPoints = meadow.attributes.position;
  const tint = [];
  // Ease the terrain back down beside the running surface and at the lake.
  for (let i = 0; i < groundPoints.count; i++) {
    const x = groundPoints.getX(i),
      z = -groundPoints.getY(i);
    const slope =
      0.49 +
      0.22 * Math.sin(x * 0.065 + z * 0.028) +
      0.16 * Math.cos(z * 0.117) +
      0.12 * Math.cos(x * 0.18 - z * 0.081);
    let rise = T.MathUtils.smoothstep(shore - x, 0, 34);
    if (rise > 0) {
      for (let j = -2; j <= 2 && rise > 0; j++)
        for (let k = -2; k <= 2; k++) if (occupied.has(key(x + j * 4, z + k * 4))) rise = 0;
    }
    groundPoints.setZ(i, rise * slope * slope * 7.5);
    tint.push(0.47 + slope * 0.43, 0.61 + slope * 0.36, 0.35 + slope * 0.2);
  }
  meadow.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  meadow.computeVertexNormals();
  const field = verge.clone();
  field.repeat.set(size.x / 17, size.z / 17);
  const ground = new T.Mesh(meadow, new T.MeshLambertMaterial({ map: field, vertexColors: true }));
  ground.receiveShadow = true;
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.55;
  world.add(ground);

  // Outer 2.4 km Entebbe Peninsula aerial satellite vista + distant forested hills
  if (satellite) {
    const satMap = satellite.clone();
    satMap.colorSpace = T.SRGBColorSpace;
    satMap.anisotropy = 4;
    satMap.needsUpdate = true;
    const satW = satelliteMeta.maxX - satelliteMeta.minX;
    const satH = satelliteMeta.maxZ - satelliteMeta.minZ;
    const satPlane = new T.PlaneGeometry(satW, satH, 24, 24);
    satPlane.rotateX(-Math.PI / 2);
    const sp = satPlane.attributes.position;
    const satCx = (satelliteMeta.minX + satelliteMeta.maxX) * 0.5;
    const satCz = (satelliteMeta.minZ + satelliteMeta.maxZ) * 0.5;
    for (let i = 0; i < sp.count; i++) {
      const wx = sp.getX(i) + satCx;
      const wz = sp.getZ(i) + satCz;
      // Stay strictly flat below the meadow inside the entire course bounding box (+175 m buffer)
      // so the 1.98 km point-to-point Stage never dips below outer vista hills.
      const dx = Math.max(bounds.min.x - wx, 0, wx - bounds.max.x);
      const dz = Math.max(bounds.min.z - wz, 0, wz - bounds.max.z);
      const distOutsideMeadow = Math.hypot(dx, dz);
      const hill =
        wx < shore - 95
          ? T.MathUtils.smoothstep(distOutsideMeadow, 65, 580) *
            (18 + 14 * Math.sin(wx * 0.009 + wz * 0.007) + 8 * Math.cos(wz * 0.014))
          : -0.6;
      sp.setY(i, hill);
    }
    satPlane.computeVertexNormals();
    const outerPeninsula = new T.Mesh(
      satPlane,
      new T.MeshLambertMaterial({ map: satMap, color: '#ced6c6' }),
    );
    outerPeninsula.name = 'rally-outer-peninsula';
    outerPeninsula.position.set(satCx, -2.65, satCz);
    world.add(outerPeninsula);
  }

  // Expansive 2.8 km Lake Victoria vista with wind ripples & distant horizon islands
  const water = new T.Mesh(
    new T.PlaneGeometry(2800, 2800),
    new T.MeshStandardMaterial({
      color: '#3f839c',
      roughness: 0.14,
      metalness: 0.22,
      envMapIntensity: 1.35,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(shore + 1350, -1.42, 180);
  // Small wind ripples break up the lake reflection, sharing the foliage clock.
  water.material.onBeforeCompile = (shader) => {
    shader.uniforms.rippleClock = wind.clock;
    shader.fragmentShader =
      'uniform float rippleClock;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      vec3 lakePoint=cameraPosition-inverseTransformDirection(normalize(vViewPosition),viewMatrix)*length(vViewPosition);
      float wave=sin(lakePoint.x*3.7+lakePoint.z*.9+rippleClock*1.9)+.56*sin(lakePoint.z*5.6+lakePoint.x*1.3-rippleClock*2.4);
      normal=normalize(normal+mat3(viewMatrix)*vec3(wave*.048,0.,wave*.024));
    `,
      );
  };
  world.add(water);

  // Distant misty Lake Victoria island silhouettes (1.0 - 1.7 km offshore)
  const islandMat = new T.MeshLambertMaterial({ color: '#395a4c' });
  for (const [ix, iz, rx, ry, rz] of [
    [shore + 980, -320, 260, 26, 150],
    [shore + 1340, 260, 380, 38, 220],
    [shore + 1180, 820, 290, 28, 175],
    [shore + 760, -840, 220, 22, 130],
  ]) {
    const islGeo = new T.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const isl = new T.Mesh(islGeo, islandMat);
    isl.position.set(ix, -2.5, iz);
    isl.scale.set(rx, ry, rz);
    world.add(isl);
  }
  const spill = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    color: '#ffaa4b',
    opacity: 0,
  });
  spill.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 poolUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n poolUV=uv;',
      );
    shader.fragmentShader =
      'varying vec2 poolUV;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'diffuseColor.a*=pow(max(0.,1.-length(poolUV-.5)*2.),2.);\n#include <opaque_fragment>',
      );
  };
  world.userData.spill = spill;
  const lampPools = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const batches = new Map<T.BufferGeometry, { matrix: T.Matrix4; color: T.Color }[]>();
  const cube = new T.BoxGeometry(),
    blade = bananaLeaf(),
    leaf = cards(),
    fern = frond(),
    grass = tuft(blades),
    palmLeaf = palmSpray(),
    trunk = treeStem();
  function instance(
    geo: T.BufferGeometry,
    p: T.Vector3,
    w: number,
    h: number,
    l: number,
    c: string,
    yaw = 0,
    tilt = 0,
  ) {
    const q = new T.Quaternion().setFromEuler(new T.Euler(0, yaw, tilt, 'YXZ'));
    const batch = batches.get(geo) ?? [];
    batch.push({
      matrix: new T.Matrix4().compose(p, q, new T.Vector3(w, h, l)),
      color: new T.Color(c).multiplyScalar(0.84 + rand() * 0.3),
    });
    batches.set(geo, batch);
  }
  const signDistances = track.loop ? [20, 176, 348] : [28, 619, 901, 1160, 1294];
  for (let d = track.loop ? 0 : -24; d < track.length + (track.loop ? 0 : 24); d += 2) {
    const yaw = track.heading(Math.max(0, Math.min(d, track.length)));
    const p =
      d < 0
        ? extend(0, d)
        : d > track.length
          ? extend(track.length, d - track.length)
          : track.at(d);
    const right = new T.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
    for (const s of [-1, 1]) {
      const nearSign = s === 1 && signDistances.some((sd) => Math.abs(d - sd) < 12);
      const pos = (offset: number, h: number) =>
        p
          .clone()
          .addScaledVector(right, s * offset)
          .add(new T.Vector3(0, h, 0));
      if (d % 12 === 0 && !nearSign) {
        instance(cube, pos(8.25, 0.5), 0.14, 1.3, 0.14, '#fff6dc', yaw);
        instance(cube, pos(8.25, 0.93), 0.16, 0.24, 0.16, '#dd3818', yaw);
      }
      // Break up the transition between compacted soil and the grass verge.
      for (let k = 0; k < 7; k++) {
        const near = k < 3;
        const h = near ? 0.07 + rand() * 0.14 : 0.15 + rand() * 0.36;
        const clump = pos(near ? 5.96 + rand() * 0.94 : 7.4 + rand() * 3.8, h * 0.67 - 0.025);
        clump.addScaledVector(new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), rand() * 2 - 1);
        instance(
          grass,
          clump,
          0.46 + rand() * 0.66,
          h,
          0.58 + rand() * 0.42,
          ['#bbbf63', '#849742', '#99ac52', '#728542'][k % 4],
          rand() * Math.PI,
        );
      }
      if (d % 4 === 0 && !nearSign) {
        const base = pos(9.2 + rand() * 2.6, -0.06);
        const size = 0.62 + rand() * 0.78;
        for (let k = 0; k < 9; k++)
          instance(
            fern,
            base,
            size * (0.62 + rand() * 0.5),
            size,
            0.31 * size,
            k % 3 ? '#679543' : '#a5b850',
            k * 2.4 + base.x,
            0.4 + k * 0.096,
          );
      }
      if (d % 6 || nearSign) continue;
      // Set trunks back >= 14.2 m so overhanging branches frame the vista without invading the Chase camera
      const tree = pos(14.2 + rand() * 13, 0);
      if (occupied.has(key(tree.x, tree.z)) || tree.x > shore - 4) continue;
      const h = 5.8 + rand() * 8.4;
      const palm = rand() < (d > 1110 ? 0.58 : 0.22);
      const radius = palm ? 0.23 + rand() * 0.15 : 0.35 + rand() * 0.36;
      const lean = (rand() - 0.5) * 0.18;
      const spin = rand() * Math.PI * 2;
      instance(
        trunk,
        tree.clone().add(new T.Vector3(0, h / 2 - 1.3, 0)),
        radius,
        h + 3,
        radius,
        palm ? '#bd996f' : '#897660',
        spin,
        lean,
      );
      const top = tree
        .clone()
        .add(
          new T.Vector3(
            -Math.cos(spin) * lean * (h / 2 + 1.3),
            h,
            Math.sin(spin) * lean * (h / 2 + 1.3),
          ),
        );
      const spread = 1.95 + rand() * 2.1;
      for (let j = 0; j < (palm ? 16 : 9); j++) {
        const angle = j * 2.4 + spin;
        if (palm) {
          instance(
            palmLeaf,
            top,
            4 + rand() * 2,
            5,
            1.78,
            j % 2 ? '#638e3f' : '#4b753d',
            angle,
            j * 0.078 - 0.34,
          );
        } else {
          const crown = top
            .clone()
            .add(
              new T.Vector3(
                spread * Math.cos(angle),
                1.65 + rand() * 1.6 - j * 0.21,
                -spread * Math.sin(angle),
              ),
            );
          instance(
            leaf,
            crown,
            spread * (0.9 + rand() * 0.55),
            1.5 + rand() * 1.65,
            spread * 1.1,
            ['#81a452', '#abbb58', '#668e42', '#477345'][j % 4],
            angle,
            (rand() - 0.5) * 0.42,
          );
          if (j % 2 === 0)
            instance(
              trunk,
              top.clone().add(new T.Vector3(Math.cos(angle), -1, -Math.sin(angle))),
              0.21,
              4,
              0.21,
              '#8f785d',
              angle,
              -0.65,
            );
        }
      }
      for (let j = 0; j < 2; j++)
        instance(
          leaf,
          pos(11.8 + rand() * 4.2, 0.42),
          0.85 + rand() * 1.1,
          0.62 + rand() * 0.75,
          1.05 + rand() * 0.7,
          j ? '#709341' : '#91a640',
          rand() * 6,
        );
      // A second canopy line closes the view across clearings without blocking the racing line.
      for (let k = 0; k < 3; k++) {
        const far = pos(34 + rand() * 46, 0);
        if (occupied.has(key(far.x, far.z)) || far.x > water.position.x - 550) continue;
        const height = 5 + rand() * 14;
        instance(
          trunk,
          far.clone().add(new T.Vector3(0, height / 2 - 1, 0)),
          0.68,
          height + 3,
          0.68,
          '#89785f',
        );
        instance(
          leaf,
          far.clone().add(new T.Vector3(0, height, 0)),
          5 + rand() * 3,
          4 + rand() * 4,
          6,
          rand() < 0.5 ? '#779044' : '#446a37',
          yaw,
        );
      }
    }
  }
  const clear = (p: T.Vector3) => !occupied.has(key(p.x, p.z)) && p.x < shore - 2;
  roadside(track, instance, cube, blade, clear, lantern);
  // A varied treeline across open ground, with a clear view over the water.
  const visited = new Set<string>();
  for (let d = 0; d < track.length; d += 12) {
    const anchor = track.at(d);
    for (let j = 0; j < 18; j++) {
      const a = j * 2.4 + d,
        b = 44 + rand() * 85;
      const x = anchor.x + b * Math.cos(a),
        z = anchor.z + b * Math.sin(a);
      const tile = Math.floor(x / 11) + ',' + Math.floor(z / 11);
      const p = new T.Vector3(x, 0, z);
      if (visited.has(tile) || !clear(p)) continue;
      visited.add(tile);
      const h = 6 + rand() * 14;
      instance(trunk, new T.Vector3(x, h * 0.5 - 1, z), 0.54, h + 3, 0.54, '#89785f');
      instance(
        leaf,
        new T.Vector3(x, h, z),
        6 + rand() * 4,
        4 + rand() * 3,
        7,
        rand() < 0.55 ? '#466d48' : '#749049',
        a,
      );
      instance(leaf, new T.Vector3(x, h * 0.36, z), 6, 4, 6, '#51753e', a + 0.7);
    }
  }
  // Course pennants mark timing gates. Fixtures stay beyond the running surface.
  for (const distance of [0, 32, ...(track.loop ? [] : [...track.splits, track.length])]) {
    const yaw = track.heading(distance);
    for (const side of [-1, 1]) {
      const pt = track
        .at(distance)
        .add(new T.Vector3(-side * 8.15 * Math.cos(yaw), 0, side * 8.15 * Math.sin(yaw)));
      instance(cube, pt.clone().add(new T.Vector3(0, 1.93, 0)), 0.074, 4.15, 0.074, '#c7bda3', yaw);
      instance(
        flag,
        pt.clone().add(new T.Vector3(0, 3.59, 0)),
        1.65,
        0.78,
        1.38,
        '#ffffff',
        yaw + (side > 0 ? Math.PI : 0),
      );
      instance(lantern, pt.clone().add(new T.Vector3(0, 2.63, 0)), 1, 1, 1, '#fff2c3');
    }
  }
  for (let d = 12; d < track.length; d += 36) {
    const yaw = track.heading(d);
    for (const side of [-1, 1]) {
      const peg = track
        .at(d)
        .add(new T.Vector3(-side * 8.46 * Math.cos(yaw), 0, side * 8.46 * Math.sin(yaw)));
      const at = (h: number) => peg.clone().add(new T.Vector3(0, h, 0));
      instance(cube, at(0.72), 0.126, 1.62, 0.126, '#423832', yaw);
      instance(lantern, at(1.6), 1, 1, 1, '#ffd995');
      instance(cube, at(1.805), 0.32, 0.075, 0.32, '#253431', yaw);
    }
  }
  // Render the same segmented guard rails that the vehicle solver contacts.
  for (const wall of track.walls) {
    const { x, z, y, endX, endZ } = wall;
    const length = Math.hypot(endX - x, endZ - z);
    if (length < 0.001) continue;
    const yaw = Math.atan2(endX - x, endZ - z);
    instance(cube, new T.Vector3(x, y + 0.43, z), 0.16, 1.18, 0.16, '#604736', yaw);
    instance(
      cube,
      new T.Vector3((x + endX) / 2, y + 0.73, (z + endZ) / 2),
      0.15,
      0.24,
      length + 0.065,
      '#998a70',
      yaw,
    );
    for (const side of [-1, 1])
      instance(
        cube,
        new T.Vector3((x + endX) / 2, y + 0.73 + side * 0.119, (z + endZ) / 2),
        0.19,
        0.044,
        length + 0.055,
        '#d4bd96',
        yaw,
      );
    instance(cube, new T.Vector3(x, y + 0.91, z), 0.19, 0.16, 0.18, '#ed6022', yaw);
  }
  // Local stage markers face approaching drivers.
  const boards = track.loop
    ? ['HERITAGE', 'MEDICINAL', 'MAIN GATE']
    : ['RAINFOREST', 'HERITAGE', 'MEDICINAL', 'ARBORETUM', 'LAKESHORE'];
  const distances = track.loop ? [20, 176, 348] : [28, 619, 901, 1160, 1294];
  boards.forEach((name, index) => {
    const d = distances[index],
      yaw = track.heading(d);
    const sign = document.createElement('canvas');
    sign.width = 512;
    sign.height = 160;
    const c = sign.getContext('2d')!;
    c.fillStyle = '#102f29';
    c.fillRect(0, 0, 512, 160);
    c.fillStyle = '#ffb43d';
    c.fillRect(0, 0, 14, 160);
    c.font = 'bold 34px Arial';
    c.fillText('ENTEBBE    /    0' + (index + 1), 34, 53);
    c.fillStyle = '#fff8df';
    c.font = '900 62px Arial';
    c.fillText(name, 32, 128, 465);
    const map = new T.CanvasTexture(sign);
    map.colorSpace = T.SRGBColorSpace;
    const board = new T.Mesh(new T.BoxGeometry(4.8, 1.5, 0.12), new T.MeshBasicMaterial({ map }));
    board.name = 'rally-zone-board';
    board.position
      .copy(track.at(d))
      .add(new T.Vector3(-9 * Math.cos(yaw), 2.45, 9 * Math.sin(yaw)));
    board.rotation.y = yaw + Math.PI;
    world.add(board);
    instance(
      cube,
      board.position.clone().add(new T.Vector3(0, -1.6, 0)),
      0.16,
      2.4,
      0.16,
      '#442c1b',
      yaw,
    );
  });
  for (const d of [0, ...(track.loop ? [] : [...track.splits, track.length])]) {
    const p = track.at(d),
      yaw = track.heading(d);
    for (const s of [-1, 1])
      instance(
        cube,
        p.clone().add(new T.Vector3(6.6 * s * Math.cos(yaw), 2.6, -6.6 * s * Math.sin(yaw))),
        0.35,
        5.4,
        0.35,
        '#273330',
        yaw,
      );
    for (let j = 0; j < 20; j++)
      for (let row = 0; row < 2; row++) {
        const x = (j - 9.5) * 0.68;
        instance(
          cube,
          p.clone().add(new T.Vector3(x * Math.cos(yaw), 5.1 + row * 0.6, -x * Math.sin(yaw))),
          0.68,
          0.6,
          0.31,
          (j + row) % 2 ? '#17211f' : '#fff5dc',
          yaw,
        );
      }
  }
  for (const fixture of batches.get(lantern) ?? []) {
    const at = new T.Vector3().setFromMatrixPosition(fixture.matrix);
    const shelter = fixture.matrix.elements[5] > 1.4;
    at.y -= shelter ? 2.332 : 1.592;
    instance(lampPools, at, shelter ? 5 : 4.8, 1, shelter ? 5 : 4.8, '#ffdb9d');
  }
  for (const [geo, batch] of batches) {
    const material = geo.userData.thatch
      ? new T.MeshStandardMaterial({
          name: 'reed-thatch',
          map: bark,
          bumpMap: bark,
          bumpScale: 0.065,
          roughness: 0.97,
        })
      : geo.userData.timber
        ? new T.MeshStandardMaterial({
            name: 'sawn-timber',
            map: bark,
            bumpMap: bark,
            bumpScale: 0.023,
            roughness: 0.84,
          })
        : geo === lampPools
          ? spill
          : geo === lantern
            ? lampMaterial
            : geo === flag
              ? new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
              : geo === leaf
                ? foliage(fig)
                : geo === blade
                  ? new T.MeshLambertMaterial({ side: T.DoubleSide })
                  : geo === grass
                    ? new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
                    : geo === palmLeaf
                      ? palmMaterial()
                      : geo === fern
                        ? foliage()
                        : geo === trunk
                          ? barkMaterial(bark)
                          : new T.MeshLambertMaterial();
    const movement =
      geo === leaf
        ? 'canopy'
        : geo === grass
          ? 'grass'
          : geo === flag
            ? 'flag'
            : geo === fern || geo === blade || geo === palmLeaf
              ? 'frond'
              : null;
    const small = geo === grass || geo === fern || geo === blade || geo.userData.fine === true;
    let depth: T.MeshDepthMaterial | undefined;
    if (movement) {
      breeze(material, wind, movement);
      if (!small) {
        depth = new T.MeshDepthMaterial({
          depthPacking: T.RGBADepthPacking,
          map: material.map,
          alphaTest: material.alphaTest,
          side: T.DoubleSide,
        });
        breeze(depth, wind, movement);
      }
    }
    // Bound individual groups so frustum culling works along the 2 km stage.
    const cells = new Map<string, typeof batch>();
    for (const item of batch) {
      const e = item.matrix.elements;
      const cell = Math.floor(e[12] / 68) + ',' + Math.floor(e[14] / 68);
      const group = cells.get(cell) ?? [];
      group.push(item);
      cells.set(cell, group);
    }
    for (const group of cells.values()) {
      const mesh = new T.InstancedMesh(geo, material, group.length);
      group.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      mesh.castShadow = !small && geo !== lantern && geo !== lampPools;
      if (geo === lantern) mesh.name = 'lanterns';
      if (geo === lampPools) mesh.name = 'lamp-pool';
      if (depth) mesh.customDepthMaterial = depth;
      // Fine ground cover is beneath the resolution of the secondary cameras.
      if (small) mesh.layers.set(1);
      mesh.userData.range = small ? (blades < 48 ? 42 : 66) : 225;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      if (mesh.boundingSphere && movement) mesh.boundingSphere.radius += 0.8;
      world.add(mesh);
    }
  }
  return world;
}

// A wide board can fall between the follow camera and the car near the shoulder.
// Use the segment, rather than hiding signs still ahead of the vehicle.
export function boardVisibility(world: T.Group) {
  const boards = world.children.filter((m) => m.name === 'rally-zone-board');
  const sight = new T.Line3(),
    nearest = new T.Vector3();
  return (eye: T.Vector3, car: T.Vector3, chase: boolean) => {
    sight.set(eye, car);
    sight.end.y += 0.93;
    for (const board of boards) {
      sight.closestPointToPoint(board.position, true, nearest);
      board.visible = !chase || nearest.distanceToSquared(board.position) > 2.7 ** 2;
    }
  };
}

// Cache the batch list once. Use the distance to the near edge of each cell.
export function gardenFrame(world: T.Group) {
  const batches = world.children.filter((m): m is T.InstancedMesh => m instanceof T.InstancedMesh);
  const panes: Map<T.BufferGeometry, T.BufferGeometry> | undefined = world.userData.windowLevels;
  const buildings = panes ? world.children.filter(m => m.userData.cityBounds && !(m instanceof T.InstancedMesh)) : [];
  const wind: Wind = world.userData.wind;
  const lamps: T.MeshLambertMaterial = world.userData.lamps;
  return (center: T.Vector3, time: number, rain: number, daylight: number, far: number, district = 0) => {
    if (world.userData.roofMaterials) {
      for (const roof of world.userData.roofMaterials) roof.roughness = 0.71 - rain * 0.39;
    }
    wind.clock.value = time;
    wind.strength.value = 0.79 + rain * 0.82 + 0.18 * Math.sin(time * 0.72);
    world.userData.spill.opacity = 0.61 * (1 - daylight) + 0.09 * rain;
    lamps.emissiveIntensity = 0.02 + 2.8 * (1 - daylight) + 0.32 * rain;
    for (const mesh of buildings) {
      mesh.visible = !district || mesh.userData.cityBounds.distanceToPoint(center) < far + 15;
    }
    for (const mesh of batches) {
      if (district && mesh.userData.cityBounds) {
        const distance = mesh.userData.cityBounds.distanceToPoint(center);
        mesh.visible = distance < Math.min(mesh.userData.range, far + 12) &&
          (mesh.name !== 'lamp-pool' || world.userData.spill.opacity > .01);
        const frame = mesh.userData.frame;
        if (frame) {
          // Hysteresis prevents flicker when reversing at the detail boundary.
          const threshold = mesh.geometry === frame ? 74 : 64;
          mesh.geometry = distance > threshold ? panes!.get(frame)! : frame;
        }
        continue;
      }
      if (mesh.userData.frame) mesh.geometry = mesh.userData.frame;
      const sphere = mesh.boundingSphere!;
      const radius = sphere.radius + Math.min(mesh.userData.range, far + 9);
      mesh.visible =
        (mesh.name !== 'lamp-pool' || world.userData.spill.opacity > 0.01) &&
        sphere.center.distanceToSquared(center) < radius * radius;
    }
  };
}
