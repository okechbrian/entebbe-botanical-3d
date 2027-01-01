'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CloudFog, CloudRain, Pause, Play, RotateCcw, Sunrise, Sunset, Trees } from 'lucide-react';
import { requestedBackend,type Backend } from '@/lib/graphicsRenderer';
import { rainforest, type TrailState } from './scene';
import { conditions,length } from './trail';
import css from './pilot.module.css';

const icons=[Sunrise,CloudFog,CloudRain,Sunset];
export default function ForestPilot(){
  const canvas=useRef<HTMLCanvasElement>(null);
  const sim=useRef<TrailState>({mode:0,progress:0,time:0,playing:false,yaw:0});
  const [backend,setBackend]=useState<Backend>();
  const [status,setStatus]=useState('loading');
  const [fallback,setFallback]=useState(false);
  const [fps,setFps]=useState(0);
  const [mode,choose]=useState(0);
  const [walking,walk]=useState(false);
  const [progress,setProgress]=useState(0);
  const drag=useRef<number|null>(null);
  useEffect(()=>setBackend(requestedBackend(location.search)),[]);
  useEffect(()=>{
    if(!backend)return;
    const surface=canvas.current!;
    let active=true,release:(()=>void)|undefined;
    function fail(){
      if(!active)return;
      active=false;
      release?.();
      if(backend==='webgpu'){
        setStatus('loading');setFallback(true);setBackend('webgl');
      }else setStatus('error');
    }
    const timeout=window.setTimeout(fail,45000);
    const start=requestAnimationFrame(()=>{
      rainforest(surface,backend,sim.current,fail,n=>{if(active)setFps(n);}).then(dispose=>{
        if(!active){dispose();return;}
        release=dispose;
        clearTimeout(timeout);
        setStatus('ready');
      }).catch(fail);
    });
    return ()=>{
      active=false;
      clearTimeout(timeout);
      cancelAnimationFrame(start);
      release?.();
    };
  },[backend]);
  useEffect(()=>{
    if(!walking)return;
    const timer=window.setInterval(()=>{
      setProgress(sim.current.progress);
      if(!sim.current.playing)walk(false);
    },90);
    return ()=>clearInterval(timer);
  },[walking]);
  function seek(p:number){
    sim.current.progress=Math.min(1,Math.max(0,p));
    setProgress(sim.current.progress);
  }
  function toggle(){
    if(sim.current.progress>=1)seek(0);
    sim.current.playing=!sim.current.playing;
    walk(sim.current.playing);
    setFps(0);
  }
  function switchTo(id:Backend){
    const url=new URL(location.href);
    url.searchParams.set('renderer',id);
    history.replaceState(null,'',url);
    setStatus('loading');setFps(0);setFallback(false);setBackend(id);
  }
  return <main className={css.pilot} data-renderer={status==='ready'?backend:undefined} data-climate={mode}>
    <canvas key={backend} ref={canvas} tabIndex={0} aria-label="Rainforest. Drag or press left and right to look around. Use up and down to move."
      onPointerDown={e=>{drag.current=e.clientX;e.currentTarget.setPointerCapture(e.pointerId);}}
      onLostPointerCapture={()=>{drag.current=null;}}
      onPointerMove={e=>{
        if(drag.current===null)return;
        sim.current.yaw+=(e.clientX-drag.current)*.006;
        drag.current=e.clientX;
      }}
      onKeyDown={e=>{
        if(e.key==='ArrowLeft')sim.current.yaw+=.1;
        else if(e.key==='ArrowRight')sim.current.yaw-=.1;
        else if(e.key==='ArrowUp'||e.key==='ArrowDown')seek(sim.current.progress+(e.key==='ArrowUp'?.015:-.015));
        else if(e.key===' ')toggle();
        else return;
        e.preventDefault();
      }}/>
    <header>
      <Link href="/explore?roam=rainforest"><ArrowLeft size={17}/> Explore</Link>
      <div className={css.switcher} role="group" aria-label="Renderer">
        {(['webgl','webgpu'] as const).map(id=><button key={id} disabled={status==='loading'||id===backend}
          aria-pressed={id===backend} onClick={()=>switchTo(id)}>{id==='webgpu'?'WebGPU':'WebGL'}</button>)}
      </div>
    </header>
    <section className={css.heading}>
      <small><Trees size={15}/> Entebbe &nbsp;/&nbsp; Graphics pilot</small>
      <h1>Tarzan Rainforest</h1>
      <p>{fallback?'WebGPU unavailable. Using WebGL.':walking&&fps?fps+' FPS':'Drag to look around'}</p>
    </section>
    {status!=='ready'&&<div className={css.loader} role="status">{status==='error'?
      <button onClick={()=>location.reload()}>Unable to open the trail. Retry</button>:
      <><Trees size={32}/> Preparing the rainforest...</>}</div>}
    <footer inert={status!=='ready'}>
      <div className={css.weather} role="group" aria-label="Conditions">
        {conditions.map(({name},i)=>{
          const Icon=icons[i];
          return <button key={name} aria-pressed={mode===i} onClick={()=>{sim.current.mode=i;choose(i);}}>
            <Icon size={17}/>{name}</button>;
        })}
      </div>
      <div className={css.walk}>
        <button aria-label={walking?'Pause walk':'Walk trail'} onClick={toggle}>
          {walking?<Pause size={17}/>:<Play size={17}/>} {walking?'Pause':'Walk'}</button>
        <input aria-label="Trail position" type="range" step=".001" min="0" max="1" value={progress}
          onChange={e=>seek(e.target.valueAsNumber)}/>
        <output>{(length*progress).toFixed(1)} m</output>
        <button aria-label="Reset view" onClick={()=>{
          Object.assign(sim.current,{progress:0,time:0,yaw:0,playing:false});setProgress(0);walk(false);
        }}><RotateCcw size={18}/></button>
      </div>
    </footer>
  </main>;
}
