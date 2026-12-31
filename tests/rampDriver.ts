import { expect } from 'vitest';
import { step, type Input, type Player } from '../src/lib/adventure/motor';

// Keep the mission and terrain simulation running through the braking phase.
export function walkRamp(
  player: Player, input: Input, along: () => number, target: number, tick: () => void,
) {
  const direction = Math.sign(target - along());
  input.forward = 1;
  for (let frame = 0; frame < 5 / step; frame++) {
    // Approximate mean deceleration of 34 m/s² over a full sprint stop.
    const speedSquared = player.vx ** 2 + player.vz ** 2;
    if (direction * (target - along()) <= speedSquared / (2 * 34)) break;
    tick();
  }
  input.forward = 0;
  for (let frame = 0; frame < .4 / step; frame++) tick();
  expect(Math.hypot(player.vx, player.vz)).toBeLessThan(.01);
  expect(along()).toBeCloseTo(target, 0);
}
