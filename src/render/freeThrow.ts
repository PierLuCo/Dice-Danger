/**
 * Le condizioni iniziali di un lancio libero.
 *
 * Niente libreria, niente rotazione calcolata per far uscire una faccia
 * scelta: posizione, orientamento e velocità sono casuali, e quello che esce
 * esce. La funzione prende una sorgente di casualità come parametro così il
 * test di equità può ripeterla, mentre il gioco usa `Math.random`.
 */
import { PHYSICS, TRAY_FLOOR_Y } from './physicsConfig';
import { TRAY } from './scene/layout';

export interface FreeThrow {
  position: [number, number, number];
  /** quaternione iniziale (x, y, z, w) */
  rotation: [number, number, number, number];
  linvel: [number, number, number];
  angvel: [number, number, number];
}

/** Rotazione uniforme sulla sfera delle orientazioni (Shoemake). */
function randomRotation(rand: () => number): [number, number, number, number] {
  const u1 = rand();
  const u2 = rand();
  const u3 = rand();
  const s1 = Math.sqrt(1 - u1);
  const s2 = Math.sqrt(u1);
  return [
    s1 * Math.sin(2 * Math.PI * u2),
    s1 * Math.cos(2 * Math.PI * u2),
    s2 * Math.sin(2 * Math.PI * u3),
    s2 * Math.cos(2 * Math.PI * u3),
  ];
}

/**
 * Un lancio. `index`/`total` servono solo a sparpagliare i punti di partenza
 * lungo il vassoio: i dadi si urtano comunque, ma non nascono uno dentro l'altro.
 */
export function rollThrow(rand: () => number, index: number, total: number): FreeThrow {
  const usable = TRAY.w - 2.2;
  const step = total > 1 ? usable / total : 0;
  const baseX = total > 1 ? -usable / 2 + step * (index + 0.5) : 0;

  const x = baseX + (rand() - 0.5) * PHYSICS.spawnSpread;
  const z = TRAY.z - TRAY.d * 0.22 + (rand() - 0.5) * PHYSICS.spawnSpread;
  const y = TRAY_FLOOR_Y + PHYSICS.spawnHeight + rand() * 0.8;

  return {
    position: [x, y, z],
    rotation: randomRotation(rand),
    // spinta in avanti verso il fondo del vassoio, come si butta un dado davvero
    linvel: [(rand() - 0.5) * 1.6, -1.5 - rand() * 1.8, 1.2 + rand() * 1.6],
    angvel: [(rand() - 0.5) * 30, (rand() - 0.5) * 30, (rand() - 0.5) * 30],
  };
}
