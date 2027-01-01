import {refreshShadow} from './detail';
import * as T from 'three';
import { createGraphics, type Backend } from '@/lib/graphicsRenderer';
import {conditions, height, random, route} from './trail';
import {glWind, vegetation} from './vegetation';

export type TrailState={mode:number;progress:number;playing:boolean;time:number;yaw:number};

function atmosphere(scene:T.Scene){
  const rand=random(412);
  const sheet=document.createElement('canvas');
  sheet.width=128;sheet.height=256;
  const ctx=sheet.getContext('2d')!;
  const glow=ctx.createRadialGradient(64,128,0,64,128,64);
  glow.addColorStop(0,'white');glow.addColorStop(.44,'#fffa');glow.addColorStop(1,'#fff0');
  ctx.scale(1,2);ctx.translate(0,-64);ctx.fillStyle=glow;ctx.fillRect(0,64,128,128);
  const haze=new T.CanvasTexture(sheet);
  const beams=new T.Group();
  const beam=new T.MeshBasicMaterial({map:haze,color:0xffedb8,transparent:true,depthWrite:false,
    side:T.DoubleSide,blending:T.AdditiveBlending,fog:false});
  beam.forceSinglePass=true;
  const plane=new T.PlaneGeometry(1,1);
  for(const t of [.25,.53,.83]){
    const p=route.getPointAt(t);
    for(let i=0;i<3;i++){
      const ray=new T.Mesh(plane,beam);
      ray.scale.set(i===0?3:.44+rand()*.56,15,1);
      ray.rotation.order='YXZ';
      ray.rotation.y=-1.26;ray.rotation.z=-.58;
      ray.position.set(p.x+1,height(p.x,p.z)+5,p.z+2+(i-1)*1.3);
      beams.add(ray);
    }
  }
  scene.add(beams);
  const count=1500;
  const drops=new T.BufferGeometry();
  const points=new Float32Array(count*6);
  for(let i=0;i<points.length;i+=6){
    const x=rand()*26-13,y=rand()*15,z=rand()*26-13;
    points.set([x,y,z,x+.044,y-.28,z+.016],i);
  }
  drops.setAttribute('position',new T.BufferAttribute(points,3));
  const rain=new T.Group();
  const mist=new T.LineBasicMaterial({transparent:true,color:0xd9edff,opacity:.33,depthWrite:false});
  for(let i=-1;i<=1;i++){
    const layer=new T.LineSegments(drops,mist);
    layer.position.y=15*i;
    rain.add(layer);
  }
  scene.add(rain);
  const dust=new T.BufferGeometry();
  dust.setAttribute('position',new T.BufferAttribute(Float32Array.from({length:1800},(_,i)=>
    i%3===0 ? rand()*32-3 : i%3===1?rand()*6:rand()*24-16),3));
  const motes=new T.Points(dust,new T.PointsMaterial({size:.026,transparent:true,opacity:.65,
    color:0xffef99,depthWrite:false,blending:T.AdditiveBlending}));
  scene.add(motes);
  return (time:number,mode:number,eye:T.Vector3)=>{
    beam.opacity=conditions[mode].rays*(.8+.17*Math.sin(time*.65));
    beam.color.set(mode===3?0xffad68:0xffedb8);
    beams.visible=mode!==2;
    motes.visible=mode===0||mode===3;
    motes.position.set(Math.sin(time*.6),.3*Math.sin(time*.77),Math.cos(time*.54));
    motes.material.opacity=mode===3?.82:.42;
    rain.visible=mode===2;
    const fall=time*9%15;
    rain.position.set(eye.x+fall*.16,eye.y-fall,eye.z+fall*.057);
  };
}

function release(scene:T.Scene){
  const materials=new Set<T.Material>();
  const geometry=new Set<T.BufferGeometry>();
  scene.traverse(o=>{
    if(o instanceof T.InstancedMesh)o.dispose();
    if(o instanceof T.Mesh||o instanceof T.LineSegments||o instanceof T.Points){
      geometry.add(o.geometry);
      materials.add(o.material);
      if(o.customDepthMaterial)materials.add(o.customDepthMaterial);
    }
    if(o instanceof T.DirectionalLight)o.shadow.dispose();
  });
  for(const mat of materials){
    if('map' in mat && mat.map instanceof T.Texture)mat.map.dispose();
    mat.dispose();
  }
  for(const item of geometry)item.dispose();
}

