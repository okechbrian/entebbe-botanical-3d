'use client';
import { useSwimmer } from '@/components/scene/SwimContext';
import { immerse, swimView } from '@/lib/character/immersion';
import { rimDistance,surgeLift } from '@/lib/character/crossing';

import { useGardenSurfaces } from '@/components/scene/useGardenSurfaces';
import { useMemo, useRef } from 'react';
import * as T from 'three';
import { useFrame } from '@react-three/fiber';
import { GardenCanvas } from '@/components/scene/GardenCanvas';
import { chaseView, followTrail } from '@/lib/character/trailMotion';
import { FootShadow } from '@/components/scene/GardenLight';
import { BUNDLED_RANGER_GLB_PATH, GLBRangerModel } from '@/components/scene/GLBRangerModel';
import { createGait, poseExplorer } from '@/lib/adventure/rangerPose';
import { RangerAvatarMesh } from '@/components/scene/RangerAvatarMesh';
import { WARDROBE_PALETTES } from '@/lib/character/rangerExpressions';
import { Grove } from './Grove';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { findNearestInteractable, STATIC_WORLD_INTERACTABLES } from '@/lib/world/interactables';
import { safeRoamStart, roamSurface } from '@/lib/gis/freeRoam';
import { origin, zoneAt, clearingWeight, spawn, advance, branch, cameraReach, ground, root, rocks, step, trees, type Input, type Player } from '@/lib/adventure/motor';

import { tickCycle, rules } from '@/lib/adventure/cycle';
import { focusReady, advanceBook, recordPage, type Book } from '@/lib/adventure/fieldbook';
import { GardenLife } from './GardenLife';
import { FieldSites } from './FieldSites';
import { Crossing } from './Crossing';
import { grip, support } from '@/lib/adventure/motor';
import type { FieldAudio } from '@/lib/adventure/fieldAudio';
import { leaveWatch, observe, type Secrets } from '@/lib/adventure/secrets';
import { tickFinale } from '@/lib/adventure/finale';
import { CanopyWings } from './FirstBloom';
import { aerialFloor,cruise,resetFlight,updateFlight } from '@/lib/adventure/flight';
import { SkyTrails } from './SkyTrails';
import { SeedGardens } from './SeedGardens';
import { deckHeight, endPath, updatePath } from '@/lib/adventure/seedPaths';
import { Shrine } from './Shrine';
import { RareVisitors } from './RareVisitors';
type Props = {secrets:Secrets;book:Book; player:Player; input:Input; report:(stage:number,low:boolean,hint:string)=>void; capture:(image:string)=>void; audio:FieldAudio|null};

