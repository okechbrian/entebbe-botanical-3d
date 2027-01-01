'use client';

import { useEffect, useRef, useState } from 'react';
import { createGraphics, requestedBackend, type Backend } from '@/lib/graphicsRenderer';
import Link from 'next/link';
import { ArrowLeft, Rotate3D, Sun, Sunset, Moon, Plus, Minus, Lightbulb, Pause, RotateCcw } from 'lucide-react';
import { prepareFinish, studio, views } from './studio';
import './showroom.css';

const moods = ['Studio','Sunset','Night'];
export default function Showroom() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<ReturnType<typeof studio> | null>(null);
  const preset=useRef({view:0, mode:0, lights:false});
  const [backend,setBackend] = useState<Backend|null>(null);
  const [fallback,setFallback] = useState(false);
  const [status,setStatus] = useState('loading');
  const [view,setView] = useState(0);
  const [detail,setDetail] = useState(false);
  const [spinning,setSpinning] = useState(false);
  const [lights,setLights] = useState(false);
  const [mode,setMode] = useState(0);
  useEffect(()=>setBackend(requestedBackend(location.search)),[]);
  useEffect(() => {
    if(!backend)return;
    const surface=canvas.current!;
    let active=true;
    const fail=()=>{
      if(!active)return;
      active=false;
      if(backend==='webgpu'){
        setStatus('loading');
        setFallback(true);
        setView(preset.current.view);
        setDetail(preset.current.view>=4);
        setSpinning(false);
        setBackend('webgl');
      } else setStatus('error');
    };
    const timeout=window.setTimeout(fail,backend==='webgpu'?30000:60000);
    const ready=()=>{
      if(!active)return;
      window.clearTimeout(timeout);
      setStatus('ready');
    };
    // Defer acquisition past React's development-only mount/cleanup cycle.
    void Promise.resolve().then(async()=>{
      if(!active)return;
      // Fetch the bake while the GPU device and Three.js backend initialize.
      const finish=backend==='webgpu' ? prepareFinish().catch(()=>null) : undefined;
      const graphics=await createGraphics(surface,backend,fail);
      if(!active){graphics.dispose();return;}
      try {
        const bake=await finish;
        if(bake===null)throw new Error('WebGPU finish unavailable');
        if(!active){graphics.dispose();return;}
        api.current=studio(surface,graphics,ready,fail,()=>{
          setSpinning(false);
          setView(-1);
        },bake);
        const settings=preset.current;
        api.current.focus(settings.view);
        api.current.lighting(settings.mode);
        api.current.lamps(settings.lights);
      } catch(error){
        graphics.dispose();
        throw error;
      }
    }).catch(fail);
    return ()=>{
      active=false;
      window.clearTimeout(timeout);
      api.current?.dispose();
      api.current=null;
    };
  },[backend]);
  function start(next:Backend){
    const url=new URL(location.href);
    url.searchParams.set('renderer',next);
    history.replaceState(null,'',url);
    setFallback(false);
    setBackend(next);
    setStatus('loading');
    setView(preset.current.view);
    setDetail(preset.current.view>=4);
    setSpinning(false);
  }
  function focus(i: number) {
    preset.current.view=i;
    setDetail(i>=4);
    setView(i);
    setSpinning(false);
    api.current?.focus(i);
  }
  function lamp(value: boolean) {
    preset.current.lights=value;
    setLights(value);
    api.current?.lamps(value);
  }
  return (
    <main className="polo-studio" data-renderer={status==='ready'?backend:undefined} data-mood={mode} data-detail={detail}>
      <header>
        <Link href="/rally"><ArrowLeft size={18}/> Garage</Link>
        <div className="ps-backends" role="group" aria-label="Graphics renderer">
          {(['webgl','webgpu'] as const).map(id=><button key={id}
            aria-pressed={backend===id} disabled={status==='loading'||backend===id}
            onClick={()=>start(id)}>{id==='webgpu'?'WebGPU':'WebGL'}</button>)}
        </div>
        <div inert={status!=='ready'} className="ps-modes" role="group" aria-label="Lighting">
          {[Sun, Sunset, Moon].map((Icon,i) =>
            <button key={i} aria-label={moods[i]} aria-pressed={mode===i} onClick={()=>{
              api.current?.lighting(i);
              preset.current.mode=i;
              setMode(i);
              lamp(i===2);
            }}><Icon size={17}/><span>{moods[i]}</span></button>)}
        </div>
      </header>
      <div className="ps-title">
        <div><i/> Red Earth Rally &nbsp; / &nbsp; Showroom</div>
        <h1>Volkswagen <b>Polo</b></h1>
        <p>2006 <em/> 1.6 BTS <em/> Five-door <em/> Onyx black</p>
      </div>
      <canvas key={backend} ref={canvas} aria-label="3D Polo. Use left and right arrow keys to orbit, plus and minus to zoom." tabIndex={0}
        onKeyDown={e=>{
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') api.current?.adjust(e.key==='ArrowLeft'?-.16:.16,1);
          else if (['+','=','-'].includes(e.key)) api.current?.adjust(0,e.key==='-'?1.15:.87);
          else return;
          e.preventDefault();
        }}/>
      {status!=='ready' && <div role="status" className="ps-load">
        {status==='loading' ? (backend==='webgpu'?'Preparing WebGPU and the Polo...':'Preparing the Polo...') : <>Unable to display the 3D model. Check WebGL and <button onClick={()=>location.reload()}>retry</button>.</>}
      </div>}
      {fallback && status==='ready' && <div className="ps-fallback" role="status">WebGPU unavailable. Using WebGL.</div>}
      <div inert={status!=='ready'} className="ps-tools" role="group" aria-label="Inspection controls">
        <button title="Zoom in" aria-label="Zoom in" onClick={()=>api.current?.adjust(0,.84)}><Plus/></button>
        <button title="Zoom out" aria-label="Zoom out" onClick={()=>api.current?.adjust(0,1.19)}><Minus/></button>
        <button title="Headlights" aria-label="Headlights" aria-pressed={lights} onClick={()=>lamp(!lights)}><Lightbulb/></button>
        <button title="Reset view" aria-label="Reset view" onClick={()=>focus(0)}><RotateCcw/></button>
      </div>
      <footer inert={status!=='ready'}>
        <div className="ps-guide">Drag to rotate &nbsp; · &nbsp; Scroll or pinch to zoom</div>
        <nav aria-label="Camera views">
          <button aria-label="Auto rotate" aria-pressed={spinning} onClick={()=>{
            if (!spinning) {
              focus(0);
              setView(-1);
            }
            api.current?.spin(!spinning);
            setSpinning(!spinning);
          }}>{spinning?<Pause size={18}/>:<Rotate3D size={18}/>} 360°</button>
          {views.map((v,i)=><button key={v.name} onClick={()=>focus(i)} aria-pressed={view===i}>
            {v.name}
          </button>)}
        </nav>
      </footer>
    </main>
  );
}
