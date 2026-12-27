import { warnings } from './poloElectrics';
import { gearLabel } from './poloDrive';
import * as T from 'three';
import type { Driver } from './race';
import type { Climate } from './weather';

/**
 * 2006 VW Polo 9N3 09G Tiptronic Automatic selector positions:
 * Left track (x = -0.7): R (z = -0.95), N (z = -0.35), D (z = 0.35)
 * Right track (x = +0.7): Tiptronic +/- sequential gate (springs back to z = 0.35 after each +/- nudge)
 */
export const gate = (gear: number, manual = false) => {
  if (gear === 0) return { x: -0.7, z: -0.95 }; // Reverse
  if (gear === -1) return { x: -0.7, z: -0.35 }; // Neutral
  if (manual) return { x: 0.7, z: 0.35 }; // Tiptronic +/- gate center
  return { x: -0.7, z: 0.35 }; // Drive (D)
};

export function selector(from: number, to: number, elapsed: number, manual = false) {
  const a = gate(from, manual),
    b = gate(to, manual),
    smooth = T.MathUtils.smoothstep;
  // In Tiptronic manual mode, pulse the lever forward (+) on upshift or back (-) on downshift, then spring back.
  if (manual && from > 0 && to > 0 && from !== to) {
    const dir = to > from ? -1 : 1; // forward = +, backward = -
    const pulse = smooth(elapsed, 0.04, 0.14) * (1 - smooth(elapsed, 0.16, 0.28));
    return { x: b.x, z: b.z + dir * 0.62 * pulse };
  }
  return {
    x: T.MathUtils.lerp(a.x, b.x, smooth(elapsed, 0.08, 0.22)),
    z: T.MathUtils.lerp(a.z, b.z, smooth(elapsed, 0.06, 0.24)),
  };
}

