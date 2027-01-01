import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import encoded from './polo-visibility.json';

const sectorCount=16;
const sectors=new Map(Object.entries(encoded).map(([name,runs])=>
  [T.PropertyBinding.sanitizeNodeName(name),runs]));

// Only use baked visibility on the exact orbit it was generated for. Manual
// elevation, zoom, detail cameras and the cabin retain the complete model.
export function sectorFor(camera:T.Vector3,target:T.Vector3){
  if(Math.abs(target.x)>.0001 || Math.abs(target.y-.69)>.0001 || Math.abs(target.z+.18)>.0001)return -1;
  const distance=camera.distanceTo(target);
  if(distance<7.1999||distance>10.4161||
    Math.abs((camera.y-target.y)/distance-Math.sin(Math.PI/15))>.00001)return -1;
  return Math.floor(Math.atan2(camera.x,camera.z+.18)*sectorCount/(2*Math.PI)+sectorCount)%sectorCount;
}

type Part=T.Mesh<T.BufferGeometry,T.Material>;

function prepareIndices(parts:Part[], geometry:T.BufferGeometry){
  const index=geometry.index!;
  const runs:number[]=[];
  let length=index.count;
  for(const part of parts){
    const code=sectors.get(part.name);
    if(!code)return null;
    const data=atob(code);
    let count=0;
    for(let i=0;i<data.length;i+=4){
      const bits=data.charCodeAt(i)+256*data.charCodeAt(i+1);
      const size=3*(data.charCodeAt(i+2)+256*data.charCodeAt(i+3));
      runs.push(bits,size);
      count+=size;
      for(let mask=bits;mask;mask&=mask-1)length+=size;
    }
    if(count!==part.geometry.index!.count)return null;
  }
  const indices=index.array instanceof Uint32Array?new Uint32Array(length):new Uint16Array(length);
  indices.set(index.array);
  const starts=[index.count];
  let to=index.count;
  for(let sector=0;sector<sectorCount;sector++){
    let from=0;
    for(let i=0;i<runs.length;i+=2){
      const end=from+runs[i+1];
      if(runs[i]&(1<<sector))while(from<end)indices[to++]=index.array[from++];
      from=end;
    }
    starts.push(to);
  }
  geometry.setIndex(new T.BufferAttribute(indices,1));
  return (mesh:Part,sector:number)=>{
    const start=sector<0?0:starts[sector];
    const count=starts[sector+1]-start;
    mesh.visible=count>0;
    geometry.setDrawRange(start,count);
  };
}

// The showroom GLB is static. Combine only opaque parts sharing the exact
// material and attribute layout. Transparent ordering and paint AO stay intact.
export function turntable(car:T.Group, resources:Set<T.BufferGeometry>){
  const batches=new Map<string,Part[]>();
  for(const child of car.children){
    if(!(child instanceof T.Mesh) || child.material.transparent || !child.geometry.index)continue;
    child.updateMatrix();
    const key=child.material.uuid+':'+child.matrix.elements.join(',')+':'+Object.keys(child.geometry.attributes).sort().join(',');
    const list=batches.get(key)??[];
    list.push(child);
    batches.set(key,list);
  }
  const update:Array<(sector:number)=>void>=[];
  for(const parts of batches.values()){
    const first=parts[0];
    // Keep each original transform, especially the mirrored wheels. Moving
    // the transform to the CPU can change depth at subpixel panel seams.
    const geometry=parts.length===1 ? first.geometry.clone()
      : mergeGeometries(parts.map(part=>part.geometry));
    if(!geometry)continue;
    const apply=prepareIndices(parts,geometry);
    if(!apply)continue;
    const mesh=new T.Mesh(geometry,first.material);
    mesh.position.copy(first.position);
    mesh.quaternion.copy(first.quaternion);
    mesh.scale.copy(first.scale);
    mesh.name=first.name;
    mesh.renderOrder=first.renderOrder;
    resources.add(geometry);
    car.remove(...parts);
    car.add(mesh);
    update.push(sector=>apply(mesh,sector));
  }
  let last=-2;
  return (camera:T.Vector3,target:T.Vector3)=>{
    const sector=sectorFor(camera,target);
    if(last===sector)return;
    last=sector;
    for(const apply of update)apply(sector);
  };
}
