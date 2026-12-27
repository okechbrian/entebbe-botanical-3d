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
    shine = b.createRadialGradient(13, 19, 1, 16, 16, 15);
  shine.addColorStop(0, '#eefaff14');
  shine.addColorStop(0.55, '#9cb8c928');
  shine.addColorStop(0.88, '#10213658');
  shine.addColorStop(1, '#202b3300');
  b.fillStyle = shine;
  b.fillRect(0, 0, 32, 32);
  // Dark upper refraction rim + bright lower specular crescent (physically realistic water bead)
  b.lineWidth = 2.0;
  b.strokeStyle = '#0e1b2a78';
  b.beginPath();
  b.arc(16, 16, 11, 3.55, 5.1);
  b.stroke();
  b.lineWidth = 2.4;
  b.strokeStyle = '#eef9ffdc';
  b.beginPath();
  b.arc(16, 15.5, 10.5, 0.55, 2.05);
  b.stroke();
  b.fillStyle = '#ffffffcc';
  b.beginPath();
  b.arc(12.5, 11.5, 2.1, 0, Math.PI * 2);
  b.fill();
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
    const count = Math.min(720, Math.floor(260 * sky.rain * dt + Math.random()));
    for (let i = 0; i < count && drops.length < 720; i++) {
      drops.push({
        x: Math.random(),
        y: Math.random(),
        size: 1.4 + Math.random() ** 2.1 * 5.2,
        life: 2.6 + Math.random() * 3.8,
      });
    }
    const moved = previous !== cycle;
    // Front tyres throw subtle feathered mud spatters onto the lower corners (never bricking visibility).
    for (const k of [0, 2]) {
      const hits = Math.floor(
        Math.random() + dt * Math.max(0, speed - 3) * (0.045 * w.wet + 1.1 * water[k]),
      );
      for (let i = 0; i < hits; i++) {
        const x = k === 0 ? Math.random() * 0.42 : 1 - Math.random() * 0.42;
        const y = 0.96 - Math.random() * (0.28 + 0.34 * water[k]);
        for (let j = 0; j < 7 && clay.length < 220; j++) {
          clay.push({
            x: x + (Math.random() - 0.5) * 0.09,
            y: y + (Math.random() - 0.5) * 0.12,
            life: 24 + Math.random() * 40,
            size: j === 0 ? 3.5 + 5.5 * Math.random() : 1 + Math.random() ** 3 * 3.5,
          });
        }
      }
    }
    clay = clay.filter((d) => {
      d.life -= dt * (0.55 + sky.rain * 3.4);
      return (
        d.life > 0 &&
        !(moved && pivots.some((p) => swept((d.x - p) / rx, (0.963 - d.y) / ry, previous, cycle)))
      );
    });
    drops = drops.filter((d) => {
      d.life -= dt;
      // Gravity pulls droplets down when slow; aerodynamic airflow pushes them up & outward at speed
      const slipstream = Math.max(0, speed - 9) * 0.0042;
      d.y += dt * (0.014 + d.size ** 3 * 0.00034 - slipstream);
      d.x += dt * (d.x - 0.5) * slipstream * 0.7;
      if (d.life <= 0 || d.y > 1 || d.y < 0 || d.x < 0 || d.x > 1) return false;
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

    // Subtle translucent wiper arc sheen during active rain
    if (sky.rain > 0.15) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.08, sky.rain * 0.07);
      ctx.strokeStyle = '#d8eefc';
      ctx.lineWidth = 10;
      for (const p of pivots) {
        ctx.beginPath();
        ctx.ellipse(p * 1024, 0.963 * 512, rx * 1024, ry * 512, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const d of clay) {
      const x = d.x * 1024,
        y = d.y * 512,
        r = d.size;
      ctx.globalAlpha = Math.min(0.46, d.life * 0.07);
      ctx.fillStyle = '#4e2915';
      ctx.beginPath();
      ctx.ellipse(x, y, (1.45 * r) / ratio, r * 1.05, (0.5 - d.x) * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8b4d2b';
      ctx.beginPath();
      ctx.ellipse(x, y - r * 0.2, (1.1 * r) / ratio, r * 0.58, (0.5 - d.x) * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const d of drops) {
      const r = d.size;
      ctx.globalAlpha = Math.min(0.92, d.life * 0.85);
      const streak = 1 + r * 0.04 + Math.max(0, speed - 12) * 0.018;
      ctx.drawImage(
        bead,
        d.x * 1024 - (r * 1.85) / ratio,
        d.y * 512 - r * streak,
        (3.7 * r) / ratio,
        2 * r * streak,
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
      stroke(0, 0.56, 3, 4.2, '#161b20');
      stroke(0.14, 0.99, 0, 5.4, '#0c1015');
      stroke(0.16, 0.97, -1.5, 1.2, '#75858e');
    }
    map.needsUpdate = true;
  }
  return { glass, update };
}
