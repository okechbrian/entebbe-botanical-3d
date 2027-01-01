import type { Graphics } from '@/lib/graphicsRenderer';
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Angles are measured around the nose. Distance is for a landscape viewport.
export const views = [
  { name: 'Hero', angle: 42, elevation: 12, distance: 7.2, target: [0, .69, -.18] },
  { name: 'Front', angle: 0, elevation: 6, distance: 6.6, target: [0, .74, 0] },
  { name: 'Side', angle: 90, elevation: 5, distance: 7.6, target: [0, .72, 0] },
  { name: 'Rear', angle: 155, elevation: 10, distance: 7.25, target: [0, .72, .16] },
  { name: 'Wheel', angle: 78, elevation: 8, distance: 1.92, target: [.74, .37, -1.227] },
  { name: 'Lamps', angle: 15, elevation: 9, distance: 1.75, target: [.51, .66, -1.94] },
  { name: 'Cabin', angle: 179, elevation: 25, distance: .70, target: [.177, .79, -.48] },
];

// A photographic sweep with strip lights. Long uninterrupted highlights
// reveal curvature better than a uniform ambient light on black paint.
function softboxes(graphics: Graphics) {
  const room = new T.Scene();
  room.background = new T.Color(.09, .098, .115);
  const plane = new T.PlaneGeometry();
  const card = (x: number, y: number, z: number, w: number, h: number, power: number) => {
    const mat = new T.MeshBasicMaterial({ color: new T.Color(power, power, power * 1.025), side: T.DoubleSide });
    const light = new T.Mesh(plane, mat);
    light.position.set(x,y,z);
    light.scale.set(w,h,1);
    light.lookAt(0,0,0);
    room.add(light);
  };
  const enhanced=graphics.backend==='webgpu';
  // A gap between paired strips makes the door and rear quarter curvature readable.
  if(enhanced){
    card(-4.6,1.72,0,10,.16,2.6);
    card(4.6,1.82,0,10,.18,2.9);
    card(0,3.9,5,6,.42,2.3);
  }
  card(0, 6, 0, 13, 14, enhanced ? .84 : 1.2);
  card(-3, 4, 0, 12, 1.5, 7);
  card(4, 3, 0, 13, 1.25, 5);
  card(0, 2.8, -6, 9, .9, 6);
  card(0, 1.9, 5, 8, 1.3, 4);
  card(-5, .35, 0, 12, .42, 2);
  card(5, .5, 0, 12, .28, 2.4);
  card(0, -4, 0, 20, 20, .33);
  try { return graphics.environment(room); }
  finally {
    plane.dispose();
    room.children.forEach(m => (m as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>).material.dispose());
  }
}

