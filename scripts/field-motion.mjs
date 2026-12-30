// Offline retargeting of CMU subjects 02 and 09 to the ranger's +Z-forward rig.
// node scripts/field-motion.mjs 02_01.bvh 02_03.bvh 09_01.bvh 02_04.bvh
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { Vector3, AnimationMixer } from 'three';
import { BVHLoader } from 'three/examples/jsm/loaders/BVHLoader.js';

function capture(path, torso = false) {
  const { skeleton, clip } = new BVHLoader().parse(readFileSync(path, 'utf8'));
  const root = skeleton.bones[0];
  const mixer = new AnimationMixer(root);
  mixer.clipAction(clip).play();
  const point = name => skeleton.getBoneByName(name).getWorldPosition(new Vector3());
  const frames = [];
  const times = clip.tracks[0].times;
  for (let i = 1; i < times.length - 1; i++) {
    mixer.setTime(times[i]);
    root.updateMatrixWorld(true);
    const delta = (a,b) => point(b).sub(point(a));
    const right = delta('RightUpLeg','LeftUpLeg').setY(0).normalize();
    const forward = right.clone().cross(new Vector3(0,1,0));
    const pitch = v => Math.atan2(-v.dot(forward), -v.y);
    const shoulders = delta('RightArm','LeftArm');
    const frame = [Math.atan2(-shoulders.dot(forward), shoulders.dot(right)),
      Math.atan2(shoulders.y, shoulders.dot(right)), point('Hips').y];
    for (const side of ['Left','Right']) {
      const segment = (a,b) => delta(side+a,side+b);
      const thigh = segment('UpLeg','Leg'), shin = segment('Leg','Foot');
      const arm = segment('Arm','ForeArm'), wrist = segment('ForeArm','Hand');
      frame.push(pitch(thigh), thigh.angleTo(shin), pitch(arm), arm.angleTo(wrist));
    }
    if (torso) {
      const back = point('LeftArm').lerp(point('RightArm'), .5).sub(point('Hips'));
      frame.push(Math.atan2(back.dot(forward), back.y));
    }
    if (traversal) {
      // A recovering arm can swing above the shoulder. Separate spread
      // from forward swing so a pitch wrap at +/-pi never flips the arm.
      for (const side of ['Left','Right']) {
        const arm = delta(side+'Arm',side+'ForeArm');
        const lateral = arm.dot(right) * (side==='Left'?1:-1);
        frame[side==='Left'?5:9] = Math.atan2(-arm.dot(forward),Math.hypot(lateral,arm.y));
        frame.push(Math.atan2(Math.max(0,lateral), Math.max(0,-arm.y)+.01));
      }
    }
    frames.push(frame);
  }
  return frames;
}
// Align the two captures to left mid-swing at zero and heel contact at pi/2.
// Remove vertical drift and symmetrically smooth each cyclic join.
function cycle(path,start,length) {
  const frames = capture(path);
  const source = frames.slice(start,start+length);
  if(source.length !== length) throw new Error('Unexpected capture length');
  const drift = frames[start+length][2] - source[0][2];
  source.forEach((row,i) => { row[2] -= drift*i/length; });
  const middle = source.reduce((s,row)=>s+row[2],0)/length;
  source.forEach(row => { row[2] = (row[2]-middle)*.051; });
  return Array.from({ length: 32 }, (_,i) => {
    const j = Math.round(i*length/32);
    return source[j].map((_,channel) => {
      let total = 0;
      for(let n=-3;n<=3;n++) total += (4-Math.abs(n))*source[(j+n+length)%length][channel];
      return Math.round(total/16*10000)/10000;
    });
  });
}
const traversal = process.argv[2] === '--traversal';
if (traversal || process.argv[2] === '--transitions') {
  // First and last retained rows after capture() discards BVH frame zero.
  // Non-looping windows have no wraparound filter at the ends.
  const windows = traversal ? {
    // Split at foot contact. Keep the tops of the flight arcs near phase .5.
    jump: ['127_21', 68, 132],
    land: ['127_21', 132, 212],
    vault: ['127_25', 56, 132],
    vaultLand: ['127_25', 132, 212],
    stumble: ['104_13', 48, 176],
    recover: ['104_13', 176, 332],
  } : {
    start: ['104_53', 88, 224],
    ease: ['16_08', 3, 99],
    stop: ['16_08', 67, 215],
    hardStop: ['127_05', 43, 211],
    pivotLeft: ['102_29', 400, 536],
    pivotRight: ['102_29', 544, 640],
    left: ['16_51', 36, 168],
    right: ['16_53', 12, 136],
    sprint: ['127_04', 282, 430],
    accelerate: ['16_55', 46, 166],
  };
  const output = {};
  for (const [name, [take, first, last]] of Object.entries(windows)) {
    const file = join(process.argv[3], take + '.bvh');
    const raw = readFileSync(file);
    if (!/Frame Time:\s+0?\.00833/.test(raw.toString())) throw Error('Expected 120 Hz ' + take);
    const frames = capture(file, true);
    if (last + 2 >= frames.length) throw Error('Incomplete ' + take);
    const reference = frames.slice(first,last+1).reduce((sum,row)=>sum+row[2],0)/(last-first+1);
    const rows = [];
    for (let i=first; i<=last; i+=4) {
      rows.push(frames[i].map((_,c) => {
        let value = 0;
        for(let k=-2;k<=2;k++) value += frames[i+k][c] * (3-Math.abs(k)) / 9;
        if (c===2) {
          // The motor supplies flight height. Only retain local compression.
          const origin = name === 'recover' ? frames[48][2] : traversal ? frames[first][2] : reference;
          value = name === 'jump' || name === 'vault' ? 0 : (value-origin)*.051;
        }
        if (!Number.isFinite(value)) throw Error('Invalid joint ' + take);
        return Math.round(value * 10000) / 10000;
      }));
    }
    output[name] = rows;
    console.log(name,createHash('sha256').update(raw).digest('hex'));
  }
  writeFileSync(traversal ? 'src/lib/character/traversal.json' : 'src/lib/character/transitions.json', JSON.stringify(output)+'\n');
  process.exit(0);
}
const walk = cycle(process.argv[2],99,132);
const jog = cycle(process.argv[3],25,94);
// Fast run: one complete left recovery through the next, at 120 Hz.
const fast = cycle(process.argv[4],54,88);
// Keep the jump non-looping. Apex is frame 144, touchdown about 181.
// Discard hip translation: physics owns both travel and jump height.
const take = capture(process.argv[5]);
const jump = Array.from({length: 41}, (_,i)=>{
  const row = take[104 + i*2].slice();
  row[2] = 0;
  return row.map(value=>Math.round(value*10000)/10000);
});
writeFileSync('src/lib/character/fieldMotion.json',JSON.stringify({walk,jog,fast,jump})+'\n');
