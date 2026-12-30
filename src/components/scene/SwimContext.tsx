import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { swimmer } from '@/lib/character/immersion';
import { useFrame } from '@react-three/fiber';
export const SwimContext=createContext<ReturnType<typeof swimmer>|null>(null);
export function useSwimmer(){
  const shared=useContext(SwimContext);
  const [local]=useState(()=>shared??swimmer());
  return shared??local;
}

export function DiveControl({button}:{button:React.RefObject<HTMLButtonElement|null>}){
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
    return ()=>{el.hidden=true;el.removeEventListener('click',toggle);window.removeEventListener('keydown',key);};
  },[button,w]);
  useFrame(()=>{
    const el=button.current;
    running.current=w.dt>0;
    if(el){
      const hide=!running.current||!w.available;
      if(el.hidden!==hide)el.hidden=hide;
      const label=w.diving?'↑ Surface · U':'↓ Dive · U';
      if(el.textContent!==label)el.textContent=label;
    }
  },-.25);
  return null;
}
