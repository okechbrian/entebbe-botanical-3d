import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { leafClump } from '@/lib/geometry/understory';
import {cell,grid,grove,height,pathDistance,random,route} from './trail';
import type {gpuWind} from './gpuWind';

type Wind=ReturnType<typeof gpuWind>;
export function glWind(){
  const time={value:0}, strength={value:0};
  return {
    material(options:T.MeshLambertMaterialParameters){
      const mat=new T.MeshLambertMaterial(options);
      mat.onBeforeCompile=s=>{
        s.uniforms.seconds=time;
        s.uniforms.strength=strength;
        s.vertexShader='attribute float gustCell, bend; uniform float seconds, strength;\n'+
          s.vertexShader.replace('#include <project_vertex>',`
            float x=mod(gustCell,${grid}.), z=floor(gustCell/${grid}.);
            float wind=.67*sin(x*.39+z*.23-seconds*1.7)+.33*sin(x*.57-z*.31+seconds*2.6);
            vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
            mvPosition.xyz+=vec3(1.,0.,.32)*bend*strength*wind;
            mvPosition=modelViewMatrix*mvPosition;
            gl_Position=projectionMatrix*mvPosition;`);
      };
      return mat;
    },
    tick(seconds:number,speed:number){time.value=seconds;strength.value=speed;},
    dispose(){},
  };
}

type Trees=ReturnType<typeof grove>;
function ground(trees:Trees,grass:T.Texture,dirt:T.Texture){
  const image=document.createElement('canvas');
  image.width=image.height=2048;
  const ctx=image.getContext('2d')!;
  const rand=random(119);
  // Local ground covers 80 metres. Positive Z runs down the canvas.
  ctx.scale(25.6,25.6);
  ctx.translate(30,44);
  const tile=(texture:T.Texture,scale:number)=>{
    const pattern=ctx.createPattern(texture.image,'repeat')!;
    pattern.setTransform(new DOMMatrix().scale(scale/texture.image.width));
    return pattern;
  };
  ctx.fillStyle=tile(grass,4);
  ctx.fillRect(-30,-44,80,80);
  ctx.fillStyle='rgba(35,39,18,.45)';
  ctx.fillRect(-30,-44,80,80);
  const soil=tile(dirt,5);
  const pts=route.getSpacedPoints(170);
  // Include the intersecting trail at the entrance.
  for(const path of [pts,[new T.Vector3(-5,0,-20),new T.Vector3(),new T.Vector3(5,0,24)]]){
    ctx.beginPath();
    path.forEach(p=>ctx.lineTo(p.x,p.z));
    ctx.lineCap='round';
    ctx.lineJoin='round';
    ctx.strokeStyle=soil;
    for(const [width,opacity] of [[3.45,.27],[2.99,.55],[2.65,.93]]){
      ctx.globalAlpha=opacity;
      ctx.lineWidth=width;
      ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
  for(const point of pts){
    for(let i=0;i<18;i++){
      const a=rand()*Math.PI*2, r=1.1+rand()*.78;
      ctx.fillStyle=i%3?'#38251449':'#d09c563d';
      ctx.beginPath();
      ctx.ellipse(point.x+r*Math.cos(a),point.z+r*Math.sin(a),.014+rand()*.09,.016+rand()*.032,a,0,Math.PI*2);
      ctx.fill();
    }
  }
  for(const {x,z,size} of trees){
    const r=size*3;
    const shade=ctx.createRadialGradient(x,z,0,x,z,r);
    shade.addColorStop(0,'#101409ec');shade.addColorStop(.32,'#2b210eb0');shade.addColorStop(1,'#31210a00');
    ctx.fillStyle=shade;ctx.fillRect(x-r,z-r,2*r,2*r);
  }
  const map=new T.CanvasTexture(image);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const geo=new T.PlaneGeometry(80,80,128,128).rotateX(-Math.PI/2).translate(10,0,-4);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,height(p.getX(i),p.getZ(i)));
  geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({map,roughness:.93}));
  mesh.receiveShadow=true;
  return mesh;
}

