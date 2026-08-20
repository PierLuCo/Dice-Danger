/**
 * La libreria di lanci precalcolati (§11).
 *
 * Il core estrae il risultato, *poi* i dadi volano con fisica vera: il
 * risultato era già scritto. Qui si pesca un lancio registrato e gli si
 * applica una rotazione iniziale presa dal gruppo di simmetria del cubo, che
 * porta la faccia voluta dove quel lancio aveva fatto finire la sua. La
 * traiettoria non cambia di un millimetro — cambia solo l'etichetta di cosa
 * arriva in alto.
 */
import { Quaternion } from 'three';
import type { FaceIndex } from '../core/types';
import { symmetryMapping } from './dieGeometry';
import { PHYSICS } from './physicsConfig';
import raw from './throwLibrary.json';

export interface ThrowRecord {
  lane: number;
  p: [number, number, number];
  q: [number, number, number, number];
  lv: [number, number, number];
  av: [number, number, number];
  up: FaceIndex;
  ms: number;
  land: [number, number, number];
  rq: [number, number, number, number];
}

export interface ThrowLibraryFile {
  version: number;
  throws: ThrowRecord[];
}

const LIBRARY = raw as unknown as ThrowLibraryFile;

export const THROWS: readonly ThrowRecord[] = LIBRARY.throws;

const BY_LANE: ThrowRecord[][] = Array.from({ length: PHYSICS.lanes }, () => []);
for (const t of THROWS) BY_LANE[t.lane % PHYSICS.lanes].push(t);

export interface PreparedThrow {
  position: [number, number, number];
  /** quaternione iniziale già ruotato: (x, y, z, w) */
  rotation: [number, number, number, number];
  linvel: [number, number, number];
  angvel: [number, number, number];
  /** dove si posa, per lo snap immediato su click */
  land: [number, number, number];
  /** come si posa: stessa orientazione a cui arriverebbe la fisica, senza scatti */
  restRotation: [number, number, number, number];
  /** quanto ci mette, in millisecondi */
  ms: number;
}

/**
 * Prepara un lancio che farà atterrare `face` in alto.
 * `pickValue` è un numero in [0,1) — di norma viene dall'RNG seedato del core,
 * così anche lo spettacolo è riproducibile.
 */
export function prepareThrow(pickValue: number, lane: number, face: FaceIndex): PreparedThrow {
  const pool = BY_LANE[((lane % PHYSICS.lanes) + PHYSICS.lanes) % PHYSICS.lanes];
  const list = pool.length > 0 ? pool : THROWS;
  const rec = list[Math.min(list.length - 1, Math.floor(Math.abs(pickValue) * list.length))];

  const sym = symmetryMapping(face, rec.up);
  const rotated = new Quaternion(rec.q[0], rec.q[1], rec.q[2], rec.q[3]).multiply(sym);
  const rest = new Quaternion(rec.rq[0], rec.rq[1], rec.rq[2], rec.rq[3]).multiply(sym);

  return {
    position: rec.p,
    rotation: [rotated.x, rotated.y, rotated.z, rotated.w],
    linvel: rec.lv,
    angvel: rec.av,
    land: rec.land,
    restRotation: [rest.x, rest.y, rest.z, rest.w],
    ms: rec.ms,
  };
}

/** Statistiche della libreria, per il pannello di debug e i test. */
export function libraryStats(): { count: number; avgMs: number; worstMs: number; lanes: number[] } {
  const lanes = Array.from({ length: PHYSICS.lanes }, (_, l) => THROWS.filter((t) => t.lane === l).length);
  return {
    count: THROWS.length,
    avgMs: THROWS.reduce((s, t) => s + t.ms, 0) / Math.max(1, THROWS.length),
    worstMs: Math.max(0, ...THROWS.map((t) => t.ms)),
    lanes,
  };
}
