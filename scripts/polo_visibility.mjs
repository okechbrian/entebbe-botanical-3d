// Bake exterior turntable visibility from the actual static showroom GLB.
// The sixteen overlapping sectors retain the original indices, normals and UVs.
// Rebuild after editing the Polo. Run from the repository root with node.
import {readFileSync,writeFileSync} from 'node:fs';
import {Matrix4,Quaternion,Vector3} from 'three';

const file=readFileSync('public/rally/polo-studio.glb');
const end=20+file.readUInt32LE(12);
const doc=JSON.parse(file.toString('utf8',20,end));
function array(index){
  const attr=doc.accessors[index], view=doc.bufferViews[attr.bufferView];
  if(view.byteStride)throw Error('Expected tightly packed glTF attributes');
  const offset=file.byteOffset+end+8+view.byteOffset+(attr.byteOffset||0);
  return attr.componentType===5123 ? new Uint16Array(file.buffer,offset,attr.count)
    : new Float32Array(file.buffer,offset,attr.count*3);
}
const meshes=[];
for(const node of doc.nodes){
  const p=doc.meshes[node.mesh].primitives[0];
  if(['Glass','Lens'].includes(doc.materials[p.material].name))continue;
  const pos=array(p.attributes.POSITION).slice(), indices=array(p.indices);
  const matrix=new Matrix4().compose(new Vector3(...(node.translation||[0,0,0])),
    new Quaternion(...(node.rotation||[0,0,0,1])),new Vector3(...(node.scale||[1,1,1])));
  const v=new Vector3();
  for(let i=0;i<pos.length;i+=3)v.fromArray(pos,i).applyMatrix4(matrix).toArray(pos,i);
  meshes.push({name:node.name,pos,indices,screen:pos.slice(),mask:new Uint16Array(indices.length/3)});
}

const width=1280,height=720;
const depth=new Float32Array(width*height);
const ids=new Int32Array(depth.length);
const up=Math.sin(Math.PI/15), forward=Math.cos(Math.PI/15);
const masks=new Uint16Array(meshes.reduce((sum,m)=>sum+m.mask.length,0));
function view(angle,radius){
  const sn=Math.sin(angle*Math.PI/180),cs=Math.cos(angle*Math.PI/180);
  const bit=1<<(Math.floor((angle+360)/22.5)%16);
  depth.fill(0);ids.fill(-1);
  let id=0;
  for(const {pos,screen:s,indices} of meshes){
    for(let i=0;i<pos.length;i+=3){
      const x=pos[i],y=pos[i+1]-.69,z=pos[i+2]+.18;
      const along=sn*x+cs*z;
      const inv=1/(radius-forward*along-up*y);
      const scale=235*radius*inv;
      s[i]=width/2+scale*(cs*x-sn*z);
      s[i+1]=height/2+scale*(forward*y-up*along);
      s[i+2]=inv;
    }
    for(let i=0;i<indices.length;i+=3,id++){
      const a=3*indices[i], b=3*indices[i+1], c=3*indices[i+2];
      const ax=s[a],ay=s[a+1], bx=s[b],by=s[b+1], cx=s[c],cy=s[c+1];
      const lx=Math.ceil(Math.min(ax,bx,cx)), hx=Math.max(ax,bx,cx);
      const ly=Math.ceil(Math.min(ay,by,cy)), hy=Math.max(ay,by,cy);
      if(lx>hx||ly>hy)continue;
      if(lx<0||hx>=width||ly<0||hy>=height)throw Error('Projection outside bake');
      const area=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      if(Math.abs(area)<1e-9)continue;
      const inv=1/area;
      for(let y=ly;y<=hy;y++)for(let x=lx;x<=hx;x++){
        const u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))*inv;
        const v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))*inv;
        if(u<0||v<0||u+v>1)continue;
        const z=u*s[a+2]+v*s[b+2]+(1-u-v)*s[c+2], k=y*width+x;
        if(z>depth[k]){depth[k]=z;ids[k]=id;}
      }
    }
  }
  // Include a five-degree margin on each side of sector boundaries.
  const offset=angle%22.5;
  const bits=bit|(offset<=5?(bit===1?32768:bit>>1):0)|(offset>=17.5?(bit===32768?1:bit<<1):0);
  for(const index of ids)if(index>=0)masks[index]|=bits;
  id=0;
  for(const {screen,indices} of meshes){
    // Retain narrow features that fall between raster samples. Leave a
    // four millimetre depth margin at trim seams.
    for(let i=0;i<indices.length;i+=3,id++){
      if((masks[id]&bits)===bits)continue;
      for(let j=i;j<i+3;j++){
        const k=indices[j]*3;
        const at=Math.round(screen[k+1])*width+Math.round(screen[k]);
        const z=screen[k+2];
        if(z+.004*z*z>=depth[at]){
          masks[id]|=bits;break;
        }
      }
    }
  }
}
for(let a=0;a<360;a+=2.5){
  for(const radius of [7.2,8.55,10.416])view(a,radius);
  if(a%45===0)console.log('Baked',a);
}
let start=0;
const entries={};
for(const {mask,name} of meshes){
  mask.set(masks.subarray(start,start+mask.length));
  start+=mask.length;
  const runs=[];
  for(let i=0;i<mask.length;){
    let end=i+1;
    while(end<mask.length&&mask[end]===mask[i]&&end-i<65535)end++;
    runs.push(mask[i]&255,mask[i]>>8,(end-i)&255,(end-i)>>8);
    i=end;
  }
  entries[name]=Buffer.from(runs).toString('base64');
}
console.log(Array.from({length:16},(_,i)=>masks.filter(m=>m&(1<<i)).length));
writeFileSync('src/app/rally/showroom/polo-visibility.json',JSON.stringify(entries)+'\n');
