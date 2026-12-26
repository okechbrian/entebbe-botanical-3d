import {expect,it} from 'vitest';
import {order,restorePages} from '../src/lib/adventure/fieldbook';
import {origin,spawn} from '../src/lib/adventure/motor';
import {altar,begin,finaleState,playNote,song,tickFinale,unlocked} from '../src/lib/adventure/finale';

function setup(){
  const p=spawn(),f=finaleState(),found=new Set(order);
  p.x=altar.x-origin.x;p.z=altar.z-origin.z;
  return {p,f,found};
}
it('requires all five unique finds and physical presence at the lake',()=>{
  const {p,f,found}=setup();
  for(const id of order){
    const four=restorePages(JSON.stringify([...order.filter(k=>k!==id),'invalid']));
    begin(f,four,p);
    expect(f.phase).toBe('idle');
  }
  expect(unlocked(restorePages(JSON.stringify([...found].reverse())))).toBe(true);
  p.x+=4;begin(f,found,p);
  expect(f.phase).toBe('idle');
});
it('shows each relic once, supports replay, and requires an uninterrupted correct answer',()=>{
  const {p,f,found}=setup();
  begin(f,found,p);
  expect(playNote(f,p,4)).toBe(false);
  const notes=new Set<number>();
  for(let i=0;i<75;i++){
    tickFinale(f,p,.1);
    if(f.lit!==-1)notes.add(f.lit);
  }
  expect([...notes].map(n=>order[n])).toEqual(song);
  expect(notes.size).toBe(5);
  expect(f.phase).toBe('echo');
  playNote(f,p,4);playNote(f,p,4);
  expect(f.failed).toBe(true);
  expect(f.step).toBe(0);
  begin(f,found,p);tickFinale(f,p,7);
  playNote(f,p,4);
  p.z+=6;tickFinale(f,p,.1);
  expect(f.phase).toBe('idle');
  p.z-=6;begin(f,found,p);tickFinale(f,p,7);
  for(const n of notes)expect(playNote(f,p,n)).toBe(true);
  expect(f.phase).toBe('won');
  begin(f,found,p);
  expect(playNote(f,p,4)).toBe(false);
  expect(f.phase).toBe('won');
  expect(found.size).toBe(5);
});