export async function vegetation(wind:Wind|ReturnType<typeof glWind>){
  const load=new GLTFLoader(),texture=new T.TextureLoader();
  const [wood,floor,fig,bark,grass,dirt]=await Promise.all([
    load.loadAsync('/models/woodland.glb'),load.loadAsync('/models/forest-floor.glb'),
    ...['fig','bark','verge','laterite'].map(id=>texture.loadAsync('/rally/'+id+'.webp')),
  ]);
  for(const map of [fig,bark,grass,dirt]){map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;}
  fig.flipY=false;bark.wrapS=bark.wrapT=T.RepeatWrapping;
  const group=new T.Group();
  const trees=grove(),rand=random(9007);
  const terrain=ground(trees,grass,dirt);
  group.add(terrain);
  type Plant=[number,number,number,number,number,number,number];
  const trunks:Plant[]=[], crowns:Plant[]=[], vines:Plant[]=[], leaves:Plant[]=[], grassTufts:Plant[]=[], shrubs:Plant[]=[];
  for(const {x,z,size:s,angle:a} of trees){
    const y=height(x,z);
    trunks.push([x,y-.16,z,a,s,s,1]);
    crowns.push([x,y+8.2*s,z,a,s*1.39,s*1.1,.84+rand()*.49]);
    if(x<-10||x>36||z<-30||z>17)continue;
    crowns.push([x+1.32*s,y+7*s,z-.55*s,a+1.5,s,s*.81,.71+rand()*.32]);
    if(rand()<.62)vines.push([x+Math.cos(a)*s,y+4.95*s,z+Math.sin(a)*s,a,.74,s*.58,1.24]);
    for(let i=0;i<6;i++){
      const theta=a+i*2.4, r=.65+rand()*2.5;
      const px=x+Math.cos(theta)*r,pz=z+Math.sin(theta)*r;
      if(pathDistance(px,pz)<2.1)continue;
      if(i===0)shrubs.push([px,height(px,pz)+.27,pz,a,.48,.44,.7+rand()*.5]);
      else leaves.push([px,height(px,pz),pz,theta,.44+rand()*.7,.36+rand()*.92,.6+rand()*.8]);
    }
  }
  for(let i=0;i<940;i++){
    const t=rand(),p=route.getPointAt(t),dir=route.getTangentAt(t);
    const d=(rand()>.5?1:-1)*(1.45+rand()**2*3);
    const x=p.x+dir.z*d,z=p.z-dir.x*d;
    if(pathDistance(x,z)<1.34)continue;
    const s=.38+rand()*.81;
    grassTufts.push([x,height(x,z)-.035,z,rand()*6.28,s,s*(.44+rand()),.51+rand()*.6]);
  }
  const shape=(name:string)=>((wood.scene.getObjectByName(name)??floor.scene.getObjectByName(name)) as T.Mesh).geometry;
  function batch(geo:T.BufferGeometry,plants:Plant[],options:T.MeshLambertMaterialParameters,amplitude:number,shadow=false){
    const material=amplitude?wind.material(options):new T.MeshLambertMaterial(options);
    const mesh=new T.InstancedMesh(geo,material,plants.length);
    const temp=new T.Object3D();
    const cells=new Float32Array(plants.length);
    plants.forEach(([x,y,z,a,w,h,l],i)=>{
      temp.position.set(x,y,z);temp.rotation.y=a;temp.scale.set(w,h,w);temp.updateMatrix();
      mesh.setMatrixAt(i,temp.matrix);
      mesh.setColorAt(i,new T.Color(l*.93,l,l*.83));
      cells[i]=cell(x,z);
    });
    if(amplitude){
      const pos=geo.attributes.position;
      const bend=Float32Array.from({length:pos.count},(_,i)=>{
        const y=pos.getY(i);
        if(geo===vinesGeo)return amplitude*T.MathUtils.clamp(.5-y/11,0,1);
        if(options.map===fig)return amplitude*(.62+.10*y);
        return amplitude*Math.max(0,y);
      });
      geo.setAttribute('gustCell',new T.InstancedBufferAttribute(cells,1));
      geo.setAttribute('bend',new T.BufferAttribute(bend,1));
    }
    if(shadow && amplitude && material instanceof T.MeshLambertMaterial){
      mesh.customDepthMaterial=new T.MeshDepthMaterial({
        map:options.map,alphaTest:options.alphaTest,depthPacking:T.RGBADepthPacking,side:T.DoubleSide,
      });
      mesh.customDepthMaterial.onBeforeCompile=material.onBeforeCompile;
    }
    mesh.castShadow=shadow;
    mesh.receiveShadow=true;
    if('compact' in wind){
      wind.compact(group,mesh,options,plants,geo===tufts);
    }else group.add(mesh);
  }
  const vinesGeo=shape('Liana');
  const foliage={map:fig,side:T.DoubleSide,alphaTest:.48};
  const tufts=leafClump('grass');
  batch(shape('Hardwood'),trunks,{map:bark,color:0xa59987},0,true);
  batch(shape('Crown'),crowns,foliage,.31,true);
  batch(shape('Crown').clone(),shrubs,foliage,.086);
  batch(vinesGeo,vines,{vertexColors:true,side:T.DoubleSide},.29);
  batch(shape('Rosette'),leaves,{vertexColors:true,side:T.DoubleSide},.089);
  batch(tufts,grassTufts,{vertexColors:true,color:0x91ab4e,side:T.DoubleSide},.23);
  grass.dispose();dirt.dispose();
  return {group,terrain};
}
