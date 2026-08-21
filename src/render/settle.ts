/**
 * Quando un dado è "posato", e cosa è uscito.
 *
 * Le stesse regole valgono nel vassoio del gioco e nel test di equità, così
 * quello che il test misura è davvero quello che il giocatore tira.
 */
import type { Quaternion } from 'three';
import type { FaceIndex } from '../core/types';
import { faceAxis, faceUp } from './dieGeometry';
import { PHYSICS } from './physicsConfig';

/** Il dado si è fermato abbastanza da poter essere letto. */
export function isCalm(linSpeed: number, angSpeed: number): boolean {
  return linSpeed < PHYSICS.settleLinVel && angSpeed < PHYSICS.settleAngVel;
}

/**
 * Il dado è piatto, cioè non in bilico contro una sponda o un altro dado.
 * Un dado in bilico non ha un risultato: al tavolo vero lo si tocca e si aspetta.
 */
export function isFlat(q: Quaternion): boolean {
  return faceAxis(faceUp(q)).applyQuaternion(q).y >= PHYSICS.flatThreshold;
}

/** Che faccia è uscita. */
export function readFace(q: Quaternion): FaceIndex {
  return faceUp(q);
}

/** Una spinta pseudo-casuale per raddrizzare un dado in bilico. */
export function nudgeVector(rand: () => number): { x: number; y: number; z: number } {
  const i = PHYSICS.nudgeImpulse;
  return {
    x: (rand() - 0.5) * i,
    y: i * (0.5 + rand() * 0.5),
    z: (rand() - 0.5) * i,
  };
}
