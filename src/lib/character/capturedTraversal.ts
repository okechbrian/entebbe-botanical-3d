import { MathUtils } from 'three';
import clips from './traversal.json';
import type { AutoRigPoseInput } from './autoRigHumanoid';

type Action = keyof typeof clips;
const durations = { land: .32, vaultLand: .3, stumble: .31, recover: .45 };

export function createTraversal() {
  return {
    action: null as Action | null, elapsed: 0, weight: 0,
    pose: new Float32Array(14), tripped: false, pending: false,
  };
}
type State = ReturnType<typeof createTraversal>;

function begin(state: State, action: Action) {
  state.action = action;
  state.elapsed = 0;
  if (process.env.NODE_ENV === 'development') {
    const key = 'ranger:' + action;
    performance.clearMarks(key);
    performance.mark(key);
  }
}

function sample(state: State, phase: number, dt: number) {
  const rows = clips[state.action!];
  const u = MathUtils.clamp(phase, 0, 1) * (rows.length - 1);
  const i = Math.min(Math.floor(u), rows.length - 2);
  const blend = state.weight ? 1 - Math.exp(-52 * dt) : 1;
  for (let c=0; c<state.pose.length; c++) {
    const target = MathUtils.lerp(rows[i][c], rows[i+1][c], u-i);
    state.pose[c] += blend * (target - state.pose[c]);
  }
}

// Flight is synchronized to velocity, including early contact on raised
// ground. Only the grounded follow-through runs on an animation clock.
export function updateTraversal(state: State, input: AutoRigPoseInput) {
  const { dt, isJumping, jumpPhase, vault, stumble } = input;
  if (dt <= 0) return;
  const trip = stumble && !state.tripped;
  state.tripped = !!stumble;
  if (input.isSliding || input.isSeated || input.resetTraversal ||
      (isJumping && jumpPhase === undefined)) {
    state.action = null;
    state.weight = state.elapsed = 0;
    state.pending = false;
    return;
  }
  if (trip) state.pending = true;
  const flying = state.action === 'jump' || state.action === 'vault';
  if (isJumping) {
    if (!flying) begin(state, vault ? 'vault' : 'jump');
    sample(state, jumpPhase ?? 0, dt);
    state.weight = Math.min(1, state.weight + dt / .07);
    return;
  }
  if (state.pending) {
    begin(state, 'stumble');
    state.pending = false;
  } else if (flying) {
    begin(state, state.action === 'vault' ? 'vaultLand' : 'land');
  }
  const action = state.action;
  if (!action || action === 'jump' || action === 'vault') return;
  state.elapsed += dt;
  if (action === 'stumble' && state.elapsed >= durations.stumble) {
    const remainder = state.elapsed - durations.stumble;
    begin(state, 'recover');
    state.elapsed = remainder;
  }
  const phase = state.elapsed / durations[action === 'stumble' && state.action === 'recover' ? 'recover' : action];
  sample(state, phase, dt);
  const fade = state.action === 'stumble' ? 1 : 1 - MathUtils.smoothstep(phase, .52, 1);
  state.weight = Math.min(fade, state.weight + dt / .075);
  if (phase >= 1) state.action = null;
}

// A bench counts only if the travel ray crosses its seat near the apex.
// This is a cosmetic query and cannot move the ranger through boundaries.
export function crossesBench(x: number, z: number, heading: number, speed: number,
  bench: {x: number; z: number; seatHeading?: number}) {
  const yaw = bench.seatHeading ?? 0;
  const dx = bench.x - x, dz = bench.z - z;
  const cosine = Math.cos(heading-yaw);
  if (speed < 1 || Math.abs(cosine) < .3) return false;
  const distance = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / cosine;
  const offset = dx * Math.cos(yaw) - dz * Math.sin(yaw) - distance * Math.sin(heading-yaw);
  return distance > 0 && distance < speed * .52 && Math.abs(offset) < 1.12;
}
