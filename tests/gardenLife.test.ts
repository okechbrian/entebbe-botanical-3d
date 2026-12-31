import {expect,it} from 'vitest';
import {flight,habitatTile,tileSize} from '../src/lib/adventure/habitat';
import {advance,controls,spawn} from '../src/lib/adventure/motor';
import {order,site} from '../src/lib/adventure/fieldbook';
import {leafClump} from '../src/lib/geometry/understory';
import {createHardwoodCanopyGeometry, createMultiLobeCanopyGeometry,createPalmCrownGeometry} from '../src/lib/geometry/botanicalGeometries';
import {buildUgandanWildlifePlacements} from '../src/components/scene/UgandanWildlife3D';

it('keeps the same bounded plant patches across approaches to all five field sites',()=>{
  for(const id of order){
    const {x,z}=site(id);
    const a=Math.floor(x/tileSize),b=Math.floor(z/tileSize);
    const patch=habitatTile(a,b);
    expect(patch).toEqual(habitatTile(a,b));
    expect(patch.length).toBeGreaterThan(0);
    expect(patch.length).toBeLessThanOrEqual(160);
    expect(patch.every(p=>Number.isFinite(p.y)&&p.size>0)).toBe(true);
  }
});

it('builds finite meshes with valid indices, normals and leaf colours',()=>{
  const meshes=[createHardwoodCanopyGeometry(),createMultiLobeCanopyGeometry(),
    leafClump('broad'),leafClump('grass'),leafClump('sedge'),leafClump('flower')];
  for(const mesh of meshes)expect(mesh.attributes.color.count).toBe(mesh.attributes.position.count);
  for(const mesh of [...meshes,createPalmCrownGeometry()]){
    for(const name of ['position','normal'])expect(mesh.attributes[name].array.every(Number.isFinite)).toBe(true);
    if(mesh.index)expect(mesh.index.array.every(i=>i<mesh.attributes.position.count)).toBe(true);
    mesh.dispose();
  }
});

it('steers the flying animals along their flight paths and articulates the wings',()=>{
  for(const butterfly of [false,true]){
    const a=flight(2,1,butterfly),b=flight(2.001,1,butterfly);
    expect(Math.sin(a.yaw)*(b.x-a.x)+Math.cos(a.yaw)*(b.z-a.z)).toBeGreaterThan(0);
    expect(a.wing).not.toBe(flight(2.2,1,butterfly).wing);
    expect(flight(2,1,butterfly)).toEqual(a);
  }
});

it('uses longer sprint strides and stops footfalls when the ranger is blocked',()=>{
  function move(sprint:boolean){
    const p=spawn(),i=controls();
    i.forward=1;i.sprint=sprint;
    for(let j=0;j<300;j++)advance(p,i);
    const phase=p.stride;
    for(let j=0;j<50;j++)advance(p,i);
    expect(p.stride).toBe(phase);
    return p.travelled/phase;
  }
  expect(move(true)).toBeGreaterThan(move(false));
});

it('builds finite Ugandan wildlife & rainforest god-ray placements across Entebbe Botanical Gardens',()=>{
  const w=buildUgandanWildlifePlacements();
  expect(w.turacos.length).toBeGreaterThanOrEqual(6);
  expect(w.cranes.length).toBeGreaterThanOrEqual(4);
  expect(w.vervets.length).toBeGreaterThanOrEqual(6);
  expect(w.colobus.length).toBeGreaterThanOrEqual(4);
  expect(w.crocodiles.length).toBeGreaterThanOrEqual(3);
  expect(w.monitors.length).toBeGreaterThanOrEqual(2);
  expect(w.sunShafts.length).toBeGreaterThanOrEqual(10);
  for(const pt of [...w.vervets,...w.colobus,w.marabou,...w.monitors,...w.sunShafts]){
    expect(pt.every(Number.isFinite)).toBe(true);
  }
});
