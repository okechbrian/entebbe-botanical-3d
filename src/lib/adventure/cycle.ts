// Local simulation only. The tour's EAT clock, GPS and measured lake levels
// never use accelerated adventure time.
export const daySeconds=720;
const smooth=(v:number)=>{
  const t=Math.max(0,Math.min(1,v));
  return t*t*(3-2*t);
};
function band(t:number,start:number,end:number,fade:number){
  return smooth((t-start)/fade)*smooth((end-t)/fade);
}
export function conditions(seconds:number){
  const hour=(7.5+24*seconds/daySeconds)%24;
  const angle=(hour-6)*Math.PI/12;
  const elevation=Math.sin(angle);
  const daylight=smooth((elevation+.17)/.36);
  const night=daylight<.5;
  const twilight=1-smooth(Math.abs(elevation)/.38);
  // Fronts drift relative to the solar day, so a given hour is not always wet.
  const t=seconds%216;
  const clouds=band(t,44,213,29);
  const rain=band(t,104,171,13);
  const mist=Math.max(band(t,62,111,14),twilight*.6*(1-rain));
  const weather=rain>.25?'Rain':mist>.55?'Mist':clouds>.45?'Cloudy':'Clear';
  const phase=hour<5.5||hour>=19?'Night':hour<7?'Dawn':hour<17.5?'Day':'Dusk';
  const minute=Math.floor(hour*60);
  const time=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
  return {seconds,hour,angle,elevation,daylight,twilight,night,clouds,mist,rain,weather,phase,time};
}
export type Conditions=ReturnType<typeof conditions>;
export function createCycle(){return {now:conditions(0)};}
export type Cycle=ReturnType<typeof createCycle>;
export function tickCycle(c:Cycle,dt:number){
  if(dt>0)c.now=conditions(c.now.seconds+dt);
}
export function rules(c:Conditions){
  const wet=c.weather==='Rain';
  return {
    compass:(c.night?-1:1)*Math.PI/3,
    hold:wet?2.5:c.night?2:1.5,
    focus:wet?1.1:c.night?.8:c.weather==='Mist'?.5:0,
    specimen:wet?0:c.night?1:2,
    sprint:6+(wet?2:0)+(c.night?1:0),
    reverse:c.night,
    wait:wet?4:c.night?3.4:2.4,
    window:c.night?.95:wet?1.4:1.15,
  };
}
