'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowUp, ChevronsDown, Crosshair, Footprints, Pause, RotateCcw } from 'lucide-react';
import { clearInput, controls, look, spawn } from '@/lib/adventure/motor';
import './circuit.css';
import { FieldAudio } from '@/lib/adventure/fieldAudio';

const Circuit=dynamic(()=>import('./Circuit'),{ssr:false,loading:()=> <p>Opening the clearing…</p>});
const goals=['Jump over the striped root','Crouch under the branch','Reach the golden marker','Climb ahead or follow leaves left','Walk across the fallen log','Photograph the colobus','The White Flash · Recorded'];
const journalKey='entebbe.white-flash.3d.v1';

export default function Training() {
  const [p]=useState(spawn),[i]=useState(controls);
  const [audio]=useState(()=>new FieldAudio());
  const [sound,setSound]=useState(true);
  useEffect(()=>{
    function start(){if(sound)audio.unlock();}
    window.addEventListener('keydown',start);
    window.addEventListener('pointerdown',start);
    return ()=>{
      window.removeEventListener('keydown',start);
      window.removeEventListener('pointerdown',start);
    };
  },[audio,sound]);
  useEffect(()=>()=>audio.close(),[audio]);
  const [paused,setPaused]=useState(false),[left,setLeft]=useState(false);
  const [low,setLow]=useState(false),[sprint,setSprint]=useState(false);
  const [stage,setStage]=useState(-1);
  const [hint,setHint]=useState(''),[aim,setAim]=useState(false);
  const [photos,setPhotos]=useState<Record<string,string>>({});
  const [legacy,setLegacy]=useState<string[]>([]);
  const [saved,setSaved]=useState(true);
  const [journal,openJournal]=useState(false);
  useEffect(()=>{
    try{
      const data=JSON.parse(localStorage.getItem(journalKey)||'{}');
      setPhotos(Object.fromEntries(['Shortcut','Listening trail'].filter(k=>typeof data[k]==='string'&&data[k].startsWith('data:image/jpeg;base64,')).map(k=>[k,data[k]])));
    }catch{setSaved(false);}
    try{
      const old=JSON.parse(localStorage.getItem('entebbe.white-flash.v1')||'[]');
      if(Array.isArray(old))setLegacy(['Listening trail','Shortcut'].filter(k=>old.includes(k)));
    }catch{/* A damaged earlier journal must not affect new photos. */}
  },[]);
  const camera=useCallback(()=>{
    if(p.stage!==5)return;
    p.aim=!p.aim;setAim(p.aim);
    p.pitch=p.aim?-.08:.24;
  },[p]);
  const stick=useRef<number|null>(null),drag=useRef<{id:number;x:number;y:number}|null>(null);
  const knob=useRef<HTMLSpanElement>(null);
  const report=useCallback((n:number,c:boolean,h:string)=>{setStage(n);setLow(c);setHint(h);},[]);
  const stop=useCallback((pause:boolean)=>{
    i.paused=pause;
    clearInput(i);
    drag.current=null;stick.current=null;
    if(knob.current) knob.current.style.transform='';
    setPaused(pause);setSprint(false);
  },[i]);
  function capture(image:string){
    const next={...photos,[p.route]:image};
    setPhotos(next);setAim(false);openJournal(true);stop(true);
    try{localStorage.setItem(journalKey,JSON.stringify(next));setSaved(true);}catch{setSaved(false);}
  }
  function reset(fork=false){
    Object.assign(p,spawn());
    if(fork){p.stage=3;p.z=-9;p.y=.24;}
    setAim(false);openJournal(false);stop(false);
  }
  const center=useCallback(()=>{p.yaw=Math.PI-p.facing;p.pitch=p.aim?-.08:.24;},[p]);
  useEffect(()=>{
    function down(e:KeyboardEvent) {
      if(e.code==='Escape'&&!e.repeat){openJournal(false);stop(!i.paused);return;}
      if(i.paused||e.ctrlKey||e.metaKey||e.altKey) return;
      if(e.code==='Space')e.preventDefault();
      i.keys.add(e.code);
      if(e.repeat)return;
      if(e.code==='Space'){if(p.aim)i.shutter=true;else i.jump=true;}
      if(e.code==='KeyE')i.interact=true;
      if(e.code==='KeyF')camera();
      if(e.code==='KeyC')i.crouch=!i.crouch;
      if(e.code==='KeyR')center();
    }
    function up(e:KeyboardEvent){i.keys.delete(e.code);}
    function blur(){stop(true);}
    window.addEventListener('keydown',down);
    window.addEventListener('keyup',up);
    window.addEventListener('blur',blur);
    return ()=>{
      window.removeEventListener('keydown',down);
      window.removeEventListener('keyup',up);
      window.removeEventListener('blur',blur);
    };
  },[i,p,stop,center,camera]);

  function move(e:PointerEvent<HTMLDivElement>){
    if(stick.current!==e.pointerId)return;
    const rect=e.currentTarget.getBoundingClientRect();
    const x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2;
    const size=Math.max(36,Math.hypot(x,y));
    i.right=x/size;i.forward=-y/size;
    if(knob.current)knob.current.style.transform='translate('+i.right*36+'px,'+(-i.forward*36)+'px)';
  }
  function release(e:PointerEvent){
    if(e.pointerId===stick.current){
      stick.current=null;i.right=i.forward=0;
      if(knob.current)knob.current.style.transform='';
    }
    if(e.pointerId===drag.current?.id)drag.current=null;
  }
  return <main className="training" data-left={left}>
    <Circuit player={p} input={i} report={report} capture={capture} audio={sound?audio:null}/>
    {!paused && <>
      <div className="orbit" aria-label="Drag to look around"
        onPointerDown={e=>{
          if(drag.current)return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};
        }}
        onPointerMove={e=>{
          const d=drag.current;
          if(d?.id!==e.pointerId)return;
          look(p,i,e.clientX-d.x,e.clientY-d.y);
          d.x=e.clientX;d.y=e.clientY;
        }}
        onLostPointerCapture={release} onPointerCancel={release} onPointerUp={release}/>
      <header>
        <div><small>THE WHITE FLASH  /  {Math.max(0,stage)} OF 6</small>
        <h1 aria-live="polite">{goals[stage]??'Entering the clearing…'}</h1></div>
        <button aria-label="Pause" onClick={()=>stop(true)}><Pause/></button>
      </header>
      {aim&&<div className="finder"/>}
      <div className="context">
        {hint==='Climb'?<button className="gold" onClick={()=>{i.interact=true;}}>Climb · E</button>:hint&&<span>{hint}</span>}
        {stage===5&&<button onClick={camera}>{aim?'Lower camera':'Camera · F'}</button>}
        {stage===6&&<button onClick={()=>{openJournal(true);stop(true);}}>Field journal</button>}
      </div>
      <div className="stick" aria-label="Move ranger"
        onPointerDown={e=>{
          if(stick.current!==null)return;
          e.currentTarget.setPointerCapture(e.pointerId);stick.current=e.pointerId;move(e);
        }} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
        <span ref={knob}/>
      </div>
      <div className="moves">
        <button onClick={center}><Crosshair/>Center</button>
        <button aria-pressed={sprint} onClick={()=>{i.sprint=!i.sprint;setSprint(i.sprint);}}><Footprints/>Sprint</button>
        <button aria-pressed={low} onClick={()=>{i.crouch=!i.crouch;}}><ChevronsDown/>Crouch</button>
        <button className="gold" onClick={()=>{if(aim)i.shutter=true;else i.jump=true;}}>{aim?'Photo':<><ArrowUp/>Jump</>}</button>
      </div>
      <p className="keys">WASD move · Drag to look · Shift sprint · Space jump / photo · C crouch · E climb · F camera · Esc pause</p>
    </>}
    {paused && <aside><section>
      {journal?<><small>FIELD JOURNAL · {Object.keys(photos).length} / 2 TRAILS</small>
        <h1>Black-and-white colobus</h1>
        {Object.entries(photos).map(([route,image])=><figure key={route}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt={'Colobus sighting · '+route}/><figcaption>{route}</figcaption>
        </figure>)}
        {legacy.length>0&&<p>Earlier illustrated discoveries · {legacy.join(' · ')}</p>}
        <p>Under the rustle of leaves, a softer sound. Water moving through reeds…</p>
        {!saved&&<p>Storage unavailable. Photos last for this visit only.</p>}
        <button className="gold" onClick={()=>reset(true)}>Return to the fork</button>
        <button onClick={()=>{openJournal(false);stop(false);}}>Keep exploring</button>
      </>:<>
      <small>THE WHITE FLASH</small><h1>Paused</h1>
      {(Object.keys(photos).length>0||legacy.length>0)&&<button onClick={()=>openJournal(true)}>Field journal</button>}
      <label>Balance assist <input type="checkbox" defaultChecked={i.assist} onChange={e=>{i.assist=e.target.checked;}}/></label>
      <label>Footsteps and directional calls <input type="checkbox" checked={sound} onChange={e=>{setSound(e.target.checked);if(e.target.checked)audio.unlock();}}/></label>
      <label>Look sensitivity <input type="range" min=".4" max="2" step=".1" defaultValue={i.sensitivity} onChange={e=>{i.sensitivity=Number(e.target.value);}}/></label>
      <label>Left-handed controls <input type="checkbox" checked={left} onChange={e=>setLeft(e.target.checked)}/></label>
      <label>Reduce camera easing <input type="checkbox" defaultChecked={i.steady} onChange={e=>{i.steady=e.target.checked;}}/></label>
      <button className="gold" onClick={()=>stop(false)}>Resume</button>
      {stage>=3&&<button onClick={()=>reset(true)}>Return to the fork</button>}
      <button onClick={()=>reset()}><RotateCcw size={16}/>Reset circuit</button>
      </>}
      <a href="/">Return to Gardens</a>
    </section></aside>}
  </main>;
}
