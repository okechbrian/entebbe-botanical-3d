import type { Driver } from './race';

export function intact() {
  return {
    panels: [0, 0, 0, 0, 0, 0],
    glass: [0, 0],
    engine: 0,
    alignment: 0,
    front: 0,
    rear: 0,
    revision: 0,
  };
}
export type Damage = ReturnType<typeof intact>;
export const broken = (damage: Damage, side: number) => damage.panels[side] >= 0.46;
const limit = (value: number) => Math.max(0, Math.min(1, value));

// Project a world contact into the car's frame before the solver separates the bodies.
// deltaV is the normal impulse per unit mass, so scraping along a wall costs little.
export function strike(v: Driver, dx: number, dz: number, deltaV: number) {
  if (deltaV <= 2.5) return;
  const s = Math.sin(v.yaw),
    c = Math.cos(v.yaw);
  const x = -c * dx - s * dz,
    forward = -s * dx + c * dz;
  const force = limit(((deltaV - 2.5) / 16) ** 1.35);
  const d = v.damage;
  const row = forward > 0.85 ? 0 : forward < -0.85 ? 4 : 2;
  for (let side = 0; side < 2; side++) {
    const weight = limit(1 + (side ? x : -x) * 1.55);
    const hit = force * weight;
    const k = row + side;
    d.panels[k] = limit(d.panels[k] + hit);
    if (row === 0) d.glass[side] = limit(d.glass[side] + Math.max(0, hit - 0.28) * 1.4);
  }
  const [fl, fr, l, r, rl, rr] = d.panels;
  d.engine = limit((fl + fr) * 0.65 - 0.14);
  d.alignment = (fr - fl) * 0.7 + (r - l) * 0.3;
  d.front = limit(0.55 * (fl + fr) + 0.32 * (l + r));
  d.rear = limit(0.58 * (rl + rr) + 0.28 * (l + r));
  d.revision++;
}

export function faults(d: Damage) {
  const list: string[] = [];
  if (broken(d, 0) || broken(d, 1))
    list.push(
      broken(d, 0) && broken(d, 1)
        ? 'Both headlights out'
        : broken(d, 0)
          ? 'Left headlight out'
          : 'Right headlight out',
    );
  if (d.engine > 0.01) list.push('Power −' + Math.round(42 * d.engine) + '%');
  if (Math.abs(d.alignment) > 0.06) list.push('Pulls ' + (d.alignment > 0 ? 'right' : 'left'));
  if (d.rear > 0.1) list.push('Rear grip reduced');
  if (d.front > 0.1) list.push('Front grip reduced');
  if (d.glass.some((n) => n > 0)) list.push('Cracked glass');
  if (!list.length && d.revision) list.push('Body dented');
  return list;
}
