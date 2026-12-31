import * as T from 'three';
import { gardenZones, satelliteMeta as bounds } from '../gis/data';
import type { ZoneId } from '../gis/types';

export const understory = {
  rainforest:    { density: 5, height: 1.42, width: 1.18, tint: '#d5edaa' },
  heritage_gate: { density: 2, height: .38, width: .73, tint: '#fff1ac' },
  medicinal:     { density: 4, height: .88, width: .92, tint: '#baffce' },
  arboretum:     { density: 3, height: .65, width: 1.1, tint: '#fff3b9' },
  lakeshore:     { density: 3, height: 1.04, width: .52, tint: '#e3ed86' },
} satisfies Record<ZoneId, object>;

export function habitatAt(x:number,z:number) {
  let distance=Infinity, zone:ZoneId='heritage_gate';
  for (const {center:[cx,cz],id} of gardenZones) {
    const d=(x-cx)**2+(z-cz)**2;
    if(d<distance){distance=d;zone=id;}
  }
  return zone;
}

// Red stores shade at root level, green the softer projected crown and blue
// accumulated organic matter. Rebuild only on a change of planting layout.
export function floorMap() {
  const n=1024;
  const texture=new T.DataTexture(new Uint8Array(n*n*4),n,n);
  texture.magFilter=texture.minFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function stampTrees(texture:T.DataTexture, trees:readonly {
  x:number;z:number;scale:number;kind:string;
}[]) {
  const {data,width:n }=texture.image;
  if(!(data instanceof Uint8Array))throw new Error('Expected byte floor map');
  data.fill(0);
  for(const {x,z,scale,kind} of trees){
    const cx=(x-bounds.minX)*n/(bounds.maxX-bounds.minX)-.5;
    const cz=(z-bounds.minZ)*n/(bounds.maxZ-bounds.minZ)-.5;
    const fig=kind==='rainforest_fig';
    const radius=scale*(fig?8:kind==='palm'?3.6:5.6);
    for(let j=Math.max(0,Math.floor(cz-radius));j<=Math.min(n-1,cz+radius);j++){
      for(let i=Math.max(0,Math.floor(cx-radius));i<=Math.min(n-1,cx+radius);i++){
        const r2=((i-cx)**2+(j-cz)**2)/(radius*radius);
        if(r2>=1)continue;
        const at=(i+j*n)*4;
        data[at]=Math.max(data[at],255*Math.max(0,1-10*r2)**2);
        data[at+1]=Math.min(255,data[at+1]+180*(1-r2)**2);
        data[at+2]=Math.max(data[at+2],(fig?255:152)*(1-r2)**3);
      }
    }
  }
  texture.needsUpdate=true;
}
