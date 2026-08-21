/**
 * Il campo di particelle.
 *
 * Due `InstancedMesh` — schegge e monete — riempiti a mano frame per frame.
 * Tutto passa di qui, così per quanti effetti partano insieme le draw call
 * restano due.
 *
 * L'emettitore è un singleton di modulo invece di un context: gli effetti
 * partono da hook che leggono il log del core, e infilarci un provider in mezzo
 * significherebbe ridisegnare mezza scena a ogni scheggia.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from 'three';

export type ParticleShape = 'shard' | 'coin';

export interface SpawnOpts {
  at: [number, number, number];
  count: number;
  color: string;
  /** velocità iniziale media. */
  speed: number;
  shape?: ParticleShape;
  /** 0 = tutte verso l'alto, 1 = in ogni direzione. */
  spread?: number;
  gravity?: number;
  size?: number;
  life?: number;
  drag?: number;
  /** spinta verticale aggiuntiva: serve a far "sbocciare" i getti. */
  up?: number;
  /** se presente, le particelle si dirigono lì: monete verso il sacchetto. */
  homeTo?: [number, number, number];
  /** quanto tardano a cominciare a puntare al bersaglio. */
  homeDelay?: number;
}

const CAPACITY: Record<ParticleShape, number> = { shard: 380, coin: 160 };

type Sink = (o: SpawnOpts) => void;
const sinks: Partial<Record<ParticleShape, Sink>> = {};

/** Fa partire delle particelle. Se il campo non è montato, non succede niente. */
export function spawnParticles(o: SpawnOpts): void {
  sinks[o.shape ?? 'shard']?.(o);
}

function makePool(n: number) {
  const f = () => new Float32Array(n);
  return {
    px: f(), py: f(), pz: f(),
    vx: f(), vy: f(), vz: f(),
    life: f(), max: f(), size: f(),
    spin: f(), grav: f(), drag: f(),
    hx: f(), hy: f(), hz: f(),
    homing: new Uint8Array(n),
    delay: f(),
    color: Array.from({ length: n }, () => new Color()),
  };
}

function Pool({ shape }: { shape: ParticleShape }) {
  const n = CAPACITY[shape];
  const mesh = useRef<InstancedMesh>(null);
  const pool = useMemo(() => makePool(n), [n]);
  const cursor = useRef(0);
  const dummy = useMemo(() => new Object3D(), []);
  const hidden = useMemo(() => new Matrix4().makeScale(0, 0, 0), []);
  const tmp = useMemo(() => new Vector3(), []);
  const spinQ = useMemo(() => new Quaternion(), []);
  // le monete girano attorno al proprio asse piatto, le schegge a casaccio
  const axis = useMemo(
    () => (shape === 'coin' ? new Vector3(0, 1, 0) : new Vector3(0.4, 1, 0.2).normalize()),
    [shape],
  );

  useEffect(() => {
    const spawn: Sink = (o) => {
      const life = o.life ?? 0.75;
      const spread = o.spread ?? 1;
      const size = o.size ?? 0.09;
      const col = new Color(o.color);
      for (let k = 0; k < o.count; k++) {
        const i = cursor.current;
        cursor.current = (cursor.current + 1) % n;

        // direzione: una sfera schiacciata verso l'alto quanto dice `spread`
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(1 - 2 * Math.random() * spread);
        const sp = o.speed * (0.55 + Math.random() * 0.9);
        pool.px[i] = o.at[0];
        pool.py[i] = o.at[1];
        pool.pz[i] = o.at[2];
        pool.vx[i] = Math.sin(phi) * Math.cos(theta) * sp;
        pool.vy[i] = Math.cos(phi) * sp + (o.up ?? 0);
        pool.vz[i] = Math.sin(phi) * Math.sin(theta) * sp;
        pool.max[i] = life * (0.7 + Math.random() * 0.6);
        pool.life[i] = pool.max[i];
        pool.size[i] = size * (0.6 + Math.random() * 0.8);
        pool.spin[i] = (Math.random() - 0.5) * (shape === 'coin' ? 26 : 14);
        pool.grav[i] = o.gravity ?? -9;
        pool.drag[i] = o.drag ?? 0.6;
        pool.homing[i] = o.homeTo ? 1 : 0;
        pool.delay[i] = o.homeDelay ?? 0.12;
        if (o.homeTo) {
          pool.hx[i] = o.homeTo[0];
          pool.hy[i] = o.homeTo[1];
          pool.hz[i] = o.homeTo[2];
        }
        pool.color[i].copy(col).offsetHSL(0, 0, (Math.random() - 0.5) * 0.16);
      }
    };
    sinks[shape] = spawn;
    return () => { if (sinks[shape] === spawn) delete sinks[shape]; };
  }, [pool, shape, n]);

  useFrame((_, rawDt) => {
    const m = mesh.current;
    if (!m) return;
    const dt = Math.min(0.05, rawDt);

    for (let i = 0; i < n; i++) {
      if (pool.life[i] <= 0) { m.setMatrixAt(i, hidden); continue; }
      pool.life[i] -= dt;
      if (pool.life[i] <= 0) { m.setMatrixAt(i, hidden); continue; }

      const age = pool.max[i] - pool.life[i];
      if (pool.homing[i] && age > pool.delay[i]) {
        // le monete puntano al sacchetto e accelerano avvicinandosi
        tmp.set(pool.hx[i] - pool.px[i], pool.hy[i] - pool.py[i], pool.hz[i] - pool.pz[i]);
        const d = Math.max(0.35, tmp.length());
        tmp.multiplyScalar((30 / d) * dt);
        pool.vx[i] += tmp.x;
        pool.vy[i] += tmp.y;
        pool.vz[i] += tmp.z;
        if (d < 0.45) pool.life[i] = 0;
      } else {
        pool.vy[i] += pool.grav[i] * dt;
      }

      const k = 1 - pool.drag[i] * dt;
      pool.vx[i] *= k;
      pool.vy[i] *= k;
      pool.vz[i] *= k;

      pool.px[i] += pool.vx[i] * dt;
      pool.py[i] += pool.vy[i] * dt;
      pool.pz[i] += pool.vz[i] * dt;

      // rimbalzo secco sul tavolo, così le schegge non sprofondano
      if (pool.py[i] < 0.05 && !pool.homing[i]) {
        pool.py[i] = 0.05;
        pool.vy[i] = Math.abs(pool.vy[i]) * 0.32;
      }

      const fade = Math.min(1, pool.life[i] / (pool.max[i] * 0.4));
      dummy.position.set(pool.px[i], pool.py[i], pool.pz[i]);
      spinQ.setFromAxisAngle(axis, age * pool.spin[i]);
      dummy.quaternion.copy(spinQ);
      const s = pool.size[i] * (shape === 'coin' ? Math.max(0.5, fade) : fade);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, pool.color[i]);
    }

    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, n]} frustumCulled={false}>
      {shape === 'coin'
        ? <cylinderGeometry args={[1, 1, 0.22, 10]} />
        : <octahedronGeometry args={[1, 0]} />}
      <meshStandardMaterial
        roughness={shape === 'coin' ? 0.28 : 0.4}
        metalness={shape === 'coin' ? 0.55 : 0.2}
        emissive={shape === 'coin' ? '#6b4d11' : '#000000'}
        emissiveIntensity={shape === 'coin' ? 0.45 : 0}
        toneMapped={false}
        flatShading
      />
    </instancedMesh>
  );
}

export default function ParticleField() {
  return (
    <>
      <Pool shape="shard" />
      <Pool shape="coin" />
    </>
  );
}
