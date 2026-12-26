import type { ZoneId } from '../gis/types';

// The visual and acoustic transitions share the same habitat boundaries.
export const habitats = {
  heritage_gate: { sun:2.65, fill:1.54, mist:'#f4e4c5', density:.006, sky:'#ffefd7', breeze:.084, leaves:480, chirp:2200, insects:.013 },
  rainforest:    { sun:2.08, fill:1.83, mist:'#b3ccbb', density:.013, sky:'#d6f6ec', breeze:.16, leaves:810, chirp:1240, insects:.05 },
  medicinal:     { sun:2.54, fill:1.58, mist:'#f4e7cb', density:.007, sky:'#ffefdb', breeze:.065, leaves:1090, chirp:2920, insects:.032 },
  arboretum:     { sun:2.72, fill:1.56, mist:'#d6e4cc', density:.008, sky:'#ebf5fa', breeze:.14, leaves:1480, chirp:1760, insects:.022 },
  lakeshore:     { sun:2.84, fill:1.7, mist:'#b7d8e3', density:.005, sky:'#cceaff', breeze:.093, leaves:590, chirp:3350, insects:.009 },
} satisfies Record<ZoneId,object>;

export function habitatMix(zone:ZoneId,shore:number,stream:number,rain:boolean){
  const h=habitats[zone];
  const lake=Math.max(0,1-Math.max(0,shore)/155);
  const brook=Math.max(0,1-Math.max(0,stream)/22);
  return {
    ...h, sun:h.sun*(rain?.42:1),fill:h.fill*(rain?.88:1),density:h.density+(rain?.004:0),
    waves:lake*lake*.31,brook:brook*brook*.17,insects:h.insects*(rain?.3:1),
  };
}

/** Stereo projection relative to the orbit camera. */
export function fieldPan(dx:number,dz:number,yaw:number){
  return Math.max(-1,Math.min(1,(Math.cos(yaw)*dx+Math.sin(yaw)*dz)/Math.max(1,Math.hypot(dx,dz))));
}
