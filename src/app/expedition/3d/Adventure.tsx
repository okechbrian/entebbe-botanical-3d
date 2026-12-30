'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowUp, ChevronsDown, Crosshair, Footprints, Pause, RotateCcw } from 'lucide-react';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { bookKey, chapters, ending, guide, newBook, order, restorePages } from '@/lib/adventure/fieldbook';
import { getZoneById } from '@/lib/gis/data';
import { freeRoamInput } from '@/lib/runner/inputPhysics';
import { clearInput, controls, look, spawn } from '@/lib/adventure/motor';
import './circuit.css';
import { soundscape } from '@/lib/audio/soundscape';
import { tickCycle } from '@/lib/adventure/cycle';
import { skyStage,skyReady,skyTitle,atFind,collect,crowns,flightHint,launch,resetFlight,returnFlight } from '@/lib/adventure/flight';
import { bloomReady, summit, cast, endPath, gardens, pathCue, pathsKey, restorePaths } from '@/lib/adventure/seedPaths';
import { begin, destination, playNote, relicNames, rewardKey, unlocked } from '@/lib/adventure/finale';
import { leaveWatch, localSite, newSecrets, nextWindow, openWindow, secretKey, watchHint, wings } from '@/lib/adventure/secrets';
import { FieldAudio } from '@/lib/adventure/fieldAudio';
import { GameShell } from '@/components/shell/GameShell';
import { useSettingsStore } from '@/lib/store/useSettingsStore';

import RallyLoading from '../../rally/RallyLoading';
const Rally=dynamic(()=>import('../../rally/Rally'),{ssr:false,loading:()=> <RallyLoading/>});
const Circuit=dynamic(()=>import('./Circuit'),{ssr:false,loading:()=> <p>Opening the gardens…</p>});
const goals=['Jump over the striped root','Crouch under the branch','Reach the golden marker','Climb ahead or follow leaves left','Walk across the fallen log','Photograph the colobus','The White Flash · Recorded'];
const journalKey='entebbe.white-flash.3d.v1';