// Baked plane starts at -Z, while PlaneGeometry UVs start at +Z after rotation.
export const floorSize = 256;
export function bakedShadow(bytes:Uint8Array) {
  const pixels=new Uint8Array(floorSize*floorSize*4);
  for(let i=0;i<bytes.length;i++){
    const j=i%floorSize+(floorSize-1-Math.floor(i/floorSize))*floorSize;
    pixels[4*j+3]=bytes[i];
  }
  const map=new T.DataTexture(pixels,floorSize,floorSize);
  map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

function floorShadow() {
  const image = document.createElement('canvas');
  image.width = image.height = 512;
  const ctx = image.getContext('2d')!;
  ctx.scale(512/6,512/6);
  ctx.translate(3,3);
  function patch(x: number,z: number,w: number,h: number,blur: number,alpha: number) {
    ctx.filter = 'blur(' + blur + 'px)';
    ctx.fillStyle = 'rgba(8,8,12,' + alpha + ')';
    ctx.beginPath();
    ctx.roundRect(x-w/2,z-h/2,w,h,Math.min(w,h)*.32);
    ctx.fill();
  }
  patch(-.08,.04,1.94,4.2,24,.32);
  patch(0,0,1.54,3.76,10,.66);
  patch(0,0,1.34,3.45,5,.77);
  for (const x of [-.719,.719]) for (const z of [-1.227,1.227]) {
    patch(x,z,.33,.53,5,.68);
    patch(x,z,.205,.19,1.4,1);
  }
  return new T.CanvasTexture(image);
}

function shadowPlane(map:T.Texture) {
  const mesh = new T.Mesh(new T.PlaneGeometry(6,6),
    new T.MeshBasicMaterial({ map, transparent:true, depthWrite:false, toneMapped:false }));
  mesh.rotation.x = -Math.PI/2;
  mesh.renderOrder = -1;
  return mesh;
}

export function decodeVisibility(encoded:string){
  const bodySize=47402;
  const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
  if(bytes.length!==bodySize+floorSize*floorSize)throw new Error('Invalid Polo bake size');
  return {body:bytes.subarray(0,bodySize),floor:bytes.subarray(bodySize)};
}

export async function prepareFinish(){
  const {visibility,poloFinish,turntable}=await import('./poloFinish');
  return {build:poloFinish,turntable,...decodeVisibility(visibility)};
}

export function studio(canvas: HTMLCanvasElement, graphics: Graphics, ready: () => void, failed: () => void, moved: () => void, bake?:Awaited<ReturnType<typeof prepareFinish>>) {
  if(graphics.backend==='webgpu' && !bake)throw new Error('Polo requires GPU materials');
  const {renderer} = graphics;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(1.75,window.devicePixelRatio));
  const scene = new T.Scene();
  const env = softboxes(graphics);
  scene.environment = env.texture;
  const key = new T.DirectionalLight(0xfff2dd, 2.1);
  key.position.set(4,6,-5);
  const rim = new T.DirectionalLight(0xe0edff, 1.6);
  rim.position.set(-3,3,4);
  const finishNodes=bake?.build(env.texture);
  const shadow = shadowPlane(bake ? bakedShadow(bake.floor) : floorShadow());
  scene.add(key,rim,shadow);
  const camera = new T.PerspectiveCamera(29,1,.025,60);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false;
  orbit.minPolarAngle = .16;
  orbit.maxPolarAngle = Math.PI/2-.013;
  orbit.autoRotateSpeed = 1.25;
  orbit.rotateSpeed = .62;
  orbit.zoomSpeed = .68;
  const paints = new Map<string,T.MeshPhysicalMaterial>();
  const glows: T.Sprite[] = [];
  const flare = document.createElement('canvas');
  flare.width = flare.height = 128;
  const ctx = flare.getContext('2d')!;
  const beam = ctx.createRadialGradient(64,64,0,64,64,64);
  beam.addColorStop(0,'#fff');
  beam.addColorStop(.13,'#fff9');
  beam.addColorStop(.37,'#fff3');
  beam.addColorStop(1,'#fff0');
  ctx.fillStyle = beam;
  ctx.fillRect(0,0,128,128);
  const glow = new T.SpriteMaterial({
    map:new T.CanvasTexture(flare), color:0xffedcf, blending:T.AdditiveBlending, depthWrite:false,
  });
  for (const s of [-1,1]) {
    const sprite = new T.Sprite(glow);
    sprite.position.set(s*.574,.645,-1.954);
    sprite.scale.set(.355,.295,1);
    glows.push(sprite);
    scene.add(sprite);
  }
  let disposed = false, frame = 0, last = 0, selected = 0, lights = false;
  let model: T.Group | undefined;
  let visibility: ReturnType<NonNullable<typeof bake>['turntable']> | undefined;
  const geometry = new Set<T.BufferGeometry>();
  const maps = new Set<T.Texture>();
  const render = () => {
    if (disposed || !model) return;
    visibility?.(camera.position,orbit.target);
    glow.opacity = T.MathUtils.smoothstep(-Math.cos(orbit.getAzimuthalAngle()),.25,1);
    try { renderer.render(scene,camera); }
    catch { failed(); return false; }
    return true;
  };
  const clock = (now: number) => {
    if (!orbit.autoRotate || disposed) return;
    orbit.update(Math.min(.05,(now-last)/1000));
    last = now;
    frame = requestAnimationFrame(clock);
  };
  function spin(value: boolean) {
    cancelAnimationFrame(frame);
    orbit.autoRotate = value;
    if (value) {
      last = performance.now();
      frame = requestAnimationFrame(clock);
    }
  }
  function manual() { spin(false); moved(); }
  orbit.addEventListener('start',manual);
  orbit.addEventListener('change',render);
  function focus(index: number) {
    spin(false);
    selected = index;
    const v = views[index];
    const inside = v.name === 'Cabin';
    camera.fov = inside ? T.MathUtils.clamp(102 / camera.aspect,62,116)
      : T.MathUtils.radToDeg(2*Math.atan(Math.max(.259,.259 / camera.aspect)));
    camera.updateProjectionMatrix();
    const detail = index >= 4;
    const width = index === 1 ? 2.65 : detail ? 1.04 : 4.65;
    const margin = camera.aspect < 1 || camera.aspect > 1.44 ? 1 : 1.12;
    const distance = inside ? v.distance : Math.max(v.distance, width * margin / (.50*Math.max(1,camera.aspect)));
    orbit.minAzimuthAngle = inside ? -.21 : index === 4 ? .49 : index === 5 ? 2.08 : -Infinity;
    orbit.maxAzimuthAngle = inside ? .59 : index === 4 ? 2.66 : index === 5 ? 4.2 : Infinity;
    orbit.minPolarAngle = inside ? .83 : .16;
    orbit.maxPolarAngle = inside ? 1.34 : Math.PI/2-.013;
    orbit.minDistance = inside ? .46 : detail ? .69 : 2.65;
    orbit.maxDistance = inside ? .74 : distance*1.55;
    orbit.target.fromArray(v.target);
    if (inside && camera.aspect < .62) orbit.target.x = .212;
    camera.position.setFromSphericalCoords(distance,T.MathUtils.degToRad(90-v.elevation),
      T.MathUtils.degToRad(180-v.angle)).add(orbit.target);
    orbit.update();
    render();
  }
  const resize = new ResizeObserver(() => {
    const {clientWidth:w, clientHeight:h} = canvas;
    if (!w || !h) return;
    renderer.setSize(w,h,false);
    camera.aspect = w/h;
    const rotating = orbit.autoRotate;
    focus(selected);
    spin(rotating);
  });
  resize.observe(canvas);
  function lamps(on: boolean) {
    lights = on;
    glows.forEach(sprite => { sprite.visible = on; });
    for (const m of paints.values()) {
      const name = m.name;
      if (name === 'Beam' || name === 'Tail') {
        m.emissive.set(name === 'Beam' ? 0xffedcd : 0xff0800);
        m.emissiveIntensity = on ? (name === 'Beam' ? 5 : 1.8) : 0;
      }
      if (name === 'Dial' || name === 'Needle' || name === 'LCD') {
        m.emissive.set(name === 'Dial' ? 0x437aff : name === 'LCD' ? 0xff5919 : 0xff0c03);
        m.emissiveIntensity = on ? 1.2 : name==='LCD' ? .45 : 0;
      }
    }
    return render();
  }
  function lighting(mode: number) {
    finishNodes?.lighting(mode);
    scene.environmentIntensity = [1,.68,.26][mode];
    key.color.set([0xfff3e5,0xffbb74,0x8facff][mode]);
    key.intensity = [2.1,3.9,.6][mode];
    rim.color.set([0xe0edff,0xffe6c1,0x86c9ff][mode]);
    rim.intensity = [1.6,2.2,2.8][mode];
    render();
  }
  new GLTFLoader().load('/rally/polo-studio.glb?v=bts2', ({scene:car}) => {
    car.traverse(o => {
      if (!(o instanceof T.Mesh)) return;
      const original = o.material as T.MeshStandardMaterial;
      const name = original.name;
      geometry.add(o.geometry);
      if(finishNodes && bake){
        if(name==='Black'){
          const normal=original.normalMap;
          if(normal)maps.add(normal);
          if(o.geometry.getAttribute('position').count!==bake.body.length){
            original.dispose();
            failed();
            return;
          }
          o.geometry.setAttribute('paintVisibility',new T.BufferAttribute(Float32Array.from(bake.body,v=>v/255),1));
          finishNodes.paint.normalMap=normal;
          finishNodes.paint.normalScale.setScalar(.29);
          // Opaque body first so depth rejects hidden cabin fragments.
          o.renderOrder=-2;
          o.material=finishNodes.paint;
          original.dispose();
          return;
        }
        if(name==='Glass'||name==='Lens'){
          o.material=name==='Glass'?finishNodes.glass:finishNodes.lens;
          original.dispose();
          return;
        }
      }
      // Reduce reflected light in the deep footwells and under the dashboard.
      if (/^(Cabin|Dashboard|Helm)_/.test(o.name)) {
        const p = o.geometry.getAttribute('position');
        const values = new Float32Array(p.count*3);
        for (let i=0; i<p.count; i++) {
          const y = p.getY(i);
          const depth = T.MathUtils.smoothstep(-p.getZ(i),.24,.58);
          const exposed = T.MathUtils.smoothstep(y,.32,.89);
          const shade = .22 + .78*exposed - .16*depth*(1-exposed);
          values.fill(shade,i*3,i*3+3);
        }
        o.geometry.setAttribute('color',new T.BufferAttribute(values,3));
      }
      const finish = o.geometry.hasAttribute('color') ? 'interior-'+name : name;
      if (!paints.has(finish)) {
        const mat = new T.MeshPhysicalMaterial();
        T.MeshStandardMaterial.prototype.copy.call(mat,original);
        mat.side = T.DoubleSide;
        mat.vertexColors = o.geometry.hasAttribute('color');
        if (name === 'Carpet' || name === 'Mat') {
          mat.roughness = .92;
          mat.envMapIntensity = .11;
        }
        if (mat.normalMap) {
          maps.add(mat.normalMap);
          mat.normalMap.anisotropy = renderer instanceof T.WebGLRenderer ? Math.min(4,renderer.capabilities.getMaxAnisotropy()) : 4;
          mat.normalScale.setScalar(name==='Black' ? .38 : name==='Weave' ? .84 : .55);
        }
        if (name === 'Glass') mat.color.set(0x21313b);
        if (['Cloth','Hide','Grain','Weave','Liner'].includes(name)) mat.envMapIntensity = .32;
        if (name === 'Rubber' || name === 'Tread') mat.envMapIntensity = .46;
        if (name==='Aluminium') {
          mat.metalness = .76;
          mat.roughness = .33;
        }
        if (name==='Display' || name==='Instrument') mat.roughness = .24;
        if (name === 'Black') {
          mat.color.set(0x101115);
          mat.clearcoat = 1;
          mat.clearcoatRoughness = .085;
          mat.roughness = .23;
        }
        if (['Red','Tail','Amber'].includes(name)) mat.clearcoat = .9;
        if (name === 'Glass' || name === 'Lens') {
          mat.transparent = true;
          mat.depthWrite = false;
          mat.opacity = name === 'Glass' ? .62 : .19;
          mat.clearcoat = 1;
          mat.clearcoatRoughness = .045;
        }
        paints.set(finish,mat);
      }
      o.material = paints.get(finish)!;
      original.dispose();
    });
    if (disposed) { releaseCar(); return; }
    visibility=bake?.turntable(car,geometry);
    scene.add(car);
    model = car;
    if(lamps(lights))ready();
  },undefined,() => { if (!disposed) failed(); });
  function releaseCar() {
    maps.forEach(map => map.dispose());
    paints.forEach(m => m.dispose());
    geometry.forEach(g => g.dispose());
  }
  focus(0);
  return {
    focus, spin, lighting, lamps,
    adjust(turn: number, zoom: number) {
      manual();
      const arm = camera.position.clone().sub(orbit.target);
      arm.applyAxisAngle(new T.Vector3(0,1,0),turn).multiplyScalar(zoom);
      camera.position.copy(orbit.target).add(arm);
      orbit.update();
    },
    dispose() {
      disposed = true;
      spin(false);
      resize.disconnect();
      orbit.dispose();
      releaseCar();
      finishNodes?.paint.dispose();
      finishNodes?.glass.dispose();
      finishNodes?.lens.dispose();
      shadow.material.map?.dispose();
      shadow.material.dispose();
      shadow.geometry.dispose();
      glow.map?.dispose();
      glow.dispose();
      env.dispose();
      graphics.dispose();
    },
  };
}
