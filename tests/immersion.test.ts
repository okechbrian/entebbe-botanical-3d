import { expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import { swimmer, immerse, swimView } from '../src/lib/character/immersion';
import { lane, rimDistance } from '../src/lib/character/crossing';
import { sampleElevation } from '../src/lib/gis/projection';
import { gardensGIS } from '../src/lib/gis/data';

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

it('keeps submerged eyes inside the liner and lifts before hand contact on exit',()=>{
  const w=swimmer(), camera=new PerspectiveCamera();
  for(let i=0;i<90;i++){
    immerse(w,lane.x,lane.z,0,2,1/60);
    w.diving=true;
  }
  for(let i=0;i<130;i++){
    const x=lane.x+i*.035*Math.cos(lane.yaw),z=lane.z-i*.035*Math.sin(lane.yaw);
    immerse(w,x,z,0,2,1/60);
    camera.position.set(x+4,7,z);
    camera.lookAt(x,5,z);
    swimView(w,camera);
    if(camera.position.y<lane.water)expect(rimDistance(camera.position.x,camera.position.z)).toBeGreaterThan(0);
    if(rimDistance(x,z)<.65)expect(w.depth).toBe(0);
  }
  expect(w.diving).toBe(false);
  expect(w.available).toBe(false);
});

it('clears mapped trail geometry and disables immersion outside game play',()=>{
  for(let x=284;x<298;x++)for(let z=60;z<86;z++){
    if(rimDistance(x,z)>0) expect(sampleElevation(x,z,gardensGIS.elevationGrid)+.13).toBeLessThan(lane.water-1.5);
  }
  const w=swimmer();
  w.diving=true;
  immerse(w,lane.x,lane.z,0,2,.05,false);
  expect([w.depth,w.blend,w.wet,w.entry]).toEqual([0,0,0,0]);
  expect(w.available).toBe(false);
});
