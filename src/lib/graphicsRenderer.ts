import * as T from 'three';

export type Backend = 'webgl' | 'webgpu';
export type Graphics = {
  backend: Backend;
  renderer: T.WebGLRenderer | import('three/webgpu').WebGPURenderer;
  environment: (scene:T.Scene) => T.RenderTarget;
  dispose: () => void;
};

export function requestedBackend(search:string):Backend {
  return new URLSearchParams(search).get('renderer')==='webgpu' ? 'webgpu' : 'webgl';
}

// Each attempt owns a new canvas. A GPU canvas cannot be rebound to WebGL
// after device loss, even if renderer initialization only partly succeeded.
export async function createGraphics(canvas:HTMLCanvasElement, backend:Backend,
  lost:()=>void):Promise<Graphics> {
  const options={canvas,antialias:true,alpha:true};
  if(backend==='webgl'){
    const renderer=new T.WebGLRenderer(options);
    canvas.addEventListener('webglcontextlost',lost);
    return {
      backend, renderer,
      environment(scene){
        const pmrem=new T.PMREMGenerator(renderer);
        try { return pmrem.fromScene(scene,.015,.1,40); }
        finally { pmrem.dispose(); }
      },
      dispose(){
        canvas.removeEventListener('webglcontextlost',lost);
        renderer.dispose();
      },
    };
  }

  if(!navigator.gpu)throw new Error('WebGPU unavailable');
  const adapter=await navigator.gpu.requestAdapter();
  if(!adapter)throw new Error('No WebGPU adapter');
  const gpu=await import('three/webgpu');
  const device=await adapter.requestDevice();
  let active=true;
  const fail=()=>{ if(active)lost(); };
  device.addEventListener('uncapturederror',fail);
  try {
    const renderer=new gpu.WebGPURenderer({...options,device});
    renderer.onDeviceLost=fail;
    await renderer.init();
    // Three can silently select its WebGL2 backend. Use our original WebGL
    // path instead and never label those frames as native WebGPU.
    if(!('isWebGPUBackend' in renderer.backend && renderer.backend.isWebGPUBackend)){
      renderer.dispose();
      throw new Error('Native WebGPU initialization failed');
    }
    return {
      backend, renderer,
      environment(scene){
        const pmrem=new gpu.PMREMGenerator(renderer);
        try { return pmrem.fromScene(scene,.015,.1,40); }
        finally { pmrem.dispose(); }
      },
      dispose(){
        active=false;
        device.removeEventListener('uncapturederror',fail);
        renderer.dispose();
        device.destroy();
      },
    };
  } catch(error){
    active=false;
    device.destroy();
    throw error;
  }
}
