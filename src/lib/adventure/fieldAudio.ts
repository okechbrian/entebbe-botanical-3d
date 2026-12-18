import { perches, type Player } from './motor';

// Short synthesized cues require no network, microphone or location access.
export class FieldAudio {
  private context?:AudioContext;
  private nextCall=0;
  private foot=-1;
  private lastTime=0;
  unlock(){
    if(!window.AudioContext)return;
    this.context??=new AudioContext();
    if(this.context.state==='suspended')void this.context.resume();
  }
  close(){void this.context?.close();}
  private tone(hz:number,end:number,length:number,volume:number,pan:number,delay=0){
    const ctx=this.context;
    if(!ctx||ctx.state!=='running')return;
    const start=ctx.currentTime+delay;
    const osc=ctx.createOscillator(),gain=ctx.createGain(),stereo=ctx.createStereoPanner();
    stereo.pan.value=pan;
    osc.frequency.setValueAtTime(hz,start);
    osc.frequency.exponentialRampToValueAtTime(end,start+length);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(volume,start+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,start+length);
    osc.connect(gain).connect(stereo).connect(ctx.destination);
    osc.start(start);osc.stop(start+length);
  }
  update(p:Player){
    if(!this.context)return;
    if(p.elapsed<this.lastTime)this.nextCall=0;
    this.lastTime=p.elapsed;
    const foot=Math.floor(p.stride/Math.PI);
    if(foot!==this.foot && p.grounded && foot>0){
      this.tone(p.balancing?230:120,45,.105,p.low?.018:.045,0);
    }
    this.foot=foot;
    if(p.stage!==3 || p.elapsed<this.nextCall)return;
    const [x,z]=perches[p.clues]??[0,-24];
    const dx=x-p.x,dz=z-p.z,d=Math.max(1,Math.hypot(dx,dz));
    const pan=(Math.cos(p.yaw)*dx+Math.sin(p.yaw)*dz)/d;
    const high=[false,true,false,false,true][Math.floor(p.elapsed)%5];
    const pitch=high?1700:1140;
    const volume=.08/(1+d*.16);
    this.tone(pitch,pitch*1.4,.19,volume,pan);
    this.tone(pitch*1.25,pitch*.8,.21,volume,pan,.18);
    this.nextCall=p.elapsed+1.1+Math.min(d,10)*.09;
  }
}
