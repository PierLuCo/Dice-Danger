/**
 * Le quattro operazioni sul dado (§10.3).
 *
 * Le facce restano **sempre 6**. Non si aggiunge mai, si scambia.
 * L'indice della faccia è pubblico e stabile: nessuna operazione rimescola.
 */
import type { Die, Face, FaceIndex } from './types';
import { FRACTURE_STEPS, advance, face, upgradeOptions } from './faces';

export type SurgeryKind = 'potenziamento' | 'innesto' | 'incisione' | 'frattura';

export const SURGERY_NAME: Record<SurgeryKind, string> = {
  potenziamento: 'Potenziamento',
  innesto: 'Innesto',
  incisione: 'Incisione',
  frattura: 'Frattura',
};

export const SURGERY_DESC: Record<SurgeryKind, string> = {
  potenziamento: 'Sale di rank lungo l\'albero: ⚔2 → ⚔3.',
  innesto: 'Sostituisce una faccia con una presa dal pool.',
  incisione: 'Sposta una faccia da un indice a un altro. Il layout è potenza.',
  frattura: 'Distrugge una faccia (→ ∅) e in cambio un\'altra salta due rank.',
};

export const SURGERY_COST: Record<SurgeryKind, number> = {
  potenziamento: 35,
  innesto: 45,
  incisione: 20,
  frattura: 60,
};

function assertIndex(i: number): asserts i is FaceIndex {
  if (!Number.isInteger(i) || i < 0 || i > 5) throw new Error(`Indice faccia fuori range: ${i}`);
}

/** Potenziamento: la faccia sale di un rank. `toId` serve solo per il ∅, che biforca. */
export function potenziamento(die: Die, index: number, toId?: string): Die {
  assertIndex(index);
  const current = die.faces[index];
  const options = upgradeOptions(current);
  if (options.length === 0) throw new Error(`${current.label} è già in cima all'albero.`);
  const chosen = toId ? options.find((o) => o.id === toId) : options[0];
  if (!chosen) throw new Error(`${toId} non è un potenziamento di ${current.label}.`);
  die.faces[index] = { ...chosen };
  return die;
}

/** Innesto: sostituisce la faccia con una qualunque dal pool. */
export function innesto(die: Die, index: number, faceId: string): Die {
  assertIndex(index);
  die.faces[index] = { ...face(faceId) };
  return die;
}

/** Incisione: scambia due facce di posizione. Le facce restano sei. */
export function incisione(die: Die, from: number, to: number): Die {
  assertIndex(from);
  assertIndex(to);
  if (from === to) return die;
  const tmp = die.faces[from];
  die.faces[from] = die.faces[to];
  die.faces[to] = tmp;
  return die;
}

/** Frattura: sacrifichi una faccia (→ ∅) e un'altra salta `FRACTURE_STEPS` rank. */
export function frattura(die: Die, sacrifice: number, target: number): Die {
  assertIndex(sacrifice);
  assertIndex(target);
  if (sacrifice === target) throw new Error('La Frattura ha bisogno di due facce diverse.');
  if (die.faces[sacrifice].kind === 'empty') throw new Error('Non puoi spezzare un ∅: è già rotto.');
  die.faces[sacrifice] = { ...face('empty') };
  die.faces[target] = { ...advance(die.faces[target], FRACTURE_STEPS) };
  return die;
}

/** Le operazioni lecite su un dado, per la UI. */
export function legalSurgery(die: Die): Record<SurgeryKind, boolean> {
  return {
    potenziamento: die.faces.some((f) => upgradeOptions(f).length > 0),
    innesto: true,
    incisione: true,
    frattura: die.faces.some((f) => f.kind !== 'empty') && die.faces.some((f) => upgradeOptions(f).length > 0),
  };
}

export function describeFace(f: Face): string {
  return f.label;
}
