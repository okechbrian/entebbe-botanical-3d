'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { expDampFactor } from '@/lib/gis/splineMath';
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
  facingYawOffset?: number;
  showFieldPack?: boolean;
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
  facingYawOffset = 0,
  showFieldPack = false,
  onError,
}: GLBRangerModelProps) {
  const [loadedGltf, setLoadedGltf] = useState<GLTF | null>(null);
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map());
  const activeClipRef = useRef<string | null>(null);
  const stridePhaseRef = useRef(0);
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
    if (facingYawOffset !== 0) {
      cloned.rotation.y += facingYawOffset;
    }

    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
        // Recompute smooth vertex normals when trimesh/TRELLIS exports omit NORMAL attributes
        if (obj.geometry && !obj.geometry.attributes.normal) {
          obj.geometry.computeVertexNormals();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat instanceof THREE.MeshStandardMaterial) {
            // Fix trimesh/TRELLIS glTF exports that omit metallicFactor (glTF spec defaults to 1.0)
            if (!mat.metalnessMap && mat.metalness > 0.45) {
              mat.metalness = 0.04;
            }
            mat.roughness = Math.min(mat.roughness, 0.78);
            mat.flatShading = false;
            // Gentle albedo fill keeps facial features, hat, and vest vibrant in rainforest shade
            if (mat.map && !mat.emissiveMap) {
              mat.emissiveMap = mat.map;
              mat.emissive = new THREE.Color('#ffffff');
              mat.emissiveIntensity = 0.34;
            }
            mat.needsUpdate = true;
          }
        }
      }
    });

    const clipNames = loadedGltf.animations.map((c) => c.name);
    const matched = matchAnimationClips(clipNames);
    return { scene: cloned, animations: loadedGltf.animations, matched };
  }, [loadedGltf, targetHeightMeters, facingYawOffset]);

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
      // Lively procedural gait, idle breathing, jump tuck, and slide lean for unrigged static .glb meshes
      const damp = expDampFactor(11, dt);
      if (curSpeed > 0.3 && !curJump && !curSlide) {
        stridePhaseRef.current += dt * Math.min(18, curSpeed) * 1.45;
      }
      const phase = stridePhaseRef.current;
      const isMoving = curSpeed > 0.3 && !curJump && !curSlide;
      const targetY = curSlide
        ? -0.4
        : isMoving
          ? Math.abs(Math.sin(phase)) * (curSpeed > 7 ? 0.11 : 0.065)
          : 0;
      const targetRotX = curSlide
        ? -0.78
        : curJump
          ? -0.18
          : curSpeed > 7
            ? 0.16
            : isMoving
              ? 0.07
              : 0;
      const targetRotZ = isMoving ? Math.sin(phase) * (curSpeed > 7 ? 0.075 : 0.045) : 0;
      const targetRotY = isMoving ? Math.sin(phase) * (curSpeed > 7 ? 0.1 : 0.055) : 0;
      const breathScale = !isMoving && !curJump && !curSlide ? 1 + Math.sin(clock.elapsedTime * 2.3) * 0.012 : 1;

      groupRef.current.position.y += (targetY - groupRef.current.position.y) * damp;
      groupRef.current.rotation.x += (targetRotX - groupRef.current.rotation.x) * damp;
      groupRef.current.rotation.z += (targetRotZ - groupRef.current.rotation.z) * damp;
      groupRef.current.rotation.y += (targetRotY - groupRef.current.rotation.y) * damp;
      groupRef.current.scale.set(1, breathScale, 1);
    }
  });

  if (!prepared) return null;

  return (
    <group ref={groupRef} visible={visible}>
      <primitive object={prepared.scene} />
      {showFieldPack && prepared.animations.length === 0 && (
        <group position={[0, 1.13, -0.185]}>
          {/* Canvas Botanical Field Backpack */}
          <mesh>
            <boxGeometry args={[0.29, 0.36, 0.13]} />
            <meshStandardMaterial color="#7e6a4a" roughness={0.84} />
          </mesh>
          {/* Forest-Green Top Flap */}
          <mesh position={[0, 0.13, -0.015]}>
            <boxGeometry args={[0.31, 0.12, 0.14]} />
            <meshStandardMaterial color="#3c5e38" roughness={0.82} />
          </mesh>
          {/* Brass Buckles */}
          <mesh position={[-0.08, 0.06, -0.075]}>
            <boxGeometry args={[0.032, 0.045, 0.02]} />
            <meshStandardMaterial color="#d8a63c" metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh position={[0.08, 0.06, -0.075]}>
            <boxGeometry args={[0.032, 0.045, 0.02]} />
            <meshStandardMaterial color="#d8a63c" metalness={0.5} roughness={0.35} />
          </mesh>
          {/* Rolled Olive Botanical Specimen Mat */}
          <mesh position={[0, 0.225, -0.01]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.048, 0.048, 0.32, 12]} />
            <meshStandardMaterial color="#5c7244" roughness={0.86} />
          </mesh>
        </group>
      )}
    </group>
  );
}
