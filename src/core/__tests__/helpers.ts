import type { Ctx, Die, FaceIndex, FaceTuple, Loadout } from '../types';
import { face } from '../faces';
import { computeMods, makeCtx, startCombat, type CombatOpts } from '../combat';

/** Un dado costruito a mano, con le facce che servono al test. */
export function customDie(
  id: string,
  faceIds: string[],
  opts: { signature?: boolean; accessory?: string } = {},
): Die {
  const filled = [...faceIds];
  while (filled.length < 6) filled.push('empty');
  return {
    id,
    defId: 'test',
    name: id,
    faces: filled.slice(0, 6).map((f) => ({ ...face(f) })) as FaceTuple,
    isSignature: opts.signature ?? false,
    accessory: opts.accessory,
    tint: '#ffffff',
  };
}

/** Un dado con sei facce identiche: il tiro non conta più, solo l'assegnazione. */
export function monoDie(id: string, faceId: string, opts: { signature?: boolean; accessory?: string } = {}): Die {
  return customDie(id, Array(6).fill(faceId), opts);
}

export function bareLoadout(dice: Die[], patch: Partial<Loadout> = {}): Loadout {
  return {
    heroId: 'mercenario',
    dice,
    relics: [],
    evolutions: [],
    bonusRerolls: 0,
    bonusDraw: 0,
    maxHp: 20,
    hp: 20,
    level: 1,
    xp: 0,
    gold: 0,
    bankedRerolls: 0,
    ...patch,
  };
}

export interface Fixture {
  ctx: Ctx;
  loadout: Loadout;
}

export function fight(
  dice: Die[],
  enemyIds: string[] = ['slime'],
  patch: Partial<Loadout> = {},
  opts: Partial<CombatOpts> = {},
): Fixture {
  const loadout = bareLoadout(dice, patch);
  const state = startCombat(loadout, enemyIds, { seed: 12345, ...opts });
  return { ctx: makeCtx(state, loadout), loadout };
}

/** Forza il risultato del tiro: la fisica recita, i test anche. */
export function setRoll(ctx: Ctx, indices: number[]): void {
  const active = ctx.state.hand.filter((r) => !r.assigned);
  active.forEach((r, i) => {
    if (i < indices.length) r.faceIndex = indices[i] as FaceIndex;
  });
  computeMods(ctx);
}

/** Forza il tiro dado per dado: l'ordine della mano dipende dal sacchetto. */
export function setFaces(ctx: Ctx, map: Record<string, number>): void {
  for (const r of ctx.state.hand) {
    if (r.assigned) continue;
    const idx = map[r.dieId];
    if (idx !== undefined) r.faceIndex = idx as FaceIndex;
  }
  computeMods(ctx);
}

export function handUids(ctx: Ctx): string[] {
  return ctx.state.hand.filter((r) => !r.assigned).map((r) => r.uid);
}

export function enemyHp(ctx: Ctx, index = 0): number {
  return ctx.state.enemies[index].hp;
}
