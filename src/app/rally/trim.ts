import * as T from 'three';

// Moulded vinyl and perforated leather use a small, repeating relief tile.
export function trim(part: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>, rim = false) {
  const n = 128,
    bytes = new Uint8Array(n * n * 4);
  let seed = 172;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      seed = (seed * 16807) % 2147483647;
      const pit = rim && (((x + 8 * Math.floor(y / 16)) % 16) - 8) ** 2 + ((y % 16) - 8) ** 2 < 7;
      const shade = pit ? 54 : Math.floor(209 + (46 * seed) / 2147483647);
      bytes.set([shade, shade, shade, 255], (y * n + x) * 4);
    }
  const map = new T.DataTexture(bytes, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.repeat.set(rim ? 20 : 18, rim ? 2 : 4);
  map.needsUpdate = true;
  const mat = part.material;
  mat.map = mat.bumpMap = map;
  mat.bumpScale = rim ? 0.00045 : 0.00085;
  mat.roughness = rim ? 0.56 : 0.78;
  mat.emissive.copy(mat.color);
  mat.emissiveIntensity = 0.32;
}

export function stitching(wheel: T.Group, radius: number, color: string) {
  const stitches = new T.InstancedMesh(
    new T.BoxGeometry(0.004, 0.00135, 0.0011),
    new T.MeshStandardMaterial({ color, roughness: 0.84, emissive: color, emissiveIntensity: 0.13 }),
    160,
  );
  const m = new T.Matrix4();
  for (let i = 0; i < stitches.count; i++) {
    const a = (i * 2 * Math.PI) / stitches.count;
    m.makeRotationZ(a + Math.PI / 2 + 0.35);
    m.setPosition(
      0.166 * Math.cos(a),
      0.166 * Math.sin(a),
      Math.sqrt(radius ** 2 - 0.006 ** 2) + 0.00028,
    );
    stitches.setMatrixAt(i, m);
  }
  wheel.add(stitches);
}

// One textured plate per switch bank keeps the legends sharp without individual text meshes.
export function switchBank(root: T.Group, side: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#242931';
  c.fillRect(0, 0, 512, 256);
  c.fillStyle = '#11151b';
  c.fillRect(5, 5, 502, 246);
  c.font = 'bold 32px monospace';
  c.textAlign = 'center';
  const labels = side < 0 ? ['FIRE', 'FUEL', 'IGN'] : ['FAN', 'AUX', 'PUMP'];
  labels.forEach((name, i) => {
    const x = 86 + i * 170;
    c.fillStyle = i === 0 ? '#ffad74' : '#e3e5da';
    c.fillText(name, x, 43);
    c.strokeStyle = '#626875';
    c.lineWidth = 3;
    c.strokeRect(x - 65, 58, 130, 173);
  });
  for (const x of [15, 497])
    for (const y of [15, 241]) {
      c.fillStyle = '#93989b';
      c.beginPath();
      c.arc(x, y, 8, 0, 2 * Math.PI);
      c.fill();
      c.fillStyle = '#24262a';
      c.fillRect(x - 6, y - 2, 12, 4);
    }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const plate = new T.Mesh(
    new T.PlaneGeometry(0.165, 0.0825),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  );
  plate.position.set(side * 0.305, -0.332, -0.64);
  root.add(plate);
}

// Extrude an arched instrument brow with a narrow return lip around the display.
export function brow(cluster: T.Group, half: number, height: number, rise: number, z: number) {
  const shape = new T.Shape();
  shape.moveTo(-half, -0.042);
  shape.lineTo(-half, height - 0.032);
  shape.quadraticCurveTo(-half, height, -half + 0.034, height);
  shape.quadraticCurveTo(0, height + rise, half - 0.034, height);
  shape.quadraticCurveTo(half, height, half, height - 0.032);
  shape.lineTo(half, -0.042);
  const back = new T.Shape(shape.getPoints(10));
  back.closePath();
  const liner = new T.Mesh(
    new T.ShapeGeometry(back),
    new T.MeshStandardMaterial({ color: '#14161a', roughness: 0.92 }),
  );
  liner.position.z = z - 0.106;
  cluster.add(liner);
  shape.lineTo(half - 0.009, -0.042);
  shape.lineTo(half - 0.009, height - 0.032);
  shape.quadraticCurveTo(half - 0.009, height - 0.009, half - 0.034, height - 0.009);
  shape.quadraticCurveTo(0, height + rise - 0.009, -half + 0.034, height - 0.009);
  shape.quadraticCurveTo(-half + 0.009, height - 0.009, -half + 0.009, height - 0.032);
  shape.lineTo(-half + 0.009, -0.042);
  shape.closePath();
  const hood = new T.Mesh(
    new T.ExtrudeGeometry(shape, {
      depth: 0.114,
      bevelSegments: 2,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      curveSegments: 10,
    }),
    new T.MeshStandardMaterial({ color: '#343840', roughness: 0.77 }),
  );
  hood.position.z = z - 0.114;
  cluster.add(hood);
}
