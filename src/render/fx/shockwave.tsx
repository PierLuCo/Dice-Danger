/**
 * Onde d'urto e lampi.
 *
 * Un anello che si allarga e sbiadisce sotto il punto colpito, e una luce che
 * fa un flash. Sono pochi e riciclati: le luci dinamiche costano, quindi ce ne
 * sono due in tutto e si passano il turno.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, type Mesh, type MeshBasicMaterial, type PointLight } from 'three';

export interface WaveOpts {
  at: [number, number, number];
  color: string;
  /** raggio finale. */
  radius: number;
  life?: number;
  /** intensità del lampo di luce, 0 per non accenderlo. */
  flash?: number;
}

const RINGS = 8;
const LIGHTS = 2;

type Sink = (o: WaveOpts) => void;
let sink: Sink | null = null;

export function spawnWave(o: WaveOpts): void {
  sink?.(o);
}

interface Ring {
  at: [number, number, number];
  color: Color;
  radius: number;
  life: number;
  max: number;
}

interface Flash {
  at: [number, number, number];
  color: Color;
  power: number;
  life: number;
}

export default function Shockwaves() {
  const rings = useRef<Ring[]>(Array.from({ length: RINGS }, () => ({
    at: [0, 0, 0], color: new Color(), radius: 1, life: 0, max: 1,
  })));
  const flashes = useRef<Flash[]>(Array.from({ length: LIGHTS }, () => ({
    at: [0, 0, 0], color: new Color(), power: 0, life: 0,
  })));
  const ringRefs = useRef<(Mesh | null)[]>([]);
  const lightRefs = useRef<(PointLight | null)[]>([]);
  const cursor = useRef(0);
  const lightCursor = useRef(0);
  const tmp = useMemo(() => new Color(), []);

  useEffect(() => {
    const spawn: Sink = (o) => {
      const r = rings.current[cursor.current];
      cursor.current = (cursor.current + 1) % RINGS;
      r.at = o.at;
      r.color.set(o.color);
      r.radius = o.radius;
      r.max = o.life ?? 0.42;
      r.life = r.max;

      if (o.flash && o.flash > 0) {
        const f = flashes.current[lightCursor.current];
        lightCursor.current = (lightCursor.current + 1) % LIGHTS;
        f.at = o.at;
        f.color.set(o.color);
        f.power = o.flash;
        f.life = 0.22;
      }
    };
    sink = spawn;
    return () => { if (sink === spawn) sink = null; };
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);

    rings.current.forEach((r, i) => {
      const mesh = ringRefs.current[i];
      if (!mesh) return;
      if (r.life <= 0) { mesh.visible = false; return; }
      r.life -= dt;
      const p = 1 - Math.max(0, r.life) / r.max;
      const s = 0.15 + p * r.radius;
      mesh.visible = r.life > 0;
      mesh.position.set(r.at[0], 0.05, r.at[2]);
      mesh.scale.set(s, s, s);
      const mat = mesh.material as MeshBasicMaterial;
      mat.color.copy(r.color);
      mat.opacity = Math.max(0, 1 - p) * 0.75;
    });

    flashes.current.forEach((f, i) => {
      const light = lightRefs.current[i];
      if (!light) return;
      if (f.life <= 0) { light.intensity = 0; return; }
      f.life -= dt;
      const p = Math.max(0, f.life) / 0.22;
      light.position.set(f.at[0], f.at[1] + 0.5, f.at[2]);
      light.color.copy(tmp.copy(f.color));
      light.intensity = f.power * p * p;
    });
  });

  return (
    <>
      {rings.current.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => { ringRefs.current[i] = el; }}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <ringGeometry args={[0.72, 1, 28]} />
          <meshBasicMaterial transparent opacity={0} toneMapped={false} depthWrite={false} />
        </mesh>
      ))}
      {flashes.current.map((_, i) => (
        <pointLight
          key={i}
          ref={(el) => { lightRefs.current[i] = el; }}
          intensity={0}
          distance={7}
          decay={2}
        />
      ))}
    </>
  );
}
