import { swimmer, immerse } from '../src/lib/character/immersion';
import { expect, it } from 'vitest';
import * as T from 'three';
import { autoRigStaticHumanoidScene, poseAutoRiggedHumanoid } from '../src/lib/character/autoRigHumanoid';
import { crossingSpeed, lane, rimDistance } from '../src/lib/character/crossing';
import { advance, controls, ground, origin, spawn } from '../src/lib/adventure/motor';
import { createGait, poseExplorer } from '../src/lib/adventure/rangerPose';
import { gardensGIS } from '../src/lib/gis/data';
import { getLaneWorldXZ, samplePolylineAtProgress } from '../src/lib/gis/splineMath';
import { generateEdgeFeatures } from '../src/lib/runner/edgeFeatures';
import { evaluateParkHydrology, FALLBACK_TELEMETRY } from '../src/lib/weather/hydrology';
import { walkGarden } from '../src/lib/gis/freeRoam';
import clips from '../src/lib/character/waterMotion.json';

function ranger(){
  const root=new T.Group();
  root.add(new T.Mesh(new T.BoxGeometry()));
  return autoRigStaticHumanoidScene(root)!;
}
const idle={speed:0,isJumping:false,isSliding:false,elapsedTime:0,dt:1/60};
const edge=gardensGIS.edges.find(e=>e.id===lane.edge)!;

it('keeps the whole three-lane course reachable in both directions',()=>{
  const features=generateEdgeFeatures(edge);
  expect(features.obstacles).toEqual([]);
  expect(features.seeds).toHaveLength(9);
  for(const offset of [-1,0,1])for(const reverse of [false,true]){
    const rig=ranger(), actions=new Set();
    const points=reverse?[...edge.points].reverse():edge.points;
    for(let n=0;n<=500;n++){
      const sample=samplePolylineAtProgress(points,n/500);
      const [x,z]=getLaneWorldXZ(sample,offset);
      const rim=rimDistance(x,z);
      const speed=crossingSpeed(rim,15);
      poseAutoRiggedHumanoid(rig,{...idle,rim,speed,dt:.1/speed});
      actions.add(rig.surfaceMotion.last);
      expect(rig.skeleton.bones.every(b=>Math.abs(b.quaternion.length()-1)<1e-5)).toBe(true);
    }
    for(const take of ['enter','swim'])expect(actions.has(take)).toBe(true);
    expect(rig.surfaceMotion.last).toBe('');
  }
});

it('crosses the marked water and returns to dry ground through Story and Explore movement',()=>{
  const hydro=evaluateParkHydrology(FALLBACK_TELEMETRY,'clear_dry');
  const p=spawn(), i=controls(), rig=ranger(), gait=createGait();
  const start={x:lane.x-14*Math.sin(lane.yaw),z:lane.z-14*Math.cos(lane.yaw)};
  let pos=start;
  p.x=start.x-origin.x;p.z=start.z-origin.z;p.y=ground(p.x,p.z);
  p.facing=lane.yaw;p.yaw=Math.PI-lane.yaw;
  i.forward=1;
  const actions=new Set();
  for(let n=0;n<1200;n++){
    advance(p,i,hydro);advance(p,i,hydro);
    gait.speed=Math.hypot(p.vx,p.vz);
    poseExplorer(rig,p,gait,1/60);
    actions.add(rig.surfaceMotion.last);
    const rim=rimDistance(pos.x,pos.z);
    pos=walkGarden(pos.x,pos.z,Math.sin(lane.yaw),Math.cos(lane.yaw),crossingSpeed(rim,4),1/60,hydro);
  }
  expect(pos.z).toBeGreaterThan(lane.z+11);
  expect(p.z+origin.z).toBeGreaterThan(lane.z+11);
  expect(actions).toEqual(new Set(['','enter','swim']));
});

