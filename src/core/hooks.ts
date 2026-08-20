/**
 * Registro degli hook attivi.
 *
 * `resolve.ts` e `combat.ts` non conoscono nessun id di contenuto: chiedono
 * qui la lista di hook e la percorrono in ordine. L'ordine è deterministico
 * (eroe → evoluzioni → reliquie → boss modifier → accessori) perché il bot di
 * simulazione deve dare sempre lo stesso risultato.
 */
import type { Ctx, Hooks, RolledDie } from './types';
import { HEROES } from './heroes';
import { EVOLUTIONS } from './evolutions';
import { RELICS } from './relics';
import { ACCESSORIES } from './accessories';
import { BOSS_MODIFIERS } from './bossModifiers';

export function globalHooks(ctx: Ctx): Hooks[] {
  const out: Hooks[] = [];
  const hero = HEROES[ctx.loadout.heroId];
  if (hero) out.push(hero);
  for (const id of ctx.loadout.evolutions) {
    const evo = EVOLUTIONS[id];
    if (evo) out.push(evo);
  }
  for (const id of ctx.loadout.relics) {
    const relic = RELICS[id];
    if (relic) out.push(relic);
  }
  const bossId = ctx.state.bossModifierId;
  if (bossId) {
    const boss = BOSS_MODIFIERS[bossId];
    if (boss) out.push(boss);
  }
  return out;
}

/** Gli hook dell'accessorio montato su un dado specifico. */
export function dieHooks(ctx: Ctx, dieId: string): Hooks[] {
  const die = ctx.die(dieId);
  if (!die?.accessory) return [];
  const acc = ACCESSORIES[die.accessory];
  return acc ? [acc] : [];
}

/** Hook per-dado su un dado in mano. */
export function rolledHooks(ctx: Ctx, r: RolledDie): Hooks[] {
  return dieHooks(ctx, r.dieId);
}

/** Global + accessori di tutti i dadi posseduti (per gli hook di turno). */
export function everyHook(ctx: Ctx): Hooks[] {
  const out = globalHooks(ctx);
  const seen = new Set<string>();
  for (const die of ctx.loadout.dice) {
    if (!die.accessory || seen.has(die.accessory)) continue;
    seen.add(die.accessory);
    const acc = ACCESSORIES[die.accessory];
    if (acc) out.push(acc);
  }
  return out;
}
