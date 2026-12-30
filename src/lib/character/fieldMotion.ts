import clips from './fieldMotion.json';

// CMU 02_01 / 02_03 / 09_01 / 02_04. See public/models/README.md and scripts/field-motion.mjs.
// Reuse one sample per character. Distance drives phase, never the capture's root.
export function sampleGait(phase: number, run: number, result: Float32Array, sprint = 0) {
  const u = phase * (clips.walk.length / (2 * Math.PI));
  const frame = Math.floor(u);
  const a = frame & 31, b = (frame + 1) & 31, t = u - frame;
  for (let c = 0; c < 11; c++) {
    const walk = clips.walk[a][c] * (1-t) + clips.walk[b][c] * t;
    const jog = clips.jog[a][c] * (1-t) + clips.jog[b][c] * t;
    const fast = clips.fast[a][c] * (1-t) + clips.fast[b][c] * t;
    const stride = walk + (jog - walk) * run;
    result[c] = stride + (fast - stride) * sprint;
  }
}

// Zero at takeoff, half at the apex, one on approach to the ground.
export function jumpPhase(velocity: number, launch: number, gravityRatio = 1) {
  const limit = velocity < 0 ? launch * Math.sqrt(gravityRatio) : launch;
  return Math.max(0, Math.min(1, .5 - .5 * velocity / limit));
}

export function sampleJump(phase: number, result: Float32Array) {
  const u = Math.max(0, Math.min(1, phase)) * (clips.jump.length - 1);
  const a = Math.min(Math.floor(u), clips.jump.length - 2);
  for (let c = 0; c < result.length; c++) {
    result[c] = clips.jump[a][c] + (clips.jump[a+1][c] - clips.jump[a][c]) * (u-a);
  }
}
