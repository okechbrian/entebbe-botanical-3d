import { afterEach, expect, it, vi } from 'vitest';
import { createGraphics, requestedBackend } from '../src/lib/graphicsRenderer';

afterEach(()=>vi.unstubAllGlobals());

it('keeps WebGL as the default and requires explicit WebGPU selection',()=>{
  expect(requestedBackend('')).toBe('webgl');
  expect(requestedBackend('?renderer=auto')).toBe('webgl');
  expect(requestedBackend('?renderer=webgl')).toBe('webgl');
  expect(requestedBackend('?mode=studio&renderer=webgpu')).toBe('webgpu');
});

it('rejects unavailable WebGPU without taking a canvas context',async()=>{
  const getContext=vi.fn();
  const canvas={getContext} as unknown as HTMLCanvasElement;
  vi.stubGlobal('navigator',{});
  await expect(createGraphics(canvas,'webgpu',vi.fn())).rejects.toThrow('WebGPU unavailable');
  vi.stubGlobal('navigator',{gpu:{requestAdapter:async()=>null}});
  await expect(createGraphics(canvas,'webgpu',vi.fn())).rejects.toThrow('No WebGPU adapter');
  expect(getContext).not.toHaveBeenCalled();
});
