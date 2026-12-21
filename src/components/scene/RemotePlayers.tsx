'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { WARDROBE_PALETTES } from '@/lib/character/rangerExpressions';
import { expDampFactor } from '@/lib/gis/splineMath';
import { createPlayerBubbleTexture } from '@/lib/textures/spriteLabels';
import type { RemotePlayerState } from '@/lib/multiplayer/types';
import { useGardenStore } from '@/lib/store/useGardenStore';
import {
  BUNDLED_RANGER_GLB_PATH,
  checkBundledRangerGLB,
  GLBRangerModel,
} from './GLBRangerModel';

function RemoteRangerAvatar({
  player,
  activeGlbUrl,
  onGlbError,
}: {
  player: RemotePlayerState;
  activeGlbUrl: string | null;
  onGlbError?: () => void;
}) {
  const palette = WARDROBE_PALETTES[player.wardrobe] ?? WARDROBE_PALETTES.park_ranger;
  const setSocialOpen = useGardenStore((s) => s.setSocialOpen);
  const navigateToWorldPoint = useGardenStore((s) => s.navigateToWorldPoint);

  const rootRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
  const strideRef = useRef(0);
  const posRef = useRef(new THREE.Vector3(player.x, player.y, player.z));
  const headingRef = useRef(player.heading);

  const activeChat =
    player.chatText && (!player.chatExpiresAt || player.chatExpiresAt > Date.now())
      ? player.chatText
      : undefined;

  const bubbleTex = useMemo(
    () =>
      createPlayerBubbleTexture(
        player.name,
        player.mode === 'runner' ? 'Running' : 'Tour',
        activeChat
      ),
    [player.name, player.mode, activeChat]
  );

  useEffect(() => {
    return () => {
      bubbleTex.dispose();
    };
  }, [bubbleTex]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    const alpha = expDampFactor(10, dt);

    // Smoothly interpolate toward latest broadcast position
    posRef.current.x += (player.x - posRef.current.x) * alpha;
    posRef.current.y += (player.y - posRef.current.y) * alpha;
    posRef.current.z += (player.z - posRef.current.z) * alpha;

    let dh = player.heading - headingRef.current;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    headingRef.current += dh * alpha;

    if (rootRef.current) {
      rootRef.current.position.copy(posRef.current);
      rootRef.current.rotation.set(0, headingRef.current, 0);
    }

    if (player.speed > 0.3 && !player.isJumping) {
      strideRef.current += dt * Math.min(18, player.speed) * 1.4;
    }
    const swing = player.speed > 0.3 ? Math.sin(strideRef.current) * 0.7 : 0;
    if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.rotation.x = player.isSliding ? 0.85 : swing;
      rightLegRef.current.rotation.x = player.isSliding ? 0.45 : -swing;
    }
    if (leftArmRef.current && rightArmRef.current) {
      leftArmRef.current.rotation.x = -swing * 0.8;
      rightArmRef.current.rotation.x = swing * 0.8;
    }
  });

  return (
    <group
      ref={rootRef}
      position={[player.x, player.y, player.z]}
      onClick={(e) => {
        e.stopPropagation();
        navigateToWorldPoint(player.x, player.z, player.name);
        setSocialOpen(true);
      }}
    >
      {/* Grounded Shadow Disc */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.5, 12]} />
        <meshBasicMaterial color="#05160c" transparent opacity={0.35} depthWrite={false} />
      </mesh>

      {activeGlbUrl ? (
        <GLBRangerModel
          modelUrl={activeGlbUrl}
          visible
          speed={player.speed}
          isJumping={player.isJumping}
          isSliding={player.isSliding}
          showFieldPack={activeGlbUrl === BUNDLED_RANGER_GLB_PATH}
          onError={onGlbError}
        />
      ) : (
        <>
          {/* Lightweight Sculpted Remote Ranger Body */}
          <group position={[0, player.isSliding ? 0.65 : 1.05, 0]}>
            <mesh position={[0, 0.24, 0]}>
              <capsuleGeometry args={[0.2, 0.34, 6, 10]} />
              <meshStandardMaterial color={palette.vest} roughness={0.84} />
            </mesh>
            <mesh position={[0, 0.24, -0.22]}>
              <boxGeometry args={[0.3, 0.36, 0.16]} />
              <meshStandardMaterial color={palette.pack} roughness={0.88} />
            </mesh>
            <mesh position={[0, 0.7, 0]}>
              <sphereGeometry args={[0.175, 12, 12]} />
              <meshStandardMaterial color="#7c4c2f" roughness={0.65} />
            </mesh>
            {/* Woven Hat */}
            <mesh position={[0, 0.84, 0]}>
              <cylinderGeometry args={[0.34, 0.38, 0.035, 14]} />
              <meshStandardMaterial color={palette.hat} roughness={0.86} />
            </mesh>
            <mesh position={[0, 0.91, 0]}>
              <cylinderGeometry args={[0.16, 0.19, 0.12, 12]} />
              <meshStandardMaterial color={palette.hat} roughness={0.86} />
            </mesh>
            <mesh ref={leftArmRef} position={[-0.27, 0.24, 0]}>
              <capsuleGeometry args={[0.06, 0.36, 5, 8]} />
              <meshStandardMaterial color={palette.shirt} roughness={0.82} />
            </mesh>
            <mesh ref={rightArmRef} position={[0.27, 0.24, 0]}>
              <capsuleGeometry args={[0.06, 0.36, 5, 8]} />
              <meshStandardMaterial color={palette.shirt} roughness={0.82} />
            </mesh>
          </group>

          <mesh ref={leftLegRef} position={[-0.12, 0.46, 0]}>
            <capsuleGeometry args={[0.08, 0.56, 5, 8]} />
            <meshStandardMaterial color={palette.trousers} roughness={0.88} />
          </mesh>
          <mesh ref={rightLegRef} position={[0.12, 0.46, 0]}>
            <capsuleGeometry args={[0.08, 0.56, 5, 8]} />
            <meshStandardMaterial color={palette.trousers} roughness={0.88} />
          </mesh>
        </>
      )}

      {/* GPU Sprite Nametag + Floating Chat/Emote Speech Bubble */}
      <sprite
        position={[0, activeChat ? 2.85 : 2.55, 0]}
        scale={activeChat ? [3.6, 1.24, 1] : [3.2, 0.62, 1]}
      >
        <spriteMaterial map={bubbleTex} transparent depthWrite={false} />
      </sprite>
    </group>
  );
}

export function RemotePlayers() {
  const remotePlayers = useGardenStore((s) => s.remotePlayers);
  const customGlbUrl = useGardenStore((s) => s.customGlbUrl);
  const [hasBundledGlb, setHasBundledGlb] = useState(false);
  const [glbFailed, setGlbFailed] = useState(false);
  const handleGlbError = useCallback(() => setGlbFailed(true), []);

  useEffect(() => {
    void checkBundledRangerGLB().then(setHasBundledGlb);
  }, []);

  useEffect(() => {
    setGlbFailed(false);
  }, [customGlbUrl]);

  const activeGlbUrl = !glbFailed
    ? (customGlbUrl ?? (hasBundledGlb ? BUNDLED_RANGER_GLB_PATH : null))
    : null;
  const list = Object.values(remotePlayers);
  if (list.length === 0) return null;

  return (
    <group>
      {list.map((player) => (
        <RemoteRangerAvatar
          key={player.id}
          player={player}
          activeGlbUrl={activeGlbUrl}
          onGlbError={handleGlbError}
        />
      ))}
    </group>
  );
}
