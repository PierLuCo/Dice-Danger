/**
 * Il dado con fisica vera (§11).
 *
 * L'ordine è obbligatorio e non si inverte mai:
 *  1. il core estrae il risultato (`faceIndex`)
 *  2. *poi* il dado vola, con Rapier
 *  3. il risultato era già scritto
 *
 * Il lancio arriva dalla libreria precalcolata: al dado si applica una
 * rotazione iniziale presa dal gruppo di simmetria del cubo, che porta la
 * faccia voluta dove quel lancio faceva finire la sua. Poi la fisica gira
 * libera — nessuno snap finale, nessun ritocco a metà volo.
 */
import { useEffect, useRef } from 'react';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import type { Face, FaceIndex } from '../../core/types';
import { DIE_GROUPS, PHYSICS } from '../physicsConfig';
import { useTuning } from '../../store/tuningStore';
import type { PreparedThrow } from '../throwLibrary';
import { DieMesh } from './Die';

export interface PhysicsDieProps {
  uid: string;
  faces: readonly Face[];
  faceIndex: FaceIndex;
  throwSpec: PreparedThrow;
  tint: string;
  selected?: boolean;
  locked?: boolean;
  onClick?: () => void;
}

export default function PhysicsDie({
  uid, faces, throwSpec, tint, selected, locked, onClick,
}: PhysicsDieProps) {
  const h = PHYSICS.die.half;
  const tuning = useTuning();
  const body = useRef<RapierRigidBody>(null);

  /*
   * Il lancio non parte sul frame in cui il dado nasce.
   *
   * Rapier avanza a passo fisso ma recupera fino a mezzo secondo di ritardo in
   * un frame solo: il frame del mount — React che ricostruisce la mano, i corpi
   * rigidi che entrano nel mondo — è lungo abbastanza da far volare e posare il
   * dado tutto insieme, e lo spettacolo sparisce. Quindi il dado resta fermo
   * (gravità a zero, velocità nulle) per un paio di frame, e parte quando il
   * ritmo si è ristabilito. Le condizioni iniziali sono comunque esattamente
   * quelle registrate: la traiettoria non cambia, cambia solo *quando* comincia.
   */
  useEffect(() => {
    const b = body.current;
    if (!b) return;
    b.setGravityScale(0, false);
    b.setLinvel({ x: 0, y: 0, z: 0 }, false);
    b.setAngvel({ x: 0, y: 0, z: 0 }, false);

    let frame = 0;
    let raf = 0;
    const launch = () => {
      const alive = body.current;
      if (!alive) return;
      if (++frame < 3) {
        raf = requestAnimationFrame(launch);
        return;
      }
      alive.setGravityScale(1, true);
      alive.setLinvel(
        { x: throwSpec.linvel[0], y: throwSpec.linvel[1], z: throwSpec.linvel[2] }, true,
      );
      alive.setAngvel(
        { x: throwSpec.angvel[0], y: throwSpec.angvel[1], z: throwSpec.angvel[2] }, true,
      );
    };
    raf = requestAnimationFrame(launch);
    return () => cancelAnimationFrame(raf);
  }, [throwSpec]);

  return (
    <RigidBody
      ref={body}
      type="dynamic"
      colliders={false}
      position={throwSpec.position}
      quaternion={throwSpec.rotation}
      linearDamping={tuning.linearDamping}
      angularDamping={tuning.angularDamping}
      ccd
    >
      <CuboidCollider
        args={[h, h, h]}
        density={tuning.density}
        restitution={tuning.restitution}
        friction={tuning.friction}
        collisionGroups={DIE_GROUPS}
      />
      <DieMesh
        uid={uid}
        faces={faces}
        tint={tint}
        selected={selected}
        locked={locked}
        onClick={onClick}
      />
    </RigidBody>
  );
}
