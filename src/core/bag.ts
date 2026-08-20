/**
 * Il sacchetto: pesca, scarti, rimescolo.
 *
 * Nessun limite al numero di dadi posseduti — il costo di averne tanti è la
 * diluizione, non un divieto (§7).
 */
import type { CombatState, Die, Loadout } from './types';
import type { Rng } from './rng';

/** Un dado sta sempre in mano se è firma o ha l'accessorio Cera. */
export function isAlwaysInHand(die: Die): boolean {
  return die.isSignature || die.accessory === 'cera';
}

/** I dadi che finiscono nel sacchetto a inizio combattimento. */
export function bagDice(loadout: Loadout): Die[] {
  return loadout.dice.filter((d) => !isAlwaysInHand(d));
}

/** I dadi che ogni turno sono in mano d'ufficio. */
export function fixedHandDice(loadout: Loadout): Die[] {
  return loadout.dice.filter(isAlwaysInHand);
}

export function makeBag(loadout: Loadout, rng: Rng): string[] {
  return rng.shuffle(bagDice(loadout).map((d) => d.id));
}

/**
 * Pesca n id dal sacchetto. Quando è vuoto, gli scarti rientrano e si
 * rimescola. I dadi sigillati vengono saltati e restano nel sacchetto.
 */
export function draw(state: CombatState, n: number): string[] {
  const out: string[] = [];
  const skipped: string[] = [];

  while (out.length < n) {
    if (state.bag.length === 0) {
      if (state.discard.length === 0) break;
      state.bag = state.rng.shuffle(state.discard.slice());
      state.discard = [];
    }
    const id = state.bag.pop()!;
    if (state.sealed.includes(id)) {
      skipped.push(id);
      // Se restano solo dadi sigillati, meglio fermarsi che ciclare a vuoto.
      if (skipped.length > state.bag.length + state.discard.length) break;
      continue;
    }
    out.push(id);
  }

  // I sigillati tornano sul fondo: restano pescabili dal turno dopo.
  state.bag.unshift(...skipped);
  return out;
}

export function discardDie(state: CombatState, dieId: string, loadout: Loadout): void {
  const die = loadout.dice.find((d) => d.id === dieId);
  if (!die) return;
  if (isAlwaysInHand(die)) return; // firma e Cera non entrano mai negli scarti
  if (die.accessory === 'feltro') {
    // Feltro: torna subito nel sacchetto invece che negli scarti.
    state.bag.unshift(dieId);
    return;
  }
  state.discard.push(dieId);
}

/** Sacco Bucato: il dado torna nel sacchetto invece che negli scarti. */
export function returnToBag(state: CombatState, dieId: string, loadout: Loadout): void {
  const die = loadout.dice.find((d) => d.id === dieId);
  if (!die || isAlwaysInHand(die)) return;
  state.bag.unshift(dieId);
}

/** Quanti dadi restano prima del rimescolo. Serve alla UI. */
export function bagCounts(state: CombatState): { bag: number; discard: number } {
  return { bag: state.bag.length, discard: state.discard.length };
}
