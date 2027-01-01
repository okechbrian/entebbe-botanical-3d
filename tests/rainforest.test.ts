import * as T from 'three';
import {leafClump} from '../src/lib/geometry/understory';
import {bounds,visibilityCache,distantGrass,refreshShadow} from '../src/app/explore/rainforest/detail';
import {describe,expect,it} from 'vitest';
import {cell,conditions,grid,grove,height,length,pathDistance,route} from '../src/app/explore/rainforest/trail';

describe('Tarzan rainforest pilot',()=>{
  it('follows the mapped spur from ground level at the junction',()=>{
    expect(length).toBeCloseTo(26.67,1);
    expect(height(0,0)).toBe(0);
    const end=route.getPointAt(1);
    expect(end.x).toBeCloseTo(21.59,1);
    expect(end.z).toBeCloseTo(-11.35,1);
    for(const p of route.getSpacedPoints(100)){
      expect(Number.isFinite(height(p.x,p.z))).toBe(true);
      expect(pathDistance(p.x,p.z)).toBeLessThan(1.3);
    }
  });
  it('places the same forest on both renderers and keeps trails clear',()=>{
    const forest=grove();
    expect(forest.length).toBeGreaterThan(100);
    expect(forest).toEqual(grove());
    for(const t of forest)expect(pathDistance(t.x,t.z)).toBeGreaterThanOrEqual(1.8+t.size);
  });
  it('clamps wind storage reads at all edges and strengthens gusts in rain',()=>{
    expect(cell(-100,-100)).toBe(0);
    expect(cell(100,100)).toBe(grid*grid-1);
    expect(cell(-.1,0)).toBe(cell(0,0)-1);
    expect(cell(0,1)).toBe(cell(0,0)+grid);
    expect(conditions[2].wind).toBeGreaterThan(conditions[0].wind);
  });
});

describe('rainforest visibility and shadows',()=>{
  it('keeps every blade edge while halving the distant triangle count',()=>{
    const grass=leafClump('grass'), far=distantGrass(grass);
    expect(far.index!.count*2).toBe(grass.index!.count);
    const used=new Set(far.index!.array);
    for(let i=0;i<grass.attributes.position.count;i++)expect(used.has(i)).toBe(i%3!==1);
    expect(far.attributes.position).toBe(grass.attributes.position);
  });
  it('includes maximum wind displacement at the edge of the view',()=>{
    const leaf=new T.PlaneGeometry();
    leaf.setAttribute('bend',new T.Float32BufferAttribute([-.7,.2,0,.4],1));
    const {margin}=bounds(leaf,2.25);
    expect(margin).toBeGreaterThan(.7*2.25*Math.hypot(1,.32));
  });
  it('refreshes on reset, light changes and gusts while caching repeated frames',()=>{
    expect(refreshShadow(0,1,false,.8)).toBe(true);
    expect(refreshShadow(1,1,true,.8)).toBe(true);
    expect(refreshShadow(1,1,false,.8)).toBe(false);
    expect(refreshShadow(1.04,1,false,.8)).toBe(false);
    expect(refreshShadow(1.04,1,false,2.25)).toBe(true);
    expect(refreshShadow(1.06,1,false,.8)).toBe(true);
  });
});

it('widens cached visibility for movement and invalidates on turns and resize',()=>{
  const camera=new T.PerspectiveCamera(), cache=visibilityCache();
  expect(cache.refresh(camera)).toBe(true);
  camera.position.x=.35;
  camera.rotation.y=.034;
  expect(cache.refresh(camera)).toBe(false);
  expect(cache.step+50*cache.turn).toBeGreaterThan(.35+50*.034);
  camera.rotation.y=.04;
  expect(cache.refresh(camera)).toBe(true);
  camera.position.x=1;
  expect(cache.refresh(camera)).toBe(true);
  camera.aspect=2;
  camera.updateProjectionMatrix();
  expect(cache.refresh(camera)).toBe(true);
});
