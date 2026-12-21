'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  matchAnimationClips,
  selectLocomotionState,
  type CharacterLocomotionState,
} from '@/lib/character/glbAnimationMatcher';

// Shared in-memory GLTF cache so both local player and multiplayer remote avatars reuse one download
const gltfCache = new Map<string, Promise<GLTF>>();
let bundledModelCheckPromise: Promise<boolean> | null = null;

export const BUNDLED_RANGER_GLB_PATH = '/models/ranger.glb';

export interface LiveLocomotionSample {
  speed: number;
  isJumping: boolean;
  isSliding: boolean;
}

/**
 * Checks once via our 200-OK API route whether public/models/ranger.glb has been dropped
 * into the project — preventing any browser 404 console noise when using the built-in avatar.
 */
export function checkBundledRangerGLB(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (!bundledModelCheckPromise) {
    bundledModelCheckPromise = fetch('/api/models/ranger')
      .then((res) => (res.ok ? res.json() : { exists: false }))
      .then((data: { exists?: boolean }) => Boolean(data?.exists))
      .catch(() => false);
  }
  return bundledModelCheckPromise;
}

function loadGLTFOnce(url: string): Promise<GLTF> {
  // Evict stale blob URLs when a new local preview file is uploaded
  if (url.startsWith('blob:')) {
    for (const key of gltfCache.keys()) {
      if (key.startsWith('blob:') && key !== url) {
        gltfCache.delete(key);
      }
    }
  }

  let cached = gltfCache.get(url);
  if (!cached) {
    cached = new Promise<GLTF>((resolve, reject) => {
      const loader = new GLTFLoader();
      const draco = new DRACOLoader();
      draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
      loader.setDRACOLoader(draco);
      loader.load(
        url,
        (gltf) => {
          draco.dispose();
          resolve(gltf);
        },
        undefined,
        (err) => {
          draco.dispose();
          gltfCache.delete(url);
          reject(err);
        }
      );
    });
    gltfCache.set(url, cached);
  }
  return cached;
}

export interface GLBRangerModelProps {
  modelUrl: string;
  visible: boolean;
  speed?: number;
  isJumping?: boolean;
  isSliding?: boolean;
  locomotionRef?: React.MutableRefObject<LiveLocomotionSample>;
  targetHeightMeters?: number;
  onError?: () => void;
}

/**
 * Production skeletal .glb ranger renderer with Draco support, auto-height normalization (1.78m),
 * SkeletonUtils cloning for multiplayer instancing, and smooth Idle/Walk/Run/Jump/Slide crossfades.
 */
export function GLBRangerModel({
  modelUrl,
  visible,
  speed = 0,
  isJumping = false,
  isSliding = false,
  locomotionRef,
  targetHeightMeters = 1.78,
  onError,
}: GLBRangerModelProps) {
  const [loadedGltf, setLoadedGltf] = useState<GLTF | null>(null);
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map());
  const activeClipRef = useRef<string | null>(null);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    let cancelled = false;
    setLoadedGltf(null);
    loadGLTFOnce(modelUrl)
      .then((gltf) => {
        if (!cancelled) setLoadedGltf(gltf);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedGltf(null);
          onErrorRef.current?.();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [modelUrl]);

  const prepared = useMemo(() => {
    if (!loadedGltf) return null;
    const cloned = cloneSkinnedScene(loadedGltf.scene);

    // Measure bounding box and auto-scale cleanly to targetHeightMeters with feet at y = 0
    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const scale = size.y > 0.001 ? targetHeightMeters / size.y : 1;
    cloned.scale.setScalar(scale);
    cloned.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
      }
    });

    const clipNames = loadedGltf.animations.map((c) => c.name);
    const matched = matchAnimationClips(clipNames);
    return { scene: cloned, animations: loadedGltf.animations, matched };
  }, [loadedGltf, targetHeightMeters]);

  useEffect(() => {
    if (!prepared) return;
    const mixer = new THREE.AnimationMixer(prepared.scene);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of prepared.animations) {
      actions.set(clip.name, mixer.clipAction(clip));
    }
    mixerRef.current = mixer;
    actionsRef.current = actions;
    activeClipRef.current = null;

    const firstClip = prepared.matched.idle;
    if (firstClip && actions.has(firstClip)) {
      const act = actions.get(firstClip)!;
      act.reset().play();
      activeClipRef.current = firstClip;
    }

    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(prepared.scene);
      mixerRef.current = null;
      actionsRef.current.clear();
    };
  }, [prepared]);

  useFrame(({ clock }, rawDelta) => {
    if (!visible || !prepared) return;
    const dt = Math.min(0.05, rawDelta);

    const live = locomotionRef?.current;
    const curSpeed = live ? live.speed : speed;
    const curJump = live ? live.isJumping : isJumping;
    const curSlide = live ? live.isSliding : isSliding;

    const locState: CharacterLocomotionState = selectLocomotionState({
      speed: curSpeed,
      isJumping: curJump,
      isSliding: curSlide,
    });

    const targetClip = prepared.matched[locState];
    const actions = actionsRef.current;

    if (mixerRef.current && targetClip && actions.has(targetClip)) {
      if (activeClipRef.current !== targetClip) {
        const nextAction = actions.get(targetClip)!;
        const prevAction = activeClipRef.current ? actions.get(activeClipRef.current) : null;
        nextAction.reset();
        nextAction.setEffectiveWeight(1);
        nextAction.play();
        if (prevAction && prevAction !== nextAction) {
          prevAction.crossFadeTo(nextAction, 0.18, true);
        }
        activeClipRef.current = targetClip;
      }
      // Match stride tempo smoothly to actual movement speed
      const act = actions.get(targetClip)!;
      act.timeScale =
        locState === 'run'
          ? Math.max(0.95, Math.min(1.65, curSpeed / 11.5))
          : locState === 'walk'
            ? Math.max(0.75, Math.min(1.4, curSpeed / 4.5))
            : 1.0;
      mixerRef.current.update(dt);
    } else if (groupRef.current) {
      // Graceful procedural bounce & slide tilt if a static unrigged .glb mesh is previewed
      const bob =
        curSpeed > 0.3 && !curJump
          ? Math.abs(Math.sin(clock.elapsedTime * curSpeed * 1.3)) * 0.08
          : 0;
      groupRef.current.position.y = curSlide ? -0.35 : bob;
      groupRef.current.rotation.x = curSlide ? -0.65 : curSpeed > 7 ? 0.14 : 0;
    }
  });

  if (!prepared) return null;

  return (
    <group ref={groupRef} visible={visible}>
      <primitive object={prepared.scene} />
    </group>
  );
}