it('keeps palm contact over a root',()=>{
  const rig=ranger(),d=.28,h=-.53;
  for(let i=0;i<18;i++)poseAutoRiggedHumanoid(rig,{...idle,vault:true,contact:{distance:d,height:h},isJumping:true,jumpPhase:.5});
  for(const side of [1,-1]){
    const forearm=side===1?rig.leftForeArm:rig.rightForeArm;
    const hand=forearm.localToWorld(new T.Vector3(side*.18,-.20,.01));
    expect(hand.distanceTo(new T.Vector3(side*.235,h+.025,d))).toBeLessThan(.06);
  }
});
it('keeps the stroke cyclic and retargeted without root motion',()=>{
  for(const rows of Object.values(clips))for(const row of rows){
    expect(row.length===27 && row.every(Number.isFinite)).toBe(true);
  }
  const rig=ranger();
  rig.surfaceMotion.stroke=.999;
  poseAutoRiggedHumanoid(rig,{...idle,rim:3,speed:2});
  expect(rig.surfaceMotion.stroke).toBeLessThan(.02);
  expect(rig.hips.rotation.x).toBeGreaterThan(1.2);
  poseAutoRiggedHumanoid(rig,idle);
  expect(rig.surfaceMotion.last).toBe('');
  expect(rig.hips.rotation.x).toBeCloseTo(0,6);
});

it('closes the full approach gap before loading either Story ledge',()=>{
  for(const direction of [-1,1]){
    const face=direction===1?-23:-10;
    const p=spawn(), i=controls(), rig=ranger(), gait=createGait();
    Object.assign(p,{stage:3,z:face-.9*direction,x:0,y:0,grounded:true,facing:direction===1?.6:Math.PI-.6});
    i.interact=true;
    let frames=0;
    for(let tick=0;tick<144;tick++){
      advance(p,i);
      poseExplorer(rig,p,gait,1/120);
      if(p.climb<.28 || p.climb>.54) continue;
      frames++;
      expect(Math.cos(p.facing)).toBeCloseTo(direction);
      for(const side of [1,-1]){
        const arm=side===1?rig.leftForeArm:rig.rightForeArm;
        const palm=arm.localToWorld(new T.Vector3(.18*side,-.2,.01));
        expect(palm.distanceTo(new T.Vector3(.235*side,2.025-p.y,(face-p.z)*direction))).toBeLessThan(.06);
      }
    }
    expect(frames).toBeGreaterThan(30);
    expect(p.grounded).toBe(true);
  }
});

it('blends submerged pulls, kicks and glides without contaminating freestyle',()=>{
  const diving=ranger(),surface=ranger();
  let spread=0,glide=0,kick=0;
  for(let i=0;i<240;i++){
    const input={...idle,speed:2,rim:3};
    poseAutoRiggedHumanoid(surface,input);
    poseAutoRiggedHumanoid(diving,{...input,swimDepth:Math.min(i/30,1),swimTilt:i<30?.27:0});
    const {underwater:p,sample}=diving.surfaceMotion;
    expect(sample).toEqual(surface.surfaceMotion.sample);
    expect(diving.skeleton.bones.every(b=>Math.abs(b.quaternion.length()-1)<1e-5)).toBe(true);
    if(i<30)continue;
    spread=Math.max(spread,p[3]-p[15]);
    kick=Math.max(kick,p[12]-p[24]);
    glide=Math.max(glide,Math.min(p[5],p[17],-p[11],-p[23]));
  }
  expect(spread).toBeGreaterThan(1.4);
  expect(kick).toBeGreaterThan(.9);
  expect(glide).toBeGreaterThan(.96);
});

it('can collect all three finds along the centre trail in either direction',()=>{
  for(const reverse of [false,true]){
    const w=swimmer(),points=reverse?[...edge.points].reverse():edge.points;
    for(let i=0;i<=500;i++){
      const p=samplePolylineAtProgress(points,i/500);
      if(w.available)w.diving=true;
      immerse(w,p.x,p.z,p.heading,2.55,.04);
    }
    expect(w.found).toBe(7);
    expect(w.depth).toBe(0);
  }
});
