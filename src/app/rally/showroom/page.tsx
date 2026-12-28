'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Rotate3D, Sun, Sunset, Moon, Plus, Minus, Lightbulb, Pause, RotateCcw } from 'lucide-react';
import { studio, views } from './studio';
import './showroom.css';

const moods = ['Studio','Sunset','Night'];
export default function Showroom() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<ReturnType<typeof studio> | null>(null);
  const [status,setStatus] = useState('loading');
  const [view,setView] = useState(0);
  const [detail,setDetail] = useState(false);
  const [spinning,setSpinning] = useState(false);
  const [lights,setLights] = useState(false);
  const [mode,setMode] = useState(0);
  useEffect(() => {
    const fail = () => setStatus('error');
    const surface = canvas.current!;
    try {
      api.current = studio(surface, () => setStatus('ready'), fail, () => {
        setSpinning(false);
        setView(-1);
      });
    } catch { fail(); }
    surface.addEventListener('webglcontextlost',fail);
    return () => {
      surface.removeEventListener('webglcontextlost',fail);
      api.current?.dispose();
      api.current = null;
    };
  },[]);
  function focus(i: number) {
    setDetail(i>=4);
    setView(i);
    setSpinning(false);
    api.current?.focus(i);
  }
  function lamp(value: boolean) {
    setLights(value);
    api.current?.lamps(value);
  }
  return (
    <main className="polo-studio" data-mood={mode} data-detail={detail}>
      <header>
        <Link href="/rally"><ArrowLeft size={18}/> Garage</Link>
        <div className="ps-modes" role="group" aria-label="Lighting">
          {[Sun, Sunset, Moon].map((Icon,i) =>
            <button key={i} aria-label={moods[i]} aria-pressed={mode===i} onClick={()=>{
              api.current?.lighting(i);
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
      <canvas ref={canvas} aria-label="3D Polo. Use left and right arrow keys to orbit, plus and minus to zoom." tabIndex={0}
        onKeyDown={e=>{
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') api.current?.adjust(e.key==='ArrowLeft'?-.16:.16,1);
          else if (['+','=','-'].includes(e.key)) api.current?.adjust(0,e.key==='-'?1.15:.87);
          else return;
          e.preventDefault();
        }}/>
      {status!=='ready' && <div role="status" className="ps-load">
        {status==='loading' ? 'Preparing the Polo…' : <>Unable to display the 3D model. Check WebGL and <button onClick={()=>location.reload()}>retry</button>.</>}
      </div>}
      <div className="ps-tools" role="group" aria-label="Inspection controls">
        <button title="Zoom in" aria-label="Zoom in" onClick={()=>api.current?.adjust(0,.84)}><Plus/></button>
        <button title="Zoom out" aria-label="Zoom out" onClick={()=>api.current?.adjust(0,1.19)}><Minus/></button>
        <button title="Headlights" aria-label="Headlights" aria-pressed={lights} onClick={()=>lamp(!lights)}><Lightbulb/></button>
        <button title="Reset view" aria-label="Reset view" onClick={()=>focus(0)}><RotateCcw/></button>
      </div>
      <footer>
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
