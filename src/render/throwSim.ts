/**
 * Il vassoio "di riferimento", headless.
 *
 * Non serve più a registrare lanci: serve a **misurare** se il tiro libero è
 * equo. Se la fisica decide il risultato, la fisica deve essere una dea bendata
 * e non una truccata — e l'unico modo per saperlo è tirare qualche decina di
 * migliaia di volte e contare.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion } from 'three';
import type { FaceIndex } from '../core/types';
import { PHYSICS } from './physicsConfig';
import { TRAY } from './scene/layout';
import { rollThrow as rollThrowFor, type FreeThrow } from './freeThrow';
import { isCalm, isFlat, nudgeVector, readFace } from './settle';
import { insideTray } from './trayBounds';

export { insideTray };

let ready = false;

export async function initPhysics(): Promise<void> {
  if (ready) return;
  await RAPIER.init();
  ready = true;
}

export function buildWorld(): RAPIER.World {
  const world = new RAPIER.World({
    x: PHYSICS.gravity[0], y: PHYSICS.gravity[1], z: PHYSICS.gravity[2],
  });
  world.timestep = PHYSICS.timeStep;

  const t = PHYSICS.tray.wallThickness;
  const halfW = TRAY.w / 2;
  const halfD = TRAY.d / 2;
  const wallH = TRAY.wall;

  const fixed = (x: number, y: number, z: number) =>
    world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));

  const box = (body: RAPIER.RigidBody, hx: number, hy: number, hz: number) => {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setRestitution(PHYSICS.tray.restitution)
        .setFriction(PHYSICS.tray.friction),
      body,
    );
  };

  // il piano del tavolo: rete di sicurezza per i dadi che scavalcano le sponde
  box(fixed(0, -0.3, 0), 30, 0.15, 30);
  box(fixed(TRAY.x, 0, TRAY.z), halfW, TRAY.thickness / 2, halfD);
  box(fixed(TRAY.x, wallH / 2, TRAY.z - halfD - t / 2), halfW + t, wallH, t / 2);
  box(fixed(TRAY.x, wallH / 2, TRAY.z + halfD + t / 2), halfW + t, wallH, t / 2);
  box(fixed(TRAY.x - halfW - t / 2, wallH / 2, TRAY.z), t / 2, wallH, halfD);
  box(fixed(TRAY.x + halfW + t / 2, wallH / 2, TRAY.z), t / 2, wallH, halfD);

  return world;
}

export interface ThrowOutcome {
  faces: FaceIndex[];
  /** secondi impiegati dall'ultimo dado a posarsi. */
  seconds: number;
  /** quante spinte è servito dare per raddrizzare dadi in bilico. */
  nudges: number;
  /** quanti dadi sono usciti dal vassoio e sono stati ributtati. */
  rethrows: number;
  /** quanti dadi non si sono posati entro il tempo massimo. */
  timeouts: number;
}



/**
 * Tira `throws.length` dadi insieme — si urtano fra loro, come nel gioco — e
 * aspetta che si posino tutti, dando una spinta a chi resta in bilico.
 */
