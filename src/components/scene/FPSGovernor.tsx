'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGardenStore } from '@/lib/store/useGardenStore';

declare global {
  interface Window {
    __ebgCapturePostcard?: () => string | null;
  }
}

/**
 * 1. Registers an on-demand postcard capture helper (gl.render -> toDataURL) so WebGL can disable
 *    preserveDrawingBuffer for dramatically faster frame pacing on mobile & integrated GPUs.
 * 2. Auto-FPS Governor: reduces quality after sustained frames below 36 FPS.
 * Scale only the 3D buffer under further load.
 */
export function FPSGovernor() {
  const { gl, scene, camera, setDpr } = useThree();
  const slowAccumRef = useRef(0);
  const level = useRef(1);
  const frameCountRef = useRef(0);
  const elapsedRef = useRef(0);

  useEffect(() => {
    window.__ebgCapturePostcard = () => {
      try {
        gl.render(scene, camera);
        return gl.domElement.toDataURL('image/png');
      } catch {
        return null;
      }
    };
    return () => {
      delete window.__ebgCapturePostcard;
    };
  }, [gl, scene, camera]);

  useFrame((_, delta) => {
    const state = useGardenStore.getState();
    if (document.hidden) return;

    frameCountRef.current += 1;
    elapsedRef.current += delta;

    if (elapsedRef.current >= 0.65) {
      const fps = frameCountRef.current / elapsedRef.current;
      frameCountRef.current = 0;
      elapsedRef.current = 0;

      if (state.quality === 'balanced') {
        slowAccumRef.current = 0;
        const next = fps < 29 ? Math.max(.7, level.current - .1)
          : fps > 52 ? Math.min(1, level.current + .05) : level.current;
        if (next !== level.current) {
          level.current = next;
          setDpr(next);
        }
        return;
      }
      level.current = 1;
      if (fps < 36) {
        slowAccumRef.current += 0.65;
        if (slowAccumRef.current >= 2.6) {
          slowAccumRef.current = 0;
          state.setQuality('balanced');
        }
      } else {
        slowAccumRef.current = Math.max(0, slowAccumRef.current - 0.5);
      }
    }
  });

  return null;
}
