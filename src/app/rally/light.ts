import * as T from 'three';

// Build a local sky and tree line for the clear coat, windows and horizon.
export function diffuseSky() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  for (const [at, color] of [
    [0, '#577b9a'],
    [0.33, '#94b3c8'],
    [0.485, '#e4e9dc'],
    [0.52, '#908168'],
    [1, '#352e29'],
  ] as const)
    gradient.addColorStop(at, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 512);
  const m = ctx;
  for (let i = 0; i < 110; i++) {
    const x = i * 9.5,
      h = 38 + 26 * Math.sin(i * 9) + 17 * Math.sin(i * 0.4);
    m.fillStyle = '#141e28';
    m.fillRect(x, 256 - h, 3, 55 + h);
    m.beginPath();
    m.ellipse(x, 256 - h, 13, 19, 0, 0, Math.PI * 2);
    m.fill();
  }
  const env = new T.CanvasTexture(c);
  env.colorSpace = T.SRGBColorSpace;
  env.mapping = T.EquirectangularReflectionMapping;
  return { env };
}
export function softDisc() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!,
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'white');
  g.addColorStop(0.52, '#ffffffc0');
  g.addColorStop(1, '#ffffff00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
