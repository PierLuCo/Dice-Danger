/**
 * Il dado con fisica libera.
 *
 * Non c'è nessun risultato deciso prima: il dado parte da alto, con posizione,
 * orientamento e velocità casuali, rotola, sbatte contro le sponde e contro gli
 * altri dadi. Quando si ferma, si guarda quale faccia è rimasta in alto e
 * *quella* è il risultato — che il core scopre solo adesso.
 *
 * Se si posa in bilico, appoggiato a una sponda o a un altro dado, non ha un
 * risultato: gli si dà una spinta e si aspetta ancora, come al tavolo vero.
 */
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { Quaternion } from 'three';
import type { Face, FaceIndex } from '../../core/types';
import { PHYSICS } from '../physicsConfig';
import type { FreeThrow } from '../freeThrow';
import { rollThrow } from '../freeThrow';
import { insideTray } from '../trayBounds';
import { isCalm, isFlat, nudgeVector, readFace } from '../settle';
import { quaternionForFaceUp } from '../dieGeometry';
import { useTuning } from '../../store/tuningStore';
import { DieMesh } from './Die';

export interface PhysicsDieProps {
  uid: string;
  faces: readonly Face[];
  throwSpec: FreeThrow;
  /** posizione del dado nella mano: sparpaglia i punti di partenza dei rilanci. */
  slot: number;
  total: number;
  tint: string;
  locked?: boolean;
  /** il dado si è posato: ecco la faccia uscita e come è finito. */
  onLanded(faceIndex: FaceIndex, position: [number, number, number], rotation: [number, number, number, number]): void;
}

export default function PhysicsDie({
  uid, faces, throwSpec, slot, total, tint, locked, onLanded,
}: PhysicsDieProps) {
  const h = PHYSICS.die.half;
  const tuning = useTuning();
  const body = useRef<RapierRigidBody>(null);

  const calm = useRef(0);
  const elapsed = useRef(0);
  const rethrows = useRef(0);
  const nudges = useRef(0);
  const landed = useRef(false);
  const q = useRef(new Quaternion());

  /** Rimette il dado in aria da capo. */
  const rethrow = (b: RapierRigidBody) => {
    const t = rollThrow(Math.random, slot, total);
    b.setTranslation({ x: t.position[0], y: t.position[1], z: t.position[2] }, true);
    b.setRotation({ x: t.rotation[0], y: t.rotation[1], z: t.rotation[2], w: t.rotation[3] }, true);
    b.setLinvel({ x: t.linvel[0], y: t.linvel[1], z: t.linvel[2] }, true);
    b.setAngvel({ x: t.angvel[0], y: t.angvel[1], z: t.angvel[2] }, true);
    calm.current = 0;
    elapsed.current = 0;
    nudges.current = 0;
  };

  useFrame((_, dt) => {
    const b = body.current;
    if (!b || landed.current) return;
    elapsed.current += dt;

    const lv = b.linvel();
    const av = b.angvel();
    const still = isCalm(Math.hypot(lv.x, lv.y, lv.z), Math.hypot(av.x, av.y, av.z));

    /*
     * Se ci mette troppo si ributta — non si ferma.
     * Fermare un dado a metà rimbalzo lo farebbe posare sulla faccia che aveva
     * in quel momento, e quella non è una faccia estratta a caso: è la faccia
     * che stava capitando. Sarebbe un dado truccato.
     */
    if (!still) {
      calm.current = 0;
      if (elapsed.current > PHYSICS.maxFlightSeconds && rethrows.current < PHYSICS.maxRethrows) {
        rethrows.current += 1;
        rethrow(b);
      }
      return;
    }

    calm.current += 1;
    if (calm.current < PHYSICS.settleFrames) return;

    const rot = b.rotation();
    const pos = b.translation();
    q.current.set(rot.x, rot.y, rot.z, rot.w);

    // Fuori dal vassoio non ha tirato: si ributta.
    if (!insideTray(pos.x, pos.y, pos.z) && rethrows.current < PHYSICS.maxRethrows) {
      rethrows.current += 1;
      rethrow(b);
      return;
    }

    /*
     * In bilico: non ha ancora un risultato. Si scala — prima qualche spinta,
     * poi lo si ributta, e se proprio non ne vuole sapere lo si appoggia sulla
     * faccia più vicina. Il turno deve poter cominciare.
     */
    if (!isFlat(q.current)) {
      if (nudges.current < PHYSICS.maxNudges) {
        nudges.current += 1;
        const n = nudgeVector(Math.random);
        b.applyImpulse(n, true);
        b.applyTorqueImpulse({ x: n.z * 0.4, y: 0, z: -n.x * 0.4 }, true);
        calm.current = 0;
        return;
      }
      if (rethrows.current < PHYSICS.maxRethrows) {
        rethrows.current += 1;
        rethrow(b);
        return;
      }
      const settledFace = readFace(q.current);
      const upright = quaternionForFaceUp(settledFace);
      b.setRotation({ x: upright.x, y: upright.y, z: upright.z, w: upright.w }, true);
      b.setLinvel({ x: 0, y: 0, z: 0 }, true);
      b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      q.current.copy(upright);
    }

    landed.current = true;
    const finalRot = b.rotation();
    const finalPos = b.translation();
    onLanded(
      readFace(q.current),
      [finalPos.x, finalPos.y, finalPos.z],
      [finalRot.x, finalRot.y, finalRot.z, finalRot.w],
    );
  });

  return (
    <RigidBody
      ref={body}
      type="dynamic"
      colliders={false}
      position={throwSpec.position}
      quaternion={throwSpec.rotation}
      linearVelocity={throwSpec.linvel}
      angularVelocity={throwSpec.angvel}
      linearDamping={tuning.linearDamping}
      angularDamping={tuning.angularDamping}
      ccd
    >
      <CuboidCollider
        args={[h, h, h]}
        density={tuning.density}
        restitution={tuning.restitution}
        friction={tuning.friction}
      />
      <DieMesh uid={uid} faces={faces} tint={tint} locked={locked} />
    </RigidBody>
  );
}