function Clearing() {
  const { soil, grit, grass, bark } = useGardenSurfaces();
  const leaves=useMemo(()=>{
    // Batch the understory into one mesh. Keep the walking line clear.
    const positions:number[]=[],colors:number[]=[];
    for(let j=0;j<1200;j++){
      const x=Math.sin(j*738.1)*24,z=Math.cos(j*13.7)*24;
      if(Math.abs(x)<3.5 || Math.abs(z+7)<3)continue;
      if(z< -9 && Math.abs(x)<13 && z> -29) continue;
      const y=ground(x,z)-.08;
      const height=Math.max(Math.abs(x),Math.abs(z))>15?1.55:.31+.18*Math.cos(j*5);
      for(let k=0;k<7;k++){
        const angle=k*2.4+j,dx=Math.sin(angle),dz=Math.cos(angle);
        const h=height*(.65+.33*Math.sin(j+k));
        const mx=x+dx*h*.45,mz=z+dz*h*.45;
        positions.push(x,y,z,mx+dz*h*.19,y+h*.62,mz-dx*h*.19,x+dx*h,y+h,z+dz*h,
          x,y,z,x+dx*h,y+h,z+dz*h,mx-dz*h*.19,y+h*.62,mz+dx*h*.19);
        colors.push(.012,.045,.02,.04,.14,.032,.15,.32,.05,.012,.045,.02,.15,.32,.05,.07,.24,.04);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    return geometry;
  },[]);
  const land=useMemo(()=>{
    const mesh=new T.PlaneGeometry(80,80,320,320);
    mesh.rotateX(-Math.PI/2);
    const pos=mesh.attributes.position, colors=[];
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i);
      mesh.attributes.uv.setXY(i,x/4,z/4);
      pos.setY(i,ground(x,z)-.6*(1-clearingWeight(x,z))**4);
      const noise=Math.sin(i*925);
      const lane=Math.abs(x+.26*Math.sin(z*.7))+.18*noise;
      const path=z>-11&&z<13 ? 1-T.MathUtils.smoothstep(lane,1.52,2.13) : 0;
      const color=new T.Color(1.18,1.28,1.09);
      const canopy=Math.sin(x*1.73+z)*Math.cos(z*.9)+.38*Math.sin(x*5.2-z*3.1);
      let light=.55+.56*T.MathUtils.smoothstep(canopy,-.22,.55)+.14*noise;
      for(const [tx,tz] of trees){
        const dx=x-tx,dz=z-tz;
        light*=.42+.58*T.MathUtils.smoothstep(dx*dx+dz*dz,.22,3.7);
      }
      colors.push(...color.multiplyScalar(light).toArray(),path);
    }
    mesh.setAttribute('color',new T.Float32BufferAttribute(colors,4));
    mesh.computeVertexNormals();
    return mesh;
  },[]);
  return <>
    <mesh receiveShadow geometry={leaves}><meshStandardMaterial side={T.DoubleSide} vertexColors/></mesh>
    <mesh receiveShadow geometry={land}>
      <meshStandardMaterial vertexColors map={soil} bumpMap={grit} bumpScale={.045}
        roughness={.92} onBeforeCompile={shader => {
          // The fourth vertex channel stores the worn path mask, independent of light.
          shader.uniforms.turf = { value: grass };
          shader.fragmentShader = 'uniform sampler2D turf;\n' + shader.fragmentShader.replace(
            '#include <color_fragment>', `
              float grain = texture2D(bumpMap, vBumpMapUv * 2.2).r;
              float worn = smoothstep(.15, .85, vColor.a + (grain - .5) * .7);
              vec3 lawn = texture2D(turf, vMapUv * .81).rgb;
              diffuseColor.rgb = mix(lawn, diffuseColor.rgb, worn) * vColor.rgb * (.72 + .56 * grain);
            `);
        }}/>
    </mesh>
    {rocks.map(([x,z])=><mesh castShadow receiveShadow key={x} position={[x,ground(x,z)+.38,z]} scale={[1,1.1,1]}><dodecahedronGeometry/><meshStandardMaterial flatShading color="#67745f"/></mesh>)}
    {[root,branch].map(z=><group key={z} position={[0,z===root?.3:1.7,z]} rotation-z={Math.PI/2}>
      <mesh castShadow receiveShadow><cylinderGeometry args={[.24,.25,6,12]}/><meshStandardMaterial color="#9c7955" map={bark} bumpMap={bark} bumpScale={.12}/></mesh>
      {[-2.35,-2.1,2.1,2.35].map(y=><mesh key={y} position-y={y}><cylinderGeometry args={[.26,.26,.12,12]}/><meshStandardMaterial color="#ffb536"/></mesh>)}
    </group>)}
    <mesh rotation-x={-Math.PI/2} position={[0,.3,-9]}><ringGeometry args={[1.36,1.5,48]}/><meshBasicMaterial color="#ffdd75" side={T.DoubleSide}/></mesh>
    <mesh position={[0,4,-9]}><octahedronGeometry args={[.46]}/><meshStandardMaterial color="#ffce50" emissive="#9f5704" flatShading/></mesh>
  </>;
}