export function instruments() {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 396;
  const ctx = canvas.getContext('2d')!;
  const map = new T.CanvasTexture(canvas);
  map.minFilter = T.LinearFilter;
  map.generateMipmaps = false;
  map.colorSpace = T.SRGBColorSpace;

  function text(label: string, x: number, y: number, size: number, color: string) {
    ctx.fillStyle = color;
    ctx.font = 'bold ' + size + 'px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y);
  }

  const line = (x: number, y: number, x2: number, y2: number, width: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  function circle(x: number, y: number, r: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function dial(
    x: number,
    y: number,
    r: number,
    fraction: number,
    labels: string[],
    unit: string,
    night: boolean,
  ) {
    const mini = r < 100,
      ink = night ? '#6f9bff' : '#e1e8f1';
    const angle = (t: number) => Math.PI * (mini ? 1.12 + t * 0.76 : 0.768 + t * 1.464);
    const divisions = (labels.length - 1) * (mini ? 3 : 5);
    ctx.save();
    ctx.translate(x, y);
    const chrome = ctx.createLinearGradient(0, -r, 0, r);
    chrome.addColorStop(0, '#a8b1bb');
    chrome.addColorStop(0.45, '#434850');
    chrome.addColorStop(1, '#d5dee4');
    ctx.fillStyle = chrome;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    circle(0, 0, r - 5, '#080b11');
    const mark = (a: number, start: number, end: number, width: number, color: string) =>
      line(Math.cos(a) * start, Math.sin(a) * start, Math.cos(a) * end, Math.sin(a) * end, width, color);
    for (let i = 0; i <= divisions; i++) {
      const major = i % (mini ? 3 : 5) === 0;
      const danger = unit === '1/min × 1000' && i / divisions >= 0.81;
      mark(
        angle(i / divisions),
        r - (major ? (mini ? 18 : 31) : 16),
        r - 10,
        major ? 5 : 2.5,
        danger ? '#ff4237' : ink,
      );
    }
    labels.forEach((str, i) => {
      const a = angle(i / (labels.length - 1)),
        l = r - (mini ? 32 : 54);
      text(str, Math.cos(a) * l, Math.sin(a) * l, mini ? 17 : 25, ink);
    });
    text(unit, 0, mini ? 32 : 55, mini ? 16 : 18, ink);
    ctx.shadowColor = '#fc2316';
    ctx.shadowBlur = night ? 10 : 3;
    mark(angle(T.MathUtils.clamp(fraction, 0, 1)), -r * 0.15, r - 17, mini ? 4 : 6, '#ff332a');
    ctx.shadowBlur = 0;
    circle(0, 0, mini ? 8 : 18, '#4d525b');
    circle(0, 0, mini ? 6 : 14, '#161820');
    ctx.restore();
  }

  let prev = '';
  function update(v: Driver, w: Climate) {
    const rpm = Math.round(v.rpm / 25) * 25,
      speed = Math.round(v.speed * 3.6),
      gear = gearLabel(v);
    const night = w.sky.daylight < 0.62 || w.lamp !== 0;
    const trip = (v.instruments.distance / 1000).toFixed(2);
    const temp = Math.round(v.instruments.temp);
    const lamps = warnings(v, w.lamp === 1);
    const key = [
      v.electric.key,
      ...Object.values(lamps),
      rpm,
      speed,
      gear,
      w.sky.time,
      night,
      trip,
      temp,
      v.braking,
      v.damage.revision,
      w.lamp,
      v.manual,
    ].join(':');
    if (key === prev) return;
    prev = key;

    ctx.fillStyle = '#070911';
    ctx.fillRect(0, 0, 1080, 396);
    dial(
      198,
      198,
      183,
      rpm / 8000,
      Array.from({ length: 9 }, (_, i) => String(i)),
      '1/min × 1000',
      night,
    );
    dial(
      882,
      198,
      183,
      speed / 240,
      Array.from({ length: 13 }, (_, i) => String(i * 20)),
      'km/h',
      night,
    );
    dial(459, 105, 76, (temp - 50) / 80, ['50', '90', '130'], '°C', night);
    dial(621, 105, 76, v.instruments.fuel, ['0', '½', '1'], 'FUEL', night);

    // Authentic 2006 VW 9N3 Red Dot-Matrix Center MFD
    const red = '#ff4937';
    const dimRed = '#7b1a18';
    ctx.fillStyle = '#29070b';
    ctx.fillRect(405, 186, 270, 156);

    // Top row: P R N D S in Auto mode, or 6 5 4 3 2 1 in Tiptronic manual mode
    if (v.manual && gear !== 'R' && gear !== 'N') {
      const slots = ['6', '5', '4', '3', '2', '1'];
      slots.forEach((lbl, idx) => {
        const sx = 428 + idx * 44;
        const active = lbl === gear;
        if (active) {
          ctx.fillStyle = red;
          ctx.fillRect(sx - 15, 195, 30, 30);
        }
        text(lbl, sx, 211, 22, active ? '#1e0406' : dimRed);
      });
    } else {
      const slots = ['P', 'R', 'N', 'D', 'S'];
      const activeSlot = gear === 'R' ? 'R' : gear === 'N' ? 'N' : 'D';
      slots.forEach((lbl, idx) => {
        const sx = 434 + idx * 53;
        const active = lbl === activeSlot;
        if (active) {
          ctx.fillStyle = red;
          ctx.fillRect(sx - 17, 195, 34, 30);
        }
        text(lbl, sx, 211, 23, active ? '#1e0406' : dimRed);
      });
    }

    // Active gear + digital speed & trip odometer
    const gearText = gear === 'R' || gear === 'N' ? gear : (v.manual ? 'M' : 'D') + gear;
    text(gearText, 468, 266, 46, red);
    text(String(speed), 594, 264, 52, red);
    text('km/h', 594, 297, 19, red);
    text('TRIP  ' + trip + ' km', 540, 326, 20, red);

    text(w.sky.time, 198, 294, 28, red);
    text('km  ' + Math.floor(v.instruments.distance / 1000), 882, 294, 23, red);

    // Warning telltales
    if (lamps.brake) text('(!)', 430, 366, 34, red);
    if (lamps.epc) text('EPC', 534, 366, 26, '#ffac2e');
    if (lamps.high) text('≡D', 634, 366, 26, '#578eff');
    if (lamps.battery) {
      ctx.strokeStyle = red;
      ctx.lineWidth = 5;
      ctx.strokeRect(169, 106, 58, 34);
      ctx.fillStyle = red;
      ctx.fillRect(177, 98, 11, 7);
      ctx.fillRect(208, 98, 11, 7);
      text('− +', 198, 124, 24, red);
    }
    if (lamps.oil) {
      ctx.fillStyle = red;
      ctx.fill(new Path2D('M845 113h37l9 8 24-11 4 5-22 17-5 11h-37z'));
      line(862, 110, 862, 101, 5, red);
      line(851, 100, 873, 100, 5, red);
      circle(918, 130, 5, red);
    }
    if (lamps.fuel) text('FUEL', 882, 236, 23, '#ffb237');
    if (lamps.coolant) text('TEMP', 198, 236, 23, red);

    if (v.electric.key === 'off') {
      ctx.fillStyle = 'rgba(0,0,0,.84)';
      ctx.fillRect(0, 0, 1080, 396);
      ctx.fillStyle = '#090b0e';
      ctx.fillRect(401, 182, 278, 164);
    }

    for (const side of [-1, 1]) {
      if (!(side < 0 ? lamps.left : lamps.right)) continue;
      ctx.save();
      ctx.translate(540 + side * 166, 194);
      ctx.scale(side, 1);
      ctx.fillStyle = '#4aff75';
      ctx.shadowColor = '#1df83f';
      ctx.shadowBlur = 12;
      ctx.fill(new Path2D('M-24 -10H0V-23L29 0 0 23V10H-24Z'));
      ctx.restore();
    }
    map.needsUpdate = true;
  }
  return { map, update };
}
