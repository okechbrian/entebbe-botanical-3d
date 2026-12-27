import { engineRuns } from './poloElectrics';
import { MathUtils } from 'three';
import type { Driver, Input } from './race';

const { clamp, smoothstep } = MathUtils;
// 02T/JHL gearset used as a proxy. Ratios include the final drive.
export const btsRatios = [0, 49 / 13, 44 / 21, 43 / 31, 40 / 39, 39 / 48].map((r) => (r * 59) / 15);
const reverse = ((35 / 11) * 59) / 15;
const mass = 1130,
  wheel = 0.298;
const curve = [
  [0, 0],
  [800, 94],
  [1500, 120],
  [2500, 142],
  [3800, 153],
  [4600, 147],
  [5600, 131.3],
  [6200, 114],
  [6500, 92],
];
export function btsTorque(rpm: number) {
  for (let i = 1; i < curve.length; i++) {
    const [end, b] = curve[i],
      [start, a] = curve[i - 1];
    if (rpm <= end) return MathUtils.lerp(a, b, clamp((rpm - start) / (end - start), 0, 1));
  }
  return 0;
}
export function runningGear() {
  return {
    pedal: 0,
    pressure: 0,
    throttle: 0,
    stalled: false,
    notice: '',
    timer: 0,
    stopLatch: false,
    pitchRate: 0,
    rollRate: 0,
    heave: 0,
    heaveRate: 0,
    road: [0, 0, 0, 0],
  };
}
export function mode(v: Driver) {
  v.manual = !v.manual;
  const p = v.drive;
  p.timer = 0;
  if (v.manual) {
    if (v.reverse > 0.32) v.gear = -1;
    else if (Math.abs(v.forward) < 0.4) v.gear = 0;
  } else {
    if (v.gear <= 0) v.gear = 1;
  }
  v.reverse = v.gear < 0 ? 1 : 0;
}
function notice(v: Driver, message: string) {
  v.drive.notice = message;
  v.drive.timer = 1.25;
  return false;
}
export function selectGear(v: Driver, direction: 1 | -1, pressed: boolean) {
  if (!pressed) return notice(v, 'Hold clutch');
  if (v.shiftTime > 0) return false;
  const next = v.gear + direction;
  if (next > 5 || next < -1) return false;
  if ((next < 0 && Math.abs(v.forward) > 0.5) || (next > 0 && v.forward < -0.5))
    return notice(v, 'Stop first');
  if (next > 0 && shaft(v.forward, btsRatios[next]) > 6450) return notice(v, 'RPM too high');
  v.drive.timer = 0;
  v.manual = true;
  v.drive.pedal = 1;
  v.reverse = next < 0 ? 1 : 0;
  engage(v, next);
  return true;
}
function engage(v: Driver, next: number) {
  v.shiftDirection = Math.sign(next - v.gear);
  v.gear = next;
  v.shiftCount++;
  v.shiftTime = 0.32;
}
const shaft = (speed: number, ratio: number) => (speed * ratio * 60) / (2 * Math.PI * wheel);
export const gearLabel = (v: Driver) =>
  v.gear < 0 || v.reverse > 0.32 ? 'R' : v.gear === 0 ? 'N' : String(v.gear);

