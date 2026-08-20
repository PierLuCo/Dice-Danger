/**
 * Il mondo fisico "di riferimento", condiviso fra il generatore offline della
 * libreria e i test che la verificano.
 *
 * Non viene mai importato dal gioco: il browser costruisce lo stesso mondo con
 * @react-three/rapier, a partire dagli stessi parametri di `physicsConfig`.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion } from 'three';
import type { FaceIndex } from '../core/types';
import { faceAxis, faceUp } from './dieGeometry';
import { PHYSICS, TRAY_FLOOR_Y } from './physicsConfig';
import { TRAY } from './scene/layout';

export interface SimInput {
  p: [number, number, number];
  q: [number, number, number, number];
  lv: [number, number, number];
  av: [number, number, number];
}

export interface SimResult {
  up: FaceIndex;
  steps: number;
  ms: number;
  flat: boolean;
  inside: boolean;
  land: [number, number, number];
  /** orientazione a riposo: la scena la usa per posare il dado senza scatti. */
  rest: [number, number, number, number];
}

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

  box(fixed(TRAY.x, 0, TRAY.z), halfW, TRAY.thickness / 2, halfD);
  box(fixed(TRAY.x, wallH / 2, TRAY.z - halfD - t / 2), halfW + t, wallH, t / 2);
  box(fixed(TRAY.x, wallH / 2, TRAY.z + halfD + t / 2), halfW + t, wallH, t / 2);
  box(fixed(TRAY.x - halfW - t / 2, wallH / 2, TRAY.z), t / 2, wallH, halfD);
  box(fixed(TRAY.x + halfW + t / 2, wallH / 2, TRAY.z), t / 2, wallH, halfD);

  return world;
}

export function simulateThrow(world: RAPIER.World, input: SimInput): SimResult {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(input.p[0], input.p[1], input.p[2])
      .setRotation({ x: input.q[0], y: input.q[1], z: input.q[2], w: input.q[3] })
      .setLinvel(input.lv[0], input.lv[1], input.lv[2])
      .setAngvel({ x: input.av[0], y: input.av[1], z: input.av[2] })
      .setLinearDamping(PHYSICS.die.linearDamping)
      .setAngularDamping(PHYSICS.die.angularDamping)
      .setCcdEnabled(true),
  );
  const h = PHYSICS.die.half;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(h, h, h)
      .setDensity(PHYSICS.die.density)
      .setRestitution(PHYSICS.die.restitution)
      .setFriction(PHYSICS.die.friction),
    body,
  );

  let steps = 0;
  let calm = 0;
  for (; steps < PHYSICS.maxSteps; steps++) {
    world.step();
    const lv = body.linvel();
    const av = body.angvel();
    const slow =
      Math.hypot(lv.x, lv.y, lv.z) < PHYSICS.settleLinVel &&
      Math.hypot(av.x, av.y, av.z) < PHYSICS.settleAngVel;
    calm = slow ? calm + 1 : 0;
    if (calm >= 8) break;
  }

  const rot = body.rotation();
  const pos = body.translation();
  const q = new Quaternion(rot.x, rot.y, rot.z, rot.w);
  const up = faceUp(q);
  const flat = faceAxis(up).applyQuaternion(q).y > 0.995;

  const halfW = TRAY.w / 2 - PHYSICS.die.half;
  const halfD = TRAY.d / 2 - PHYSICS.die.half;
  const inside =
    Math.abs(pos.x - TRAY.x) < halfW &&
    Math.abs(pos.z - TRAY.z) < halfD &&
    pos.y < TRAY_FLOOR_Y + 1.2;

  world.removeRigidBody(body);

  const count = steps + 1;
  return {
    up, steps: count, ms: count * PHYSICS.timeStep * 1000, flat, inside,
    land: [pos.x, pos.y, pos.z],
    rest: [q.x, q.y, q.z, q.w],
  };
}
