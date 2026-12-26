import type { Conditions } from './cycle';
import { soundscape } from '../audio/soundscape';
import { distanceToLakeVictoria } from '../gis/data';
import { useGardenStore } from '../store/useGardenStore';
import { fieldPan } from './atmosphere';
import { origin, perches, type Player } from './motor';

// Short synthesized cues require no network, microphone or location access.
export class FieldAudio {
  private noise?:AudioBuffer;
  private rustle(hz:number,duration:number,level:number){
    const output=soundscape.output;
    if(!output)return;
    const ctx=output.context,now=ctx.currentTime;
    if(!this.noise){
      this.noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.5),ctx.sampleRate);
      const samples=this.noise.getChannelData(0);
      for(let j=0;j<samples.length;j++)samples[j]=Math.random()*2-1;
    }
    const src=ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
    src.buffer=this.noise;
    filter.type='bandpass';filter.frequency.value=hz;
    filter.frequency.exponentialRampToValueAtTime(hz*.42,now+duration);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(level,now+.009);
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    src.connect(filter).connect(gain).connect(output);
    src.start(now,Math.random()*.09);src.stop(now+duration);
  }
  private nextMix=0;
  private splash=false;
  private nextCall=0;
  private foot=-1;
  private lastTime=0;
  unlock(){
    soundscape.init();
  }
  private tone(hz:number,end:number,length:number,volume:number,pan:number,delay=0){
    const output=soundscape.output;
    if(!output||output.context.state!=='running')return;
    const ctx=output.context;
    const start=ctx.currentTime+delay;
    const osc=ctx.createOscillator(),gain=ctx.createGain(),stereo=ctx.createStereoPanner();
    stereo.pan.value=pan;
    osc.frequency.setValueAtTime(hz,start);
    osc.frequency.exponentialRampToValueAtTime(end,start+length);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(volume,start+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,start+length);
    osc.connect(gain).connect(stereo).connect(output);
    osc.start(start);osc.stop(start+length);
  }
  chime(index:number,delay=0){
    const pitch=[392,523,440,659,330][index];
    this.tone(pitch,pitch,.85,.09,(index-2)*.24,delay);
    this.tone(pitch*2,pitch*2,.42,.025,(index-2)*.24,delay);
  }
  rareCall(){
    this.tone(760,520,.3,.09,.25);
    this.tone(920,610,.27,.08,.25,.32);
    this.tone(710,420,.43,.09,.25,.63);
  }
  update(p:Player,dive=false,sky?:Conditions){
    const output=soundscape.output;
    if(!output)return;
    const state=useGardenStore.getState();
    if(p.elapsed<this.lastTime)this.nextCall=this.nextMix=0;
    if(output.context.currentTime>=this.nextMix){
      const streamZ=Math.max(-20,Math.min(-13,p.z))-p.z;
      const lake=distanceToLakeVictoria(p.x+origin.x,p.z+origin.z);
      soundscape.updateSpatialContext(state.currentZoneId,lake,Math.hypot(p.x,streamZ),
        fieldPan(-p.x,streamZ,p.yaw),Math.cos(p.yaw));
      this.nextMix=output.context.currentTime+.1;
    }
    if(dive&&!this.splash){
      if(sky?.night)this.tone(1150,1620,.18,.095,0);
      this.rustle(2100,.34,.38);
    }
    this.splash=dive;
    this.lastTime=p.elapsed;
    const foot=Math.floor(p.stride/Math.PI);
    if(foot!==this.foot && p.grounded && foot>0){
      const water=state.currentSurface==='shallow_water';
      this.tone(p.balancing?230:120,45,.105,p.low?.03:.065,0);
      this.rustle(water?2250:state.currentSurface==='grass'?1300:780,water?.21:.105,p.low?.045:water?.22:.115);
    }
    this.foot=foot;
    if(p.stage!==3 || p.elapsed<this.nextCall)return;
    const [x,z]=perches[p.clues]??[0,-24];
    const dx=x-p.x,dz=z-p.z,d=Math.max(1,Math.hypot(dx,dz));
    if(d>32)return;
    const pan=fieldPan(dx,dz,p.yaw);
    const high=[false,true,false,false,true][Math.floor(p.elapsed)%5];
    const pitch=high?1700:1140;
    const volume=.08/(1+d*.16);
    this.tone(pitch,pitch*1.4,.19,volume,pan);
    this.tone(pitch*1.25,pitch*.8,.21,volume,pan,.18);
    this.nextCall=p.elapsed+1.1+Math.min(d,10)*.09;
  }
}
