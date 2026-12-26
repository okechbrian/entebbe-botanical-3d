import type { ZoneId } from '../gis/types';

import { habitats, habitatMix } from '../adventure/atmosphere';

class GardenSoundscape {
  private leaves?: BiquadFilterNode;
  private brook?: GainNode;
  private insects?: GainNode;
  private streamPan?: StereoPannerNode;
  private wavePan?: StereoPannerNode;
  private paused=false;
  private night=false;
  setNight(night:boolean){this.night=night;}

  get output(){return this.masterGain;}

  setPaused(paused:boolean){
    this.paused=paused;
    this.fadeMaster();
  }

  private fadeMaster(){
    if(!this.masterGain||!this.ctx)return;
    const param=this.masterGain.gain;
    param.cancelScheduledValues(this.ctx.currentTime);
    param.setTargetAtTime(this.enabled&&!this.paused?.55:0,this.ctx.currentTime,.035);
  }

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private lakeGain: GainNode | null = null;
  private forestGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private enabled = true;
  private started = false;
  private birdTimer: number | null = null;
  private currentZone: ZoneId = 'heritage_gate';
  private isRaining = false;

  init() {
    if (typeof window === 'undefined') return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.enabled && !this.paused ? 0.55 : 0;
    this.masterGain.connect(this.ctx.destination);

    this.setupLakeWaves();
    this.setupCanopyBreeze();
    this.setupRainAmbience();
    this.setupDetails(this.ctx,this.masterGain);
    this.startBirdLoop();
    this.started = true;
  }

  setWeather(weather: 'clear' | 'rain') {
    this.isRaining = weather === 'rain';
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(this.isRaining ? 0.18 : 0.0, this.ctx.currentTime, 0.45);
    }
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (enabled && !this.started) {
      this.init();
    }
    this.fadeMaster();
  }

  updateSpatialContext(zone: ZoneId, distToLakeMeters: number, stream=Infinity, pan=0, east=0) {
    this.currentZone = zone;
    if (!this.ctx || !this.lakeGain || !this.forestGain) return;
    const m=habitatMix(zone,distToLakeMeters,stream,this.isRaining);
    const fade=(param:AudioParam|undefined,value:number,time=.65)=>
      param?.setTargetAtTime(value,this.ctx!.currentTime,time);
    fade(this.lakeGain.gain,m.waves);
    fade(this.wavePan?.pan,east*.6,.18);
    fade(this.forestGain.gain,m.breeze);
    fade(this.leaves?.frequency,m.leaves);
    fade(this.insects?.gain,m.insects*(this.night?2.1:1));
    fade(this.brook?.gain,m.brook,.33);
    fade(this.streamPan?.pan,pan*.78,.18);
  }

  // Narrow bands of modulated noise give the stream and cicadas different
  // textures without downloading loops or playing a continuous pitched tone.
  private setupDetails(ctx:AudioContext,output:GainNode){
    const layer=(hz:number,q:number,rate:number,depth:number)=>{
      const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
      const pulse=ctx.createOscillator(),swing=ctx.createGain();
      const gain=ctx.createGain(),pan=ctx.createStereoPanner();
      noise.buffer=this.createNoiseBuffer(5);noise.loop=true;
      filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=q;
      pulse.frequency.value=rate;swing.gain.value=depth;
      pulse.connect(swing).connect(filter.frequency);
      gain.gain.value=0;
      noise.connect(filter).connect(gain).connect(pan).connect(output);
      pulse.start();noise.start();
      return {gain,pan};
    };
    const stream=layer(1930,.85,2.33,490);
    this.brook=stream.gain;this.streamPan=stream.pan;
    this.insects=layer(5180,9,5.9,390).gain;
  }

  private createNoiseBuffer(seconds = 3): AudioBuffer {
    const ctx = this.ctx!;
    const bufferSize = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.8;
    }
    return buffer;
  }

  private setupLakeWaves() {
    if (!this.ctx || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(4);
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    // Wave swell LFO
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.lakeGain = this.ctx.createGain();
    this.lakeGain.gain.value = 0.04;

    src.connect(filter);
    this.wavePan=this.ctx.createStereoPanner();
    filter.connect(this.lakeGain).connect(this.wavePan).connect(this.masterGain);
    src.start();
  }

  private setupCanopyBreeze() {
    if (!this.ctx || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(3);
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    this.leaves=filter;
    filter.frequency.value = 650;
    const breeze=src.context.createOscillator(),swing=src.context.createGain();
    breeze.frequency.value=.19;swing.gain.value=175;
    breeze.connect(swing).connect(filter.frequency);breeze.start();
    filter.Q.value = 0.8;

    this.forestGain = this.ctx.createGain();
    this.forestGain.gain.value = 0.08;

    src.connect(filter);
    filter.connect(this.forestGain);
    this.forestGain.connect(this.masterGain);
    src.start();
  }

  private setupRainAmbience() {
    if (!this.ctx || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(3);
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1450;
    filter.Q.value = 0.55;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = this.isRaining ? 0.18 : 0.0;

    src.connect(filter);
    filter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    src.start();
  }

  private startBirdLoop() {
    if (typeof window === 'undefined') return;
    const scheduleNext = () => {
      const delay = 1900 + Math.random() * 3400;
      this.birdTimer = window.setTimeout(() => {
        if (this.enabled && !this.paused && this.ctx && this.ctx.state === 'running') {
          if(!this.night && (!this.isRaining||Math.random()<.22))this.triggerBirdOrPrimate();
        }
        scheduleNext();
      }, delay);
    };
    scheduleNext();
  }

  private triggerBirdOrPrimate() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Occasional distant colobus monkey call in rainforest
    if (this.currentZone === 'rainforest' && Math.random() < 0.25) {
      for (let i = 0; i < 3; i++) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        const t = now + i * 0.18;
        osc.frequency.setValueAtTime(165 - i * 12, t);
        osc.frequency.exponentialRampToValueAtTime(110, t + 0.14);

        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 520;

        g.gain.setValueAtTime(0.001, t);
        g.gain.exponentialRampToValueAtTime(0.045, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

        osc.connect(filt);
        filt.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.16);
      }
      return;
    }

    // Melodic Ugandan garden bird chirp cluster (weaver / sunbird / kingfisher)
    const notes = 2 + Math.floor(Math.random() * 3);
    const baseFreq = habitats[this.currentZone].chirp * (.92 + Math.random()*.16);
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.random() * 1.4 - 0.7;
    panner.connect(this.masterGain);

    for (let i = 0; i < notes; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * (0.09 + Math.random() * 0.06);
      const f0 = baseFreq * (0.9 + Math.random() * 0.25);
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * (Math.random() > 0.4 ? 1.28 : 0.78), t + 0.07);

      g.gain.setValueAtTime(0.0005, t);
      g.gain.exponentialRampToValueAtTime(0.035, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.08);

      osc.connect(g);
      g.connect(panner);
      osc.start(t);
      osc.stop(t + 0.09);
    }
  }

  playFootstep(zone: ZoneId) {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const base = zone === 'rainforest' ? 105 : zone === 'lakeshore' ? 145 : 125;
    osc.frequency.setValueAtTime(base + Math.random() * 20, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.055);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playSeedPickup() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.1);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playJump() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.14);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playTurn() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.08);
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playPowerUp() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  playCrash() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.28);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  dispose() {
    if (this.birdTimer) clearTimeout(this.birdTimer);
    if (this.ctx) void this.ctx.close();
  }
}

export const soundscape = new GardenSoundscape();
