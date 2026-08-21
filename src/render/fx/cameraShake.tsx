/**
 * La scossa di camera.
 *
 * La camera è fissa (§11) e resta fissa: qui si sposta di qualche centesimo per
 * un paio di decimi di secondo e torna esattamente dov'era. È l'unico modo che
 * ha un colpo grosso per farsi sentire nel corpo, invece che solo negli occhi.
 */
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';

let amplitude = 0;
let frequency = 34;

/** `power` in 0..1. Le scosse non si sommano: vince la più forte. */
export function shakeCamera(power: number, freq = 34): void {
  amplitude = Math.max(amplitude, Math.min(1, power));
  frequency = freq;
}

export default function CameraShake({ base }: { base: [number, number, number] }) {
  const home = useRef(new Vector3(...base));
  const t = useRef(0);

  useEffect(() => { home.current.set(...base); }, [base]);

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    if (amplitude <= 0.0005) {
      amplitude = 0;
      camera.position.copy(home.current);
      return;
    }
    t.current += dt;
    // decadimento esponenziale: forte subito, sparita in ~0,3 s
    amplitude *= Math.pow(0.02, dt);
    const a = amplitude * 0.55;
    camera.position.set(
      home.current.x + Math.sin(t.current * frequency) * a,
      home.current.y + Math.sin(t.current * frequency * 1.7 + 1.3) * a * 0.7,
      home.current.z + Math.cos(t.current * frequency * 0.9) * a * 0.5,
    );
  });

  return null;
}
