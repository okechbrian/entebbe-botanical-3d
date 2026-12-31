import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { waterOptics } from '../src/components/scene/waterOptics';
import { lane } from '../src/lib/character/crossing';

it('reuses one opaque-frame copy and skips distant or oversized water',()=>{
  const view=waterOptics(),camera=new T.PerspectiveCamera(),scene=new T.Scene();
  const size=new T.Vector2(480,320);
  const gl={
    copyFramebufferToTexture:vi.fn(),getRenderTarget:()=>null,
    getDrawingBufferSize:(out:T.Vector2)=>out.copy(size),xr:{isPresenting:false},
  };
  const capture=()=>view.capture(gl as unknown as T.WebGLRenderer,scene,camera,
    new T.BufferGeometry(),new T.MeshStandardMaterial(),new T.Group());
  capture();
  expect(gl.copyFramebufferToTexture).not.toHaveBeenCalled();
  camera.position.set(lane.x,lane.water,lane.z);
  capture();
  const first=view.uniforms.gardenFrame.value!;
  capture();
  expect(view.uniforms.gardenFrame.value).toBe(first);
  expect(gl.copyFramebufferToTexture).toHaveBeenCalledTimes(2);
  const release=vi.spyOn(first,'dispose');
  size.set(640,480);
  capture();
  expect(release).toHaveBeenCalledOnce();
  size.set(3840,2160);
  capture();
  expect(view.uniforms.optics.value).toBe(0);
  expect(gl.copyFramebufferToTexture).toHaveBeenCalledTimes(3);
  view.dispose();
  expect(view.uniforms.gardenFrame.value).toBeNull();
});