function Ranger({secrets,book,player:p,input,report,capture,audio}:Props) {
  const swimmer=useSwimmer();
  const paths=secrets.paths;
  const platform=(x:number,z:number,y:number)=>Math.max(deckHeight(paths,x,z,y),aerialFloor(paths,x,z,y));
  const fallback=useRef<T.Group>(null);
  const gait=useRef(createGait());
  const view=useRef(chaseView());
  const body=useRef<T.Group>(null);
  const shadow=useRef<T.Mesh>(null);
  const hips=useRef<T.Mesh>(null);
  const torsoRef=useRef<T.Group>(null),leftLegRef=useRef<T.Group>(null),rightLegRef=useRef<T.Group>(null);
  const leftKneeRef=useRef<T.Group>(null),rightKneeRef=useRef<T.Group>(null);
  const leftArmRef=useRef<T.Group>(null),rightArmRef=useRef<T.Group>(null),shieldAuraRef=useRef<T.Mesh>(null);
  const sync=useRef({revision:-1,elapsed:1,hydro:useGardenStore.getState().hydrology});
  const clock=useRef({remaining:0,reach:4.8,boom:4.8,stage:-1,low:false,hint:'',swing:0,crouch:0});
  useFrame(({camera,gl,scene},delta)=>{
    swimmer.dt=0;
    if(input.paused || !body.current) return;
    const state=useGardenStore.getState();
    if(state.isFullMapOpen||state.isZonePanelOpen||state.activeInteraction)return;
    tickCycle(book.cycle,Math.min(delta,.25));
    const latest=sync.current;
    if(latest.revision!==state.roamRevision || latest.hydro!==state.hydrology){
      const jump=latest.revision!==state.roamRevision;
      const start=safeRoamStart(jump?state.worldX:p.x+origin.x,jump?state.worldZ:p.z+origin.z,state.hydrology);
      if(jump || start.x!==p.x+origin.x || start.z!==p.z+origin.z){
        const x=start.x-origin.x,z=start.z-origin.z;
        const yaw=clearingWeight(x,z)>0 || state.roamRevision>0 ? 0 : Math.PI-state.heading;
        book.hold=book.phase=book.gate=book.remaining=book.delay=book.celebrate=0;
        leaveWatch(secrets);endPath(paths);resetFlight(paths.air);
        book.focus=0;book.action=false;
        Object.assign(p,spawn(),{x,z,y:support(x,z),yaw,facing:Math.PI-yaw,
          stage:p.stage===4?3:p.stage,clues:p.clues,route:p.route,elapsed:p.elapsed});
      }
      latest.revision=state.roamRevision;
      latest.hydro=state.hydrology;
    }
    const t=clock.current;
    t.remaining+=Math.min(delta,.1);
    const start=p.travelled;
    const simStart=p.elapsed;
    const bench=state.isSeated?STATIC_WORLD_INTERACTABLES.find(item=>item.id===state.seatedBenchId):null;
    if(bench && (input.right || input.forward || input.jump || ['KeyW','KeyS','KeyA','KeyD'].some(k=>input.keys.has(k)))){
      state.setSeated(null);
    }else if(bench){
      p.x=bench.x-origin.x;p.z=bench.z-origin.z;p.y=ground(p.x,p.z)+.08;
      p.facing=bench.seatHeading??p.facing;p.vx=p.vz=0;
      t.remaining=0;
    }
    const count=book.pages.size;
    const passed=paths.air.passed;
    const pathRevision=paths.revision;
    while(t.remaining>=step){
      advance(p,input,state.hydrology,paths.opened.size?platform:undefined,paths.blossomed&&paths.wings,cruise(paths,p));
      updateFlight(paths,p);
      updatePath(paths,p,step);
      advanceBook(book,p,step);
      t.remaining-=step;
    }
    const depth=immerse(swimmer,p.x+origin.x,p.z+origin.z,p.facing,Math.hypot(p.vx,p.vz),delta,p.grounded&&!p.gliding,state.hydrology.waterLevelY)
      -surgeLift(rimDistance(p.x+origin.x,p.z+origin.z),state.hydrology.waterLevelY);
    const f=secrets.finale;
    const last=f.lit;
    tickFinale(f,p,Math.min(delta,.1));
    if(f.phase==='listen'&&f.lit>=0&&last!==f.lit)audio?.chime(f.lit);
    const seen=secrets.found.size;
    const listening=secrets.hold<1;
    observe(secrets,p,book.cycle.now,Math.min(delta,.1));
    if(listening&&secrets.id==='rainforest'&&secrets.hold>=1)audio?.rareCall();
    latest.elapsed+=delta;
    if(paths.air.passed>passed)audio?.chime(paths.air.passed%5);
    if(paths.revision!==pathRevision)audio?.chime(3);
    const refresh=paths.revision!==pathRevision||last!==f.lit||secrets.found.size!==seen||latest.elapsed>=.12 || count!==book.pages.size;
    if(refresh){
      latest.elapsed=0;
      const x=p.x+origin.x,z=p.z+origin.z;
      const zone=zoneAt(x,z);
      state.setTraversalState({worldX:x,worldZ:z,worldY:p.y+origin.y-depth,heading:p.facing,currentZoneId:zone.id,availableTurns:[]});
      const surface=roamSurface(x,z,state.hydrology);
      state.setSurfaceTelemetry(surface.surface,surface.surface==='shallow_water'?'Shallow water · slow going':null);
      state.setNearbyInteractable(findNearestInteractable(x,z,state.hydrology));
    }
    const plunge=(book.phase-book.diveWait)/book.diveWindow;
    audio?.update(p,plunge>=.45&&plunge<1,book.cycle.now);
    const velocity=(p.travelled-start)/Math.max(step,p.elapsed-simStart);
    gait.current.speed=velocity;
    t.swing=T.MathUtils.damp(t.swing,Math.min(.74,velocity*.15),13,delta);
    t.crouch=T.MathUtils.damp(t.crouch,Number(p.low),20,delta);
    const swing=Math.sin(p.stride)*t.swing;
    const pull=Math.sin(Math.PI*p.climb);
    const squat=t.crouch+.26*Math.sin(Math.PI*p.landing/.24);
    body.current.position.set(p.x,p.y-depth,p.z);
    body.current.rotation.y=p.facing;
    const bank=p.gliding?(p.vx*Math.cos(p.yaw)+p.vz*Math.sin(p.yaw))*.055:0;
    body.current.rotation.x=p.gliding?.32:0;
    body.current.rotation.z=bank+p.lean*.5+Math.sin(p.stride)*t.swing*.055;
    const floor=Math.max(support(p.x,p.z),platform(p.x,p.z,p.y));
    const lift=Math.max(0,p.y-floor);
    shadow.current!.visible=rimDistance(p.x+origin.x,p.z+origin.z)<0;
    shadow.current!.position.set(p.x,floor+.035,p.z);
    shadow.current!.scale.set(.78+lift*.1,.59+lift*.09,1);
    (shadow.current!.material as T.MeshBasicMaterial).opacity=.48/(1+lift*1.7);
    const bend=squat*.84+(!p.grounded?.55:0);
    torsoRef.current!.rotation.x=.06+squat*.86+pull*.77+t.swing*.18;
    const offset=-squat*.34+.018*Math.sin(p.elapsed*2.8)+Math.cos(2*p.stride)*t.swing*.04;
    torsoRef.current!.position.y=1.05+offset;
    hips.current!.position.y=.94+offset;
    for(const [leg,knee,arm,sign] of [[leftLegRef,leftKneeRef,leftArmRef,1],[rightLegRef,rightKneeRef,rightArmRef,-1]] as const){
      leg.current!.position.y=.88+offset;
      leg.current!.rotation.x=sign*swing-bend-sign*pull*.55;
      knee.current!.rotation.x=2*bend+Math.max(0,-sign*swing*.55);
      arm.current!.rotation.x=-sign*swing-bend*.5-pull*2.25;
      arm.current!.rotation.z=sign*(p.balancing?-1.35:-.08);
    }
    const locked=input.steady||p.aim||p.gliding;
    const framing=followTrail(view.current,ground,p.x,p.y+(p.low?.87:1.42),p.z,
      Math.sin(p.yaw),-Math.cos(p.yaw),delta,locked);
    const eye=framing.height;
    const pitch=p.pitch-framing.lead*.105;
    if(camera instanceof T.PerspectiveCamera){
      const fov=64+(locked?0:4*T.MathUtils.smoothstep(velocity,3,7));
      camera.fov=locked?64:T.MathUtils.damp(camera.fov,fov,5,delta);
      camera.updateProjectionMatrix();
    }
    const follow=3.65+1.15*T.MathUtils.clamp(velocity/7,0,1);
    t.boom=input.steady?4.8:T.MathUtils.damp(t.boom,follow,5,delta);
    const allowed=p.gliding&&paths.air.id?8:Math.min(t.boom,cameraReach(p,eye,pitch));
    t.reach=allowed<t.reach||input.steady?allowed:T.MathUtils.damp(t.reach,allowed,9,delta);
    const direction=new T.Vector3(Math.sin(p.yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(p.yaw)*Math.cos(pitch));
    camera.position.set(p.x+origin.x,eye+origin.y,p.z+origin.z).addScaledVector(direction,p.aim?0:-t.reach);
    camera.lookAt(camera.position.clone().add(direction));
    swimView(swimmer,camera,p.aim);
    body.current.visible=!p.aim&&t.reach>.72;
    let hint=p.slip?'Slipped · Returning to the bank':p.climb?'Pulling up…':grip(p)?'Climb':p.balancing?'Keep your feet centred':p.stage===3&&p.clues>0?'Follow the gold leaves · '+p.clues+'/3':'';
    if(p.aim && Math.hypot(p.x,p.z+24)>16){p.aim=false;p.pitch=.24;}
    if(p.aim){
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      const clearing=scene.getObjectByName('white-flash')!;
      const animal=clearing.getObjectByName('colobus')!;
      const points=[animal,clearing.getObjectByName('tailTip')!].map(o=>o.getWorldPosition(new T.Vector3()));
      const visible=points.every(point=>{
        const ndc=point.clone().project(camera);
        if(Math.abs(ndc.x)>.82||Math.abs(ndc.y)>.74||Math.abs(ndc.z)>1)return false;
        const ray=new T.Raycaster(camera.position,point.clone().sub(camera.position).normalize(),0,camera.position.distanceTo(point)-.3);
        // Skip the hidden skinned character before triangle intersection.
        return !ray.intersectObjects(clearing.children,true).some(({object})=>{
          for(let node:T.Object3D|null=object;node;node=node.parent){
            if(!node.visible||node===animal||node===body.current||node===shadow.current)return false;
          }
          return true;
        });
      });
      const far=points[0].distanceTo(camera.position)>9;
      const duration=rules(book.cycle.now).focus;
      const steady=!duration || Math.hypot(p.vx,p.vz)<.2;
      p.ready=focusReady(book,!p.scared&&!far&&visible&&steady,Math.min(delta,.1));
      hint=p.scared?'Stay still · Waiting for the troop':far?'Move closer':!visible?'Frame the body and white tail':
        p.ready?'In frame':!steady?'Stand still to focus':'Focus · '+Math.round(100*book.focus/duration)+'%';
      if(input.shutter&&p.ready){
        gl.render(scene,camera);
        const thumb=document.createElement('canvas');
        thumb.width=400;thumb.height=Math.round(400*gl.domElement.height/gl.domElement.width);
        thumb.getContext('2d')!.drawImage(gl.domElement,0,0,thumb.width,thumb.height);
        p.stage=6;p.aim=false;hint='';recordPage(book,'rainforest');
        capture(thumb.toDataURL('image/jpeg',.8));
      }
    }
    if(!p.aim)book.focus=0;
    input.shutter=false;
    if(refresh||t.stage!==p.stage||p.low!==t.low||hint!==t.hint){
      t.stage=p.stage;t.low=p.low;t.hint=hint;report(p.stage,p.low,hint);
    }
    gl.domElement.dataset.pose=[p.x,p.y,p.z,p.yaw,p.facing,t.reach].map(n=>n.toFixed(2)).join(',');
    gl.domElement.dataset.ranger=fallback.current?.visible?'fallback':'bundled';
  },-0.5);
  return <>
    <mesh ref={shadow} rotation-x={-Math.PI/2} scale={[.37,.29,1]}><circleGeometry args={[1,18]}/><FootShadow/></mesh>
    <group ref={body}>
      <CanopyWings paths={paths} player={p}/>
      <GLBRangerModel modelUrl={BUNDLED_RANGER_GLB_PATH} visible showFieldPack
        driveRig={(rig,dt)=>{
          if(fallback.current)fallback.current.visible=false;
          const state=useGardenStore.getState();
          if(!input.paused)poseExplorer(rig,p,gait.current,dt,state.isSeated,state.currentSurface==='shallow_water',swimmer.tilt,swimmer.depth);
        }}/>
      <group ref={fallback}>
      <mesh ref={hips} scale={[.23,.17,.19]}><sphereGeometry args={[1,14,10]}/><meshStandardMaterial color={WARDROBE_PALETTES.park_ranger.trousers}/></mesh>
      <RangerAvatarMesh visible wardrobe="park_ranger" expression="curious_smile" shieldActive={false}
        {...{torsoRef,leftLegRef,rightLegRef,leftKneeRef,rightKneeRef,leftArmRef,rightArmRef,shieldAuraRef}}/>
      </group>
    </group>
  </>;
}

export default function Circuit({active,...props}:Props & {active:boolean}) {
  const phase=props.secrets.finale.phase;
  const solo=active&&(props.secrets.paths.bloom!=='idle'||props.secrets.paths.celebrate>0||phase==='listen'||phase==='echo'||(phase==='won'&&props.secrets.finale.time<9));
  return <GardenCanvas solo={solo} cycle={active?props.book.cycle:null}>{active ? <group position={[origin.x,origin.y,origin.z]}>
    <group name="white-flash"><Grove player={props.player}/><Clearing/><Crossing player={props.player}/></group>
    <GardenLife player={props.player}/>
    <FieldSites player={props.player} book={props.book}/>
    <RareVisitors secrets={props.secrets} cycle={props.book.cycle}/>
    <SkyTrails paths={props.secrets.paths} player={props.player}/>
    <SeedGardens paths={props.secrets.paths} player={props.player}/>
    <Shrine secrets={props.secrets} player={props.player}/>
    <Ranger {...props}/>
  </group> : null}</GardenCanvas>;
}
