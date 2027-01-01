import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Texture } from 'three';
import { bakedShadow, decodeVisibility, floorSize } from '../src/app/rally/showroom/studio';
import { poloFinish, visibility } from '../src/app/rally/showroom/poloFinish';

it('matches the paint visibility stream to the original glTF and grounds each tyre',()=>{
  const file=readFileSync('public/rally/polo-studio.glb');
  const gltf=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
  const body=gltf.meshes.find((mesh:{name:string})=>mesh.name==='Coachwork_Black');
  const count=gltf.accessors[body.primitives[0].attributes.POSITION].count;
  expect(()=>decodeVisibility('AAAA')).toThrow('Invalid Polo bake size');
  const {body:visible,floor}=decodeVisibility(visibility);
  expect(visible.length).toBe(count);
  expect(visible.some(v=>v<130)).toBe(true);
  expect(visible.some(v=>v>245)).toBe(true);
  const plane=bakedShadow(floor);
  const alpha=plane.image.data as Uint8Array;
  const at=(x:number,z:number)=>alpha[4*(Math.floor((3-z)*floorSize/6)*floorSize+
    Math.floor((3+x)*floorSize/6))+3];
  for(const x of [-.719,.719])for(const z of [-1.227,1.227]){
    expect(at(x,z)).toBeGreaterThan(180);
    expect(at(x,z)).toBeGreaterThan(at(x*2,z));
  }
  expect(at(0,0)).toBeGreaterThan(at(0,-2.8));
  expect(at(-2.99,2.99)).toBe(0);
  plane.dispose();
});

it('uses the baked occlusion in paint and renders single-pass transparent glazing',()=>{
  const env=new Texture();
  const {paint,glass,lens,lighting}=poloFinish(env);
  expect(paint.aoNode).toBeTruthy();
  expect(paint.clearcoatRoughnessNode).toBeTruthy();
  for(const pane of [glass,lens]){
    expect(pane.forceSinglePass).toBe(true);
    expect(pane.depthWrite).toBe(false);
    expect(pane.opacityNode).toBeTruthy();
    expect(pane.colorNode).toBeTruthy();
  }
  for(const mode of [0,1,2])lighting(mode);
  for(const item of [paint,glass,lens,env])item.dispose();
});
