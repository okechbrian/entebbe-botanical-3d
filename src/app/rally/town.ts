import * as T from 'three';
import { buildings, locate, spine, streets } from './city';
import { streetArt, lettering } from './streetArt';
import { insideLot, local } from './streetscape';
import { breeze } from './breeze';
import { cards, foliage } from './plants';
import type { Track } from './race';

// One repeating plaster, shutter and window bay. Building outlines come from OSM,
// while colours, roof treatments, heights without levels, and street props are illustrative.
function facade() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  function rect(col: string, x: number, y: number, w: number, h: number) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  }
  rect('#fff7ec', 0, 0, 256, 256);
  rect('#0003', 0, 0, 256, 23);
  rect('#0005', 0, 219, 256, 37);
  rect('#3e3631', 24, 54, 102, 98);
  rect('#405866', 29, 60, 92, 86);
  rect('#141d21', 154, 55, 80, 201);
  rect('#59625d', 160, 60, 68, 196);
  for (let x = 36; x < 125; x += 14) rect('#1d2729', x, 58, 3, 90);
  for (let y = 66; y < 256; y += 7) rect('#17201e', 160, y, 68, 2);
  rect('#211b17', 16, 44, 225, 12);
  rect('#fff5e2', 20, 148, 110, 7);
  rect('#19141055', 14, 56, 230, 22);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}

type Point = [number, number, number];
class Batch {
  pos: number[] = [];
  uv: number[] = [];
  tint: number[] = [];
  tri: number[] = [];
  vertex(p: Point, u: number, v: number, color: T.Color) {
    this.pos.push(...p);
    this.uv.push(u, v);
    this.tint.push(color.r, color.g, color.b);
  }
  quad(a: Point, b: Point, c: Point, d: Point, color: T.Color, u = 1, v = 1) {
    const i = this.pos.length / 3;
    this.vertex(a, 0, 0, color);
    this.vertex(b, u, 0, color);
    this.vertex(c, u, v, color);
    this.vertex(d, 0, v, color);
    this.tri.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  mesh(material: T.Material) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(this.tint, 3));
    g.setIndex(this.tri);
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, material);
    mesh.receiveShadow = true;
    return mesh;
  }
}

