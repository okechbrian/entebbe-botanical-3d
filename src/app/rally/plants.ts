import * as T from 'three';

// Crossed foliage cards give each plant depth while keeping distant trees inexpensive.
export function cards() {
  const geo = new T.PlaneGeometry(2, 2, 2, 2);
  const p: number[] = [],
    uv: number[] = [];
  for (let j = 0; j < 3; j++) {
    const angle = (j * Math.PI) / 3;
    for (const i of geo.index!.array) {
      const pos = geo.attributes.position;
      const x = pos.getX(i),
        y = pos.getY(i);
      const bow = (1 - x * x - y * y) * 0.19 + 0.13 * y;
      p.push(
        x * Math.cos(angle) - bow * Math.sin(angle),
        y,
        x * Math.sin(angle) + bow * Math.cos(angle),
      );
      uv.push(geo.attributes.uv.getX(i), geo.attributes.uv.getY(i));
    }
  }
  geo.dispose();
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
function palmMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  let seed = 342;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#d2c672';
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();
  for (let i = 0; i < 110; i++) {
    const x = rand() * 490,
      w = (0.4 + rand() * 0.6) * 210 * Math.sin((Math.PI * x) / 515) ** 0.6;
    const side = i % 2 ? 1 : -1;
    ctx.fillStyle = rand() > 0.4 ? '#e3ed9c' : '#a3c676';
    ctx.beginPath();
    ctx.moveTo(x, 256);
    ctx.quadraticCurveTo(x + 36, 256 + w * side * 0.85, x + 68, 256 + w * side);
    ctx.lineTo(x + 17, 256);
    ctx.fill();
  }
  return new T.CanvasTexture(canvas);
}
export function foliage(fig?: T.Texture) {
  const map = fig ?? palmMap();
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshLambertMaterial({
    map,
    alphaTest: fig ? 0.36 : 0.43,
    name: fig ? 'fig-crown' : 'palm',
    side: T.DoubleSide,
  });
  // Bias two-sided leaf normals towards the sky to avoid black card backs.
  material.onBeforeCompile = (shader) => {
    if (fig)
      shader.vertexShader = shader.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
      // Retain instance variation without tinting already green leaves twice.
      vColor.rgb=(vec3(.94)+vColor.rgb*.85)*(.94+.22*position.y);
      `,
      );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      `#include <defaultnormal_vertex>
      transformedNormal=normalize(transformedNormal)*.48+mat3(viewMatrix)*vec3(0.,1.,0.);
    `,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
      normal=normalize(vNormal);
    `,
    );
  };
  return material;
}
export function frond() {
  const g = new T.PlaneGeometry(1, 1, 10, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getX(i) + 0.5;
    pos.setXYZ(i, t, 0.24 * Math.sin(t * Math.PI) - 0.18 * t, pos.getY(i));
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

// Individual tapered blades keep the near verge open between blades.
export function tuft(count = 48) {
  const points: number[] = [],
    colors: number[] = [],
    normals: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = i * 2.399963,
      rad = 0.58 * Math.sqrt((i + 0.5) / count);
    const x = rad * Math.sin(a),
      z = rad * Math.cos(a);
    const w = (0.018 + 0.009 * Math.sin(i * 8)) * Math.sqrt(48 / count),
      dx = w * Math.cos(a),
      dz = -w * Math.sin(a);
    const h = 0.57 + 0.42 * Math.cos(i * 11);
    points.push(x - dx, -1, z - dz, x + dx, -1, z + dz, x * 1.39 + 0.08, h, z * 1.39);
    colors.push(0.27, 0.33, 0.18, 0.31, 0.38, 0.22, 1, 0.99, 0.72);
    for (let j = 0; j < 3; j++) normals.push(x, 1, z);
  }
  const g = new T.BufferGeometry();
  for (const [name, data] of [
    ['position', points],
    ['normal', normals],
    ['color', colors],
  ] as const)
    g.setAttribute(name, new T.Float32BufferAttribute(data, 3));
  return g;
}
