import clips from './transitions.json';
import { MathUtils } from 'three';

type Take = keyof typeof clips;
const duration: Record<Take, number> = {
  start: .42, ease: .29, stop: .43, hardStop: .48, left: .34, right: .34,
  pivotLeft: .36, pivotRight: .36, sprint: .4, accelerate: .38,
};

export function createTransitions() {
  return {
    take: null as Take | null, elapsed: 0, weight: 0, heading: NaN, swept: 0,
    steering: 0, sprinting: false, moving: false, mirrored: false,
    pose: new Float32Array(12),
  };
}

type State = ReturnType<typeof createTransitions>;

function begin(state: State, take: Take, phase: number) {
  state.take = take;
  if (process.env.NODE_ENV === 'development') {
    const marker = 'ranger:' + take;
    performance.clearMarks(marker);
    performance.mark(marker);
  }
  state.elapsed = 0;
  // Match the lead leg once. Directional captures must retain their handedness.
  const row = clips[take][0];
  state.mirrored = (take === 'start' || take === 'ease' || take === 'sprint' || take === 'accelerate' ||
    take === 'hardStop' || take === 'stop') && (row[7] - row[3]) * Math.sin(phase) < 0;
}

function sample(state: State, take: Take, dt: number) {
  const rows = clips[take];
  state.elapsed += dt;
  const t = Math.min(1, state.elapsed / duration[take]);
  const frame = t * (rows.length - 1);
  const a = Math.min(rows.length - 2, Math.floor(frame));
  const blend = state.weight > 0 ? 1 - Math.exp(-36 * dt) : 1;
  for (let i = 0; i < 12; i++) {
    const swap = state.mirrored && i >= 3 && i < 11;
    const channel = swap ? i + (i < 7 ? 4 : -4) : i;
    const sign = state.mirrored && i < 2 ? -1 : 1;
    const value = MathUtils.lerp(rows[a][channel], rows[a+1][channel], frame-a) * sign;
    state.pose[i] += (value - state.pose[i]) * blend;
  }
  // Carry the current weight through interrupts. Decay before returning to the loop.
  state.weight = Math.min(1, state.weight + dt / .075, 1 - MathUtils.smoothstep(t, .6, 1));
  if (t === 1) state.take = null;
}

// The motor owns displacement and heading. Only signed joint channels are played.
export function updateTransitions(state: State, speed: number, previous: number, phase: number,
  heading: number, lateral: number, dt: number, enabled: boolean) {
  if (dt <= 0) return;
  // The resting pose has no world heading. A newly loaded runner can
  // already be moving and facing away from the rig's local +Z axis.
  const delta = heading - state.heading;
  state.heading = heading;
  const turn = Number.isFinite(delta) ? Math.atan2(Math.sin(delta), Math.cos(delta)) : 0;
  if (!enabled || (state.moving && Math.abs(turn) > 1.6)) {
    state.take = null;
    state.weight = state.swept = state.steering = 0;
    state.sprinting = speed >= 6;
    state.moving = speed > .35;
    return;
  }

  const turning = state.moving && Math.abs(turn) > dt * 2.5;
  const steer = turning ? Math.sign(turn) : Math.abs(lateral) >= 3 ? Math.sign(lateral) : 0;
  const directionChanged = steer !== state.steering;
  if (directionChanged || !turning) state.swept = 0;
  const before = state.swept;
  if (turning) state.swept += Math.abs(turn);
  const pivot = before < 1.72 && state.swept >= 1.72;
  const corner = steer && directionChanged && Math.max(previous, speed) > 1;
  const launch = !state.moving && speed > .35 && speed >= previous;
  const sprint = !state.sprinting && speed >= 6.1;
  const stop = state.moving && speed < 1.35 && (previous-speed)/dt > 3;
  const pivoting = state.take === 'pivotLeft' || state.take === 'pivotRight';

  if (pivot) begin(state, turn > 0 ? 'pivotLeft' : 'pivotRight', phase);
  else if (launch && !pivoting && !turning) begin(state, 'start', phase);
  else if (corner) begin(state, steer > 0 ? 'left' : 'right', phase);
  else if (stop && !turning) begin(state, previous - speed > 3 ? 'hardStop' : 'stop', phase);
  else if (!pivoting && !steer) {
    if (state.sprinting && speed < 5.3 && speed > 2) begin(state, 'ease', phase);
    else if (sprint) begin(state, state.take === 'start' ? 'accelerate' : 'sprint', phase);
  }
  state.steering = steer;
  // Velocity can cross zero halfway through a reversal.
  if (!turning && (speed < .18 || stop)) state.moving = false;
  else if (launch) state.moving = true;
  if (speed < 5.3) state.sprinting = false;
  else if (sprint) state.sprinting = true;
  if (state.take) sample(state, state.take, dt);
}
