import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { swimmer } from '@/lib/character/immersion';
import { useFrame } from '@react-three/fiber';
export const SwimContext=createContext<ReturnType<typeof swimmer>|null>(null);
export function useSwimmer(){
  const shared=useContext(SwimContext);
  const [local]=useState(()=>shared??swimmer());
  return shared??local;
}

export function DiveControl({button,log}:{log:React.RefObject<HTMLOutputElement|null>;button:React.RefObject<HTMLButtonElement|null>}){
  const w=useSwimmer();
  const running=useRef(false);
  useEffect(()=>{
    const el=button.current;
    if(!el)return;
    const toggle=()=>{
      if(running.current && w.available)w.diving=!w.diving;
    };
    const key=(e:KeyboardEvent)=>{
      if(e.code==='KeyU'&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&
        !(e.target as HTMLElement)?.closest?.('input,textarea,[contenteditable]'))toggle();
    };
    el.addEventListener('click',toggle);
    window.addEventListener('keydown',key);
    return ()=>{if(log.current)log.current.hidden=true;el.hidden=true;el.removeEventListener('click',toggle);window.removeEventListener('keydown',key);};
  },[button,w,log]);
  useFrame(()=>{
    const el=button.current;
    running.current=w.dt>0;
    if(log.current){
      const hide=!running.current||(!w.available && w.time>w.until);
      if(log.current.hidden!==hide)log.current.hidden=hide;
      const count=(w.found&1)+((w.found>>1)&1)+((w.found>>2)&1);
      const hint=w.time<w.until?w.notice:count===3?'Cove explored':w.diving?'Follow the gold rings':'Dive for relics';
      const label=hint+' · '+count+'/3';
      if(!hide && log.current.textContent!==label)log.current.textContent=label;
    }
    if(el){
      const hide=!running.current||!w.available;
      if(el.hidden!==hide)el.hidden=hide;
      const label=w.diving?'↑ Surface · U':'↓ Dive · U';
      if(el.textContent!==label)el.textContent=label;
    }
  },-.25);
  return null;
}
