// Two separate front panels in local metres. The top rows are stitched
// to the jacket. Project the bottom rows onto Blender's fitted shape keys.
const step = 1/120;
const columns = 3;
const rows = 4;
const width = .064;
const height = .059;
const names = ['PanelL0','PanelL1','PanelL2','PanelR0','PanelR1','PanelR2'];

function panel(side: number) {
  const points = Array.from({length: rows*columns}, (_, i) => {
    const x = side*(i%columns)*width;
    const y = -Math.floor(i/columns)*height;
    return {x,y,z:0, x0:x,y0:y, px:x,py:y,pz:0, massInv:i<columns ? 0 : 1};
  });
  type Point = typeof points[number];
  const links: {a:Point; b:Point; length:number; stiffness:number}[] = [];
  function connect(i:number,j:number,stiffness:number) {
    const a=points[i], b=points[j];
    links.push({a,b,length:Math.hypot(a.x-b.x,a.y-b.y),stiffness});
  }
  for (let i=columns;i<points.length;i++) {
    connect(i,i-columns,1);
    if (i%columns) {
      connect(i,i-1,.95);
      connect(i,i-columns-1,.6);
      connect(i-1,i-columns,.6);
    }
    if (i>=columns*2) connect(i,i-columns*2,.32);
  }
  return {points,links,side};
}

export function createVest() {
  return {panels:[panel(1),panel(-1)], remainder:0};
}

export function simulateVest(vest:ReturnType<typeof createVest>, dt:number,
  turn:number, beat:number, move:number, lift:number, seated:number,
  write:(name:string,value:number)=>void) {
  vest.remainder += Math.min(.075,Math.max(0,dt));
  while (vest.remainder + 1e-10 >= step) {
    vest.remainder -= step;
    for (const {points,links,side} of vest.panels) {
      for (let i=columns;i<points.length;i++) {
        const p=points[i];
        const {x,y,z}=p;
        // Damped Verlet integration in the accelerating torso frame.
        const gust = lift*(3.6-.85*side*turn) + move*(1.1+side*beat*.97);
        p.x += (x-p.px)*.91 + step*step*(-5.8*turn-2.1*move*beat-128*(x-p.x0));
        p.y += (y-p.py)*.91 + step*step*(-9.81+lift*6);
        p.z += (z-p.pz)*.91 + step*step*(gust*(1-.13*(i%columns))-112*z);
        p.px=x; p.py=y; p.pz=z;
      }
      for (let pass=0;pass<4;pass++) {
        for (const {a,b,length,stiffness} of links) {
          const dx=b.x-a.x, dy=b.y-a.y, dz=b.z-a.z;
          const k=stiffness*(1-length/Math.max(.00001,Math.sqrt(dx*dx+dy*dy+dz*dz)))/(a.massInv+b.massInv);
          if (a.massInv) { a.x+=dx*k; a.y+=dy*k; a.z+=dz*k; }
          if (b.massInv) { b.x-=dx*k; b.y-=dy*k; b.z-=dz*k; }
        }
        // One-sided contact with the shirt and the seated lap.
        for (let i=columns;i<points.length;i++) {
          const p=points[i];
          p.z=Math.min(.036*(1-seated),Math.max(0,p.z));
        }
      }
    }
  }
  let sway=0;
  let index=0;
  for (const {points} of vest.panels) {
    for (let i=points.length-columns;i<points.length;i++) {
      const p=points[i];
      sway+=p.x-p.x0;
      write(names[index++],p.z/.036);
    }
  }
  return sway/(6*.016);
}
