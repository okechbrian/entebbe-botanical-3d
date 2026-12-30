import { createVest, simulateVest } from './rangerVest';
import type { SkinnedMesh } from 'three';
import type { AutoRiggedHumanoid, AutoRigPoseInput } from './autoRigHumanoid';

function spring() {
  return { value: 0, velocity: 0 };
}

export function createPerformance(meshes: SkinnedMesh[]) {
  const channels = new Map<string, {weights: number[]; index: number}[]>();
  for (const mesh of meshes) {
    const weights = mesh.morphTargetInfluences;
    if (!weights || !mesh.morphTargetDictionary) continue;
    for (const [name,index] of Object.entries(mesh.morphTargetDictionary)) {
      const list = channels.get(name) ?? [];
      list.push({weights,index});
      channels.set(name,list);
    }
  }
  if (!channels.has('Blink') || !channels.has('Billow')) return null;
  function write(name: string, value: number) {
    const targets = channels.get(name);
    if (!targets) return;
    const weight = Math.min(1, Math.max(0, value));
    for (const target of targets) target.weights[target.index] = weight;
  }
  return { write, time: 0, blinkAt: 2.3, blinkIndex: 0, focus: 0, wonder: 0,
    smile: 0, glance: 0, cheeks: 0, knit: 0, flare: 0, respiration: 0, hair: spring(), vest: createVest(), lift: spring() };
}

// Substep the spring to keep hair and cloth stable through long frames.
function follow(state: ReturnType<typeof spring>, goal: number, frequency: number, dt: number) {
  const steps = Math.ceil(dt * 120);
  const h = dt / steps;
  for (let i=0; i<steps; i++) {
    state.velocity += ((goal-state.value)*frequency*frequency - 1.38*frequency*state.velocity)*h;
    state.value += state.velocity*h;
  }
  return state.value;
}

const intervals = [3.67, 2.92, 4.51, 2.38, 3.24];

function hand(write: (name: string, value: number) => void, left: boolean, curl: number) {
  // Interpolate through the bent mid-pose to preserve finger length.
  write(left ? 'LeftHalf' : 'RightHalf', 1 - Math.abs(2*curl - 1));
  write(left ? 'LeftGrip' : 'RightGrip', 2*curl - 1);
}

export function animatePerformance(rig: AutoRiggedHumanoid, input: AutoRigPoseInput) {
  const p = rig.performance;
  if (!p || input.dt <= 0) return;
  const dt = Math.min(.075, input.dt);
  p.time += dt;
  const {write,time} = p;
  const beat = Math.sin(rig.stridePhase);
  const move = rig.curMoveBlend * (1-rig.curSitBlend);
  const run = rig.curRunBlend * move;
  const air = rig.curJumpBlend;
  const slide = rig.curSlideBlend;
  const turn = Math.max(-1,Math.min(1,(input.lateralVelocity ?? 0)/4));
  const landing = Math.sin(Math.PI * rig.landing / .21);
  const awe = input.expression === 'wildlife_awe' ? 1 : 0;
  const thrill = Math.max(air, input.expression === 'jump_thrill' ? 1 : 0);
  const intent = Math.max(run*.85, slide, input.expression === 'sprint_focus' ? .85 : 0);
  const ease = 1 - Math.exp(-8*dt);
  p.focus += (intent*(1-awe) - p.focus)*ease;
  p.wonder += (Math.max(awe,thrill*.8) - p.wonder)*ease;
  const relaxed = input.expression === 'curious_smile' ? .53 : .36;
  const smile = (relaxed+.13*Math.sin(time*1.5))*(1-intent)*(1-awe);
  p.smile += (Math.max(smile,thrill*.7)-p.smile)*ease;
  const blinkTime = time - p.blinkAt;
  const blink = Math.max(0, Math.min(1, blinkTime/.064, (.195-blinkTime)/.11));
  if (blinkTime > .195) p.blinkAt += intervals[p.blinkIndex++ % intervals.length];
  // Fixate between short saccades. Let the gaze lead a turn, and hold
  // on the subject during an encounter even while breathing or blinking.
  const scan = Math.sin(time*1.19) + .41*Math.sin(time*2.07);
  const fixation = scan > .67 ? .46 : scan < -.63 ? -.39 : 0;
  const glance = (turn*.84 + (1-move)*fixation)*(1-p.wonder);
  p.glance += (glance-p.glance)*(1-Math.exp(-17*dt));
  write('Blink',blink);
  write('GlanceLeft',p.glance);
  write('GlanceRight',-p.glance);
  write('Focus',p.focus*(1-blink)*(1-p.wonder));
  write('BrowLift',p.wonder*(1-blink));
  write('Smile',p.smile);
  // Keep the breath continuous when the stride wraps or the ranger stops.
  // Cheeks follow the mouth, brows settle more slowly than the eyelids.
  p.respiration = (p.respiration + dt*(2.9+2.6*run)) % (2*Math.PI);
  const inhale = .5+.5*Math.sin(p.respiration);
  const exertion = Math.max(run,slide,landing*.7);
  p.cheeks += (p.smile*.92-p.cheeks)*(1-Math.exp(-6*dt));
  p.knit += (p.focus*(1-p.wonder)-p.knit)*(1-Math.exp(-10*dt));
  p.flare += ((.16+.8*exertion+.13*p.wonder)*inhale-p.flare)*(1-Math.exp(-11*dt));
  write('CheekLift',p.cheeks);
  write('BrowKnit',p.knit);
  write('NoseFlare',p.flare);
  write('Breath',.15+.36*p.wonder+(.19+.28*run)*inhale);

  const open = Math.max(air,slide*.75, input.balance ?? 0);
  const curl = (.21+.17*move+.42*run)*(1-open);
  const swing = .085*beat*move*(1-open);
  hand(write,true,curl+swing);
  hand(write,false,curl-swing);
  write('Spread',open*.85);
  const hair = follow(p.hair,-.83*turn+.28*beat*move+.06*Math.sin(time*1.8),17,dt);
  const lift = follow(p.lift,.35*run+.54*air+.75*landing+.22*Math.abs(rig.impulse),19,dt);
  const hem = simulateVest(p.vest, dt, turn, beat, move, lift, rig.curSitBlend, write);
  write('HairLeft',hair);
  write('HairRight',-hair);
  write('HairLift',lift);
  write('HemLeft',hem);
  write('HemRight',-hem);
  write('Billow',(.04+.32*lift+.075*move*beat*beat)*(1-rig.curSitBlend));
}