export function simulateThrows(
  world: RAPIER.World,
  throws: FreeThrow[],
  rand: () => number,
): ThrowOutcome {
  const h = PHYSICS.die.half;
  const bodies = throws.map((t) => {
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(t.position[0], t.position[1], t.position[2])
        .setRotation({ x: t.rotation[0], y: t.rotation[1], z: t.rotation[2], w: t.rotation[3] })
        .setLinvel(t.linvel[0], t.linvel[1], t.linvel[2])
        .setAngvel({ x: t.angvel[0], y: t.angvel[1], z: t.angvel[2] })
        .setLinearDamping(PHYSICS.die.linearDamping)
        .setAngularDamping(PHYSICS.die.angularDamping)
        .setCcdEnabled(true),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(h, h, h)
        .setDensity(PHYSICS.die.density)
        .setRestitution(PHYSICS.die.restitution)
        .setFriction(PHYSICS.die.friction),
      body,
    );
    return body;
  });

  const calm = new Array(bodies.length).fill(0);
  const done = new Array<FaceIndex | null>(bodies.length).fill(null);
  const rethrown = new Array(bodies.length).fill(0);
  const nudged = new Array(bodies.length).fill(0);
  const q = new Quaternion();
  let nudges = 0;
  let rethrows = 0;
  let timeouts = 0;
  let steps = 0;
  const maxSteps = Math.ceil(PHYSICS.maxFlightSeconds / PHYSICS.timeStep) * 3;

  while (done.some((f) => f === null) && steps < maxSteps) {
    world.step();
    steps += 1;

    for (let i = 0; i < bodies.length; i++) {
      if (done[i] !== null) continue;
      const b = bodies[i];
      const lv = b.linvel();
      const av = b.angvel();
      if (!isCalm(Math.hypot(lv.x, lv.y, lv.z), Math.hypot(av.x, av.y, av.z))) {
        calm[i] = 0;
        continue;
      }
      calm[i] += 1;
      if (calm[i] < PHYSICS.settleFrames) continue;

      const rot = b.rotation();
      const pos = b.translation();
      q.set(rot.x, rot.y, rot.z, rot.w);

      // fuori dal vassoio non ha tirato: si rimette in aria
      if (!insideTray(pos.x, pos.y, pos.z) && rethrown[i] < PHYSICS.maxRethrows) {
        rethrown[i] += 1;
        rethrows += 1;
        const t = rollThrowFor(rand, i, bodies.length);
        b.setTranslation({ x: t.position[0], y: t.position[1], z: t.position[2] }, true);
        b.setRotation({ x: t.rotation[0], y: t.rotation[1], z: t.rotation[2], w: t.rotation[3] }, true);
        b.setLinvel({ x: t.linvel[0], y: t.linvel[1], z: t.linvel[2] }, true);
        b.setAngvel({ x: t.angvel[0], y: t.angvel[1], z: t.angvel[2] }, true);
        calm[i] = 0;
        continue;
      }

      if (isFlat(q)) {
        done[i] = readFace(q);
        continue;
      }

      // in bilico: prima qualche spinta, poi lo si ributta, poi lo si appoggia
      if (nudged[i] < PHYSICS.maxNudges) {
        nudged[i] += 1;
        const n = nudgeVector(rand);
        b.applyImpulse(n, true);
        b.applyTorqueImpulse({ x: n.z * 0.4, y: 0, z: -n.x * 0.4 }, true);
        calm[i] = 0;
        nudges += 1;
        continue;
      }
      if (rethrown[i] < PHYSICS.maxRethrows) {
        rethrown[i] += 1;
        rethrows += 1;
        const t = rollThrowFor(rand, i, bodies.length);
        b.setTranslation({ x: t.position[0], y: t.position[1], z: t.position[2] }, true);
        b.setRotation({ x: t.rotation[0], y: t.rotation[1], z: t.rotation[2], w: t.rotation[3] }, true);
        b.setLinvel({ x: t.linvel[0], y: t.linvel[1], z: t.linvel[2] }, true);
        b.setAngvel({ x: t.angvel[0], y: t.angvel[1], z: t.angvel[2] }, true);
        calm[i] = 0;
        nudged[i] = 0;
        continue;
      }
      done[i] = readFace(q);
    }
  }

  // Se qualcuno non si è posato entro il tempo massimo, si legge com'è.
  for (let i = 0; i < bodies.length; i++) {
    if (done[i] === null) {
      timeouts += 1;
      const rot = bodies[i].rotation();
      q.set(rot.x, rot.y, rot.z, rot.w);
      done[i] = readFace(q);
    }
    world.removeRigidBody(bodies[i]);
  }

  return {
    faces: done as FaceIndex[],
    seconds: steps * PHYSICS.timeStep,
    nudges,
    rethrows,
    timeouts,
  };
}