export default function Adventure({active}:{active:boolean}) {
  const [racing,setRacing]=useState(false);
  const zone=useGardenStore(s=>s.currentZoneId);
  const [p]=useState(spawn),[i]=useState(controls);
  const [book]=useState(newBook);
  const [secrets]=useState(newSecrets);
  const f=secrets.finale;
  const paths=secrets.paths;
  const savedRevision=useRef(0);
  const cue=pathCue(paths,p);
  const air=paths.air;
  const pad=paths.blossomed&&paths.wings&&!paths.celebrate&&!air.id?summit(paths,p):null;
  const trail=air.id??pad;
  const [brief,setBrief]=useState(false);
  const canFly=skyReady(paths);
  useEffect(()=>{if(!pad)setBrief(false);},[pad]);
  const finaleOpen=unlocked(secrets.found);
  const shore=destination(p);
  const playing=f.phase==='listen'||f.phase==='echo';
  const [found,setFound]=useState(0);
  const [wingsSaved,setWingsSaved]=useState(true);
  const local=localSite(p);
  const [task,setTask]=useState(()=>guide(book,p));
  const [pages,setPages]=useState(()=>new Set(book.pages));
  const [reward,setReward]=useState('');
  const [intro,setIntro]=useState(true);
  const [bookSaved,setBookSaved]=useState(true);
  const near=Math.hypot(p.x,p.z+7)<27;
  const forest=near && p.stage<6 && (!pages.has('rainforest')||p.stage>0);
  const [audio]=useState(()=>new FieldAudio());
  const sound=useGardenStore(s=>s.audioEnabled);
  const weather=useGardenStore(s=>s.weather);
  const sky=book.cycle.now;
  const rain=active?sky.weather==='Rain':weather==='rain';
  useEffect(()=>{
    soundscape.setWeather(rain?'rain':'clear');
    soundscape.setNight(active&&sky.night);
    return ()=>soundscape.setNight(false);
  },[rain,active,sky.night]);
  useEffect(()=>{
    if(!active)return;
    function start(){if(sound)audio.unlock();}
    window.addEventListener('keydown',start);
    window.addEventListener('pointerdown',start);
    return ()=>{
      window.removeEventListener('keydown',start);
      window.removeEventListener('pointerdown',start);
    };
  },[audio,sound,active]);

  const [paused,setPaused]=useState(false);
  const left = useSettingsStore((s) => s.leftHandedTouch);
  const balanceAssist = useSettingsStore((s) => s.balanceAssist);
  const lookSensitivity = useSettingsStore((s) => s.lookSensitivity);
  const reducedCameraMotion = useSettingsStore((s) => s.reducedCameraMotion);
  useEffect(() => {
    i.assist = balanceAssist;
    i.sensitivity = lookSensitivity;
    i.steady = reducedCameraMotion;
  }, [i, balanceAssist, lookSensitivity, reducedCameraMotion]);
  useEffect(()=>{
    soundscape.setPaused(active&&paused);
    return ()=>soundscape.setPaused(false);
  },[active,paused]);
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
      const valid=Object.fromEntries(['Shortcut','Listening trail'].filter(k=>typeof data[k]==='string'&&data[k].startsWith('data:image/jpeg;base64,')).map(k=>[k,data[k]]));
      setPhotos(valid);
      if(Object.keys(valid).length>0)book.pages.add('rainforest');
    }catch{setSaved(false);}
    try{
      book.pages=restorePages(localStorage.getItem(bookKey),book.pages.has('rainforest'));
      setPages(new Set(book.pages));
    }catch{setBookSaved(false);}
    try{
      secrets.found=restorePages(localStorage.getItem(secretKey));
      setFound(secrets.found.size);
      const reward=localStorage.getItem(rewardKey);
      if(unlocked(secrets.found)&&(reward==='visible'||reward==='hidden')){
        restorePaths(paths,localStorage.getItem(pathsKey));
        f.phase='won';f.time=10;f.show=reward==='visible';
      }
    }catch{setWingsSaved(false);}
    try{
      const old=JSON.parse(localStorage.getItem('entebbe.white-flash.v1')||'[]');
      if(Array.isArray(old))setLegacy(['Listening trail','Shortcut'].filter(k=>old.includes(k)));
    }catch{/* A damaged earlier journal must not affect new photos. */}
  },[book,secrets,f,paths]);
  const saveReward=useCallback(()=>{
    try{localStorage.setItem(rewardKey,f.show?'visible':'hidden');}catch{setWingsSaved(false);}
    setTask(guide(book,p));
  },[book,p,f]);
  const savePaths=useCallback(()=>{
    if(savedRevision.current===paths.revision)return;
    savedRevision.current=paths.revision;
    try{localStorage.setItem(pathsKey,JSON.stringify({opened:[...paths.opened],visited:[...paths.visited],blossomed:paths.blossomed,wings:paths.wings,crowns:[...paths.air.found],hatched:paths.hatched,bird:paths.bird}));}
    catch{setWingsSaved(false);}
  },[paths]);
  const skyMission=useCallback(()=>{
    if(!skyReady(paths)||!summit(paths,p)||!paths.wings||air.id)return;
    if(!brief){setBrief(true);return;}
    launch(paths,p,i,true);setBrief(false);setSprint(false);
    if(sound)audio.chime(3);
    setTask(guide(book,p));
  },[paths,p,air,brief,i,sound,audio,book]);
  const activateSeed=useCallback(()=>{
    if(f.phase==='won'&&paths.blossomed&&paths.wings&&!paths.celebrate&&(air.id||summit(paths,p))){
      if(air.id){
        if(air.failed||air.recorded){
          const retrySky=air.finale&&!air.recorded;
          returnFlight(paths,p);clearInput(i);setSprint(false);
          if(retrySky)setBrief(true);
        }else if(atFind(paths,p)){
          collect(paths,p);savePaths();
          if(sound)[0,2,1,3].forEach((n,j)=>audio.chime(n,j*.13));
        }
      }else{
        launch(paths,p,i);setSprint(false);
        if(sound)audio.chime(2);
      }
      setTask(guide(book,p));return;
    }
    const here=paths.active??summit(paths,p)??localSite(p);
    if(!here||f.phase!=='won'||!f.show||p.aim)return;
    const firstBloom=paths.blossomed;
    cast(paths,p,here,true);
    if(sound&&!firstBloom&&paths.blossomed)[4,0,2,1,3].forEach((n,j)=>audio.chime(n,j*.18));
    if(sound&&paths.pulse>0)audio.chime(paths.opened.has(here)?3:1);
    savePaths();
    setTask(guide(book,p));
  },[paths,p,f,sound,audio,savePaths,book,air,i]);
  const note=useCallback((index:number)=>{
    if(f.phase!=='echo')return;
    const matched=playNote(f,p,index);
    if(sound&&matched)audio.chime(index);
    if(f.step===order.length){
      if(sound){audio.chime(1,.25);audio.chime(3,.5);}
      saveReward();
    }
    setTask(guide(book,p));
  },[audio,book,f,p,saveReward,sound]);
  const listen=useCallback(()=>{
    begin(f,secrets.found,p);
    setTask(guide(book,p));
  },[book,p,f,secrets]);
  const camera=useCallback(()=>{
    if(p.stage!==5||Math.hypot(p.x,p.z+24)>16)return;
    p.aim=!p.aim;setAim(p.aim);
    p.pitch=p.aim?-.08:.24;
  },[p]);
  const stick=useRef<number|null>(null),drag=useRef<{id:number;x:number;y:number}|null>(null);
  const knob=useRef<HTMLSpanElement>(null);
  const hintRef=useRef('');
  const report=useCallback((n:number,c:boolean,h:string)=>{
    setStage(n);setLow(c);setHint(h);hintRef.current=h;setAim(p.aim);
    if(p.elapsed>7 || p.travelled>.55)setIntro(false);
    setTask(guide(book,p));
    setReward(book.celebrate>0 && book.prize ? chapters[book.prize].note : '');
    savePaths();
    if(found!==secrets.found.size){
      setFound(secrets.found.size);
      try{localStorage.setItem(secretKey,JSON.stringify([...secrets.found]));}catch{setWingsSaved(false);}
    }
    if(book.pages.size!==pages.size){
      setPages(new Set(book.pages));
      try{localStorage.setItem(bookKey,JSON.stringify([...book.pages]));}catch{setBookSaved(false);}
    }
  },[book,p,pages.size,secrets,found,savePaths]);
  const stop=useCallback((pause:boolean)=>{
    i.paused=pause;
    clearInput(i);
    drag.current=null;stick.current=null;
    if(knob.current) knob.current.style.transform='';
    setPaused(pause);setSprint(false);
  },[i]);
  function capture(image:string){
    const next={...photos,[p.route]:image};
    setPhotos(next);setAim(false);p.pitch=.24;
    try{localStorage.setItem(journalKey,JSON.stringify(next));setSaved(true);}catch{setSaved(false);}
  }
  function wait(seconds:number){
    tickCycle(book.cycle,seconds);
    leaveWatch(secrets);
    secrets.toast=0;
    book.phase=book.focus=book.hold=0;
    setTask(guide(book,p));
  }
  function reset(fork=false){
    resetFlight(air);
    endPath(paths);
    leaveWatch(secrets);
    Object.assign(p,spawn());
    book.celebrate=book.hold=book.phase=book.gate=book.delay=0;
    useGardenStore.getState().setSeated(null);
    if(fork){p.stage=3;p.z=-9;p.y=.24;}
    setAim(false);openJournal(false);stop(false);
  }
  const center=useCallback(()=>{p.yaw=Math.PI-p.facing;p.pitch=p.aim?-.08:.24;},[p]);
  useEffect(()=>{
    if(!active)return;
    stop(false);openJournal(false);
    i.forward=freeRoamInput.keyForward;i.right=freeRoamInput.keyRight;
    freeRoamInput.keyForward=freeRoamInput.keyRight=0;
    function down(e:KeyboardEvent) {
      const state=useGardenStore.getState();
      if(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)return;
      if(state.activeInteraction || state.isZonePanelOpen || state.isFullMapOpen){
        if(e.code==='Escape'||e.code==='KeyG'){
          state.setZonePanelOpen(false);state.setFullMapOpen(false);state.setActiveInteraction(null);
        }
        return;
      }
      if(e.code==='KeyG'&&!i.paused){clearInput(i);state.setZonePanelOpen(true);return;}
      if(e.code==='KeyP'&&!e.repeat){stop(!i.paused);return;}
      if(e.code==='Escape'&&!e.repeat){openJournal(false);stop(!i.paused);return;}
      if(i.paused||e.ctrlKey||e.metaKey||e.altKey) return;
      if(e.code==='Space')e.preventDefault();
      if(e.code.startsWith('Arrow'))e.preventDefault();
      i.keys.add(arrow(e.code));
      if(e.repeat)return;
      if(e.code==='Space'){if(p.aim)i.shutter=true;else i.jump=true;}
      if(e.code==='KeyE'){
        if((state.isSeated||state.nearbyInteractable) && hintRef.current!=='Climb')state.triggerNearbyInteraction();
        else i.interact=true;
      }
      if(e.code==='KeyF'){
        if(guide(book,p).action)book.action=true;
        else camera();
      }
      if(e.code==='KeyT')skyMission();
      if(e.code==='KeyB'){if(brief)setBrief(false);else activateSeed();}
      if(e.code==='KeyV'){
        if(secrets.id)secrets.request=true;
        else if(secrets.toast<=0)listen();
      }
      if(/^Digit[1-5]$/.test(e.code))note(Number(e.code.slice(-1))-1);
      if(e.code==='KeyC')i.crouch=!i.crouch;
      if(e.code==='KeyR')center();
    }
    function arrow(code:string){
      return ({ArrowUp:'KeyW',ArrowDown:'KeyS',ArrowLeft:'KeyA',ArrowRight:'KeyD'} as Record<string,string>)[code]??code;
    }
    function up(e:KeyboardEvent){
      i.keys.delete(arrow(e.code));
      if(stick.current===null && /^(Arrow|Key[WASD])/.test(e.code))i.forward=i.right=0;
    }
    function blur(){stop(true);}
    if(racing)return;
    window.addEventListener('keydown',down);
    window.addEventListener('keyup',up);
    window.addEventListener('blur',blur);
    return ()=>{
      window.removeEventListener('keydown',down);
      window.removeEventListener('keyup',up);
      window.removeEventListener('blur',blur);
    };
  },[active,book,i,p,stop,center,camera,secrets,listen,note,activateSeed,brief,skyMission,racing]);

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
  if(active&&racing)return <Rally exit={()=>{setRacing(false);stop(false);}}/>;
  return <GameShell
    mode="story"
    paused={active && paused && !journal && !racing}
    onPauseChange={stop}
    onRestart={()=>reset()}
    restartLabel="Reset circuit"
    disableEscToggle
    pauseSubtitle={`The Lost Fieldbook · ${pages.size} / 5 · ${sky.time} · ${sky.weather}`}
    modeSlot={
      <div className="space-y-2.5 text-xs">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="flex-1 cursor-pointer rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2 font-bold text-amber-100 hover:bg-amber-400/25"
            onClick={()=>openJournal(true)}
          >
            Field journal ({pages.size}/5)
          </button>
          <button
            type="button"
            className="cursor-pointer rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-semibold text-white hover:bg-white/10"
            onClick={()=>wait(90)}
          >
            Wait 3 hours
          </button>
        </div>
        {local && !secrets.found.has(local) && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <span className="text-emerald-100/80">
              Hidden wings · {wings[local].hours[0]}:00–{wings[local].hours[1]}:00 · {wings[local].weather}
            </span>
            {openWindow(local,sky) ? (
              <span className="font-semibold text-amber-300">Nearby</span>
            ) : (
              <button
                type="button"
                className="cursor-pointer rounded-lg bg-emerald-500/25 px-2 py-1 font-semibold text-emerald-100 hover:bg-emerald-500/40"
                onClick={()=>wait(nextWindow(local,sky.seconds))}
              >
                Wait
              </button>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {stage >= 3 && (
            <button
              type="button"
              className="cursor-pointer rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-semibold text-white hover:bg-white/10"
              onClick={()=>reset(true)}
            >
              Return to the fork
            </button>
          )}
          <button
            type="button"
            className="cursor-pointer rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-semibold text-emerald-100 hover:bg-white/10"
            onClick={()=>{stop(false);useGardenStore.getState().setZonePanelOpen(true);}}
          >
            Garden zones
          </button>
        </div>
      </div>
    }
  ><div className={active?"training":"h-full w-full"} data-left={left}>
    <Circuit secrets={secrets} book={book} active={active} player={p} input={i} report={report} capture={capture} audio={sound?audio:null}/>
    {active&&!paused && <>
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
      <div className="conditions" aria-label="Garden time and weather">{sky.time} · {sky.phase} · {sky.weather}</div>
      <header>
        {trail&&(air.finale||brief)?<div><small>SECRET FLIGHT · {air.recorded?'COMPLETE':air.checked+'/'+9}</small><h1>{skyTitle}</h1></div>:trail?<div><small>CANOPY FLIGHT · {air.found.size}/5</small><h1>{crowns[trail].name}</h1></div>:paths.bloom!=='idle'?<div><small>SECRET MISSION · {paths.bloom==='light'?'Sun Court':paths.bloom==='song'?'Listening Canopy':paths.bloom==='wind'?'Wind Harp':paths.bloom==='dew'||paths.bloom==='water'?'Dew Nursery':'Reed Observatory'}</small><h1>The First Bloom</h1></div>:paths.active?<div><small>SEED PATHS · {paths.visited.size}/5</small><h1>{gardens[paths.active].name}</h1></div>:playing?<div><small>HIDDEN WINGS · FINALE</small><h1>The curator’s song</h1></div>:<div><small>{forest?'THE WHITE FLASH  /  '+Math.max(0,stage)+' OF 6':
          (task.close&&task.id?chapters[task.id].title:getZoneById(zone).shortName+' · FREE ROAM')+' · '+pages.size+'/5'}</small>
        <h1 aria-live="polite">{forest ? goals[stage]??'Entering the clearing…' : task.goal}</h1></div>}
        <button aria-label="Garden zones" onClick={()=>useGardenStore.getState().setZonePanelOpen(true)}>Zones</button>
        <button aria-label="Pause" onClick={()=>stop(true)}><Pause/></button>
      </header>
      {aim&&<div className="finder"/>}
      {!trail&&!paths.active&&!playing&&<div className="context">
        {!forest&&task.hint&&<span>{task.hint}</span>}
        {!forest&&task.action&&<button className="gold" onClick={()=>{book.action=true;}}>{task.action} · F</button>}
        {forest&&(hint==='Climb'?<button className="gold" onClick={()=>{i.interact=true;}}>Climb · E</button>:hint&&<span>{hint}</span>)}
        {near&&Math.hypot(p.x,p.z+24)<=16&&stage===5&&<button onClick={camera}>{aim?'Lower camera':'Camera · F'}</button>}
        {stage===6&&near&&!saved&&<span>Photo saved for this visit only</span>}
        {(stage===6&&near||reward||pages.size===5)&&<button onClick={()=>{openJournal(true);stop(true);}}>Field journal</button>}
      </div>}
      {!aim&&finaleOpen&&secrets.toast<=0&&f.phase==='idle'&&<div className="watch">
        <div><small>The curator’s song</small><p>{shore.near?'Echo the five relics':shore.guide+' · Find the golden ring'}</p></div>
        {shore.near&&<button onClick={listen}>Listen · V</button>}
      </div>}
      {playing&&<div className="watch melody">
        <div><small>Notes · {f.step}/5</small>
          <p role="status">{f.phase==='listen'?'Remember the lights':f.failed?'Try again from the first note':'Repeat the sequence'}</p>
        </div>
        <div className="notes">
          {relicNames.map((name,n)=><button key={name} disabled={f.phase!=='echo'}
            data-lit={f.lit===n} onClick={()=>note(n)}>{n+1} {name}</button>)}
          <button onClick={listen} aria-label="Replay song"><RotateCcw size={16}/></button>
        </div>
      </div>}
      {pad&&brief&&canFly&&<div className="watch sky-brief">
        <small>{skyTitle}</small>
        <p>The gold pinion fits a crack in the glass egg. Carry it through the wind pod’s current, trace the ghost orchid, gather two drops from the pollen pearl and ride the lake wind home.</p>
        <p>Sprint immediately. Follow gold rings, then steer left against the crosswind. Land and hatch the egg at the nest.</p>
        <div><button onClick={()=>setBrief(false)}>Back · B</button><button className="gold" onClick={skyMission}>Fly · T</button></div>
      </div>}
      {trail&&!(pad&&brief)&&!aim&&<div className="watch sky-watch" data-ready={!!pad||!!air.failed||air.recorded||atFind(paths,p)}>
        <div><small>{air.failed?'Flight ended':air.finale?skyStage(paths):air.recorded&&canFly?'Secret flight unlocked':air.recorded?'Discovery recorded':air.landed?'Hidden treetop':crowns[trail].task}</small>
          <p>{pad?(canFly?'Secret flight unlocked':'Auto glide · steer with stick or A/D'):flightHint(paths,p)}{!wingsSaved?' · This visit only':''}</p></div>
        {pad&&canFly&&<button onClick={skyMission}>Finale · T</button>}
        {(pad||air.failed||air.recorded||atFind(paths,p))&&<button onClick={activateSeed}>{pad?'Launch':air.failed?'Retry':air.recorded?'Return':air.finale?'Hatch':'Inspect'} · B</button>}
        {air.id&&<button aria-label="Leave flight" onClick={()=>{resetFlight(air);setTask(guide(book,p));}}>×</button>}
      </div>}
      {!trail&&f.phase==='won'&&f.show&&!aim&&(local||paths.active)&&(f.time>=9||paths.active)&&
        <div className="watch" data-ready={!!cue.action}>
          <div><small>{paths.celebrate>0?'First Bloom · Canopy Wings earned':paths.bloom!=='idle'?'Winged Seed':bloomReady(paths)&&!paths.active?'The First Bloom':paths.active?(paths.opened.has(paths.active)?'Living bridge':'Winged Seed'):'Winged Seed · '+paths.visited.size+'/5'}</small>
            <p>{cue.hint}{!wingsSaved?' · This visit only':''}</p></div>
          {cue.action&&<button onClick={activateSeed}>{cue.action} · B</button>}
          {paths.active&&cue.action!=='Finish'&&<button aria-label="Dismiss seed trail" onClick={()=>{endPath(paths);setTask(guide(book,p));}}>×</button>}
        </div>}
      {f.phase==='won'&&!paths.active&&f.time<9&&!aim&&<div className="watch" role="status">
        <div><small>The curator’s song · Complete</small>
          <p>The moon dial opens. A winged seed takes flight beside you.{!wingsSaved?' This visit only.':''}</p></div>
      </div>}
      {secrets.id&&!aim&&<div className="watch" data-ready={secrets.signal}>
        <div><small>{wings[secrets.id].name}</small><p>{watchHint(secrets,p)}</p></div>
        <button onClick={()=>{secrets.request=true;}}>Record · V</button>
      </div>}
      {!aim&&secrets.toast>0&&secrets.prize&&<div className="watch" role="status">
        <div><small>Hidden wings · {found}/5</small><p>{wings[secrets.prize].find}{finaleOpen?' · The curator’s song unlocked':''}{!wingsSaved?' · This visit only':''}</p></div>
        <button onClick={()=>{openJournal(true);stop(true);}}>View find</button>
      </div>}
      {!trail&&!paths.active&&!aim&&intro&&pages.size===0&&forest&&<div className="discovery fieldbook-intro">
        <small>THE LOST FIELDBOOK</small>
        <p>Follow the gold diamonds to find five scattered pages in any order.</p>
      </div>}
      {!trail&&!paths.active&&!aim && (reward || !bookSaved)&&<div className="discovery" role="status">
        <small>{pages.size===5?'FIELDBOOK COMPLETE':'THE LOST FIELDBOOK · '+pages.size+' / 5'}</small>
        {reward && <p>{pages.size===5?ending:reward}</p>}
        {!bookSaved&&<p>Progress lasts for this visit only.</p>}
      </div>}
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
        <button className="gold" onClick={()=>{if(aim)i.shutter=true;else i.jump=true;}}>{aim?'Photo':<><ArrowUp/>{paths.blossomed&&paths.wings&&!p.grounded?(p.gliding?'Fold':'Glide'):'Jump'}</>}</button>
      </div>
      <p className="keys">WASD move · Drag to look · Shift sprint · Space jump / photo · C crouch · E climb · F camera · Esc pause</p>
    </>}
    {active&&paused&&journal && <aside><section>
      <><small>FIELD JOURNAL · {pages.size} / 5 PAGES</small>
        <h1>The Lost Fieldbook</h1>
        <p>{pages.size===5 ? ending : 'A gust scattered the ranger’s notes. Recover a page in each garden to piece together the journey of a seed.'}</p>
        {order.map(id=><div key={id} className="entry">
          <small>{getZoneById(id).shortName} · {pages.has(id)?'Found':'Missing'}</small>
          <h2>{chapters[id].title}</h2>
          {pages.has(id)&&<p>{chapters[id].note}</p>}
        </div>)}
        <h2>Hidden wings · {found}/5</h2>
        {finaleOpen&&<div className="entry">
          <small>Secret mission · {f.phase==='won'?'Complete':'Unlocked'}</small>
          <h2>The curator’s song</h2>
          <p>The boat’s map turns the sundial’s shadow into a path. It crosses the pressed leaf, follows the listening stone’s call and ends at the moon dial.</p>
          {f.phase==='won'?<>
            <p>The last note freed a seed from the dial. The curator saved a piece of the first garden for its next keeper.</p>
            <button onClick={()=>{endPath(paths);f.show=!f.show;saveReward();}}>{f.show?'Hide':'Show'} winged seed</button>
            {(bloomReady(paths)||paths.blossomed)&&<>
              <small>Secret mission · {paths.blossomed?'Complete':'Unlocked'}</small>
              <h2>The First Bloom</h2>
              <p>The five lookout flowers share a single root. The curator left one bud asleep until a ranger could bring it sunlight, song, a rising tide, dew and wind.</p>
              {paths.blossomed?<><p>Five petals have become your Canopy Wings. Jump again in the air to glide, then tap again to fold them.</p>
                <button onClick={()=>{if(air.id){returnFlight(paths,p);clearInput(i);}paths.wings=!paths.wings;paths.revision++;savePaths();setTask(guide(book,p));}}>{paths.wings?'Fold away':'Equip'} Canopy Wings</button></>:
                <p>With the seed visible, finish the trail on any lookout and choose Awaken. Stay near the ramp until the flower opens. Leaving the site restarts the challenge.</p>}
            </>}
            {paths.blossomed&&<>
              {(canFly||paths.hatched)&&<div className="entry">
                <small>Secret flight · {paths.hatched?'Complete':'Unlocked'}</small>
                <h2>{skyTitle}</h2>
                {paths.hatched?<><p>The shell opened into five petals. A golden sunbird now follows the ranger through the gardens.</p>
                  <button onClick={()=>{paths.bird=!paths.bird;paths.revision++;savePaths();setTask(guide(book,p));}}>{paths.bird?'Hide':'Show'} golden sunbird</button>
                </>:<p>The five nest finds can bring the glass egg to life. Equip your wings and choose Finale at any lookout. All five skills must be used in one flight.</p>}
              </div>}
              <h2>Canopy flights · {air.found.size}/5</h2>
              <p>Launch from any lookout with wings equipped. Glide forward automatically, steer with A/D or the stick, pull back to brake and sprint for speed. Land on the crown and inspect its nest. Retry returns you to the lookout.</p>
              {order.map(id=><p key={id}><strong>{crowns[id].name} · {getZoneById(id).shortName}</strong><br/>
                {air.found.has(id)?crowns[id].find+' · '+crowns[id].note:crowns[id].task}</p>)}
            </>}
            <h2>Seed paths · {paths.visited.size}/5</h2>
            <p>Use Reveal or B near a story site. Follow the glowing leaves, solve the puzzle and walk up the living ramp. Open paths stay in the garden.</p>
            {order.map(id=><p key={id}><strong>{getZoneById(id).shortName} · {gardens[id].name}</strong><br/>
              {paths.visited.has(id)?gardens[id].note:paths.opened.has(id)?'Ramp grown · climb to the flower':'Hidden'}</p>)}
          </>:<p>Return to the golden ring beside the reeds at Lakeshore. Listen to the five relics, then play their notes in order.</p>}
        </div>}
        <p>Visit each story site in the right conditions. Follow the turquoise ring and face the visitor. Pause nearby to wait for a sighting.</p>
        {!wingsSaved&&<p>New finds last for this visit only.</p>}
        {order.map(id=>{
          const w=wings[id];
          return <div key={id} className="entry">
            <small>{getZoneById(id).shortName} · {w.hours[0]}:00–{w.hours[1]}:00 · {w.weather}</small>
            {secrets.found.has(id)?<><h2>{w.name} · {w.find}</h2><p>{w.note}</p></>:<p>Unidentified visitor</p>}
          </div>;
        })}
        {Object.entries(photos).map(([route,image])=><figure key={route}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt={'Colobus sighting · '+route}/><figcaption>{route}</figcaption>
        </figure>)}
        {legacy.length>0&&<p>Earlier illustrated discoveries · {legacy.join(' · ')}</p>}

        {!saved&&<p>Storage unavailable. Photos last for this visit only.</p>}
        {(stage>=3||pages.has('rainforest'))&&<button className="gold" onClick={()=>reset(true)}>Return to the fork</button>}
        <button onClick={()=>{openJournal(false);stop(false);}}>Keep exploring</button>
      </>
    </section></aside>}
  </div></GameShell>;
}
