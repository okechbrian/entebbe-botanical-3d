import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as T from 'three';
import {sectorFor,turntable} from '../src/app/rally/showroom/turntable';
import {views} from '../src/app/rally/showroom/studio';

const target=new T.Vector3().fromArray(views[0].target);
const eye=(degrees:number,radius=7.2)=>new T.Vector3().setFromSphericalCoords(
  radius,T.MathUtils.degToRad(90-views[0].elevation),T.MathUtils.degToRad(degrees)).add(target);

it('selects every turntable sector and restores full detail on zoom and manual tilt',()=>{
  for(let i=0;i<16;i++){
    expect(sectorFor(eye(i*22.5+1),target)).toBe(i);
    expect(sectorFor(eye(i*22.5+1,10.416),target)).toBe(i);
  }
  expect(sectorFor(eye(12,6),target)).toBe(-1);
  expect(sectorFor(eye(12,12),target)).toBe(-1);
  expect(sectorFor(eye(12).setY(3),target)).toBe(-1);
  for(const view of views.slice(1))expect(sectorFor(eye(0),new T.Vector3().fromArray(view.target))).toBe(-1);
});

it('matches the current GLB, reduces the exterior workload and restores every original index',()=>{
  const file=readFileSync('public/rally/polo-studio.glb');
  const end=20+file.readUInt32LE(12);
  const doc=JSON.parse(file.toString('utf8',20,end));
  const model=new T.Group();
  const originals=new Map<string,Uint16Array>();
  for(const node of doc.nodes){
    const primitive=doc.meshes[node.mesh].primitives[0];
    const index=doc.accessors[primitive.indices];
    const view=doc.bufferViews[index.bufferView];
    const offset=file.byteOffset+end+8+(view.byteOffset||0)+(index.byteOffset||0);
    const raw=new Uint16Array(file.buffer,offset,index.count);
    const geo=new T.BufferGeometry();
    geo.setIndex(new T.BufferAttribute(raw,1));
    const mat=new T.MeshBasicMaterial();
    mat.transparent=['Glass','Lens'].includes(doc.materials[primitive.material].name);
    const mesh=new T.Mesh(geo,mat);
    mesh.name=T.PropertyBinding.sanitizeNodeName(node.name);
    if(!mat.transparent)originals.set(mesh.name,raw);
    model.add(mesh);
  }
  const resources=new Set<T.BufferGeometry>();
  const update=turntable(model,resources);
  expect(resources.size).toBe(originals.size);
  const all=Array.from(originals.values()).reduce((n,a)=>n+a.length,0);
  for(let i=0;i<16;i++){
    update(eye(i*22.5+2),target);
    let total=0;
    for(const child of model.children){
      const g=(child as T.Mesh).geometry;
      if(!originals.has(child.name))continue;
      const {start,count}=g.drawRange;
      expect(start+count).toBeLessThanOrEqual(g.index!.count);
      expect(count%3).toBe(0);
      expect(child.visible).toBe(count>0);
      total+=count;
    }
    expect(total).toBeLessThan(all*.7);
    expect(total).toBeGreaterThan(all*.15);
  }
  update(eye(5,3),target);
  for(const child of model.children){
    const original=originals.get(child.name);
    if(!original)continue;
    const g=(child as T.Mesh).geometry;
    expect(child.visible).toBe(true);
    expect(g.drawRange).toEqual({start:0,count:original.length});
    expect(original.every((index,i)=>index===g.index!.array[i])).toBe(true);
  }
});
