import { expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import { swimmer, immerse, swimView, finds } from '../src/lib/character/immersion';
import { lane, rimDistance, lakeBed, lakeDepth, crossingHeight, toWorld } from '../src/lib/character/crossing';

it('dives and resurfaces independently of render rate, then dries gradually',()=>{
  for(const hz of [20,60,120]){
    const w=swimmer();
    const tick=(x=lane.x)=>immerse(w,x,lane.z,0,2,1/hz);
    tick();
    expect(w.entry).toBe(1);
    expect(w.available).toBe(true);
    w.diving=true;
    for(let i=0;i<hz;i++)tick();
    expect(w.depth).toBeCloseTo(.9864,3);
    expect(w.wet).toBeGreaterThan(.99);
    w.diving=false;
    tick();
    expect(w.tilt).toBeLessThan(0);
    for(let i=0;i<hz;i++)tick();
    expect(w.depth).toBeLessThan(.02);
    for(let i=0;i<hz*10;i++)tick(0);
    expect(w.wet).toBeCloseTo(.52,2);
    expect(w.blend).toBe(0);
  }
});

it('keeps submerged eyes above the bed and resurfaces on the sloped bank',()=>{
  const w=swimmer(), camera=new PerspectiveCamera();
  for(let i=0;i<90;i++){
    immerse(w,lane.x,lane.z,0,2,1/60);
    w.diving=true;
  }
  for(let i=0;i<300;i++){
    const x=lane.x-i*.035*Math.cos(lane.yaw),z=lane.z+i*.035*Math.sin(lane.yaw);
    immerse(w,x,z,0,2,1/60);
    camera.position.set(x+4,7,z);
    camera.lookAt(x,5,z);
    swimView(w,camera);
    if(camera.position.y<lane.water)expect(camera.position.y).toBeGreaterThan(lakeBed(rimDistance(camera.position.x,camera.position.z),2));
    if(rimDistance(x,z)<.65)expect(w.depth).toBe(0);
  }
  expect(w.diving).toBe(false);
  expect(w.available).toBe(false);
});

it('descends continuously from dry land into wading and deep water',()=>{
  let previous=3;
  for(let i=-800;i<900;i++){
    const d=i/100,bed=lakeBed(d,3);
    expect(previous-bed).toBeGreaterThanOrEqual(-1e-8);
    expect(previous-bed).toBeLessThan(.012);
    expect(crossingHeight(d,3)).toBeGreaterThanOrEqual(bed);
    previous=bed;
  }
  expect(lakeDepth(1)).toBeLessThan(.5);
  expect(lakeDepth(6)).toBeGreaterThan(2.5);
});

it('disables immersion outside gameplay',()=>{
  const w=swimmer();
  w.diving=true;
  immerse(w,lane.x,lane.z,0,2,.05,false);
  expect([w.depth,w.blend,w.wet,w.entry]).toEqual([0,0,0,0]);
  expect(w.available).toBe(false);
});

it('requires a dive for each distinct discovery and clears the dive on leaving',()=>{
  const w=swimmer();
  for(const {world:p} of finds)immerse(w,p.x,p.z,0,1,.05);
  expect(w.found).toBe(0);
  w.diving=true;
  for(const [i,{world:p}] of finds.entries()){
    for(let n=0;n<12;n++)immerse(w,p.x,p.z,0,1,.05);
    expect(w.found).toBe(2**(i+1)-1);
    expect(w.notice).toBe(finds[i].name);
  }
  const land=toWorld(-11,0);
  immerse(w,land.x,land.z,0,1,.05);
  expect(w.depth).toBe(0);
  expect(w.found).toBe(7);
});
