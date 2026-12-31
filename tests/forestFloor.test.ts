import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { gardenZones, satelliteMeta } from '../src/lib/gis/data';
import { conditions } from '../src/lib/adventure/cycle';
import { canopyEnergy } from '../src/components/scene/UgandanWildlife3D';
import { floorMap, habitatAt, stampTrees, understory } from '../src/lib/geometry/forestFloor';

describe('Garden understory',()=>{
  it('exports both Blender meshes with surface normals and vertex colours',()=>{
    const bytes=readFileSync('public/models/forest-floor.glb');
    const glb=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    for(const name of ['Rosette','Liana']){
      const node=glb.nodes.find((n:{name:string})=>n.name===name);
      const [mesh]=glb.meshes[node.mesh].primitives;
      expect(Object.keys(mesh.attributes)).toEqual(expect.arrayContaining(['NORMAL','POSITION','COLOR_0']));
      expect(glb.accessors[mesh.indices].count/3).toBeLessThan(450);
    }
  });

  it('has distinct planting at all five habitat centres',()=>{
    expect(gardenZones).toHaveLength(5);
    for(const zone of gardenZones)expect(habitatAt(zone.center[0],zone.center[1])).toBe(zone.id);
    expect(understory.rainforest.density).toBeGreaterThan(understory.heritage_gate.density);
  });

  it('keeps shade at tree roots, clears old stamps and clips off-map canopies',()=>{
    const texture=floorMap();
    const {data,width }=texture.image;
    if(!(data instanceof Uint8Array))throw new Error('Expected byte floor map');
    const x=(satelliteMeta.minX+satelliteMeta.maxX)/2;
    const z=(satelliteMeta.minZ+satelliteMeta.maxZ)/2;
    const tree={x,z,scale:1,kind:'rainforest_fig'};
    stampTrees(texture,[tree,tree]);
    const center=(width+1)*width*2;
    expect(data[center]).toBeGreaterThan(160);
    expect(data[center+1]).toBe(255);
    expect(data[center+2]).toBeGreaterThan(data[center+18]);
    stampTrees(texture,[{...tree,x:satelliteMeta.minX}]);
    expect(data[center]).toBe(0);
    expect(data[center-4]).toBe(0);
    texture.dispose();
  });

  it('fades the canopy light under cloud and suppresses it in rain and darkness',()=>{
    const clear=canopyEnergy(conditions(0));
    expect(clear).toBeGreaterThan(.8);
    expect(canopyEnergy(conditions(80))).toBeLessThan(clear*.15);
    expect(canopyEnergy(conditions(140))).toBe(0);
    expect(canopyEnergy(conditions(450))).toBe(0);
  });
});
