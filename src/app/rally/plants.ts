import * as T from 'three';

// Crossed foliage cards give each plant depth while keeping distant trees inexpensive.
export function cards() {
  const geo = new T.PlaneGeometry(2, 2, 2, 2);
  const p: number[] = [],
    uv: number[] = [];
  for (let j = 0; j < 3; j++) {
    const angle = (j * Math.PI) / 3 + Math.sin(j * 5) * 0.16;
    for (const i of geo.index!.array) {
      const pos = geo.attributes.position;
      const x = pos.getX(i),
        y = pos.getY(i);
      const bow = (1 - x * x - y * y) * 0.19 + 0.13 * y;
      p.push(
        x * Math.cos(angle) - bow * Math.sin(angle),
        y * (0.92 + 0.08 * Math.cos(j * 4)) + 0.14 * x * Math.sin(j * 2) + 0.06 * Math.cos(j * 3),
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
// Flared base, taper and shallow ridges. Keep the end centres fixed so
// the same instanced mesh can form the forked branches of large trees.
export function treeStem() {
  const g = new T.CylinderGeometry(0.46, 0.82, 1, 9, 5, true);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5,
      a = Math.atan2(p.getZ(i), p.getX(i));
    const root = Math.pow(1 - t, 6);
    const radius = 1 + root * (0.43 + 0.25 * Math.sin(4 * a)) + 0.055 * Math.sin(a * 3 + 5 * t);
    p.setXYZ(i, p.getX(i) * radius + 0.22 * Math.sin(t * 6.283185), p.getY(i), p.getZ(i) * radius);
  }
  g.computeVertexNormals();
  return g;
}

export function barkMaterial(map: T.Texture) {
  return new T.MeshStandardMaterial({
    name: 'tree-bark',
    map,
    bumpMap: map,
    bumpScale: 0.085,
    roughness: 0.96,
  });
}

// Arch a central rib and fold individual pinnae down on either side.
// Real gaps between leaves admit shafts of light and work in shadow maps.
export function palmSpray() {
  const p: number[] = [],
    colors: number[] = [];
  const y = (t: number) => 0.31 * Math.sin(t * 2.94) - 0.21 * t;
  function vertex(x: number, h: number, z: number, v: number) {
    p.push(x, h, z);
    colors.push(v * 0.94, v, v * 0.72);
  }
  for (let j = 0; j < 18; j++) {
    const a = j / 18,
      b = (j + 1) / 18;
    for (const side of [-1, 1]) {
      const t = a + 0.012 * (side + 1);
      const span =
        side *
        (0.35 + 0.18 * Math.sin(1.9 * j + side)) *
        Math.pow(Math.sin(Math.PI * (t + 0.02)), 0.56);
      const tip = Math.min(1, t + 0.14 - 0.08 * t);
      const shade = 0.64 + 0.13 * Math.sin(5 * j + side);
      vertex(a, y(a), 0, 0.6);
      vertex(b, y(b), 0, 0.86);
      vertex(b, y(b) - 0.005, side * 0.023, 0.68);
      vertex(a, y(a), 0, 0.6);
      vertex(a, y(a) - 0.005, side * 0.023, 0.68);
      vertex(b, y(b) - 0.005, side * 0.023, 0.68);
      vertex(t, y(t), 0, shade);
      vertex(t + 0.047, y(t + 0.047), 0, shade + 0.26);
      vertex(tip, y(tip) - 0.15 * Math.abs(span), span, shade + 0.45);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
export function palmMaterial() {
  return new T.MeshLambertMaterial({ name: 'palm-spray', vertexColors: true, side: T.DoubleSide });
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
  // Bias two-sided leaf normals towards the sky to avoid black card backs,
  // and dither/discard any close overhanging branch invading the Chase camera frustum.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float vCamDist;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvCamDist = length(mvPosition.xyz);',
      );
    if (fig)
      shader.vertexShader = shader.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
      // Retain instance variation without tinting already green leaves twice.
      float species=fract(dot(instanceMatrix[3].xz,vec2(.0321,.0713)));
      vec3 hue=mix(vec3(.78,.88,.94),vec3(1.01,.95,.72),species);
      float lower=smoothstep(-.96,.74,position.y);
      vColor.rgb=hue*(vec3(.74)+vColor.rgb*.88)*(.61+.62*lower);
      `,
      );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      `#include <defaultnormal_vertex>
      transformedNormal=normalize(transformedNormal)*.48+mat3(viewMatrix)*vec3(0.,1.,0.);
    `,
    );
    shader.fragmentShader =
      'varying float vCamDist;\n' +
      shader.fragmentShader
        .replace(
          '#include <alphatest_fragment>',
          `if (vCamDist < 3.6) {
        float bayer = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        if (vCamDist < 1.85 + bayer * 1.75) discard;
      }
      #include <alphatest_fragment>`,
        )
        .replace(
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