export async function rainforest(canvas:HTMLCanvasElement,backend:Backend,state:TrailState,
    lost:()=>void, report:(fps:number)=>void){
  const graphics=await createGraphics(canvas,backend,lost);
  const {renderer}=graphics;
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(64,1,.06,90);
  let wind:ReturnType<typeof glWind>|ReturnType<typeof import('./gpuWind').gpuWind>|undefined;
  let settle=3,frame=0,disposed=false;
  const resize=()=>{
    const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
    settle=3;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  };
  function dispose(){
    if(disposed)return;
    disposed=true;
    cancelAnimationFrame(frame);
    window.removeEventListener('resize',resize);
    release(scene);wind?.dispose();graphics.dispose();
  }
  try{
    wind=renderer instanceof T.WebGLRenderer?glWind():(await import('./gpuWind')).gpuWind(renderer);
    const {group,terrain}=await vegetation(wind);
    scene.add(group);
    renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.04;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    const sun=new T.DirectionalLight();
    sun.castShadow=true;
    const cached=backend==='webgpu';
    sun.shadow.autoUpdate=!cached;
    let shadowTime=-Infinity;
    sun.shadow.mapSize.set(1024,1024);
    Object.assign(sun.shadow.camera,{left:-21,right:21,top:21,bottom:-21,near:.5,far:84});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias=-.00034;
    sun.shadow.normalBias=.047;
    sun.target.position.set(11,0,-5);
    const sky=new T.HemisphereLight();
    const fog=new T.Fog(0xffffff,6,50);
    scene.fog=fog;scene.background=fog.color;
    scene.add(sun,sun.target,sky);
    const effects=atmosphere(scene);
    resize();
    window.addEventListener('resize',resize);
    let last=performance.now(),begin=last,frames=0,mode=-1;
    let previous='';
    const look=new T.Vector3();
    function draw(now:number){
      if(disposed)return;
      const delta=Math.max(0,Math.min(.1,(now-last)*.001));last=now;
      if(state.playing&&!document.hidden){
        state.time+=delta;
        state.progress+=delta/24;
        if(state.progress>=1){state.progress=1;state.playing=false;}
      }
      // Leave the last frame on screen when the trail is paused.
      const key=[state.mode,state.progress,state.yaw,state.time].join('/');
      if(key!==previous)settle=3;
      previous=key;
      if(settle===0){
        frames=0;begin=now;
        frame=requestAnimationFrame(next);
        return;
      }
      settle--;
      const env=conditions[state.mode];
      if(cached && refreshShadow(state.time,shadowTime,mode!==state.mode,env.wind)){
        sun.shadow.needsUpdate=true;
        shadowTime=state.time;
      }
      if(mode!==state.mode){
        mode=state.mode;
        fog.near=.18/env.haze;fog.far=1.46/env.haze;fog.color.set(env.fog);
        sky.color.set(env.sky);sky.groundColor.set(env.ground);sky.intensity=env.fill;
        sun.color.set(env.sun);sun.intensity=env.intensity;
        sun.position.set(24,mode===3?13:23,14);
        terrain.material.roughness=mode===2?.37:.92;
        terrain.material.color.set(mode===2?0x9aabae:0xffffff);
      }
      const p=route.getPointAt(state.progress);
      const heading=route.getTangentAt(state.progress);
      heading.applyAxisAngle(T.Object3D.DEFAULT_UP,state.yaw);
      camera.position.set(p.x,height(p.x,p.z)+1.62+.021*Math.sin(state.progress*156),p.z);
      camera.lookAt(look.copy(camera.position).add(heading).addScaledVector(T.Object3D.DEFAULT_UP,.036));
      effects(state.time,mode,camera.position);
      wind!.tick(state.time,env.wind,camera);
      renderer.render(scene,camera);
      frames++;
      if(now-begin>=750){
        report(Math.round(1000*frames/(now-begin)));frames=0;begin=now;
      }
      frame=requestAnimationFrame(next);
    }
    function next(t:number){
      try{draw(t);}catch{lost();}
    }
    draw(last);
    return dispose;
  }catch(e){dispose();throw e;}
}