export function town(track: Track, textures: T.Texture[]) {
  const city = track.city!;
  const root = new T.Group();
  const wind = { clock: { value: 0 }, strength: { value: 1 } };
  root.userData.wind = wind;
  root.userData.spill = { opacity: 0 };
  const lamps = new T.MeshLambertMaterial({ color: 0xffe1ad, emissive: 0xffaf4a });
  root.userData.lamps = lamps;
  let seed = 4711;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function texture(i: number) {
    const t = textures[i].clone();
    t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
  const verge = texture(1);
  verge.repeat.set(225, 325);
  const [, endZ] = spine.at(-1)!;
  const ground = new T.Mesh(
    new T.PlaneGeometry(2600, 3700),
    new T.MeshLambertMaterial({ map: verge, color: 0xc6b68b }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-600, -0.055, endZ + 1848);
  ground.receiveShadow = true;
  root.add(ground);
  // Approximate water beyond the ferry stop, no navigable water routes.
  const lake = new T.Mesh(
    new T.PlaneGeometry(2600, 800),
    new T.MeshStandardMaterial({ color: 0x377f90, roughness: 0.24 }),
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(-600, -0.23, endZ - 400);
  root.add(lake);

  const asphalt = new T.Color('#656469'),
    earth = new T.Color('#b46136');
  const roads = new Batch(),
    shoulders = new Batch();
  for (const s of streets) {
    const { x, z, endX, endZ, heading, width } = s;
    const length = Math.hypot(endX - x, endZ - z);
    for (const shoulder of [false, true]) {
      const batch = shoulder ? shoulders : roads;
      const half = width / 2 + (shoulder ? 0.95 : 0);
      const y = shoulder ? -0.028 : s.paved ? 0 : -0.014;
      const sin = Math.sin(heading),
        cos = Math.cos(heading);
      const point = (d: number, w: number): Point => [
        x + d * sin + w * cos,
        y,
        z + d * cos - w * sin,
      ];
      const ext = Math.min(half, length / 2);
      const col = shoulder ? new T.Color('#ad7955') : s.paved ? asphalt : earth;
      batch.quad(
        point(-ext, -half),
        point(length + ext, -half),
        point(length + ext, half),
        point(-ext, half),
        col,
        (length + 2 * ext) / 4,
        half / 2,
      );
    }
  }
  // Use a neutral aggregate map for both asphalt and laterite. World-space
  // UVs keep intersecting streets continuous without a raised bridge at joins.
  for (const batch of [roads, shoulders]) {
    for (let i = 0; i < batch.pos.length; i += 3) {
      batch.uv[(i / 3) * 2] = batch.pos[i] / 5;
      batch.uv[(i / 3) * 2 + 1] = batch.pos[i + 2] / 5;
    }
    const gravel = texture(4);
    const mat = new T.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: gravel,
      bumpScale: 0.013,
      roughness: 0.94,
    });
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb *= .73 + .58 * texture2D(bumpMap,vBumpMapUv).r;',
      );
    };
    const mesh = batch.mesh(mat);
    if (batch === roads) mesh.name = 'rally-dirt';
    root.add(mesh);
  }

  const plaster = new T.MeshLambertMaterial({
    map: facade(),
    vertexColors: true,
    side: T.DoubleSide,
  });
  const metal = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.73,
  });
  const tiles = new Map<string, { walls: Batch; roofs: Batch }>();
  const cell = (x: number, z: number) => Math.floor(x / 128) + ',' + Math.floor(z / 128);
  const paint = ['#edcd94', '#da946e', '#b9c9b5', '#95c1c2', '#f6e8cb', '#bead93', '#ead8ba'];
  const roofs = ['#a84b32', '#656e71', '#865245', '#697f88', '#bfc1b7'];
  const pick = (list: string[]) => new T.Color(list[Math.floor(random() * list.length)]);
  for (const [levels, ...coords] of buildings) {
    const key = cell(coords[0], coords[1]);
    if (!tiles.has(key)) tiles.set(key, { walls: new Batch(), roofs: new Batch() });
    const { walls, roofs: top } = tiles.get(key)!;
    const market = insideLot(62, -257, [levels, ...coords]);
    const h = market ? 8.6 : Math.max(levels, 1) * 3.2 + 0.3 * random();
    const tint = pick(paint),
      roof = pick(roofs);
    const outline: T.Vector2[] = [];
    for (let i = 0; i < coords.length; i += 2) {
      const x = coords[i],
        z = coords[i + 1],
        u = coords[(i + 2) % coords.length],
        v = coords[(i + 3) % coords.length];
      outline.push(new T.Vector2(x, z));
      walls.quad(
        [x, -0.1, z],
        [u, -0.1, v],
        [u, h, v],
        [x, h, z],
        tint,
        Math.max(1, Math.round(Math.hypot(u - x, v - z) / 4)),
        Math.max(levels, 1),
      );
      top.quad([x, h - 0.14, z], [u, h - 0.14, v], [u, h + 0.18, v], [x, h + 0.18, z], roof);
    }
    const offset = top.pos.length / 3;
    for (const p of outline) top.vertex([p.x, h + 0.18, p.y], 0, 0, roof);
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(outline, []))
      top.tri.push(offset + a, offset + c, offset + b);
  }
  for (const tile of tiles.values()) {
    for (const mesh of [tile.walls.mesh(plaster), tile.roofs.mesh(metal)]) {
      mesh.castShadow = true;
      root.add(mesh);
    }
  }

  const box = new T.BoxGeometry();
  const leaves = cards(),
    crown = foliage(texture(3));
  breeze(crown, wind, 'canopy');
  const solid = new T.MeshLambertMaterial();
  const batches = new Map<
    string,
    { geometry: T.BufferGeometry; material: T.Material; poses: T.Matrix4[]; colors: T.Color[] }
  >();
  function add(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw: number,
    color: number,
    material: T.Material = solid,
    geometry: T.BufferGeometry = box,
    tilt = 0,
    roll = 0,
  ) {
    const key = cell(x, z) + ':' + material.id + ':' + geometry.id;
    if (!batches.has(key)) batches.set(key, { geometry, material, poses: [], colors: [] });
    const b = batches.get(key)!;
    b.poses.push(
      new T.Matrix4()
        .makeRotationFromEuler(new T.Euler(tilt, yaw, roll, 'YXZ'))
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y, z),
    );
    b.colors.push(new T.Color(color));
  }
  for (const s of streets) {
    const len = Math.hypot(s.endX - s.x, s.endZ - s.z);
    const sin = Math.sin(s.heading),
      cos = Math.cos(s.heading);
    for (let d = 5; d < len - 3; d += 8 + random() * 5) {
      const x = s.x + sin * d,
        z = s.z + cos * d;
      if (s.main && len - d > 6) add(x, 0.009, z, 0.105, 0.008, 2.6, s.heading, 0xffe7ae);
      for (const side of [-1, 1]) {
        const lamp = side === 1 && s.main && d === 5;
        const offset = side * (s.width / 2 + (lamp ? 1.7 : 3 + random() * 6));
        const a = x + cos * offset,
          b = z - sin * offset;
        const hit = locate(a, b);
        if (Math.abs(hit.lane) < hit.road.width / 2 + 1.3 || city.district.blocked(a, b)) continue;
        if (s.main && s.z > -1510 && !lamp && s.z > -245 && d % 3 > 1) continue;
        if (lamp) {
          add(a, 3.4, b, 0.14, 7, 0.14, s.heading, 0x574638);
          add(a - cos, 6.8, b + sin, 2.2, 0.09, 0.09, s.heading, 0x383934);
          add(a - 2 * cos, 6.72, b + 2 * sin, 0.76, 0.15, 0.32, s.heading, 0xffffff, lamps);
        } else {
          const size = 2 + random() * 2.6;
          add(a, size * 0.68, b, 0.31, size * 1.5, 0.31, s.heading, 0x503726);
          add(a, size * 1.75, b, size, size * 0.88, size, random() * 6, 0x83934f, crown, leaves);
        }
      }
    }
  }
  // Paving between the three wings of the taxi park.
  add(-33, -0.039, -171, 49, 0.05, 37, 0.45, 0x86817a);
  const { map, words } = lettering();
  const labels = new Map<string, Batch>();
  streetArt(city.district.fixtures, add, (s, y, w, h, text) => {
    const key = cell(s.x, s.z);
    if (!labels.has(key)) labels.set(key, new Batch());
    const batch = labels.get(key)!;
    const a = local(s, -w / 2, 0),
      b = local(s, w / 2, 0);
    const i = batch.uv.length;
    batch.quad(
      [a.x, y - h / 2, a.z],
      [b.x, y - h / 2, b.z],
      [b.x, y + h / 2, b.z],
      [a.x, y + h / 2, a.z],
      new T.Color(0xffffff),
    );
    const row = words.indexOf(text);
    for (let n = i + 1; n < batch.uv.length; n += 2)
      batch.uv[n] = 1 - (row * 80 + 78 - batch.uv[n] * 76) / 2048;
  });
  const letteringMaterial = new T.MeshLambertMaterial({
    map,
    emissive: 0x17130c,
    emissiveMap: map,
  });
  for (const label of labels.values()) root.add(label.mesh(letteringMaterial));
  for (const g of city.gates) {
    const dx = g.endX - g.x,
      dz = g.endZ - g.z;
    for (let i = 0; i < 8; i++) {
      const t = (i + 0.5) / 8;
      add(
        g.x + dx * t,
        0.51,
        g.z + dz * t,
        Math.hypot(dx, dz) / 8,
        0.99,
        0.45,
        Math.atan2(-dz, dx),
        i % 2 ? 0xfff3dc : 0xd25331,
      );
    }
  }
  for (const b of batches.values()) {
    const mesh = new T.InstancedMesh(b.geometry, b.material, b.poses.length);
    b.poses.forEach((p, i) => {
      mesh.setMatrixAt(i, p);
      mesh.setColorAt(i, b.colors[i]);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.userData.range = 165;
    root.add(mesh);
  }
  return root;
}
