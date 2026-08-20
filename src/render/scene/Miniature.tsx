/**
 * Le miniature (§11): low-poly monocromatiche, grigio primer o plastica stile
 * HeroQuest. Non è un compromesso, è accurato — sono pupazzetti di plastica su
 * un tavolo.
 */
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { PALETTE } from '../palette';

export interface MiniatureProps {
  position: [number, number, number];
  color?: string;
  scale?: number;
  dead?: boolean;
  /** piccola animazione di "colpo ricevuto". */
  hurtKey?: number;
  facing?: number;
}

export default function Miniature({
  position, color = PALETTE.pewter, scale = 1, dead = false, hurtKey = 0, facing = 0,
}: MiniatureProps) {
  const group = useRef<Group>(null);
  const shake = useRef({ key: hurtKey, t: 0 });

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (shake.current.key !== hurtKey) {
      shake.current.key = hurtKey;
      shake.current.t = 0.32;
    }
    if (shake.current.t > 0) {
      shake.current.t = Math.max(0, shake.current.t - dt);
      const k = shake.current.t;
      g.position.x = position[0] + Math.sin(k * 90) * k * 0.35;
      g.position.y = position[1] + Math.abs(Math.sin(k * 40)) * k * 0.25;
    } else {
      g.position.x = position[0];
      g.position.y = position[1];
    }
    g.rotation.z = dead ? Math.PI / 2.2 : 0;
  });

  return (
    <group ref={group} position={position} rotation={[0, facing, 0]} scale={scale}>
      {/* base tonda */}
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.46, 0.5, 0.12, 20]} />
        <meshStandardMaterial color={PALETTE.pewterDark} roughness={0.9} />
      </mesh>
      {/* corpo */}
      <mesh position={[0, 0.58, 0]} castShadow>
        <capsuleGeometry args={[0.22, 0.5, 4, 12]} />
        <meshStandardMaterial color={color} roughness={0.75} metalness={0.08} />
      </mesh>
      {/* testa */}
      <mesh position={[0, 1.12, 0]} castShadow>
        <sphereGeometry args={[0.21, 16, 12]} />
        <meshStandardMaterial color={color} roughness={0.75} metalness={0.08} />
      </mesh>
      {/* spallacci: due blocchetti, bastano a leggere la silhouette */}
      <mesh position={[0.26, 0.86, 0]} rotation={[0, 0, -0.4]} castShadow>
        <boxGeometry args={[0.14, 0.3, 0.2]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
      <mesh position={[-0.26, 0.86, 0]} rotation={[0, 0, 0.4]} castShadow>
        <boxGeometry args={[0.14, 0.3, 0.2]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
    </group>
  );
}
