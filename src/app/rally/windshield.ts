import * as T from 'three';
import type { Damage } from './damage';

function fracture(ctx: CanvasRenderingContext2D, side: number, amount: number, ratio: number) {
  if (!amount) return;
  let seed = side ? 1327 : 7291;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.save();
  ctx.translate(side ? 790 : 232, side ? 322 : 252);
  ctx.scale(2 / ratio, 1);
  ctx.beginPath();
  const count = 13;
  const points: { x: number; y: number }[][] = [];
  for (let ray = 0; ray < count; ray++) {
    const a = ((ray + random() * 0.7) * Math.PI * 2) / count;
    const extent = (56 + amount * 220) * (0.32 + random() * 0.68);
    ctx.moveTo(0, 0);
    points[ray] = [];
    for (let n = 1; n <= 12; n++) {
      const radius = (n * extent) / 12;
      const jitter = (random() - 0.5) * Math.min(12, radius * 0.37);
      const x = Math.cos(a) * radius - Math.sin(a) * jitter,
        y = Math.sin(a) * radius + Math.cos(a) * jitter;
      points[ray].push({ x, y });
      ctx.lineTo(x, y);
      if (random() < 0.19) {
        const fork = a + (random() - 0.5) * 1.7;
        ctx.lineTo(x + Math.cos(fork) * extent * 0.14, y + Math.sin(fork) * extent * 0.14);
        ctx.moveTo(x, y);
      }
    }
  }
  for (let j = 0; j < count; j++)
    for (const n of [0, 1, 3, 5]) {
      if (random() < 0.14 * n) continue;
      const a = points[j][n],
        b = points[(j + 1) % count][n];
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#111b2580';
  ctx.stroke();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = '#e6faffce';
  ctx.stroke();
  ctx.restore();
}
import { sweep, type Climate } from './weather';

// Test the entire swept sector, including turnarounds between rendered frames.
export function swept(x: number, y: number, from: number, to: number) {
  const radius = Math.hypot(x, y);
  if (radius < 0.12 || radius > 1.015 || y < 0) return false;
  let low = Math.min(sweep(from), sweep(to)),
    high = Math.max(sweep(from), sweep(to));
  if (Math.ceil(from) <= to) low = 0;
  if (Math.ceil(from - 0.5) + 0.5 <= to) high = 1;
  const f = (Math.atan2(y, x) - 0.035) / 1.78;
  return f >= low - 0.017 && f <= high + 0.017;
}
export function windshield() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const map = new T.CanvasTexture(canvas);
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  map.colorSpace = T.SRGBColorSpace;
  const glass = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    }),
  );
  glass.position.set(0, 0.183, -1.004);
  glass.renderOrder = 5;
  const bead = document.createElement('canvas');
  bead.width = bead.height = 32;
  const b = bead.getContext('2d')!,
    shine = b.createRadialGradient(13, 10, 1, 16, 16, 15);
  shine.addColorStop(0, '#ecfaff0a');
  shine.addColorStop(0.63, '#8ba4b235');
  shine.addColorStop(0.94, '#0e1e3270');
  shine.addColorStop(1, '#202b3300');
  b.fillStyle = shine;
  b.fillRect(0, 0, 32, 32);
  b.lineWidth = 2.6;
  b.strokeStyle = '#e2f7ffce';
  b.beginPath();
  b.arc(16, 16, 11, 3.67, 4.87);
  b.stroke();
  b.strokeStyle = '#c9e4f58c';
  b.beginPath();
  b.arc(16, 15, 11, 0.8, 1.84);
  b.stroke();
  let drops: { x: number; y: number; size: number; life: number }[] = [];
  let clay: typeof drops = [];
  let clean = false,
    lastAspect = 0;
  let previous = 0,
    elapsed = 0;
  const pivots = [0.06, 0.52];
  const cracks = document.createElement('canvas');
  cracks.width = 1024;
  cracks.height = 512;
  let revision = 0;
  function update(
    w: Climate,
    aspect: number,
    dt: number,
    speed: number,
    water: number[],
    damage: Damage,
  ) {
    const { cycle, sky } = w;
    const width = 1.086 * aspect;
    glass.scale.set(width, 0.718, 1);
    const ratio = width / 0.718;
    const rx = Math.min(0.5, 0.99 / ratio),
      ry = Math.min(0.92, 0.58 * ratio + 0.22);
    const count = Math.min(850, Math.floor(290 * sky.rain * dt + Math.random()));
    for (let i = 0; i < count && drops.length < 850; i++) {
      drops.push({
        x: Math.random(),
        y: Math.random(),
        size: 1.6 + Math.random() ** 2 * 6,
        life: 3 + Math.random() * 4,
      });
    }
    const moved = previous !== cycle;
    // Front tyres throw heavier clusters up their own side of the glass.
    for (const k of [0, 2]) {
      const hits = Math.floor(
        Math.random() + dt * Math.max(0, speed - 2) * (0.08 * w.wet + 1.75 * water[k]),
      );
      for (let i = 0; i < hits; i++) {
        const x = k === 0 ? Math.random() * 0.48 : 1 - Math.random() * 0.48;
        const y = 0.96 - Math.random() * (0.36 + 0.44 * water[k]);
        for (let j = 0; j < 11 && clay.length < 420; j++) {
          clay.push({
            x: x + (Math.random() - 0.5) * 0.1,
            y: y + (Math.random() - 0.5) * 0.15,
            life: 35 + Math.random() * 65,
            size: j === 0 ? 5 + 9 * Math.random() : 1 + Math.random() ** 3 * 5,
          });
        }
      }
    }
    clay = clay.filter((d) => {
      d.life -= dt * (0.35 + sky.rain * 3);
      return (
        d.life > 0 &&
        !(moved && pivots.some((p) => swept((d.x - p) / rx, (0.963 - d.y) / ry, previous, cycle)))
      );
    });
    drops = drops.filter((d) => {
      d.life -= dt;
      d.y += dt * (0.011 + d.size ** 3 * 0.00038 - speed * 0.0011);
      if (d.life <= 0 || d.y > 1 || d.y < 0) return false;
      return !moved || !pivots.some((p) => swept((d.x - p) / rx, (0.963 - d.y) / ry, previous, cycle));
    });
    previous = cycle;
    elapsed += dt;
    if (
      !moved &&
      revision === damage.revision &&
      lastAspect === aspect &&
      (elapsed < 1 / 30 || (clean && !drops.length && !clay.length))
    )
      return;
    if (revision !== damage.revision || lastAspect !== aspect) {
      revision = damage.revision;
      const layer = cracks.getContext('2d')!;
      layer.clearRect(0, 0, 1024, 512);
      damage.glass.forEach((amount, side) => fracture(layer, side, amount, ratio));
    }
    lastAspect = aspect;
    clean = !drops.length && !clay.length;
    elapsed = 0;
    ctx.clearRect(0, 0, 1024, 512);
    for (const d of clay) {
      const x = d.x * 1024,
        y = d.y * 512,
        r = d.size;
      ctx.globalAlpha = Math.min(0.83, d.life * 0.12);
      ctx.fillStyle = '#42200f';
      ctx.beginPath();
      ctx.ellipse(x, y, (1.65 * r) / ratio, r * 1.18, (0.5 - d.x) * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8c4724';
      ctx.beginPath();
      ctx.ellipse(x, y - r * 0.26, (1.3 * r) / ratio, r * 0.69, (0.5 - d.x) * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const d of drops) {
      const r = d.size;
      ctx.globalAlpha = Math.min(0.96, d.life);
      ctx.drawImage(
        bead,
        d.x * 1024 - (r * 2) / ratio,
        d.y * 512 - r,
        (4 * r) / ratio,
        2 * r * (1 + r * 0.042),
      );
    }
    ctx.globalAlpha = 1;
    if (revision) ctx.drawImage(cracks, 0, 0);
    const angle = 0.035 + 1.78 * sweep(cycle);
    for (const p of pivots) {
      const x = p * 1024,
        y = 0.963 * 512,
        dx = rx * 1024 * Math.cos(angle),
        dy = -ry * 512 * Math.sin(angle);
      function stroke(start: number, end: number, offset: number, width: number, color: string) {
        ctx.beginPath();
        ctx.moveTo(x + start * dx, y + start * dy + offset);
        ctx.lineTo(x + end * dx, y + end * dy + offset);
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.strokeStyle = color;
        ctx.stroke();
      }
      stroke(0, 0.59, 4, 6, '#171c21');
      stroke(0.12, 1, 0, 8, '#0c1015');
      stroke(0.14, 0.98, -2, 1.6, '#65737a');
    }
    map.needsUpdate = true;
  }
  return { glass, update };
}
