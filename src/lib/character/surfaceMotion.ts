import { MathUtils, Quaternion, Vector3 } from 'three';
import type { Bone } from 'three';
import type { AutoRiggedHumanoid, AutoRigPoseInput } from './autoRigHumanoid';
import clips from './waterMotion.json';
import { crossingHeight, lane } from './crossing';

const { clamp, smoothstep, lerp } = MathUtils;
type Clip = keyof typeof clips;
export type Contact = { distance: number; height: number };
export type SurfaceInput = {
  swimTilt?: number;
  rim?: number;
  exiting?: boolean;
  climbPhase?: number;
  contact?: Contact;
};

export function createSurfaceMotion() {
  return { stroke: 0, last: '' as Clip | '', sample: new Float32Array(27),
    axis: new Vector3(), dir: new Vector3(), down: new Vector3(), elbow: new Vector3(),
    rotation: new Quaternion(), parent: new Quaternion(), torso: new Quaternion() };
}
type State = ReturnType<typeof createSurfaceMotion>;

function capture(s: State, name: Clip, phase: number, dt: number) {
  const rows=clips[name], cycle=name==='swim';
  const u=clamp(phase,0,1)*(cycle?rows.length:rows.length-1);
  const a=Math.floor(u)%rows.length, b=(a+1)%rows.length;
  const blend=s.last ? 1-Math.exp(-38*dt) : 1;
  for(let i=0;i<27;i++){
    s.sample[i]+=blend*(lerp(rows[a][i],rows[b][i],u-Math.floor(u))-s.sample[i]);
  }
  if(process.env.NODE_ENV==='development' && name!==s.last){
    performance.clearMarks('ranger:'+name);
    performance.mark('ranger:'+name);
  }
  s.last=name;
}

// Orient a bind segment toward its recorded model-space direction. The
// parent is a model-space rotation, independent of camera or world yaw.
function aim(s:State,bone:Bone,rest:Vector3,parent:Quaternion,dir:Vector3,weight:number) {
  s.rotation.copy(parent).invert();
  dir.applyQuaternion(s.rotation).normalize();
  s.rotation.setFromUnitVectors(s.axis.copy(rest).normalize(),dir);
  bone.quaternion.slerp(s.rotation,weight);
}

function arm(rig:AutoRiggedHumanoid, side:number, index:number, weight:number,
  grip:number, distance:number, height:number) {
  const s=rig.surfaceMotion;
  const upper=side===1?rig.leftUpperArm:rig.rightUpperArm;
  const lower=side===1?rig.leftForeArm:rig.rightForeArm;
  const palm=s.down.set(.18*side,-.20,.01).multiplyScalar(rig.restHipsY/.78);
  if(grip>0){
    // Analytic two-link reach with a bent, outward-facing elbow. Constrain
    // the target to the reachable sphere rather than stretching the mesh.
    const shoulder=s.axis.copy(upper.position).applyQuaternion(s.torso)
      .add(s.elbow.copy(rig.spine.position).applyQuaternion(rig.hips.quaternion))
      .add(rig.hips.position);
    const target=s.dir.set(side*.235,height+.025,distance).sub(shoulder);
    const l1=lower.position.length(),l2=palm.length();
    const d=clamp(target.length(),.08,l1+l2-.002);
    target.normalize();
    const along=(d*d+l1*l1-l2*l2)/(2*d);
    const bend=s.elbow.set(.65*side,-.6,-1);
    bend.addScaledVector(target,-bend.dot(target)).normalize();
    bend.multiplyScalar(Math.sqrt(Math.max(0,l1*l1-along*along))).addScaledVector(target,along);
    target.multiplyScalar(d).sub(bend);
    bend.normalize().lerp(s.axis.fromArray(s.sample,index),1-grip);
    target.normalize().lerp(s.axis.fromArray(s.sample,index+3),1-grip);
  }else{
    s.elbow.fromArray(s.sample,index);
    s.dir.fromArray(s.sample,index+3);
  }
  aim(s,upper,lower.position,s.torso,s.elbow,weight);
  s.parent.multiplyQuaternions(s.torso,upper.quaternion);
  aim(s,lower,palm,s.parent,s.dir,weight);
}

