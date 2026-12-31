import { expect,it } from 'vitest';
import { cichlid,marshClump,marshSites,weatheredRock } from '../src/components/scene/coveNature';
import { covePlane,swellY,waveWeight } from '../src/components/scene/lakeWaves';
import { bank,lane,shoreDistance } from '../src/lib/character/crossing';

it('builds finite indexed fins and reeds and a weathered rock with texture coordinates',()=>{
  for(const g of [cichlid(),marshClump(),weatheredRock()]){
    const p=g.attributes.position;
    expect(p.count).toBeGreaterThan(100);
    expect(g.attributes.normal.count).toBe(p.count);
    for(const attr of Object.values(g.attributes))expect(attr.array.every(Number.isFinite)).toBe(true);
    if(g.index)expect(g.index.array.every(i=>i<p.count)).toBe(true);
    else expect(g.attributes.uv.count).toBe(p.count);
    g.dispose();
  }
});

it('keeps the passage clear and anchors shore clumps to the wet margin at both water levels',()=>{
  const sites=marshSites(lane.water),flood=marshSites(1.32);
  expect(sites.length).toBeGreaterThan(30);
  expect(sites.length).toBeLessThan(250);
  for(const [i,p] of sites.entries()){
    expect(Math.abs(p.x-.6)).toBeGreaterThanOrEqual(3.45);
    expect(shoreDistance(p.x,p.z)).toBeLessThanOrEqual(1.1);
    expect(flood[i].y).toBeLessThanOrEqual(p.y+.00001);
    expect(flood[i].y).toBeGreaterThan(p.y-.6);
  }
});

it('matches the lily wave and water grid with calm edges and bounded open water',()=>{
  const g=covePlane(),p=g.attributes.position;
  for(let i=0;i<p.count;i+=43){
    const x=p.getX(i)+(bank.left+bank.right)/2,z=-p.getY(i);
    expect(g.attributes.shoreWeight.getX(i)).toBeCloseTo(waveWeight(x,z),5);
    expect(Math.abs(swellY(x,z,i/60))).toBeLessThan(.1);
  }
  expect(waveWeight(0,0)).toBeGreaterThan(waveWeight(0,12));
  expect(swellY(bank.right,0,1)).toBeCloseTo(0,8);
  expect(swellY(0,0,1)).not.toBeCloseTo(swellY(0,0,2));
  g.dispose();
});
