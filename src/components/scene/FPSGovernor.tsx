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
 * 2. Auto-FPS Governor: quietly steps down quality to 'balanced' (Turbo 60 FPS) if frame rates dip
 *    below 38 FPS for 2.5 seconds on higher presets.
 */
export function FPSGovernor() {
  const { gl, scene, camera } = useThree();
  const slowAccumRef = useRef(0);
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
    if (state.quality === 'balanced') {
      slowAccumRef.current = 0;
      return;
    }

    frameCountRef.current += 1;
    elapsedRef.current += delta;

    if (elapsedRef.current >= 0.65) {
      const fps = frameCountRef.current / elapsedRef.current;
      frameCountRef.current = 0;
      elapsedRef.current = 0;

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
