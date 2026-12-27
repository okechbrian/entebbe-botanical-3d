import { MathUtils } from 'three';
import { rideSetup } from './kitooroDrive';
import type { Driver, Input } from './race';

const { clamp, smoothstep } = MathUtils;

// Real 2006 VW Polo 9N3 1.6 BTS Aisin 09G (AQ250) 6-speed Tiptronic automatic gearset.
// Ratios include the 3.867 final drive.
const finalDrive = 3.867;
export const btsRatios = [0, 4.148, 2.37, 1.556, 1.155, 0.859, 0.686].map((r) => r * finalDrive);
const reverseRatio = 3.394 * finalDrive;
const mass = 1155, // 1.6 BTS 6AT kerb weight (+25 kg over manual for 09G gearbox)
  wheel = 0.298;

// 1.6 16V BTS (77 kW / 105 PS @ 5600 rpm, 153 Nm @ 3800 rpm)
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
    pedal: 0, // Torque-converter slip indicator (0 = locked, 1 = open/idle)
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

/** Toggle between Drive (D, automatic 1-6) and Tiptronic sequential manual (M1-M6). */
export function mode(v: Driver) {
  v.manual = !v.manual;
  const p = v.drive;
  p.timer = 0;
  if (v.manual) {
    if (v.reverse > 0.32) v.gear = -1;
    else if (v.gear <= 0) v.gear = 1;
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

/** Clutchless Tiptronic + / - sequential gear selector across R, N, 1..6. */
export function selectGear(v: Driver, direction: 1 | -1, _pressed = true) {
  if (v.shiftTime > 0) return false;
  const next = v.gear + direction;
  if (next > 6 || next < -1) return false;
  if ((next < 0 && Math.abs(v.forward) > 0.5) || (next > 0 && v.forward < -0.5)) {
    return notice(v, 'Stop first');
  }
  if (next > 0 && shaft(v.forward, btsRatios[next]) > 6450) {
    return notice(v, 'RPM too high');
  }
  v.drive.timer = 0;
  v.manual = true;
  v.reverse = next < 0 ? 1 : 0;
  engage(v, next);
  return true;
}

function engage(v: Driver, next: number) {
  v.shiftDirection = Math.sign(next - v.gear);
  v.gear = next;
  v.shiftCount++;
  v.shiftTime = 0.24; // Crisp 09G Tiptronic hydraulic shift
}

const shaft = (speed: number, ratio: number) => (speed * ratio * 60) / (2 * Math.PI * wheel);

export const gearLabel = (v: Driver) =>
  v.gear < 0 || v.reverse > 0.32 ? 'R' : v.gear === 0 ? 'N' : String(v.gear);

/**
 * 2006 Polo 1.6 BTS + Aisin 09G 6-speed Tiptronic torque-converter automatic simulation.
 * Fluid coupling prevents stalling, multiplies low-speed launch torque, and locks up cleanly.
 */
export function btsDrive(v: Driver, input: Input, speed: number, dt: number) {
  const p = v.drive;
  p.timer = Math.max(0, p.timer - dt);
  v.shiftTime = Math.max(0, v.shiftTime - dt);
  p.stalled = false; // Hydraulic torque converter cannot stall the engine

  if (v.manual) {
    v.reverse = v.gear < 0 ? 1 : 0;
  } else {
    // Holding brake from speed stops the car smoothly without selecting Reverse until released & pressed again.
    if (!input.brake) p.stopLatch = false;
    else if (speed > 0.45) p.stopLatch = true;
    v.reverse = input.brake && !input.gas && speed < 0.35 && !p.stopLatch ? v.reverse + dt : 0;
  }

  if (v.electric.key !== 'running') {
    v.braking = input.slide || input.brake;
    p.pressure += clamp(Number(input.brake) - p.pressure, -dt * 14, dt * 12);
    if (!v.manual) v.reverse = 0;
    v.load = p.throttle = 0;
    p.pedal = 1;
    return 0;
  }

  const backwards = v.reverse > 0.32;
  const braking = input.brake && (v.manual || !backwards);
  const throttle = v.manual ? input.gas : backwards || input.gas;
  v.braking = braking || input.slide;
  p.pressure += clamp(Number(braking) - p.pressure, -dt * 14, dt * 12);

  // Automatic D-mode shifting across 6 speeds, plus Tiptronic safety auto-downshift at a stop & redline guard
  if (!v.shiftTime) {
    if (!v.manual) {
      const rpm = shaft(speed, btsRatios[Math.max(1, v.gear)]);
      if (backwards) v.gear = 1;
      else if (v.gear < 6 && rpm > 6050) engage(v, v.gear + 1);
      else if (v.gear > 1 && rpm < (throttle ? 2400 : 1500)) engage(v, v.gear - 1);
    } else if (v.gear > 1 && speed < 1.2 && !throttle) {
      // Real VW 09G Tiptronic automatically returns to 1st when coming to a halt
      engage(v, 1);
    }
  }

  const ratio = backwards ? -reverseRatio : btsRatios[Math.max(0, v.gear)];
  const coupled = shaft(speed, ratio);
  const neutral = ratio === 0;
  const shifting = v.shiftTime > 0.08;

  // Torque-converter slip (0 = locked up, 1 = fully open/neutral)
  const converterSlip = neutral || shifting ? 1 : !throttle && coupled < 920 ? 1 : 0;
  p.pedal += clamp(converterSlip - p.pedal, -dt * 7, dt * 22);

  const cut = v.shiftTime > 0.06;
  p.throttle += clamp(Number(throttle && !braking && !cut) - p.throttle, -dt * 13, dt * 8);
  v.load = p.throttle;

  const idle = clamp((860 - v.rpm) * 0.5, 0, 86);
  const drag = 12 + 0.004 * v.rpm;
  const combustion = Math.max(idle, p.throttle * btsTorque(v.rpm));
  const net =
    combustion * (1 - 0.42 * v.damage.engine) - (1 - p.throttle) * drag - (v.rpm > 6500 ? 60 : 0);

  const inertia = 0.19,
    conversion = 60 / (2 * Math.PI * inertia);

  const lockup = neutral || shifting ? 0 : smoothstep(1 - p.pedal, 0.12, 0.88);
  const launching = throttle && Math.abs(coupled) < 1950;
  // Torque converter multiplies torque slightly off the line (~1.16x) before locking up
  const multiplier = launching ? MathUtils.lerp(1.16, 1.0, clamp(Math.abs(coupled) / 1950, 0, 1)) : 1.0;
  const capacity = lockup * (launching ? clamp((v.rpm - 920) * 0.21, 0, 205) : 230);
  const transmitted = clamp(net + (v.rpm - coupled) * 0.62, -capacity, capacity);

  v.rpm = clamp(v.rpm + (net - transmitted) * dt * conversion, 820, 6600);
  return (transmitted * multiplier * ratio * 0.86) / (mass * wheel);
}

// Damped body modes. Front and rear contact patches sample the same road
// profile a wheelbase apart. Damaged dampers settle more slowly.
export function suspension(v: Driver, ax: number, ay: number, dt: number, gravel: boolean, front=1.227, rear=1.227, halfTrack=.72) {
  const p = v.drive;
  for (let i = 0; i < 4; i++) {
    const z = v.travel + (i % 2 ? -rear : front),
      s = i < 2 ? -1 : 1;
    const texture = gravel
      ? 0.009 * Math.sin(1.82 * z + s * 0.6) + 0.005 * Math.sin(4.3 * z + s) + 0.003 * Math.sin(9.2 * z)
      : .0025*Math.sin(1.26*z+s*.4) + .0016*Math.sin(3.8*z+s);
    p.road[i] = MathUtils.lerp(texture, v.bumps[i], v.district);
  }
  const [fl, rl, fr, rr] = p.road;
  const damping = 1 - 0.31 * (v.damage.front + v.damage.rear);
  const pitch = -ax * 0.005 + (rl + rr - fl - fr) / (2*(front+rear));
  const setup = rideSetup(v.id);
  const tune = (base: number, local: number) => MathUtils.lerp(base, local, v.district);
  const roll = ay * tune(.009, .012 * setup.height) + (fr + rr - fl - rl) / (4*halfTrack);
  const spring = setup.spring;
  const damper = setup.damping;
  const heave = (fl + fr + rl + rr) * .25;
  p.pitchRate += ((pitch - v.pitch) * tune(94, spring) - tune(13, damper) * damping * p.pitchRate) * dt;
  p.rollRate += ((roll - v.roll) * tune(81, spring * .87) - tune(11, damper * .87) * damping * p.rollRate) * dt;
  // Rebound is more tightly controlled than compression.
  const rebound = p.heaveRate < 0 ? 1.12 : .84;
  p.heaveRate += ((heave - p.heave) * tune(72, spring * .91) -
    tune(10, damper * rebound) * damping * p.heaveRate) * dt;
  v.pitch += p.pitchRate * dt;
  v.roll += p.rollRate * dt;
  p.heave += p.heaveRate * dt;
}
