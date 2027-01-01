import * as T from 'three';

// Keep the two curved segments and both edges of every blade. Beyond this
// distance the central fold is narrower than a pixel in the benchmark view.
export const ribDistance = 18;
export function distantGrass(source:T.BufferGeometry){
  const far = new T.BufferGeometry();
  for(const [name,attribute] of Object.entries(source.attributes))far.setAttribute(name,attribute);
  const indices:number[]=[];
  for(let base=0;base<source.attributes.position.count;base+=9){
    for(const i of [base,base+3])indices.push(i,i+2,i+5,i,i+5,i+3);
  }
  far.setIndex(indices);
  return far;
}

// Include the maximum bend at storm strength, even at a frustum edge.
export function bounds(geometry:T.BufferGeometry, wind:number){
  geometry.computeBoundingSphere();
  const bend=geometry.getAttribute('bend');
  let extent=0;
  if(bend)for(let i=0;i<bend.count;i++)extent=Math.max(extent,Math.abs(bend.getX(i)));
  return {sphere:geometry.boundingSphere!,margin:extent*wind*Math.hypot(1,.32)+.01};
}

export function refreshShadow(time:number,last:number,changed:boolean,wind:number){
  return changed || time<last || time-last>=1/(wind>2?30:20);
}

// Cache a widened frustum. For a point at distance d a camera rotation of
// theta changes its plane distance by at most 2*sin(theta/2)*d <= theta*d.
const step=.36, turn=.035;
export function visibilityCache(){
  const position=new T.Vector3(), rotation=new T.Quaternion(), projection=new T.Matrix4();
  return {
    step,turn,
    refresh(camera:T.PerspectiveCamera){
      if(projection.equals(camera.projectionMatrix) &&
        position.distanceToSquared(camera.position)<step*step &&
        rotation.angleTo(camera.quaternion)<turn)return false;
      position.copy(camera.position);
      rotation.copy(camera.quaternion);
      projection.copy(camera.projectionMatrix);
      return true;
    },
  };
}
