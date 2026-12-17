'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  WARDROBE_PALETTES,
  type RangerExpression,
  type WardrobePreset,
} from '@/lib/character/rangerExpressions';
import { getRangerTextures } from '@/lib/textures/rangerTextures';

export interface RangerAvatarMeshProps {
  visible: boolean;
  wardrobe: WardrobePreset;
  expression: RangerExpression;
  shieldActive: boolean;
  torsoRef: React.RefObject<THREE.Group | null>;
  leftLegRef: React.RefObject<THREE.Group | null>;
  rightLegRef: React.RefObject<THREE.Group | null>;
  leftKneeRef: React.RefObject<THREE.Group | null>;
  rightKneeRef: React.RefObject<THREE.Group | null>;
  leftArmRef: React.RefObject<THREE.Group | null>;
  rightArmRef: React.RefObject<THREE.Group | null>;
  shieldAuraRef: React.RefObject<THREE.Mesh | null>;
}

const SKIN_TONE = '#7c4c2f';
const SKIN_SHADE = '#633a22';
const HAIR_DARK = '#1c1410';

export function RangerAvatarMesh({
  visible,
  wardrobe,
  expression,
  shieldActive,
  torsoRef,
  leftLegRef,
  rightLegRef,
  leftKneeRef,
  rightKneeRef,
  leftArmRef,
  rightArmRef,
  shieldAuraRef,
}: RangerAvatarMeshProps) {
  const palette = WARDROBE_PALETTES[wardrobe];
  const textures = useMemo(() => getRangerTextures(), []);

  const leftEyelidRef = useRef<THREE.Mesh>(null);
  const rightEyelidRef = useRef<THREE.Mesh>(null);
  const leftBrowRef = useRef<THREE.Mesh>(null);
  const rightBrowRef = useRef<THREE.Mesh>(null);
  const smileClosedRef = useRef<THREE.Mesh>(null);
  const smileOpenRef = useRef<THREE.Group>(null);
  const headGroupRef = useRef<THREE.Group>(null);

  // Precomputed 3D short locs peeking around back & sides beneath the safari hat
  const hairLocs = useMemo(() => {
    const locs: { x: number; y: number; z: number; rx: number; rz: number; len: number }[] = [];
    for (let i = 0; i < 15; i++) {
      // Distribute from left temple (-115 deg) around back (180 deg) to right temple (+115 deg)
      const t = i / 14;
      const angle = Math.PI * 0.55 + t * Math.PI * 1.9;
      // Keep front forehead clear so face & eyebrows shine
      const x = Math.sin(angle) * 0.165;
      const z = Math.cos(angle) * 0.165;
      if (z > 0.06) continue;
      locs.push({
        x,
        y: -0.02 - (i % 3) * 0.015,
        z,
        rx: -z * 1.35,
        rz: x * 1.25,
        len: 0.12 + (i % 3) * 0.025,
      });
    }
    return locs;
  }, []);

  // Natural eye-blinking cycle + subtle live expression animation
  useFrame(({ clock }) => {
    if (!visible) return;
    const t = clock.elapsedTime;

    // Blink smoothly every ~3.6 seconds (quick 0.14s blink pulse)
    const cycle = t % 3.6;
    const isBlinking = cycle > 3.44;
    const blinkScaleY = isBlinking ? 1.0 : 0.14;
    if (leftEyelidRef.current && rightEyelidRef.current) {
      leftEyelidRef.current.scale.y = blinkScaleY;
      rightEyelidRef.current.scale.y = blinkScaleY;
    }

    // Dynamic eyebrow posture per expression
    if (leftBrowRef.current && rightBrowRef.current) {
      const browY =
        expression === 'jump_thrill' || expression === 'wildlife_awe'
          ? 0.088
          : expression === 'sprint_focus'
            ? 0.064
            : 0.075;
      const browTilt =
        expression === 'sprint_focus'
          ? 0.24
          : expression === 'wildlife_awe'
            ? -0.14
            : -0.06;
      leftBrowRef.current.position.y = browY;
      rightBrowRef.current.position.y = browY;
      leftBrowRef.current.rotation.z = -browTilt;
      rightBrowRef.current.rotation.z = browTilt;
    }

    // Switch closed friendly smile vs thrilled/awe open smile
    const isOpenMouth = expression === 'jump_thrill' || expression === 'wildlife_awe';
    if (smileClosedRef.current) smileClosedRef.current.visible = !isOpenMouth;
    if (smileOpenRef.current) smileOpenRef.current.visible = isOpenMouth;

    // Subtle curious head look when admiring wildlife or sightseeing
    if (headGroupRef.current) {
      const targetHeadPitch = expression === 'wildlife_awe' ? -0.16 : 0;
      const targetHeadYaw = expression === 'wildlife_awe' ? Math.sin(t * 1.4) * 0.18 : 0;
      headGroupRef.current.rotation.x += (targetHeadPitch - headGroupRef.current.rotation.x) * 0.12;
      headGroupRef.current.rotation.y += (targetHeadYaw - headGroupRef.current.rotation.y) * 0.12;
    }
  });

  return (
    <group visible={visible}>
      {/* Canopy Shield Translucent Aura */}
      <mesh ref={shieldAuraRef} position={[0, 1.05, 0]} visible={shieldActive}>
        <icosahedronGeometry args={[1.05, 2]} />
        <meshStandardMaterial
          color="#34d399"
          emissive="#10b981"
          emissiveIntensity={0.6}
          transparent
          opacity={0.28}
          wireframe
        />
      </mesh>

      <group ref={torsoRef} position={[0, 1.05, 0]}>
        {/* Breathable Inner Shirt Collar & Torso Base */}
        <mesh position={[0, 0.24, 0]} castShadow>
          <capsuleGeometry args={[0.195, 0.34, 8, 16]} />
          <meshStandardMaterial color={palette.shirt} roughness={0.82} />
        </mesh>

        {/* Tailored Pocketed Field Vest with EBG 1898 Chest Badge */}
        <mesh position={[0, 0.23, 0.01]} castShadow>
          <cylinderGeometry args={[0.205, 0.215, 0.44, 16]} />
          <meshStandardMaterial
            map={textures.vestMap}
            color={palette.vest}
            roughness={0.85}
          />
        </mesh>

        {/* Leather Belt & Brass Buckle */}
        <mesh position={[0, 0.01, 0]} castShadow>
          <cylinderGeometry args={[0.215, 0.215, 0.075, 14]} />
          <meshStandardMaterial color="#4a2e19" roughness={0.82} />
        </mesh>
        <mesh position={[0, 0.01, 0.215]}>
          <boxGeometry args={[0.075, 0.055, 0.02]} />
          <meshStandardMaterial color="#eab308" metalness={0.7} roughness={0.3} />
        </mesh>

        {/* Detailed Moss-Green Canvas Backpack + Side Pockets + Rolled Green Rain Poncho */}
        <group position={[0, 0.25, -0.23]}>
          <mesh castShadow>
            <boxGeometry args={[0.31, 0.38, 0.17]} />
            <meshStandardMaterial color={palette.pack} roughness={0.88} />
          </mesh>
          {/* Top flap */}
          <mesh position={[0, 0.14, -0.02]} castShadow>
            <boxGeometry args={[0.32, 0.12, 0.19]} />
            <meshStandardMaterial color={palette.pack} roughness={0.9} />
          </mesh>
          {/* Rear utility pouch */}
          <mesh position={[0, -0.04, -0.095]} castShadow>
            <boxGeometry args={[0.21, 0.16, 0.06]} />
            <meshStandardMaterial color={palette.pack} roughness={0.92} />
          </mesh>
          {/* Rolled rain poncho strapped under backpack (matches Nano Banana turnaround!) */}
          <mesh position={[0, -0.23, -0.02]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.068, 0.068, 0.39, 12]} />
            <meshStandardMaterial color={palette.poncho} roughness={0.82} />
          </mesh>
        </group>

        {/* Field Binoculars with Glass Lens Glints Resting on Chest */}
        <group position={[0, 0.29, 0.225]}>
          <mesh position={[-0.052, 0, 0]} rotation={[0.15, 0, 0]} castShadow>
            <cylinderGeometry args={[0.036, 0.042, 0.13, 10]} />
            <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.45} />
          </mesh>
          <mesh position={[0.052, 0, 0]} rotation={[0.15, 0, 0]} castShadow>
            <cylinderGeometry args={[0.036, 0.042, 0.13, 10]} />
            <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.45} />
          </mesh>
          <mesh position={[0, 0.01, 0]}>
            <boxGeometry args={[0.08, 0.03, 0.04]} />
            <meshStandardMaterial color="#374151" metalness={0.5} roughness={0.4} />
          </mesh>
          {/* Glass lenses */}
          <mesh position={[-0.052, -0.066, 0.01]}>
            <sphereGeometry args={[0.032, 8, 8]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.85} roughness={0.12} />
          </mesh>
          <mesh position={[0.052, -0.066, 0.01]}>
            <sphereGeometry args={[0.032, 8, 8]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.85} roughness={0.12} />
          </mesh>
        </group>

        {/* Neck */}
        <mesh position={[0, 0.53, 0]} castShadow>
          <cylinderGeometry args={[0.072, 0.085, 0.12, 12]} />
          <meshStandardMaterial color={SKIN_TONE} roughness={0.66} />
        </mesh>

        {/* Sculpted Head, Expressive Facial Features, Short Locs & Woven Safari Hat */}
        <group ref={headGroupRef} position={[0, 0.72, 0]}>
          {/* Oval Cranium */}
          <mesh scale={[0.93, 1.07, 0.96]} castShadow>
            <sphereGeometry args={[0.178, 18, 18]} />
            <meshStandardMaterial color={SKIN_TONE} roughness={0.62} />
          </mesh>

          {/* Sculpted Ears */}
          <mesh position={[-0.168, -0.005, -0.01]} scale={[0.45, 0.95, 0.75]}>
            <sphereGeometry args={[0.045, 10, 10]} />
            <meshStandardMaterial color={SKIN_SHADE} roughness={0.68} />
          </mesh>
          <mesh position={[0.168, -0.005, -0.01]} scale={[0.45, 0.95, 0.75]}>
            <sphereGeometry args={[0.045, 10, 10]} />
            <meshStandardMaterial color={SKIN_SHADE} roughness={0.68} />
          </mesh>

          {/* Sculpted Nose Bridge & Warm Nose Tip */}
          <mesh position={[0, -0.005, 0.168]} rotation={[-0.22, 0, 0]}>
            <capsuleGeometry args={[0.018, 0.034, 6, 8]} />
            <meshStandardMaterial color={SKIN_TONE} roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.025, 0.178]}>
            <sphereGeometry args={[0.023, 10, 10]} />
            <meshStandardMaterial color={SKIN_TONE} roughness={0.6} />
          </mesh>

          {/* Layered 3D Eyes with Irises, Pupils, Bright Catchlights & Blinking Eyelids */}
          {([-0.062, 0.062] as const).map((ex, idx) => (
            <group key={idx} position={[ex, 0.032, 0.145]}>
              {/* Sclera */}
              <mesh scale={[1.05, 1.0, 0.72]}>
                <sphereGeometry args={[0.031, 12, 12]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.22} />
              </mesh>
              {/* Warm Dark-Brown Iris */}
              <mesh position={[0, 0, 0.019]}>
                <sphereGeometry args={[0.018, 10, 10]} />
                <meshStandardMaterial color="#3b2112" roughness={0.18} />
              </mesh>
              {/* Pupil */}
              <mesh position={[0, 0, 0.029]}>
                <sphereGeometry args={[0.0095, 8, 8]} />
                <meshStandardMaterial color="#09090b" roughness={0.1} />
              </mesh>
              {/* Bright Specular Catchlight */}
              <mesh position={[0.007, 0.008, 0.034]}>
                <sphereGeometry args={[0.0045, 6, 6]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
              {/* Blinking Upper Eyelid */}
              <mesh
                ref={idx === 0 ? leftEyelidRef : rightEyelidRef}
                position={[0, 0.015, 0.006]}
                scale={[1.12, 0.14, 0.82]}
              >
                <sphereGeometry args={[0.032, 10, 8]} />
                <meshStandardMaterial color={SKIN_SHADE} roughness={0.65} />
              </mesh>
            </group>
          ))}

          {/* Articulated Eyebrows */}
          <mesh ref={leftBrowRef} position={[-0.064, 0.075, 0.158]}>
            <boxGeometry args={[0.056, 0.014, 0.018]} />
            <meshStandardMaterial color={HAIR_DARK} roughness={0.85} />
          </mesh>
          <mesh ref={rightBrowRef} position={[0.064, 0.075, 0.158]}>
            <boxGeometry args={[0.056, 0.014, 0.018]} />
            <meshStandardMaterial color={HAIR_DARK} roughness={0.85} />
          </mesh>

          {/* Expressive Mouth: Warm Curved Smile (Tour/Sprint) vs Thrilled Open Grin (Jump/Discovery) */}
          <mesh
            ref={smileClosedRef}
            position={[0, -0.072, 0.154]}
            rotation={[0.1, 0, Math.PI]}
          >
            <torusGeometry args={[0.038, 0.0075, 6, 12, Math.PI * 0.85]} />
            <meshStandardMaterial color="#4a2417" roughness={0.65} />
          </mesh>
          <group ref={smileOpenRef} position={[0, -0.078, 0.153]} visible={false}>
            <mesh scale={[1.25, 0.9, 0.6]}>
              <sphereGeometry args={[0.032, 10, 10]} />
              <meshStandardMaterial color="#4a1717" roughness={0.65} />
            </mesh>
            <mesh position={[0, 0.009, 0.012]}>
              <boxGeometry args={[0.048, 0.013, 0.01]} />
              <meshStandardMaterial color="#ffffff" roughness={0.2} />
            </mesh>
          </group>

          {/* Short Natural Hair Crown + 3D Clustered Locs under Hat Brim */}
          <mesh position={[0, 0.055, -0.025]}>
            <sphereGeometry args={[0.172, 14, 12]} />
            <meshStandardMaterial color={HAIR_DARK} roughness={0.92} />
          </mesh>
          {hairLocs.map((loc, idx) => (
            <mesh
              key={idx}
              position={[loc.x, loc.y, loc.z]}
              rotation={[loc.rx, 0, loc.rz]}
              castShadow
            >
              <capsuleGeometry args={[0.019, loc.len, 5, 7]} />
              <meshStandardMaterial color={HAIR_DARK} roughness={0.9} />
            </mesh>
          ))}

          {/* Woven Straw Safari Hat with Forest-Green Cloth Band */}
          <group position={[0, 0.135, 0]} rotation={[-0.06, 0, 0]}>
            {/* Contoured Brim */}
            <mesh castShadow>
              <cylinderGeometry args={[0.35, 0.39, 0.032, 20]} />
              <meshStandardMaterial
                map={textures.strawMap}
                bumpMap={textures.strawBump}
                bumpScale={0.04}
                color={palette.hat}
                roughness={0.86}
              />
            </mesh>
            {/* Hatband */}
            <mesh position={[0, 0.032, 0]} castShadow>
              <cylinderGeometry args={[0.192, 0.2, 0.048, 18]} />
              <meshStandardMaterial color={palette.hatBand} roughness={0.88} />
            </mesh>
            {/* Pinched Crown */}
            <mesh position={[0, 0.105, 0]} castShadow>
              <cylinderGeometry args={[0.155, 0.19, 0.11, 18]} />
              <meshStandardMaterial
                map={textures.strawMap}
                bumpMap={textures.strawBump}
                bumpScale={0.04}
                color={palette.hat}
                roughness={0.86}
              />
            </mesh>
          </group>
        </group>

        {/* Articulated Left Arm (Rolled Cream Sleeve + Forearm + Hand) */}
        <group ref={leftArmRef} position={[-0.265, 0.43, 0]}>
          <mesh position={[0, -0.12, 0]} castShadow>
            <capsuleGeometry args={[0.068, 0.16, 6, 10]} />
            <meshStandardMaterial color={palette.shirt} roughness={0.84} />
          </mesh>
          <mesh position={[0, -0.35, 0.04]} rotation={[0.28, 0, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.2, 6, 10]} />
            <meshStandardMaterial color={SKIN_TONE} roughness={0.68} />
          </mesh>
          <mesh position={[0, -0.49, 0.08]}>
            <sphereGeometry args={[0.054, 8, 8]} />
            <meshStandardMaterial color={SKIN_TONE} roughness={0.68} />
          </mesh>
        </group>

        {/* Articulated Right Arm (Rolled Cream Sleeve + Forearm + Hand) */}
        <group ref={rightArmRef} position={[0.265, 0.43, 0]}>
          <mesh position={[0, -0.12, 0]} castShadow>
            <capsuleGeometry args={[0.068, 0.16, 6, 10]} />
            <meshStandardMaterial color={palette.shirt} roughness={0.84} />
          </mesh>
          <mesh position={[0, -0.35, 0.04]} rotation={[0.28, 0, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.2, 6, 10]} />
            <meshStandardMaterial color={SKIN_TONE} roughness={0.68} />
          </mesh>
          <mesh position={[0, -0.49, 0.08]}>
            <sphereGeometry args={[0.054, 8, 8]} />
            <meshStandardMaterial color={SKIN_TONE} roughness={0.68} />
          </mesh>
        </group>
      </group>

      {/* Articulated Left Leg (Cargo Trousers + Knee + Calf + Laced Leather Trail Boot) */}
      <group ref={leftLegRef} position={[-0.12, 0.88, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.086, 0.26, 6, 12]} />
          <meshStandardMaterial color={palette.trousers} roughness={0.88} />
        </mesh>
        <group ref={leftKneeRef} position={[0, -0.4, 0]}>
          <mesh position={[0, -0.17, 0]} castShadow>
            <capsuleGeometry args={[0.072, 0.23, 6, 10]} />
            <meshStandardMaterial color={palette.trousers} roughness={0.88} />
          </mesh>
          {/* Leather Trail Boot + Lug Sole */}
          <mesh position={[0, -0.35, 0.035]} castShadow>
            <boxGeometry args={[0.135, 0.13, 0.24]} />
            <meshStandardMaterial color={palette.boots} roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.42, 0.04]}>
            <boxGeometry args={[0.145, 0.03, 0.26]} />
            <meshStandardMaterial color="#1f1a17" roughness={0.95} />
          </mesh>
        </group>
      </group>

      {/* Articulated Right Leg */}
      <group ref={rightLegRef} position={[0.12, 0.88, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.086, 0.26, 6, 12]} />
          <meshStandardMaterial color={palette.trousers} roughness={0.88} />
        </mesh>
        <group ref={rightKneeRef} position={[0, -0.4, 0]}>
          <mesh position={[0, -0.17, 0]} castShadow>
            <capsuleGeometry args={[0.072, 0.23, 6, 10]} />
            <meshStandardMaterial color={palette.trousers} roughness={0.88} />
          </mesh>
          <mesh position={[0, -0.35, 0.035]} castShadow>
            <boxGeometry args={[0.135, 0.13, 0.24]} />
            <meshStandardMaterial color={palette.boots} roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.42, 0.04]}>
            <boxGeometry args={[0.145, 0.03, 0.26]} />
            <meshStandardMaterial color="#1f1a17" roughness={0.95} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
