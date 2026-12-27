import type { Driver, Input } from './race';
export type KeyPosition = 'off' | 'on' | 'cranking' | 'running';
export type Switch = 'ignition' | 'left' | 'right' | 'hazard';
export function electrics() {
  return {
    key: 'running' as KeyPosition,
    check: 0,
    starter: 0,
    side: 0,
    hazard: false,
    returning: false,
    phase: 0,
    horn: false,
    handbrake: false,
  };
}

export function engineRuns(v: Driver) {
  return v.electric.key === 'running' && !v.drive.stalled;
}
export function keyAction(v: Driver) {
  const e = v.electric;
  if (e.key === 'off') return 'Ignition';
  if (e.key === 'cranking') return 'Starting';
  return engineRuns(v) ? 'Stop engine' : 'Start engine';
}
export function park(v: Driver) {
  Object.assign(v.electric, {
    key: 'off',
    check: 0,
    starter: 0,
    side: 0,
    returning: false,
    horn: false,
  });
  v.rpm = v.load = v.drive.throttle = 0;
  v.drive.stalled = false;
  v.drive.timer = 0;
}
export function operate(v: Driver, control: Switch, clutch = false) {
  const e = v.electric;
  if (control === 'ignition') {
    if (e.key === 'off') {
      e.key = 'on';
      e.check = 1.6;
    } else if (engineRuns(v) || e.key === 'cranking') park(v);
    else if (v.manual && v.gear !== 0 && !clutch) {
      v.drive.notice = 'Hold clutch';
      v.drive.timer = 1.3;
    } else {
      e.key = 'cranking';
      e.starter = 0.72;
      v.drive.timer = 0;
    }
    return;
  }
  if (control === 'hazard') e.hazard = !e.hazard;
  else if (e.key !== 'off' && !e.hazard) {
    const direction = control === 'left' ? -1 : 1;
    e.side = e.side === direction ? 0 : direction;
    e.returning = false;
  }
  e.phase = 0;
}
export function flashes(v: Driver, side: number) {
  const e = v.electric;
  return (e.hazard || e.side === side) && e.phase < 0.345;
}
export function electricalStep(v: Driver, input: Input, dt: number) {
  const e = v.electric;
  e.horn = !!input.horn && e.key !== 'off';
  e.handbrake = input.slide;
  e.phase = (e.phase + dt) % 0.69;
  e.check = Math.max(0, e.check - dt);
  if (e.side && !e.hazard) {
    if (v.steering * e.side > 0.43) e.returning = true;
    if (e.returning && v.steering * e.side < 0.11) {
      e.side = 0;
      e.returning = false;
    }
  }
  if (e.key === 'cranking') {
    if (v.manual && v.gear !== 0 && !input.clutch) {
      e.key = 'on';
      e.starter = 0;
      v.rpm = 0;
      v.drive.notice = 'Hold clutch';
      v.drive.timer = 1.3;
      return;
    }
    e.starter = Math.max(0, e.starter - dt);
    v.rpm = 240 + 36 * Math.sin(e.starter * 47);
    if (!e.starter) {
      e.key = 'running';
      v.drive.stalled = false;
      v.rpm = 1160;
    }
  }
}
export function warnings(v: Driver, high: boolean) {
  const e = v.electric,
    on = e.key !== 'off',
    test = on && e.check > 0,
    stopped = on && !engineRuns(v);
  return {
    left: flashes(v, -1),
    right: flashes(v, 1),
    battery: stopped,
    oil: stopped,
    brake: on && (test || e.handbrake),
    epc: on && (test || stopped || v.damage.engine > 0.01),
    coolant: on && (test || v.instruments.temp >= 105),
    fuel: on && (test || v.instruments.fuel < 0.12),
    high: on && high,
  };
}
