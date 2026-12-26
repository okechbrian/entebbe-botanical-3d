import { expect, it } from 'vitest';
import { fieldPan, habitatMix, habitats } from '../src/lib/adventure/atmosphere';
import { order } from '../src/lib/adventure/fieldbook';

it('gives all five zones distinct colours and sound profiles, with softer wet weather light',()=>{
  expect(new Set(order.map(id=>habitats[id].mist)).size).toBe(5);
  expect(new Set(order.map(id=>habitats[id].leaves)).size).toBe(5);
  for(const id of order){
    const dry=habitatMix(id,30,9,false),wet=habitatMix(id,30,9,true);
    expect(wet.sun).toBeLessThan(dry.sun);
    expect(wet.density).toBeGreaterThan(dry.density);
    expect(wet.insects).toBeLessThan(dry.insects);
  }
});

it('fades water away with distance and pans it with the orbit camera',()=>{
  const near=habitatMix('lakeshore',0,0,false);
  const mid=habitatMix('lakeshore',70,11,false);
  const far=habitatMix('lakeshore',300,40,false);
  for(const layer of ['waves','brook'] as const){
    expect(near[layer]).toBeGreaterThan(mid[layer]);
    expect(mid[layer]).toBeGreaterThan(0);
    expect(far[layer]).toBe(0);
  }
  expect(fieldPan(4,0,0)).toBe(1);
  expect(fieldPan(4,0,Math.PI)).toBe(-1);
  expect(fieldPan(0,0,0)).toBe(0);
});
