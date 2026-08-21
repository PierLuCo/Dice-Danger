/**
 * Il singolo dado nel vassoio.
 *
 * Il 3D non sa nulla di gioco (regola 9): riceve un `faceIndex` già estratto
 * dal core e lo mostra. Qui la fisica non c'è ancora — il dado "cade" con una
 * molla, si posa, e il risultato era già scritto.
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Quaternion, type Group, type Mesh } from 'three';
import type { Face, FaceIndex } from '../../core/types';
import { MATERIAL_ORDER, quaternionForFaceUp } from '../dieGeometry';
import { faceTexture } from '../faceTexture';
import { DIE_SIZE, jitter } from './layout';

export interface DieMeshProps {
  uid: string;
  faces: readonly Face[];
  tint: string;
  selected?: boolean;
  dimmed?: boolean;
  locked?: boolean;
  onClick?: () => void;
  /** premere sul dado comincia il trascinamento. */
  onPointerDown?: () => void;
  /**
   * false = il dado non intercetta il puntatore. Serve al dado in mano e a
   * quello in volo: se raccogliessero i click coprirebbero il piano di
   * trascinamento e il trascinamento si interromperebbe da solo.
   */
  interactive?: boolean;
}

/**
 * Il cubo e basta: sei texture, l'anello di selezione, il lucchetto.
 * Lo condividono il dado animato e quello con fisica — la mesh non sa quale
 * dei due la sta muovendo.
 */
const NO_RAYCAST = () => null;

export function DieMesh({
  uid, faces, tint, selected, dimmed, locked, onClick, onPointerDown, interactive = true,
}: DieMeshProps) {
  const materials = useMemo(
    () =>
      MATERIAL_ORDER.map((i) => ({
        key: `${uid}-${i}-${faces[i]?.id}`,
        map: faces[i] ? faceTexture(faces[i], i) : null,
      })),
    [uid, faces],
  );

  return (
    <group>
      <mesh
        castShadow
        receiveShadow
        raycast={interactive ? undefined : NO_RAYCAST}
        onClick={(e) => { e.stopPropagation(); onClick?.(); }}
        onPointerDown={(e) => { e.stopPropagation(); onPointerDown?.(); }}
        onPointerOver={() => { document.body.style.cursor = onClick || onPointerDown ? 'grab' : 'default'; }}
        onPointerOut={() => { document.body.style.cursor = 'default'; }}
      >
        <boxGeometry args={[DIE_SIZE, DIE_SIZE, DIE_SIZE]} />
        {materials.map((m, i) => (
          <meshStandardMaterial
            key={m.key}
            attach={`material-${i}`}
            map={m.map ?? undefined}
            color={dimmed ? '#7a7a72' : '#ffffff'}
            roughness={0.55}
            metalness={0.05}
            emissive={selected ? tint : '#000000'}
            emissiveIntensity={selected ? 0.35 : 0}
            transparent={dimmed}
            opacity={dimmed ? 0.45 : 1}
          />
        ))}
      </mesh>
      {locked && (
        <mesh position={[0, DIE_SIZE * 0.85, 0]}>
          <torusGeometry args={[0.16, 0.05, 8, 16]} />
          <meshStandardMaterial color="#9aa3ad" roughness={0.4} metalness={0.6} />
        </mesh>
      )}
      {selected && (
        <mesh position={[0, -DIE_SIZE / 2 + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[DIE_SIZE * 0.62, DIE_SIZE * 0.78, 24]} />
          <meshBasicMaterial color="#d4a344" transparent opacity={0.85} />
        </mesh>
      )}
    </group>
  );
}

export interface DieProps extends DieMeshProps {
  faceIndex: FaceIndex;
  position: [number, number, number];
  /** cambia a ogni tiro: fa ripartire la caduta. */
  rollKey: number;
  /**
   * 'drop' = cade con una molla (dadi rapidi, o fisica disattivata).
   * 'rest' = è già posato, fermo dove la fisica lo avrebbe lasciato.
   */
  mode?: 'drop' | 'rest';
  /** orientazione a riposo promessa dalla libreria di lanci: niente scatti. */
  restQuaternion?: [number, number, number, number];
}

export default function Die({
  uid, faces, faceIndex, position, tint, selected, dimmed, locked, rollKey, onClick, onPointerDown,
  interactive = true, mode = 'drop', restQuaternion,
}: DieProps) {
  const group = useRef<Group>(null);
  const mesh = useRef<Mesh>(null);
  const anim = useRef({ key: -1, t: 0 });

  // piccola inclinazione: il dado sembra lanciato, il testo resta leggibile
  const spin = useMemo(() => jitter(uid, 3) * 0.22, [uid]);
  const target = useMemo(
    () => (restQuaternion ? new Quaternion(...restQuaternion) : quaternionForFaceUp(faceIndex, spin)),
    [faceIndex, spin, restQuaternion?.join(',')],
  );
  const from = useMemo(() => new Quaternion().random(), [rollKey]);

  const jitterX = useMemo(() => (restQuaternion ? 0 : jitter(uid, 1) * 0.22), [uid, restQuaternion]);
  const jitterZ = useMemo(() => (restQuaternion ? 0 : jitter(uid, 2) * 0.18), [uid, restQuaternion]);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;

    if (mode === 'rest') {
      g.quaternion.copy(target);
      g.position.set(position[0], position[1], position[2]);
    } else {
      if (anim.current.key !== rollKey) {
        anim.current.key = rollKey;
        // ~0.6s massimo: un'animazione bellissima vista 70 volte è un pedaggio (§11)
        anim.current.t = 0.55;
      }
      const t = anim.current.t;
      if (t > 0) {
        anim.current.t = Math.max(0, t - dt);
        const p = 1 - anim.current.t / 0.55;
        const ease = 1 - Math.pow(1 - p, 3);
        g.quaternion.copy(from).slerp(target, ease);
        // rimbalzo secco, non un volo cinematografico
        const bounce = Math.abs(Math.sin(p * Math.PI * 2)) * (1 - p);
        g.position.set(position[0] + jitterX, position[1] + bounce * 1.6, position[2] + jitterZ);
      } else {
        g.quaternion.copy(target);
        g.position.set(position[0] + jitterX, position[1], position[2] + jitterZ);
      }
    }

    const s = selected ? 1.16 : 1;
    g.scale.lerp({ x: s, y: s, z: s } as never, 1 - Math.pow(0.001, dt));
  });

  void mesh;

  return (
    <group ref={group} position={position}>
      <DieMesh
        uid={uid}
        faces={faces}
        tint={tint}
        selected={selected}
        dimmed={dimmed}
        locked={locked}
        onClick={onClick}
        onPointerDown={onPointerDown}
        interactive={interactive}
      />
    </group>
  );
}