export function poseSurface(rig: AutoRiggedHumanoid,input:AutoRigPoseInput) {
  const s=rig.surfaceMotion;
  const d=input.rim ?? -Infinity, phase=input.climbPhase ?? 0;
  const contact=input.contact;
  const vault=rig.traversal.action==='vault' && !!contact;
  const pool=d>-.65 && !input.isJumping && !input.isSliding && !input.isSeated;
  if(!phase && !pool && !vault){s.last='';return;}
  let name:Clip, t:number, grip=0, weight=1, distance=0, height=0, swim=0;
  if(vault && contact){
    distance=contact.distance;
    height=contact.height;
    weight=1-smoothstep(Math.abs(distance-.22),.32,1.2);
    grip=1-smoothstep(Math.abs(distance-.22),.18,.52);
    name=distance>.58?'reach':'support';
    t=name==='reach'?(1.4-distance)/.82:(.58-distance)/1.25;
  }else if(phase){
    name=phase<.28?'grab':phase<.62?'pull':'climb';
    t=name==='grab'?phase/.28:name==='pull'?(phase-.28)/.34:(phase-.62)/.38;
    weight=smoothstep(phase,0,.13)*(1-smoothstep(phase,.76,1));
    distance=contact?.distance ?? .36;
    height=contact?.height ?? 1.5;
    grip=smoothstep(phase,.14,.26)*(1-smoothstep(phase,.54,.71));
  }else{
    const exit=!!input.exiting;
    weight=smoothstep(d,-.65,.22);
    swim=smoothstep(d,.55,1.55);
    s.stroke=(s.stroke+input.dt*(.28+.19*Math.min(input.speed,3)))%1;
    if(d>=1.55){name='swim';t=s.stroke;}
    else if(!exit){name='enter';t=(d+.65)/2.2;}
    else{
      name=d>.65?'grab':d>.3?'pull':'climb';
      t=name==='grab'?(1.55-d)/.9:name==='pull'?(.65-d)/.35:(.3-d)/.95;
      grip=smoothstep(d,-.03,.24)*(1-smoothstep(d,.48,.83));
      distance=d;
      height=lane.deck-crossingHeight(d,lane.deck);
    }
  }
  if(weight<=0){s.last='';return;}
  capture(s,name,t,input.dt);
  const recordedPitch=clamp(Math.atan2(s.sample[2],s.sample[1]),-.28,1.48);
  const pitch=vault ? .88 : lerp(recordedPitch,Math.max(.48,recordedPitch),grip)+swim*(input.swimTilt??0);
  rig.hips.rotation.set(lerp(rig.hips.rotation.x,pitch,weight),
    rig.hips.rotation.y*(1-weight),lerp(rig.hips.rotation.z,-s.sample[0],weight));
  rig.spine.quaternion.slerp(s.rotation.identity(),weight);
  rig.head.rotation.x=lerp(rig.head.rotation.x,-pitch*.62,weight);
  s.torso.multiplyQuaternions(rig.hips.quaternion,rig.spine.quaternion);
  if(grip){
    const y=clamp(rig.hips.position.y,height-.83,height+.12);
    rig.hips.position.y=lerp(rig.hips.position.y,y,grip*weight);
  }
  if(vault){
    rig.leftUpLeg.rotation.x-=pitch*weight;
    rig.rightUpLeg.rotation.x-=pitch*weight;
  }else{
    rig.hips.position.y+=swim*Math.sin(s.stroke*Math.PI*4)*.025;
    for(let i=0;i<2;i++){
      const thigh=i?rig.rightUpLeg:rig.leftUpLeg, shin=i?rig.rightLeg:rig.leftLeg;
      const foot=i?rig.rightFoot:rig.leftFoot;
      aim(s,thigh,shin.position,rig.hips.quaternion,s.dir.fromArray(s.sample,9+12*i),weight);
      s.parent.multiplyQuaternions(rig.hips.quaternion,thigh.quaternion);
      aim(s,shin,foot.position,s.parent,s.dir.fromArray(s.sample,12+12*i),weight);
      foot.rotation.x=lerp(foot.rotation.x,.2,weight);
    }
  }
  arm(rig,1,3,weight,grip,distance,height);
  arm(rig,-1,15,weight,grip,distance,height);
}
