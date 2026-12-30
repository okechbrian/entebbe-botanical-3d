// node scripts/water-motion.mjs .data/moves
// CMU BVH -> pelvis-relative unit directions. No world translation or bone lengths.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AnimationMixer, Vector3 } from 'three';
import { BVHLoader } from 'three/examples/jsm/loaders/BVHLoader.js';

const cache = new Map();
function windowOf(id, first, last) {
  if (!cache.has(id)) {
    const {skeleton,clip} = new BVHLoader().parse(readFileSync(join(process.argv[2], id+'.bvh'),'utf8'));
    const root=skeleton.bones[0], mixer=new AnimationMixer(root);
    mixer.clipAction(clip).play();
    cache.set(id,{skeleton,root,mixer,times:clip.tracks[0].times});
  }
  const {skeleton,root,mixer,times}=cache.get(id);
  if(last >= times.length-1 || Math.abs(times[1]-1/120)>.00001) throw Error(id);
  const point=name=>skeleton.getBoneByName(name).getWorldPosition(new Vector3());
  const delta=(a,b)=>point(b).sub(point(a));
  const rows=[];
  for(let frame=first;frame<=last;frame+=4){
    mixer.setTime(times[frame]);
    root.updateMatrixWorld(true);
    const side=delta('RightUpLeg','LeftUpLeg').setY(0).normalize();
    const ahead=side.clone().cross(new Vector3(0,1,0));
    const row=[];
    function add(v) {
      v.normalize();
      row.push(v.dot(side),v.y,v.dot(ahead));
    }
    add(point('LeftArm').lerp(point('RightArm'),.5).sub(point('Hips')));
    for(const s of ['Left','Right']){
      for(const [a,b] of [['Arm','ForeArm'],['ForeArm','Hand'],['UpLeg','Leg'],['Leg','Foot']])
        add(delta(s+a,s+b));
    }
    if(!row.every(Number.isFinite)) throw Error(id+' '+frame);
    rows.push(row.map(n=>Math.round(n*10000)/10000));
  }
  return rows;
}

// Find a matching point one complete freestyle cycle later, then distribute
// residual drift across the loop to keep the wrist path continuous.
const strokes=windowOf('126_10',352,940);
let best=Infinity, start=0, count=0;
for(let i=0;i<70;i++)for(let n=45;n<=69;n++){
  let error=0;
  for(let j=0;j<4;j++) for(let k=0;k<27;k++)
    error+=(strokes[i+j][k]-strokes[i+n+j][k])**2;
  if(error<best){best=error;start=i;count=n;}
}
const swim=strokes.slice(start,start+count).map((row,i)=>row.map((v,c)=>
  Math.round((v+(strokes[start][c]-strokes[start+count][c])*i/count)*10000)/10000));
console.log('stroke frames',352+4*start,count*4,best);
const clips={
  swim,
  enter:windowOf('125_01',390,806),
  grab:windowOf('01_12',64,220),
  pull:windowOf('01_12',460,644),
  climb:windowOf('01_09',2152,2460),
  support:windowOf('01_09',3300,3460),
  reach:windowOf('127_23',22,82),
};
writeFileSync('src/lib/character/waterMotion.json',JSON.stringify(clips)+'\n');
