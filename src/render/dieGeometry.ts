/**
 * La geometria del dado, condivisa fra rendering e fisica.
 *
 * La disposizione delle facce sul cubo **non cambia mai** (§11): il giocatore
 * deve poter costruire la mappa mentale del dado — quella mappa *è* la build.
 * Facce opposte: 0↔5, 1↔4, 2↔3.
 *
 * `faceUp` è il punto in cui il tavolo legge il risultato: il dado si posa, si
 * guarda quale asse punta in alto, e quella è la faccia uscita.
 */
import { Quaternion, Vector3 } from 'three';
import type { FaceIndex } from '../core/types';

/** L'asse locale su cui sta ogni faccia. */
export const FACE_AXIS: Record<FaceIndex, [number, number, number]> = {
  0: [0, 1, 0],   // alto
  1: [0, 0, 1],   // fronte
  2: [1, 0, 0],   // destra
  3: [-1, 0, 0],  // sinistra
  4: [0, 0, -1],  // retro
  5: [0, -1, 0],  // basso
};

/**
 * Ordine dei materiali di `BoxGeometry` in three: +X, −X, +Y, −Y, +Z, −Z.
 * Tradotto nei nostri indici di faccia.
 */
export const MATERIAL_ORDER: FaceIndex[] = [2, 3, 0, 5, 1, 4];

const UP = new Vector3(0, 1, 0);

/** L'asse di una faccia come Vector3 (nuovo oggetto, sicuro da mutare). */
export function faceAxis(index: FaceIndex): Vector3 {
  const [x, y, z] = FACE_AXIS[index];
  return new Vector3(x, y, z);
}

/** Quale faccia guarda verso l'alto, data un'orientazione. */
export function faceUp(q: Quaternion): FaceIndex {
  let best: FaceIndex = 0;
  let bestDot = -Infinity;
  for (const i of [0, 1, 2, 3, 4, 5] as FaceIndex[]) {
    const dot = faceAxis(i).applyQuaternion(q).dot(UP);
    if (dot > bestDot) { bestDot = dot; best = i; }
  }
  return best;
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const HALF = Math.PI / 2;

function rot(axis: Vector3, angle: number): Quaternion {
  return new Quaternion().setFromAxisAngle(axis, angle);
}

/**
 * Per ogni faccia, l'orientazione che la porta in alto **e** lascia la texture
 * dritta rispetto alla camera (che guarda da +Z verso −Z: "su" sullo schermo è
 * −Z). Sono valori espliciti e non derivati: la disposizione delle facce sul
 * cubo non cambia mai, quindi nemmeno questi.
 */
const UPRIGHT: Record<FaceIndex, () => Quaternion> = {
  0: () => new Quaternion(),                              // +Y è già in alto
  1: () => rot(X, -HALF),                                 // +Z → +Y
  2: () => rot(Y, -HALF).multiply(rot(Z, HALF)),          // +X → +Y
  3: () => rot(Y, HALF).multiply(rot(Z, -HALF)),          // −X → +Y
  4: () => rot(Y, Math.PI).multiply(rot(X, HALF)),        // −Z → +Y
  5: () => rot(X, Math.PI),                               // −Y → +Y
};

/**
 * Una rotazione che porta la faccia `index` a guardare in alto.
 * `spin` è la civetteria: un dado posato perfettamente dritto non sembra
 * lanciato. Resta piccolo perché il testo deve restare leggibile.
 */
export function quaternionForFaceUp(index: FaceIndex, spin = 0): Quaternion {
  const q = UPRIGHT[index]();
  if (spin !== 0) q.premultiply(rot(UP, spin));
  return q;
}
