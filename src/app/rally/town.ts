import { elevation, slope, reliefEnd, terrainHeight } from './relief';
import * as T from 'three';
import { districtFinish, districtLight } from './kitooroLight';
import { asphaltSurface, falloff, masonry, shoulderSoil } from './streetMaterials';
import { buildings, locate, roundabouts, spine, streets, roadHeight } from './city';
import { streetArt, lettering } from './streetArt';
import { insideLot, local, type Site } from './streetscape';
import { breeze } from './breeze';
import { cards, foliage, treeStem, barkMaterial, palmSpray, palmMaterial, tuft } from './plants';
import { bananaLeaf } from './roadside';
import type { Track } from './race';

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

export function town(track: Track, textures: T.Texture[], kit: T.Object3D) {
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
    const t = (textures[i] ?? textures[4]).clone();
    t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
  const verge = texture(1);
  verge.repeat.set((2510 * 440) / 5400, 380);
  const [, endZ] = spine.at(-1)!;
  const ground = new T.Mesh(
    new T.PlaneGeometry(2510, 4400, 1, 2200),
    new T.MeshLambertMaterial({ map: verge, color: 0xc6b68b }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-995, -0.055, endZ + 2198);
  const vertices = ground.geometry.getAttribute('position');
  for (let i = 0; i < vertices.count; i++)
    vertices.setZ(i, elevation(ground.position.z - vertices.getY(i)));
  ground.geometry.computeVertexNormals();
  ground.receiveShadow = true;
  root.add(ground);
  // Eastern Entebbe Hill & Botanical Gardens 2D Copernicus 30m DEM terrain mesh (x in [260..2460], culled in Kitooro!)
  const eastVerge = texture(1);
  eastVerge.repeat.set((2200 * 440) / 5400, 380);
  const eastGround = new T.Mesh(
    new T.PlaneGeometry(2200, 4400, 44, 64),
    new T.MeshLambertMaterial({ map: eastVerge, color: 0xb7ba83 }),
  );
  eastGround.rotation.x = -Math.PI / 2;
  eastGround.position.set(1360, -0.055, endZ + 2198);
  const eVerts = eastGround.geometry.getAttribute('position');
  for (let i = 0; i < eVerts.count; i++) {
    const wx = eastGround.position.x + eVerts.getX(i);
    const wz = eastGround.position.z - eVerts.getY(i);
    eVerts.setZ(i, terrainHeight(wx, wz));
  }
  eastGround.geometry.computeVertexNormals();
  eastGround.updateMatrixWorld(true);
  eastGround.userData.cityBounds = new T.Box3().setFromObject(eastGround);
  eastGround.receiveShadow = true;
  root.add(eastGround);
  // Lake Victoria shoreline beyond Nakiwogo ferry stop and east/south of Botanical Gardens.
  const lakeMat = new T.MeshStandardMaterial({ color: 0x377f90, roughness: 0.24 });
  const lake = new T.Mesh(new T.PlaneGeometry(5400, 950), lakeMat);
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(450, -0.23, endZ - 475);
  root.add(lake);
  const gardenLake = new T.Mesh(new T.PlaneGeometry(1600, 2200), lakeMat);
  gardenLake.rotation.x = -Math.PI / 2;
  gardenLake.position.set(2750, -0.22, -850);
  root.add(gardenLake);

  const tarmac = new Batch(),
    dirt = new Batch(),
    gardenLaterite = new Batch(),
    shoulders = new Batch();
  const transverse: number[] = [], margins: number[] = [];
  const chalk = new T.Color(0xffffff);
  for (const s of streets) {
    const { x, z, endX, endZ, heading, width } = s;
    const length = Math.hypot(endX - x, endZ - z);
    const sin = Math.sin(heading),
      cos = Math.cos(heading);
    for (const shoulder of [false, true]) {
      const batch = shoulder ? shoulders : s.paved ? tarmac : s.garden ? gardenLaterite : dirt;
      const half = width / 2 + (shoulder ? 0.95 : 0);
      const y = shoulder ? -0.028 : s.paved ? 0 : -0.014;
      const point = (d: number, w: number): Point => [
        x + d * sin + w * cos,
        y,
        z + d * cos - w * sin,
      ];
      const ext = Math.min(half, length / 2);
      // Tessellate only where there is relief. Share the UV origin between
      // strips so adjoining streets and driveways meet without a texture seam.
      const hill = Math.min(x, endX) < 260 && Math.min(z, endZ) < 36 && Math.max(z, endZ) > reliefEnd - 16;
      const eastHill = Math.max(x, endX) > 260;
      const spacing = hill ? (s.main && !shoulder ? 1 : 1.5) : 14;
      const rows = hill || eastHill ? Math.ceil((length + 2 * ext) / spacing) : 1;
      const cols = hill ? 2 * Math.ceil(half / spacing) : eastHill ? 2 : 1;
      for (let i = 0; i < rows; i++) {
        const a = ((length + 2 * ext) * i) / rows - ext,
          b = ((length + 2 * ext) * (i + 1)) / rows - ext;
        for (let j = 0; j < cols; j++) {
          const l = (2 * j) / cols - 1,
            r = (2 * (j + 1)) / cols - 1;
          batch.quad(
            point(a, l * half),
            point(b, l * half),
            point(b, r * half),
            point(a, r * half),
            chalk,
          );
          if (batch === tarmac) transverse.push(l, l, r, r);
          if (shoulder) margins.push(l, l, r, r);
        }
      }
    }
  }
  for (const batch of [tarmac, dirt, gardenLaterite, shoulders]) {
    if (!batch.pos.length) continue;
    const paved = batch === tarmac;
    const isLaterite = batch === gardenLaterite;
    for (let i = 0; i < batch.pos.length; i += 3) {
      batch.pos[i + 1] += roadHeight(batch.pos[i], batch.pos[i + 2]);
      batch.uv[(i / 3) * 2] = batch.pos[i] / (paved ? 4.3 : isLaterite ? 5.2 : 6);
      batch.uv[(i / 3) * 2 + 1] = batch.pos[i + 2] / (paved ? 4.3 : isLaterite ? 5.2 : 6);
    }
    const gravel = texture(paved ? 5 : isLaterite ? 0 : 4);
    const mat = paved
      ? asphaltSurface(gravel, texture(6), texture(4))
      : isLaterite
        ? new T.MeshStandardMaterial({
            map: gravel,
            bumpMap: texture(4),
            bumpScale: 0.042,
            color: 0xd99b76,
            roughness: 0.92,
          })
        : new T.MeshStandardMaterial({
            map: gravel,
            bumpMap: gravel,
            bumpScale: 0.03,
            color: batch === dirt ? 0xbaafa1 : 0xa3b5b2,
            roughness: 0.94,
          });
    const mesh = batch.mesh(mat);
    if (batch === shoulders) {
      mesh.geometry.setAttribute('margin', new T.Float32BufferAttribute(margins, 1));
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.turf = { value: verge };
        shader.uniforms.south = { value: ground.position.z + 2200 };
        shader.vertexShader = 'attribute float margin; varying float vergeDistance;\n' +
          shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\nvergeDistance=margin;');
        shader.fragmentShader = shoulderSoil + 'varying float vergeDistance; uniform sampler2D turf; uniform float south;\n' +
          shader.fragmentShader.replace('#include <map_fragment>', `
            #include <map_fragment>
            vec2 worldXZ=vMapUv*6.;
            vec2 turfUv=vec2(worldXZ.x+2250.,south-worldXZ.y)*vec2(440./5400.,380./4400.);
            vec3 grass=texture2D(turf,turfUv).rgb*vec3(.565,.468,.258);
            float tufts=clamp((grass.g-.065)*1.5+(diffuseColor.r-.1)*.47,-.05,.085);
            float blend=smoothstep(.82,.995,abs(vergeDistance)+tufts);
            float erosion=texture2D(map,worldXZ*.086).r;
            float clay=clayPatch(erosion,diffuseColor.r,kilEdge(worldXZ));
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.4,.71,.44),clay);
            blend*=1.-clay*.84;
            diffuseColor.rgb=mix(diffuseColor.rgb,grass,max(blend,smoothstep(.965,1.,abs(vergeDistance))));
          `);
      };
    }
    if (paved) {
      mesh.name = 'rally-dirt';
      mesh.geometry.setAttribute('acrossRoad', new T.Float32BufferAttribute(transverse, 1));
    }
    root.add(mesh);
  }

  const plaster = new T.MeshStandardMaterial({
    roughness: 0.87,
    bumpMap: texture(8),
    bumpScale: 0.032,
    map: texture(8),
    vertexColors: true,
    side: T.DoubleSide,
  });
  // World-sized plaster grain, darker foundations and shaded undersides of eaves.
  plaster.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec2 wallEnds; varying vec2 wallDistances;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwallDistances=wallEnds;');
    shader.fragmentShader = 'varying vec2 wallDistances;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec3 stucco=texture2D(map,vMapUv).rgb;
      float base=1.-smoothstep(.0,.78,wallDistances.x+stucco.g*.31);
      float eave=1.-smoothstep(.0,.65,wallDistances.y);
      base=mix(1.-smoothstep(.0,.24,fract(vMapUv.y)+stucco.g*.09),base,districtWeight);
      eave=mix(smoothstep(.86,1.,fract(vMapUv.y)),eave,districtWeight);
      diffuseColor.rgb*=clamp(stucco*vec3(2.22,2.49,2.7),.34,1.28);
      vec3 weather=texture2D(map,vMapUv*vec2(2.86,.38)).rgb;
      float wear=smoothstep(.09,.46,weather.g*stucco.r);
      diffuseColor.rgb*=mix(vec3(.61,.56,.52),vec3(1.11),wear);
      diffuseColor.rgb*=1.-.34*base-.38*eave;`,
    );
  };
  const bays: { x: number; y: number; z: number; yaw: number; door: boolean }[] = [];
  const marketFront: (Site & { width: number; roof: number })[] = [];
  const metal = new T.MeshStandardMaterial({
    map: texture(7),
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.73,
  });
  const tiles = new Map<string, { walls: Batch; roofs: Batch; ends: number[] }>();
  const cell = (x: number, z: number) => Math.floor(x / 128) + ',' + Math.floor(z / 128);
  const paint = ['#edcd94', '#da946e', '#b9c9b5', '#95c1c2', '#f6e8cb', '#bead93', '#ead8ba'];
  const roofs = ['#a84b32', '#656e71', '#865245', '#697f88', '#bfc1b7'];
  const pick = (list: string[]) => new T.Color(list[Math.floor(random() * list.length)]);
  for (const [levels, ...coords] of buildings) {
    const key = cell(coords[0], coords[1]);
    if (!tiles.has(key)) tiles.set(key, { walls: new Batch(), roofs: new Batch(), ends: [] });
    const { walls, roofs: top, ends } = tiles.get(key)!;
    const market = insideLot(62, -257, [levels, ...coords]);
    const height = market ? 8.6 : Math.max(levels, 1) * 3.2 + 0.3 * random();
    const tint = pick(paint),
      roof = pick(roofs);
    const outline: T.Vector2[] = [];
    for (let i = 0; i < coords.length; i += 2)
      outline.push(new T.Vector2(coords[i], coords[i + 1]));
    const floorLevel = Math.max(...outline.map((p) => terrainHeight(p.x, p.y)));
    const minGround = Math.min(...outline.map((p) => terrainHeight(p.x, p.y)));
    const baseWallY = Math.min(-0.1, minGround - 0.65);
    const residential = !market && outline.some(p => districtLight(p.x, p.y) > .05);
    let entry: (typeof bays)[number] | undefined, entryDistance = Infinity;
    const h = height + floorLevel;
    const winding = T.ShapeUtils.isClockWise(outline) ? -1 : 1;
    for (let i = 0; i < coords.length; i += 2) {
      const x = coords[i],
        z = coords[i + 1],
        u = coords[(i + 2) % coords.length],
        v = coords[(i + 3) % coords.length];
      const length = Math.hypot(u - x, v - z);
      const yaw = Math.atan2((v - z) * winding, (x - u) * winding);
      // Only the outward-facing approach, following the bends of the
      // market footprint rather than spanning several walls with one box.
      if (market && length > 10 && Math.cos(yaw) > .65 && (z + v) / 2 > -262)
        marketFront.push({ x: (x + u) / 2, z: (z + v) / 2, yaw, width: length, roof: h });
      const count = Math.floor(length / 3.35);
      if (count && !market) {
        const near = locate((x + u) / 2, (z + v) / 2);
        const floors = Math.max(levels, 1);
        for (let j = 0; j < count; j++) {
          const t = (j + 0.5) / count;
          for (let floor = 0; floor < floors; floor++) {
            const door = floor === 0 && j === Math.floor(count / 2) && Math.abs(near.lane) < 21;
            bays.push({
              x: x + t * (u - x),
              z: z + t * (v - z),
              y:
                ((floor + 0.51) * height) / floors +
                floorLevel -
                terrainHeight(x + t * (u - x), z + t * (v - z)),
              yaw,
              door: door && !residential,
            });
            if (residential && door) {
              const candidate = bays[bays.length - 1];
              const street = locate(candidate.x, candidate.z);
              const distance = Math.abs(street.lane);
              const facing = (street.x - candidate.x) * Math.sin(yaw) +
                (street.z - candidate.z) * Math.cos(yaw);
              if (facing > .5 * distance && distance < entryDistance) {
                entryDistance = distance;
                entry = candidate;
              }
            }
          }
        }
      }
      const left = h - terrainHeight(x, z), right = h - terrainHeight(u, v);
      ends.push(baseWallY - terrainHeight(x, z), h + 0.1, baseWallY - terrainHeight(u, v), h + 0.1, right, 0, left, 0);
      walls.quad(
        [x, baseWallY, z],
        [u, baseWallY, v],
        [u, h, v],
        [x, h, z],
        tint,
        Math.max(1, Math.round(Math.hypot(u - x, v - z) / 4)),
        Math.max(levels, 1),
      );
      top.quad([x, h - 0.14, z], [u, h - 0.14, v], [u, h + 0.18, v], [x, h + 0.18, z], roof);
    }
    if (entry) entry.door = true;
    // Small rectangular footprints get pitched roofs and eaves. Keep the
    // mapped outline for complex polygons and large public buildings.
    const raised = outline.length === 4 && levels === 1 && !market;
    if (raised) {
      const [a, b, c, d] = outline;
      const center = a.clone().add(b).add(c).add(d).multiplyScalar(0.25);
      const rise = Math.min(2.2, a.distanceTo(b) * 0.28, b.distanceTo(c) * 0.28);
      const corners = outline.map((p) => p.clone().lerp(center, -0.068));
      for (let i = 0; i < 4; i++) {
        const p = corners[i],
          q = corners[(i + 1) % 4],
          n = top.pos.length / 3;
        top.vertex([p.x, h + 0.18, p.y], 0, 0, roof);
        top.vertex([q.x, h + 0.18, q.y], p.distanceTo(q) / 3, 0, roof);
        top.vertex(
          [center.x, h + 0.18 + rise, center.y],
          p.distanceTo(q) / 6,
          center.distanceTo(p) / 4,
          roof,
        );
        top.tri.push(n, n + 1, n + 2);
      }
      continue;
    }
    const offset = top.pos.length / 3;
    for (const p of outline) top.vertex([p.x, h + 0.18, p.y], p.x / 4, p.y / 4, roof);
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(outline, []))
      top.tri.push(offset + a, offset + c, offset + b);
  }
  for (const tile of tiles.values()) {
    const facade = tile.walls.mesh(plaster);
    facade.geometry.setAttribute('wallEnds', new T.Float32BufferAttribute(tile.ends, 2));
    for (const mesh of [facade, tile.roofs.mesh(metal)]) {
      mesh.castShadow = true;
      mesh.geometry.computeBoundingBox();
      mesh.userData.cityBounds = mesh.geometry.boundingBox;
      root.add(mesh);
    }
  }

  const box = new T.BoxGeometry();
  const leaves = cards(),
    crown = foliage(texture(3));
  breeze(crown, wind, 'canopy');
  const trunk = treeStem();
  const bark = texture(2);
  bark.repeat.set(1.25, 2.6);
  const wood = barkMaterial(bark);
  const palms = palmMaterial(),
    spray = palmSpray(),
    broad = bananaLeaf();
  const herbs = new T.MeshLambertMaterial({ name: 'banana', side: T.DoubleSide });
  breeze(herbs, wind, 'frond');
  breeze(palms, wind, 'frond');
  const turf = new T.MeshLambertMaterial({
    name: 'verge-tuft',
    vertexColors: true,
    side: T.DoubleSide,
  });
  breeze(turf, wind, 'grass');
  const solid = new T.MeshStandardMaterial({ roughness: 0.74 });
  const concrete = masonry(texture(8));
  const brick = masonry(texture(8), true);
  const iron = new T.MeshStandardMaterial({ map: texture(7), roughness: 0.63, metalness: 0.21 });
  root.userData.roofMaterials = [iron, metal];
  for (const roof of root.userData.roofMaterials as T.MeshStandardMaterial[]) {
    roof.bumpMap = roof.map;
    roof.bumpScale = 0.049;
    roof.metalness = 0.26;
    roof.name = 'galvanised-sheet';
  }
  const glazing = new T.MeshStandardMaterial({
    roughness: 0.16,
    metalness: 0.48,
    envMapIntensity: 1.5,
  });
  glazing.defines = { ...glazing.defines, USE_UV: 1 };
  const damp = { value: 0 };
  root.userData.districtWet = damp;
  const grain = plaster.map!;
  districtFinish(ground.material, 'ground', grain, damp);
  districtFinish(eastGround.material, 'ground', grain, damp);
  for (const wall of [plaster, concrete, brick]) districtFinish(wall, 'render', grain, damp);
  for (const sheet of [iron, metal]) districtFinish(sheet, 'roof', grain, damp);
  districtFinish(glazing, 'glass', grain, damp);
  districtFinish(solid, 'trim', grain, damp);
  const plane = new T.PlaneGeometry().rotateX(-Math.PI / 2);
  const radial = falloff();
  const occlusion = new T.MeshBasicMaterial({
    map: radial,
    transparent: true,
    opacity: 0.69,
    depthWrite: false,
  });
  const spill = new T.MeshBasicMaterial({
    map: radial,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  root.userData.spill = spill;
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
    // Smaller window batches keep one nearby pane from forcing detailed
    // frames on a whole city block. Keep the shared material and tint.
    const block = geometry === windowFrame || geometry === vent ? cell(x * 2, z * 2) : cell(x, z);
    const key = block + ':' + material.id + ':' + geometry.id;
    if (!batches.has(key)) batches.set(key, { geometry, material, poses: [], colors: [] });
    const b = batches.get(key)!;
    const groundH = terrainHeight(x, z);
    const pose = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(tilt, yaw, roll, 'YXZ'))
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y + groundH, z);
    // Conform ground decals, road stripes, drain sections and slabs to the grade.
    if (y < 0.2 && groundH > 0 && (geometry === plane || h < 0.25)) {
      const m = pose.elements;
      if (x <= 260) {
        const rise = slope(z);
        for (const i of [0, 4, 8]) m[i + 1] += rise * m[i + 2];
      } else {
        const gx = (terrainHeight(x + 1.5, z) - terrainHeight(x - 1.5, z)) / 3;
        const gz = (terrainHeight(x, z + 1.5) - terrainHeight(x, z - 1.5)) / 3;
        for (const i of [0, 4, 8]) m[i + 1] += gx * m[i] + gz * m[i + 2];
      }
    }
    b.poses.push(pose);
    b.colors.push(new T.Color(color));
  }
  function facadePiece(name: string) {
    const mesh = kit.getObjectByName(name);
    if (!(mesh instanceof T.Mesh)) throw new Error('Missing facade ' + name);
    const geometry = mesh.geometry.clone();
    geometry.name = name;
    return geometry;
  }
  const windowFrame = facadePiece('Casement');
  const porch = facadePiece('Porch'), vent = facadePiece('VentWindow');
  function distantWindow(source: T.BufferGeometry) {
    source.computeBoundingBox();
    const size = source.boundingBox!.getSize(new T.Vector3());
    const center = source.boundingBox!.getCenter(new T.Vector3());
    const pane = new T.BoxGeometry(size.x, size.y, size.z).translate(center.x, center.y, center.z);
    const color = new T.Color(0x536064);
    pane.setAttribute('color', new T.Float32BufferAttribute(
      Array.from({ length: pane.attributes.position.count }, () => color.toArray()).flat(), 3,
    ));
    return pane;
  }
  const panes = new Map([windowFrame, vent].map(g => [g, distantWindow(g)]));
  root.userData.windowLevels = panes;
  const enamel = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.49,
    metalness: 0.19,
  });
  districtFinish(enamel, 'trim', grain, damp);
  // Overlapping soft contact strips under mapped walls, including the
  // far side of the moving shadow map. Reuse the existing instanced atlas.
  for (const [, ...coords] of buildings) {
    for (let i = 0; i < coords.length; i += 2) {
      const x = coords[i], z = coords[i + 1];
      const dx = coords[(i + 2) % coords.length] - x;
      const dz = coords[(i + 3) % coords.length] - z;
      const length = Math.hypot(dx, dz);
      if (length < 0.3 || !districtLight(x + dx / 2, z + dz / 2)) continue;
      const sections = Math.ceil(length / 3);
      for (let j = 0; j < sections; j++) {
        const t = (j + 0.5) / sections;
        add(x + dx * t, -0.031, z + dz * t, 1.85, 1, length / sections * 1.65,
          Math.atan2(dx, dz), 0x271d16, occlusion, plane);
      }
    }
  }
  for (const b of bays) {
    const central = districtLight(b.x, b.z) > .05;
    if (b.door) {
      if (central) {
        const step = local(b, 0, 1.18);
        const near = locate(step.x, step.z);
        if (Math.abs(near.lane) > near.road.width / 2 + .65) {
          add(b.x, 0, b.z, 1, 1, 1, b.yaw, 0xffffff, enamel, porch);
          continue;
        }
      }
      const at = (d: number) => local(b, 0, d);
      const recess = at(0.045),
        lintel = at(0.18);
      add(recess.x, 1.15, recess.z, 1.72, 2.34, 0.14, b.yaw, 0x342f2b);
      add(lintel.x, 2.43, lintel.z, 2.12, 0.13, 0.58, b.yaw, 0xbfb39d, concrete);
      for (const side of [-1, 1]) {
        const panel = local(b, side * 0.39, 0.121);
        add(panel.x, 1.1, panel.z, 0.73, 2.18, 0.065, b.yaw, 0x585f58);
        const pane = local(b, side * 0.39, 0.16);
        add(pane.x, 1.62, pane.z, 0.6, 0.87, 0.03, b.yaw, 0x263e48, glazing);
      }
    } else {
      const trim = Math.abs(Math.floor(b.x * 0.23 + b.z * 0.19)) % 5;
      add(
        b.x,
        b.y,
        b.z,
        1,
        1,
        1,
        b.yaw,
        [0xffffff, 0xe8d6b8, 0xadbab4, 0xcabbb3, 0xf1eece][trim],
        enamel,
        central && (trim === 1 || trim === 3) ? vent : windowFrame,
      );
      if (trim === 0 || trim === 2) {
        for (const side of [-1, 1]) {
          const shutter = local(b, side * 1.09, 0.079);
          add(shutter.x, b.y, shutter.z, 0.49, 1.39, 0.11, b.yaw, trim === 0 ? 0x415849 : 0x704737);
          for (const offset of [-0.47, 0.47]) {
            const strap = local(b, side * 1.09, 0.15);
            add(strap.x, b.y + offset, strap.z, 0.45, 0.063, 0.028, b.yaw, 0x393630);
          }
        }
      }
    }
  }
  for (const f of city.district.fixtures) {
    if (f.kind === 'drain' || f.kind === 'pole') continue;
    const [w, d] = f.kind === 'wall' ? [15, 1.9] : [11, 8.3];
    add(f.x, -0.016, f.z, w, 1, d, f.yaw, 0x190e07, occlusion, plane);
    if (f.kind === 'shop' || f.kind === 'stall') {
      const p = local(f, 0, 2.4);
      add(p.x, -0.008, p.z, 9, 1, 5.6, f.yaw, 0xff9a45, spill, plane);
    }
  }
  // A broken line of aggregate and tufts outside the carriageway, in the
  // existing instanced cells. Never scatter across an intersecting street.
  const stone = new T.DodecahedronGeometry(0.5, 0);
  const blades = tuft(21);
  let state = 917;
  const rand = () => (state = (state * 16807) % 2147483647) / 2147483647;
  for (const s of streets) {
    if (!s.main) continue;
    const span = Math.hypot(s.endX - s.x, s.endZ - s.z);
    for (let d = 0; d < span; d += 0.48 + rand() * 1.14) {
      const side = rand() < 0.5 ? -1 : 1;
      const grass = rand() > 0.5;
      const p = local(
        { x: s.x, z: s.z, yaw: s.heading },
        side * (s.width / 2 + (grass ? 1.95 + rand() * 0.85 : 0.28 + rand() * 0.72)),
        d,
      );
      const here = locate(p.x, p.z);
      if (Math.abs(here.lane) < here.road.width / 2 + 0.18 || city.district.blocked(p.x, p.z))
        continue;
      if (grass) {
        const size = 0.14 + rand() * 0.21;
        add(
          p.x,
          size * 0.42 - 0.052,
          p.z,
          0.33 + size,
          size * 0.5,
          0.33 + size,
          rand() * 6,
          rand() < 0.54 ? 0x80913f : 0xb5a357,
          turf,
          blades,
        );
      } else {
        const size = 0.04 + rand() * 0.13;
        add(
          p.x,
          -0.028,
          p.z,
          size,
          size * 0.58,
          size * 1.5,
          rand() * 6,
          rand() < 0.5 ? 0x9b7861 : 0x685447,
          solid,
          stone,
        );
      }
    }
  }
  function inArcade(x: number, z: number) {
    return marketFront.some(edge => {
      const dx = x - edge.x, dz = z - edge.z;
      const c = Math.cos(edge.yaw), s = Math.sin(edge.yaw);
      const depth = dx * s + dz * c;
      return depth > -1 && depth < 6.5 && Math.abs(dx * c - dz * s) < edge.width / 2 + 2;
    });
  }
  // Independent seed: varying roadside density must never move existing trees,
  // centre stripes or lighting. Local axes follow each mapped road segment.
  let vergeSeed = 31271;
  const sample = () => (vergeSeed = (vergeSeed * 16807) % 2147483647) / 2147483647;
  const grassClump = facadePiece('SeedGrass'), rosette = facadePiece('VergeRosette');
  const scatter = facadePiece('LateriteScatter'), feather = facadePiece('FeatherPalm');
  const undergrowth = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const palmLeaf = undergrowth.clone();
  const aggregate = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .93 });
  breeze(undergrowth, wind, 'verge');
  breeze(palmLeaf, wind, 'feather');
  const backTrees = leaves.clone();
  backTrees.name = 'KitooroCanopy';
  const scrub = leaves.clone();
  scrub.name = 'CompoundShrub';
  const paths = new T.MeshLambertMaterial({
    map: texture(0), transparent: true, opacity: .86, depthWrite: false, name: 'worn-approach',
  });
  paths.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 rim=abs(vMapUv-.5)*2.;
      float taper=max(rim.x, rim.y*.93)+.16*(diffuseColor.r-.24);
      diffuseColor.a*=1.-smoothstep(.48,1.,taper);
    `);
  };
  for (const f of city.district.fixtures) {
    if (f.z < reliefEnd || f.z > 0 || !['wall','shop','stall'].includes(f.kind)) continue;
    const gate = f.kind === 'wall';
    const entry = local(f, gate ? 3.55 : 0, gate ? 1.55 : 3.92);
    add(entry.x, -.041, entry.z, gate ? 4.6 : 5.8, 1, gate ? 3.5 : 2.56,
      f.yaw, 0xc29c7b, paths, plane);
    if (!gate) continue;
    for (let j = 0; j < 5; j++) {
      const pos = local(f, -4.7 + j * .84, .82 + .16 * Math.sin(j + f.variant));
      if (!free(pos.x, pos.z, 2.3)) continue;
      const height = .46 + .22 * Math.sin(j * 1.34 + f.variant);
      add(pos.x, height * .69, pos.z, .69, height, .64, f.yaw + j,
        j % 2 ? 0x839949 : 0x688038, crown, scrub);
      add(pos.x, -.03, pos.z, 1.58, 1, 1.33, f.yaw, 0x271e11, occlusion, plane);
    }
  }
  const openings = city.district.fixtures.filter(f =>
    (f.kind === 'shop' || f.kind === 'wall' || f.kind === 'stall') && f.z >= reliefEnd - 10
  ).map(f => ({ ...local(f, f.kind === 'wall' ? 3.55 : 0, f.kind === 'wall' ? 1.3 : 3.7),
    radius: f.kind === 'wall' ? 2.6 : 2 }));
  function free(x: number, z: number, gap: number) {
    if (city.district.blocked(x, z) || inArcade(x, z)) return false;
    const hit = locate(x, z);
    return Math.abs(hit.lane) > hit.road.width / 2 + gap;
  }
  for (const s of streets) {
    if (!s.main || s.z < reliefEnd) continue;
    const length = Math.hypot(s.endX - s.x, s.endZ - s.z);
    const at = (side: number, d: number, offset: number) =>
      local({ x: s.x, z: s.z, yaw: s.heading }, side * (s.width / 2 + offset), d);
    for (const side of [-1, 1]) {
      for (let d = 1; d < length; d += 1.9 + sample() * 4.1) {
        const p = at(side, d, .49 + sample() * .27);
        if (p.z < reliefEnd || p.z > 0) continue;
        if (free(p.x, p.z, .43)) {
          const scale = .68 + sample() * .51;
          add(p.x, -.024, p.z, scale, scale, scale, s.heading + Math.PI / 2,
            sample() > .5 ? 0xf1dfbf : 0xbab6ac, aggregate, scatter);
        }
        const offset = 2.25 + sample() * 1.45;
        const count = 2 + Math.floor(sample() * 5);
        for (let i = 0; i < count; i++) {
          const { x, z } = at(side, d + i * .32, offset + sample() * .45);
          if (z < reliefEnd || !free(x, z, 2.15) ||
              openings.some(o => (x-o.x)**2 + (z-o.z)**2 < o.radius**2)) continue;
          const leafy = i === 0 && sample() < .52;
          const size = leafy ? .62 + sample() * .56 : .39 + sample() * .63;
          add(x, -.062, z, size, size, size, sample() * 6.28,
            sample() < .55 ? 0xe5edcf : 0xfcdbab, undergrowth, leafy ? rosette : grassClump);
          if (leafy) add(x, -.033, z, size, 1, size, 0, 0x231c12, occlusion, plane);
        }
      }
      // Grow a second and third plane of trees behind the shop roofs. Real
      // world positions give parallax and let the scene fog handle the distance.
      for (let d = 2; d < length; d += 4 + sample() * 5) {
        const { x, z } = at(side, d, 15 + sample() ** 2 * 77);
        if (z < reliefEnd || z > 0 || !free(x, z, 4)) continue;
        const palm = sample() < .27;
        const h = (palm ? 7 : 5) + sample() * 8;
        const spin = sample() * Math.PI * 2;
        const width = palm ? .27 : .48;
        add(x, h / 2 - .11, z, width, h + .18, width, spin, 0xb69b75, wood, trunk);
        if (palm) {
          const size = .97 + sample() * .59;
          add(x, h - .06, z, size, size, size, spin, 0xe2ebc2, palmLeaf, feather);
        } else {
          const radius = 2.4 + sample() * 2.8;
          for (let i = 0; i < 4; i++) {
            const angle = spin + i * 2.4;
            const w = radius * (.68 + sample() * .39);
            const spread = i ? .61 * radius : 0;
            add(x + Math.cos(angle) * spread, h + (i ? 0 : .44 * w),
              z + Math.sin(angle) * spread, w, w * (.51 + sample() * .42), w, angle,
              [0x9ea660, 0x707e4d, 0x6b8445, 0x87995a][i], crown, backTrees);
          }
        }
      }
    }
  }
  for (const s of streets) {
    const len = Math.hypot(s.endX - s.x, s.endZ - s.z);
    const sin = Math.sin(s.heading),
      cos = Math.cos(s.heading);
    for (let d = 5; d < len - 3; d += (s.garden ? 15 + random() * 7 : 8 + random() * 5)) {
      const x = s.x + sin * d,
        z = s.z + cos * d;
      if ((s.main || (s.paved && s.width >= 6.8)) && len - d > 6)
        add(x, 0.009 + roadHeight(x, z) - terrainHeight(x, z), z, 0.105, 0.008, 2.6, s.heading, 0xffe7ae);
      for (const side of [-1, 1]) {
        const lamp = side === 1 && s.main && d === 5;
        const offset = side * (s.width / 2 + (lamp ? 1.7 : s.garden ? 2.6 + random() * 8.5 : 3 + random() * 6));
        const a = x + cos * offset,
          b = z - sin * offset;
        const hit = locate(a, b);
        if (Math.abs(hit.lane) < hit.road.width / 2 + 1.3 || city.district.blocked(a, b) || inArcade(a, b)) continue;
        if (s.main && s.z > -1510 && !lamp && s.z > -245 && d % 3 > 1) continue;
        if (lamp) {
          add(a - cos * 4, 0.016, b + sin * 4, 10, 1, 14, s.heading, 0xffbb74, spill, plane);
          add(a, 3.4, b, 0.14, 7, 0.14, s.heading, 0x574638);
          add(a - cos, 6.8, b + sin, 2.2, 0.09, 0.09, s.heading, 0x383934);
          add(a - 2 * cos, 6.72, b + 2 * sin, 0.76, 0.15, 0.32, s.heading, 0xffffff, lamps);
        } else {
          const size = (s.garden ? 3.2 : 2) + random() * (s.garden ? 3.6 : 2.6);
          add(a, -0.018, b, size * 1.9, 1, size * 1.9, s.heading, 0x201810, occlusion, plane);
          const spin = random() * 6;
          const species = rand();
          const nearStreet = s.garden || (s.main && s.z > -1510);
          if (nearStreet && species < 0.26) {
            const height = 4.6 + size * 0.98;
            add(a, height * 0.5 - 0.1, b, 0.21, height + 0.2, 0.21, spin, 0xddc097, wood, trunk);
            for (let j = 0; j < 14; j++) {
              const length = 2.7 + rand() * 1.65;
              add(
                a,
                height - 0.06,
                b,
                length,
                length,
                1.5 + rand() * 0.6,
                spin + 2.4 * j,
                j % 3 ? 0x62823e : 0x8e9a4c,
                palms,
                spray,
                0,
                j * 0.081 - 0.4,
              );
            }
          } else if (nearStreet && species < 0.42) {
            const height = 1.4 + rand() * 1.2;
            add(a, height * 0.5 - 0.1, b, 0.18, height + 0.28, 0.18, spin, 0x8a8a44, wood, trunk);
            for (let j = 0; j < 10; j++) {
              const length = 1.38 + rand() * 0.98;
              add(
                a,
                height + j * 0.016,
                b,
                length,
                length,
                0.32 + rand() * 0.18,
                spin + j * 2.4,
                [0x668931, 0x90aa4e, 0x426332][j % 3],
                herbs,
                broad,
                0,
                j * 0.15 - 0.33,
              );
            }
          } else {
            const height = size * 1.38;
            add(a, height * 0.5 - 0.1, b, 0.27, height + 0.2, 0.27, spin, 0xd0b08e, wood, trunk);
            if (!nearStreet) {
              add(a, size * 1.75, b, size, size * 0.88, size, spin, 0x83934f, crown, leaves);
              continue;
            }
            // A broad spreading fig or a taller, more upright crown.
            const radius = size * (species > 0.74 ? 1.09 : 0.67);
            for (let j = 0; j < 5; j++) {
              const theta = spin + j * 2.4;
              const length = j ? radius * (0.5 + rand() * 0.31) : 0;
              const lift = j ? size * (0.15 + rand() * 0.33) : size * 0.67;
              const x = a + Math.cos(theta) * length,
                z = b - Math.sin(theta) * length;
              const dy = lift + height * 0.38;
              if (j)
                add(
                  (a + x) / 2,
                  height * 0.62 + dy * 0.5,
                  (b + z) / 2,
                  0.107,
                  Math.hypot(length, dy),
                  0.107,
                  theta,
                  0xb79974,
                  wood,
                  trunk,
                  0,
                  -Math.atan2(length, dy),
                );
              const r = radius * (0.61 + rand() * 0.25);
              add(
                x,
                height + lift,
                z,
                r,
                size * (0.43 + rand() * 0.23),
                r * 0.85,
                theta,
                [0x819843, 0x62753b, 0x576d4c, 0xa89f47, 0x577138][j],
                crown,
                leaves,
                0,
                rand() * 0.55 - 0.27,
              );
            }
          }
        }
      }
    }
  }
  // Set mature canopy behind the buildings. Branches arch over the road
  // without putting a trunk or a tree card across a driver's sightline.
  for (const street of streets) {
    if (!street.main) continue;
    const len = Math.hypot(street.endX - street.x, street.endZ - street.z);
    for (let u = 4; u < len; u += 10 + random() * 11) {
      const side = random() > 0.5 ? 1 : -1;
      const s = { x: street.x, z: street.z, yaw: street.heading };
      const base = local(s, side * (12 + 9 * random()), u);
      const near = locate(base.x, base.z);
      if (city.district.blocked(base.x, base.z) || Math.abs(near.lane) < near.road.width / 2 + 1.7)
        continue;
      const scale = 4 + random() * 4;
      const height = scale * 1.42;
      add(base.x, height * 0.49, base.z, 0.44, height, 0.44, street.heading, 0xb49f78, wood, trunk);
      for (let i = 0; i < 4; i++) {
        const theta = i * 2.4 + u;
        const p = local({ ...base, yaw: theta }, scale * 0.48, 0);
        const r = scale * (0.63 + random() * 0.29);
        add(
          p.x,
          height + r * 0.45,
          p.z,
          r * 1.3,
          r * 0.79,
          r * 1.12,
          theta,
          i % 2 ? 0x849b45 : 0x567c31,
          crown,
          leaves,
        );
      }
    }
  }
  // Paving between the three wings of the taxi park (interlocking Ugandan concrete pavers).
  for (let j = 0; j < 19; j++) {
    const p = local({ x: -33, z: -171, yaw: 0.45 }, 0, (j - 9) * 2);
    for (let i = -6; i <= 6; i++) {
      const tile = local({ ...p, yaw: 0.45 }, i * 3.75, 0);
      add(tile.x, -0.047, tile.z, 3.75, 0.05, 2, 0.45, (i + j) % 2 === 0 ? 0x8d8780 : 0x7b756e);
    }
  }
  // Golden sandy Lake Victoria shoreline beach bordering Entebbe Botanical Gardens (eQvJ8obqz-0)
  for (let bz = -1020; bz <= -660; bz += 45) {
    add(1975, -0.015, bz, 34, 0.05, 48, 0.18, 0xd9c297);
  }
  // Authentic Ugandan painted kerbstones (black-and-yellow in Kitooro; yellow-and-white in Entebbe Town)
  // and yellow-and-white striped kerbside bollards outside the carriageway!
  const bollardGeo = new T.CylinderGeometry(0.085, 0.095, 0.92, 7);
  for (const s of streets) {
    if (!s.paved || s.width < 6.4) continue;
    const isKitooro = s.main && s.z > -320 && s.z < 10;
    const isTownMain = s.name === 'Berkeley Road' || s.name === 'Kampala Road' || s.name === 'Circular Road';
    if (!isKitooro && !isTownMain) continue;
    const len = Math.hypot(s.endX - s.x, s.endZ - s.z);
    if (len < 14) continue;
    const kerbStep = 3.2;
    for (let d = 3; d < len - 3; d += kerbStep) {
      const idx = Math.floor(d / kerbStep);
      const colA = isKitooro ? 0x1c1f24 : 0xf2ede0;
      const kerbCol = idx % 2 === 0 ? 0xf2be24 : colA;
      for (const side of [-1, 1]) {
        const p = local({ x: s.x, z: s.z, yaw: s.heading }, side * (s.width / 2 + 0.42), d);
        const near = locate(p.x, p.z);
        if (Math.abs(near.lane) < near.road.width / 2 + 0.25) continue;
        const yKerb = 0.055 + roadHeight(p.x, p.z) - terrainHeight(p.x, p.z);
        add(p.x, yKerb, p.z, 0.26, 0.14, kerbStep - 0.12, s.heading, kerbCol);
        // Yellow-and-white striped kerbside safety bollards along busy Kitooro & Berkeley verges
        if (idx % 4 === 0) {
          const bp = local({ x: s.x, z: s.z, yaw: s.heading }, side * (s.width / 2 + 0.85), d);
          const nearB = locate(bp.x, bp.z);
          if (Math.abs(nearB.lane) > nearB.road.width / 2 + 0.65 && !city.district.blocked(bp.x, bp.z)) {
            const yB = 0.46 + roadHeight(bp.x, bp.z) - terrainHeight(bp.x, bp.z);
            add(bp.x, yB, bp.z, 1, 1, 1, s.heading, 0xf2be24, solid, bollardGeo);
            add(bp.x, yB + 0.18, bp.z, 0.2, 0.22, 0.2, s.heading, 0xf8fafc);
          }
        }
      }
    }
  }
  // Landscaped circular islands inside real surveyed OSM roundabouts + Ugandan zebra crossings / speed humps
  const islandDisk = new T.CylinderGeometry(1, 1.06, 0.34, 24);
  for (const rb of roundabouts) {
    add(rb.x, 0.12, rb.z, rb.radius, 1, rb.radius, 0, 0x9e9585, concrete, islandDisk);
    add(rb.x, 0.24, rb.z, rb.radius * 0.88, 0.35, rb.radius * 0.88, 0, 0x456b2e, solid, islandDisk);
    add(rb.x, 3.2, rb.z, 0.28, 6.4, 0.28, 0, 0xd0b08e, wood, trunk);
    for (let j = 0; j < 12; j++) {
      add(rb.x, 6.3, rb.z, 3.2, 3.2, 1.7, j * 2.4, j % 2 ? 0x5d823b : 0x869646, palms, spray, 0, j * 0.07 - 0.35);
    }
  }
  // Yellow-and-black Ugandan speed humps along Berkeley Road & Entebbe Town approaches
  for (const s of streets) {
    if (!s.paved || s.width < 6.8) continue;
    const len = Math.hypot(s.endX - s.x, s.endZ - s.z);
    if (len < 36 || (s.name !== 'Berkeley Road' && s.name !== 'Kampala Road' && s.name !== 'Circular Road')) continue;
    const mx = (s.x + s.endX) / 2, mz = (s.z + s.endZ) / 2;
    const yHump = 0.02 + roadHeight(mx, mz) - terrainHeight(mx, mz);
    for (let k = -3; k <= 3; k++) {
      const p = local({ x: mx, z: mz, yaw: s.heading }, k * (s.width / 7.2), 0);
      add(p.x, yHump, p.z, s.width / 7.5, 0.045, 0.72, s.heading, k % 2 === 0 ? 0xf2be24 : 0x1d2024);
    }
  }

  const { map, words, height: atlasHeight, rowH } = lettering();
  const labels = new Map<string, Batch>();
  const shopFinishes = new Set<T.MeshStandardMaterial>();
  streetArt(
    city.district.fixtures,
    marketFront,
    (x, y, z, w, h, d, yaw, color, material, geometry, tilt, roll) => {
      if (material instanceof T.MeshStandardMaterial && !shopFinishes.has(material)) {
        districtFinish(material, 'trim', grain, damp);
        shopFinishes.add(material);
      }
      const finish =
        material ??
        (color === 0xa86247
          ? brick
          : color === 0x263e48
            ? glazing
            : (w > 2 && h > 0.4) || color === 0x8a7964
              ? concrete
              : w > 3 && h < 0.28 && d > 1
                ? iron
                : solid);
      add(x, y, z, w, h, d, yaw, color, finish, geometry, tilt, roll);
    },
    kit,
    (s, y, w, h, text) => {
      y += terrainHeight(s.x, s.z);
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
      if (row >= 0) {
        for (let n = i + 1; n < batch.uv.length; n += 2)
          batch.uv[n] = 1 - (row * rowH + (rowH - 2) - batch.uv[n] * (rowH - 4)) / atlasHeight;
      }
    },
  );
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
    mesh.receiveShadow = b.geometry !== plane || b.material === paths;
    mesh.castShadow = mesh.receiveShadow && b.material !== turf && b.geometry !== stone &&
      b.material !== aggregate && b.material !== undergrowth && b.material !== paths;
    if (b.material === spill) mesh.name = 'lamp-pool';
    else if (b.geometry.name) mesh.name = b.geometry.name;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
    mesh.userData.cityBounds = mesh.boundingBox;
    if (panes.has(b.geometry)) mesh.userData.frame = b.geometry;
    mesh.userData.range =
      b.material === turf || b.geometry === stone || b.material === aggregate || b.material === undergrowth
        ? 58
        : b.material === crown || b.material === palms || b.material === wood || b.material === palmLeaf
          ? 345
          : 165;
    root.add(mesh);
  }
  return root;
}
