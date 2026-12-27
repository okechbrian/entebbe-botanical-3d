'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Camera, Volume2, VolumeX, Pause, Play, Leaf } from 'lucide-react';
import { Colobus, Forest } from './Forest';
import './story.css';

type Beat = 'intro'|'lesson'|'fork'|'sprint'|'listen'|'stop'|'watch'|'journal';
const moves = ['Jump','Slide','Slide','Jump'];
const calls = ['Low','High','Low','Low','High'];
const key = 'entebbe.white-flash.v1';
const duration = 4000;

export default function Expedition() {
  const [beat, setBeat] = useState<Beat>('intro');
  const [trail, setTrail] = useState('Shortcut');
  const [pages, setPages] = useState<string[]>([]);
  const [local, setLocal] = useState(true);
  const [step, setStep] = useState(0);
  const [time, setTime] = useState(0);
  const [note, setNote] = useState('');
  const [paused, pause] = useState(false);
  const [sound, enable] = useState(false);
  const [aim, setAim] = useState(1);
  const [assist, setAssist] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const running = beat === 'lesson' || beat === 'sprint' || beat === 'stop';
  const move = beat === 'stop' ? 'Stop' : moves[step];
  const cue = Math.floor(time / 750);
  const playing = beat === 'listen' && cue < calls.length;
  const ready = time >= 2400;
  const animal = time >= 2600;
  const position = time < 4000 ? 0 : time < 5600 ? 1 : 2;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(saved)) setPages(['Shortcut','Listening trail'].filter(p=>saved.includes(p)));
    } catch { setLocal(false); }
    const hide = () => { if (document.hidden) pause(true); };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      void audio.current?.close();
    };
  }, []);

  function tone(high: boolean) {
    const ctx = audio.current;
    if (!ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = high ? 780 : 390;
    gain.gain.setValueAtTime(.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.38);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime+.4);
  }

  useEffect(() => {
    if (playing && sound && !paused) tone(calls[cue] === 'High');
  }, [cue, playing, sound, paused]);

  useEffect(() => {
    if (paused || !(running || playing || beat === 'watch')) return;
    let prev = performance.now(), id = 0;
    function tick(now: number) {
      const delta = Math.min(100,now-prev);
      prev = now;
      setTime(t => t + delta);
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [paused, running, playing, beat]);

  useEffect(() => {
    if (running && time >= duration) {
      setNote(beat === 'stop' ? 'You ran past the gap. Stop when the ring turns gold.' : 'A stumble! Try again at the gold mark.');
      setTime(0);
    }
    if (beat === 'watch' && time >= 7300) {
      setNote('Watch the gap again. Wait for the white tail.');
      setTime(0);
    }
  }, [running, time, beat]);

  function go(next: Beat) {
    setTime(0); setStep(0); setNote(''); setBeat(next); setAim(1);
  }

  function act(input: string) {
    if (paused) return;
    if (running) {
      if (input !== move || !ready) {
        setNote(input !== move ? 'Wrong move. Read the sign and try again.' : 'Too soon. Wait for gold.');
        setTime(0);
        return;
      }
      if (beat === 'lesson') go('fork');
      else if (beat === 'stop') go('watch');
      else if (step === moves.length-1) go('stop');
      else { setStep(step+1); setTime(0); setNote('Clear!'); }
    } else if (beat === 'listen' && !playing) {
      if (sound) tone(input === 'High');
      if (input !== calls[step]) {
        go('listen'); setNote('Listen again. Watch the repeating low notes.');
      } else if (step === calls.length-1) go('stop');
      else setStep(step+1);
    } else if (beat === 'watch') {
      if (!animal || (!assist && position !== aim)) {
        setNote(!animal ? 'Only a sunlit leaf. Wait for the tail.' : 'Just outside the frame. Follow the tail.');
        return;
      }
      const next = Array.from(new Set([...pages,trail]));
      setPages(next);
      try { localStorage.setItem(key, JSON.stringify(next)); } catch { setLocal(false); }
      go('journal');
    }
  }

  return <main className="story" data-paused={paused}>
    <Forest running={running}/>
    <header><Link href="/">← Gardens</Link><span>ENTEBBE  /  01</span>
      <button aria-label="Sound" aria-pressed={sound} onClick={()=>{
        if (!sound) {
          if (!window.AudioContext) { setNote('Audio unavailable. Follow the visual cues.'); return; }
          audio.current ??= new AudioContext();
          void audio.current.resume(); tone(true);
        }
        enable(!sound);
      }}>{sound?<Volume2/>:<VolumeX/>}</button>
      <button aria-label={paused?'Resume':'Pause'} onClick={()=>pause(!paused)}>{paused?<Play/>:<Pause/>}</button>
    </header>
    {paused ? <section><h1>Trail paused</h1><button onClick={()=>pause(false)}>Resume journey</button></section> :
    <>
      {beat === 'intro' && <section>
        <small>The Missing Chorus · Chapter 01</small>
        <h1>The White Flash</h1>
        <p>The dawn recording cuts out. Something white slips through the canopy. Can you photograph it?</p>
        <a href="/expedition/3d">Explore in 3D →</a>
        <button onClick={()=>go('lesson')}>Enter the rainforest →</button>
        {pages.length>0 && <button onClick={()=>go('journal')}>Journal · {pages.length}/2</button>}
      </section>}
      {beat === 'fork' && <section><small>Rainforest fork</small><h1>Pick a trail</h1>
        <p>A flash above the roots. A rustle deeper in the trees.</p>
        <button onClick={()=>{setTrail('Shortcut');go('sprint');}}>↖ Shortcut · Jump & slide</button>
        <button onClick={()=>{setTrail('Listening trail');go('listen');}}>↗ Listening trail · Echo the calls</button>
      </section>}
      {running && <section>
        <small>{beat==='lesson'?'Practice · Cross the root':beat==='stop'?'The forest falls silent':'Shortcut · '+(step+1)+' / 4'}</small>
        <h1>{move === 'Stop'?'Stop at the gap':move==='Jump'?'Jump the root':'Slide under the branch'}</h1>
        <div className="track">
          <svg className="ranger" viewBox="0 0 60 76" aria-hidden="true" style={{left:Math.min(time/duration*100,99)+'%'}}>
            <path d="M24 48L9 68H2M24 48L42 54L46 69H54" fill="none" stroke="#b9dec3" strokeWidth="8"/>
            <rect x="7" y="26" width="20" height="25" rx="6" fill="#db7941"/>
            <path d="M15 48L25 23L39 29L32 51Z" fill="#ffd377"/>
            <path d="M27 31L39 41L52 30" fill="none" stroke="#c97b49" strokeWidth="7" strokeLinecap="round"/>
            <circle cx="35" cy="17" r="12" fill="#ae603b"/>
            <circle cx="41" cy="17" r="2" fill="#171b19"/>
            <path d="M11 13L22 8L25 1H42L47 9L57 13Z" fill="#f2d39d"/>
          </svg>
          <i style={{left:Math.min(time/duration*100,99)+'%'}}/>
        </div>
        <p>{ready ? move+' now!' : 'Wait for the marker to reach gold.'}</p>
        {(beat==='stop'?['Stop']:['Jump','Slide']).map(m=><button key={m} onClick={()=>act(m)}>{m}</button>)}
      </section>}
      {beat==='listen' && <section><small>Listening trail · {step} / 5</small>
        <h1>{playing?'Remember the calls':'Echo the pattern'}</h1>
        <div className="notes">{calls.map((c,i)=><b key={i} className={playing && i===cue?'lit':''}>{playing && i===cue || !playing && i<step ? c : '·'}</b>)}</div>
        {['Low','High'].map(c=><button key={c} disabled={playing} onClick={()=>act(c)}>{c}</button>)}
        <button onClick={()=>go('listen')}>Replay</button>
      </section>}
      {beat==='watch' && <section>
        <small>Observation · Virtual camera</small><h1>Frame the white tail</h1>
        <div className="frames">{['Left','Middle','Right'].map((label,i)=>
          <button key={label} aria-label={label} aria-pressed={(assist?position:aim)===i} onClick={()=>{setAssist(false);setAim(i);}}>
            {i===position && (animal?<Colobus/>:<Leaf size={36}/>)}
          </button>)}</div>
        <p>Tap a frame, then take the shot.</p>
        <button onClick={()=>act('photo')}><Camera size={18}/> Take photo</button>
        <button aria-pressed={assist} onClick={()=>setAssist(!assist)}>Auto-frame {assist?'on':'off'}</button>
      </section>}
      {beat==='journal' && <section>
        <small>Field journal · {pages.length} / 2 trails</small>
        <div className="print"><Colobus/></div>
        <h1>Black-and-white colobus</h1>
        <p>{pages.includes('Shortcut') && 'A white tail above the roots. '}{pages.includes('Listening trail') && 'Five calls in the canopy. '}Beneath the rustle, water laps against reeds…</p>
        <small>Next chapter · Lakeshore · Coming later</small>
        <button onClick={()=>go('fork')}>{pages.length===2?'Replay the trails':'Try the other trail'}</button>
        {!local && <p>Journal available for this visit only.</p>}
      </section>}
      <footer role="status">{note}</footer>
    </>}
  </main>;
}
