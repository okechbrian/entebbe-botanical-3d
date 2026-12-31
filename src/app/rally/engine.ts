import { engineRuns, flashes } from './poloElectrics';
import { poloId, type Driver } from './race';

// Four cylinders fire twice per crank revolution. Use the 720 degree cycle
// as the fundamental to preserve small differences between cylinders.
export function btsSound(rpm: number, load: number, time: number) {
  const idle = Math.max(0, 1 - rpm / 1850);
  const cycle =
    (rpm / 120) * (1 + idle * (0.017 * Math.sin(time * 14.7) + 0.011 * Math.sin(time * 23.1)));
  return { cycle, firing: cycle * 4, highLift: load * Math.min(1, rpm / 4800) };
}

// Four-stroke engine with two firing events per revolution, an uneven
// exhaust pulse, resonant intake and filtered mechanical/tyre noise.
export function engineAudio() {
  const ctx = new AudioContext();
  const master = ctx.createGain(),
    cabin = ctx.createBiquadFilter(),
    limiter = ctx.createDynamicsCompressor();
  master.gain.value = 0;
  limiter.threshold.value = -13;
  limiter.ratio.value = 5;
  cabin.type = 'lowpass';
  cabin.connect(master).connect(limiter).connect(ctx.destination);
  function layer(type: BiquadFilterType, frequency: number, q: number) {
    const filter = ctx.createBiquadFilter(),
      gain = ctx.createGain();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.value = frequency;
    gain.gain.value = 0;
    filter.connect(gain).connect(cabin);
    return { filter, gain: gain.gain };
  }
  function motor(partials: number[], hz: number) {
    const osc = ctx.createOscillator(),
      bus = layer('lowpass', hz, 0.8);
    osc.setPeriodicWave(
      ctx.createPeriodicWave(new Float32Array(partials.length), new Float32Array(partials)),
    );
    osc.connect(bus.filter);
    osc.start();
    return { ...bus, osc };
  }
  const pipes = motor(
    [
      0, 0.28, 0.14, 0.22, 1, 0.22, 0.08, 0.06, 0.57, 0.08, 0.09, 0.03, 0.42, 0, 0.03, 0, 0.27, 0, 0, 0,
      0.17,
    ],
    760,
  );
  const intake = motor([0, 0.6, 0.47, 0.6, 0.32, 0.13, 0.24, 0.23, 0.05, 0.12], 1200);
  const gears = motor([0, 1, 0.12, 0.04], 3600);
  // A quieter stock exhaust, closed airbox resonance and mechanical valve noise.
  const btsExhaust = motor(
    [
      0, 0.11, 0.14, 0.09, 1, 0.05, 0.08, 0.04, 0.46, 0.02, 0.025, 0.013, 0.28, 0, 0.012, 0, 0.135, 0, 0,
      0, 0.068,
    ],
    500,
  );
  const manifold = motor(
    [0, 0.18, 0.62, 0.44, 0.35, 0.19, 0.2, 0.12, 0.09, 0.13, 0.09, 0.08, 0.05, 0.04],
    840,
  );
  manifold.filter.type = 'bandpass';
  manifold.filter.Q.value = 1.4;
  const valves = layer('bandpass', 2200, 1.5);
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const rainfall = layer('highpass', 1750, 0.45);
  noise.connect(rainfall.filter);
  noise.connect(valves.filter);
  const tyres = layer('bandpass', 680, 0.7),
    rush = layer('lowpass', 1200, 0.4),
    clunk = layer('bandpass', 195, 1.3),
    cityHum = layer('bandpass', 240, 0.65),
    canopyBreeze = layer('bandpass', 2450, 1.4);
  for (const bus of [tyres, rush, clunk, cityHum, canopyBreeze]) noise.connect(bus.filter);
  const horns = [405, 505].map((hz) => {
    const bus = motor([0, 1, 0.6, 0.42, 0.35, 0.14, 0.09], 2750);
    bus.osc.frequency.value = hz;
    return bus;
  });
  const starter = motor([0, 0.55, 1, 0.38, 0.25, 0.41, 0.18], 1300);
  const relay = layer('bandpass', 1620, 1.7);
  noise.connect(relay.filter);
  let blink = false;
  noise.start();
  let last = -1,
    impact = false;
  function smooth(p: AudioParam, value: number, t = 0.038) {
    p.setTargetAtTime(value, ctx.currentTime, t);
  }
  function silence() {
    master.gain.cancelScheduledValues(ctx.currentTime);
    smooth(master.gain, 0, 0.008);
  }
  function update(v: Driver, inside: boolean, rain: number, wet: number) {
    const { rpm, load, speed } = v;
    const splash = Math.max(...v.water) * Math.min(1, speed / 16);
    smooth(
      rainfall.gain,
      0.087 * rain + Math.min(speed / 32, 1) * wet * 0.08 + splash * 0.32,
      splash ? 0.024 : 0.14,
    );
    const polo = v.id === poloId;
    const electric = v.electric;
    const sounding = electric.horn && electric.key !== 'off';
    for (const horn of horns) smooth(horn.gain, sounding ? 0.172 : 0, 0.009);
    smooth(starter.osc.frequency, 66 + rpm * 0.15, 0.013);
    smooth(starter.gain, electric.key === 'cranking' ? 0.19 : 0, 0.019);
    const lit = flashes(v, -1) || flashes(v, 1);
    if (blink !== lit) {
      blink = lit;
      const now = ctx.currentTime;
      relay.filter.frequency.value = lit ? 1730 : 1040;
      relay.gain.cancelScheduledValues(now);
      relay.gain.setValueAtTime(inside ? 0.37 : 0.11, now);
      relay.gain.exponentialRampToValueAtTime(0.0001, now + 0.066);
    }
    const { cycle, firing, highLift } = btsSound(rpm, load, ctx.currentTime);
    smooth(btsExhaust.osc.frequency, cycle, 0.023);
    smooth(btsExhaust.gain, polo && engineRuns(v) ? 0.205 + 0.115 * load + 0.073 * highLift : 0);
    smooth(btsExhaust.filter.frequency, 184 + rpm * 0.063 + load * 238);
    smooth(manifold.osc.frequency, firing, 0.018);
    smooth(manifold.gain, polo && engineRuns(v) ? 0.021 + 0.091 * load + 0.18 * highLift : 0);
    smooth(manifold.filter.frequency, 425 + rpm * 0.062);
    smooth(valves.filter.frequency, 1320 + rpm * 0.21);
    smooth(valves.gain, polo && engineRuns(v) ? 0.006 + rpm * 0.000003 : 0);
    const rev = rpm / 60;
    const isBoxer = v.id === 2; // Subaru Forester XT unequal-length boxer rumble
    const isDiesel = v.id === 4 || v.id === 5; // Toyota 1KD-FTV 3.0 D-4D (HiAce & Prado)
    const flutter =
      1 + (isBoxer ? 0.022 : 0.008) * Math.sin(ctx.currentTime * (isBoxer ? 19 : 29)) * Math.min(1, 1600 / rpm);
    smooth(pipes.osc.frequency, rev * (isDiesel ? 0.42 : isBoxer ? 0.48 : 0.5) * flutter);
    smooth(pipes.gain, polo ? 0 : (isDiesel ? 0.23 : isBoxer ? 0.29 : 0.21) + 0.18 * load);
    smooth(pipes.filter.frequency, (isDiesel ? 210 : isBoxer ? 260 : 285) + rpm * 0.08 + load * 440);
    smooth(intake.osc.frequency, rev * (isDiesel ? 1.5 : 2) * (isBoxer ? 1.006 : 1.001));
    smooth(intake.gain, polo ? 0 : 0.03 + load * (isBoxer ? 0.17 : isDiesel ? 0.09 : 0.11));
    smooth(intake.filter.frequency, (isDiesel ? 320 : 400) + rpm * 0.19 + load * 600);
    smooth(gears.osc.frequency, 350 + speed * 45);
    smooth(gears.gain, (polo ? 0.005 : isBoxer ? 0.014 : 0.008) * Math.min(speed / 20, 1));
    const grit = (v.earth[0] + v.earth[1] + v.earth[2] + v.earth[3]) * .25;
    const scrub = v.slip + (v.skid - v.slip) * v.district;
    smooth(tyres.filter.frequency, 360 + grit * 360 + scrub * (1450 - grit * 920));
    smooth(tyres.gain, Math.min(1, speed / 14) * (.085 + .28 * scrub + .14 * grit));
    smooth(rush.gain, (polo ? 0.026 : 0.07) * load + 0.002 * speed);
    // Subtle zone-aware Entebbe ambient soundscape: breezy Botanical Gardens vs lively Kitooro town hum
    const inGardens = v.street?.garden ? 1 : 0;
    const townBuzz = Math.min(1, v.district * 1.15);
    const birdShimmer = 0.7 + 0.3 * Math.sin(ctx.currentTime * 3.1);
    smooth(canopyBreeze.gain, inGardens * (inside ? 0.012 : 0.032) * (1 - 0.5 * rain) * birdShimmer, 0.25);
    smooth(cityHum.gain, townBuzz * (inside ? 0.014 : 0.034), 0.25);
    smooth(cabin.frequency, inside ? (polo ? 1430 : 1900) : 5700);
    if ((last >= 0 && v.shiftCount > last) || (!impact && v.impact > 0)) {
      const now = ctx.currentTime;
      clunk.gain.cancelScheduledValues(now);
      clunk.gain.setValueAtTime(v.impact > 0 ? 0.94 : 0.48, now);
      clunk.gain.exponentialRampToValueAtTime(0.0001, now + (v.impact > 0 ? 0.33 : 0.16));
    }
    last = v.shiftCount;
    impact = v.impact > 0;
    smooth(master.gain, inside ? 0.48 : 0.56);
  }
  return { update, silence, resume: () => ctx.resume(), close: () => ctx.close() };
}