// Engine torque minus clutch reaction accelerates the flywheel. When the
// clutch bites, the same reaction drives the front wheels through the box.
export function btsDrive(v: Driver, input: Input, speed: number, dt: number) {
  const p = v.drive;
  p.timer = Math.max(0, p.timer - dt);
  v.shiftTime = Math.max(0, v.shiftTime - dt);
  if (v.manual) v.reverse = v.gear < 0 ? 1 : 0;
  else {
    // Holding the brake from speed should stop the car without selecting reverse.
    if (!input.brake) p.stopLatch = false;
    else if (speed > 0.45) p.stopLatch = true;
    v.reverse = input.brake && !input.gas && speed < 0.35 && !p.stopLatch ? v.reverse + dt : 0;
  }
  if (v.electric.key !== 'running') {
    v.braking = input.slide || input.brake;
    p.pressure += clamp(Number(input.brake) - p.pressure, -dt * 14, dt * 12);
    if (!v.manual) v.reverse = 0;
    v.load = p.throttle = 0;
    return 0;
  }
  const backwards = v.reverse > 0.32;
  const braking = input.brake && (v.manual || !backwards);
  const throttle = v.manual ? input.gas : backwards || input.gas;
  v.braking = braking || input.slide;
  p.pressure += clamp(Number(braking) - p.pressure, -dt * 14, dt * 12);
  if (!v.manual && !v.shiftTime) {
    const rpm = shaft(speed, btsRatios[v.gear]);
    if (backwards) v.gear = 1;
    else if (v.gear < 5 && rpm > 6150) engage(v, v.gear + 1);
    else if (v.gear > 1 && rpm < (throttle ? 2450 : 1550)) engage(v, v.gear - 1);
  }
  const ratio = backwards ? -reverse : btsRatios[v.gear];
  const coupled = shaft(speed, ratio);
  const open = !!input.clutch || !ratio || v.shiftTime > 0.105;
  const autoSlip = !v.manual && !throttle && coupled < 970;
  const target = open || autoSlip ? 1 : 0;
  p.pedal += clamp(target - p.pedal, -dt * (v.manual ? 3.4 : 6), dt * 25);
  if (p.stalled && (input.clutch || !v.manual || !ratio) && throttle) {
    p.stalled = false;
    v.rpm = 925;
  }
  const cut = v.shiftTime > 0.075 && !v.manual;
  p.throttle += clamp(Number(throttle && !braking && !cut && !p.stalled) - p.throttle, -dt * 13, dt * 7);
  v.load = p.throttle;
  const idle = clamp((915 - v.rpm) * 0.47, 0, 86);
  const drag = 12 + 0.004 * v.rpm;
  const combustion = p.stalled ? 0 : Math.max(idle, p.throttle * btsTorque(v.rpm));
  const net =
    combustion * (1 - 0.42 * v.damage.engine) - (1 - p.throttle) * drag - (v.rpm > 6500 ? 60 : 0);
  const inertia = 0.19,
    conversion = 60 / (2 * Math.PI * inertia);
  const bite = open || autoSlip ? 0 : smoothstep(1 - p.pedal, 0.16, 0.91);
  const launch = !v.manual && throttle && coupled < 1600;
  const capacity = bite * (launch ? clamp((v.rpm - 1050) * 0.19, 0, 185) : 225);
  const transmitted = clamp(net + (v.rpm - coupled) * 0.6, -capacity, capacity);
  v.rpm = clamp(v.rpm + (net - transmitted) * dt * conversion, 0, 6620);
  if (v.manual && v.rpm < 480 && !open) p.stalled = true;
  if (p.stalled) {
    v.rpm = 0;
    v.load = 0;
    return 0;
  }
  if (!v.manual) v.rpm = Math.max(820, v.rpm);
  return (transmitted * ratio * 0.88) / (mass * wheel);
}

// Damped body modes. Front and rear contact patches sample the same road
// profile a wheelbase apart. Damaged dampers settle more slowly.
export function suspension(v: Driver, ax: number, ay: number, dt: number, gravel: boolean) {
  const p = v.drive;
  for (let i = 0; i < 4; i++) {
    const z = v.travel + (i % 2 ? -1.227 : 1.227),
      s = i < 2 ? -1 : 1;
    p.road[i] = gravel
      ? 0.009 * Math.sin(1.82 * z + s * 0.6) + 0.005 * Math.sin(4.3 * z + s) + 0.003 * Math.sin(9.2 * z)
      : 0;
  }
  const [fl, rl, fr, rr] = p.road;
  const damping = 1 - 0.31 * (v.damage.front + v.damage.rear);
  const pitch = -ax * 0.005 + (rl + rr - fl - fr) / 4.908;
  const roll = ay * 0.009 + (fr + rr - fl - rl) / 2.88;
  p.pitchRate += ((pitch - v.pitch) * 94 - 13 * damping * p.pitchRate) * dt;
  p.rollRate += ((roll - v.roll) * 81 - 11 * damping * p.rollRate) * dt;
  p.heaveRate += (((fl + fr + rl + rr) * 0.25 - p.heave) * 72 - 10 * damping * p.heaveRate) * dt;
  v.pitch += p.pitchRate * dt;
  v.roll += p.rollRate * dt;
  p.heave += p.heaveRate * dt;
}
