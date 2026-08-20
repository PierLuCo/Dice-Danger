/**
 * Struttura della run (§12).
 * 3 piani × (5 combattimenti + 1 boss) ≈ 18 fight, 25-35 minuti.
 */
import type {
  CombatState,
  Die,
  Face,
  FaceIndex,
  Loadout,
  MapNode,
  NodeKind,
  RunState,
} from './types';
import { makeRng, type Rng } from './rng';
import { FIGHTS_PER_FLOOR, FLOORS, HP_PER_LEVEL, XP_PER_LEVEL } from './constants';
import { HEROES } from './heroes';
import { DICE, REWARD_DICE, makeDie } from './dice';
import { ACCESSORY_LIST } from './accessories';
import { RELIC_LIST, RELICS } from './relics';
import { ENEMY_LIST, bossPoolForFloor, BOSS_MODIFIER_FOR } from './enemies';
import { EVOLUTIONS, evolutionChoices } from './evolutions';
import { upgradeOptions, GRAFT_POOL } from './faces';
import { everyHook } from './hooks';
import { makeCtx } from './combat';
import { potenziamento, innesto, incisione, frattura } from './surgery';

// ─────────────────────────────────────────────────────────────
// Loadout
// ─────────────────────────────────────────────────────────────

export function makeLoadout(heroId: string): Loadout {
  const hero = HEROES[heroId];
  if (!hero) throw new Error(`Eroe sconosciuto: ${heroId}`);
  const dice: Die[] = [
    makeDie(hero.signatureDieId, { signature: true }),
    ...hero.startingDiceIds.map((id) => makeDie(id)),
  ];
  return {
    heroId,
    dice,
    relics: [],
    evolutions: [],
    bonusRerolls: 0,
    bonusDraw: 0,
    maxHp: hero.hp,
    hp: hero.hp,
    level: 1,
    xp: 0,
    gold: 0,
    bankedRerolls: 0,
  };
}

// ─────────────────────────────────────────────────────────────
// Mappa
// ─────────────────────────────────────────────────────────────

/** Piano lineare con biforcazione a 2 rami ogni 2 nodi (§12). */
function buildFloor(floor: number, rng: Rng, nodes: Record<string, MapNode>): { entry: string[]; boss: string } {
  const columns: string[][] = [];

  for (let depth = 0; depth < FIGHTS_PER_FLOOR; depth++) {
    const forked = depth % 2 === 0 && depth > 0;
    const kinds: NodeKind[] = forked ? forkKinds(depth, rng) : [singleKind(depth, rng)];
    const col: string[] = [];
    kinds.forEach((kind, i) => {
      const id = `f${floor}d${depth}n${i}`;
      nodes[id] = {
        id,
        kind,
        floor,
        depth,
        next: [],
        enemyDefIds: kind === 'shop' || kind === 'rest' ? [] : encounter(floor, kind === 'elite', rng),
        cleared: false,
      };
      col.push(id);
    });
    columns.push(col);
  }

  const bossPool = bossPoolForFloor(floor);
  const bossDefId = bossPool[rng.int(bossPool.length)];
  const bossId = `f${floor}boss`;
  nodes[bossId] = {
    id: bossId,
    kind: 'boss',
    floor,
    depth: FIGHTS_PER_FLOOR,
    next: [],
    enemyDefIds: [bossDefId],
    bossModifierId: BOSS_MODIFIER_FOR[bossDefId],
    cleared: false,
  };
  columns.push([bossId]);

  for (let i = 0; i < columns.length - 1; i++) {
    for (const from of columns[i]) nodes[from].next = columns[i + 1].slice();
  }

  return { entry: columns[0], boss: bossId };
}

function singleKind(depth: number, rng: Rng): NodeKind {
  if (depth === 0) return 'combat';
  return rng.chance(0.25) ? 'elite' : 'combat';
}

function forkKinds(depth: number, rng: Rng): NodeKind[] {
  const pool: NodeKind[][] = [
    ['combat', 'shop'],
    ['combat', 'rest'],
    ['elite', 'shop'],
    ['elite', 'rest'],
    ['combat', 'elite'],
  ];
  const chosen = pool[rng.int(pool.length)];
  void depth;
  return rng.chance(0.5) ? chosen : [chosen[1], chosen[0]];
}

function encounter(floor: number, elite: boolean, rng: Rng): string[] {
  const tierMax = Math.min(3, floor);
  const tierMin = floor >= 3 ? 2 : 1;
  const pool = ENEMY_LIST.filter(
    (e) => !e.id.startsWith('boss') && e.tier <= tierMax && e.tier >= tierMin && !e.elite,
  );
  const elites = ENEMY_LIST.filter((e) => e.elite && e.tier <= tierMax);

  if (elite && elites.length > 0) {
    const boss = rng.pick(elites);
    const extra = rng.int(2);
    return [boss.id, ...Array.from({ length: extra }, () => rng.pick(pool).id)];
  }

  const count = floor === 1 ? rng.range(1, 2) : floor === 2 ? rng.range(2, 3) : rng.range(2, 4);
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(rng.pick(pool).id);
  // Uno sciame è uno sciame: se esce, esce in tre.
  if (out.length === 1 && out[0] === 'sciame') return ['sciame', 'sciame', 'sciame'];
  return out;
}

export function newRun(seed: number, heroId: string): RunState {
  const rng = makeRng(seed);
  const nodes: Record<string, MapNode> = {};
  let previousBoss: string | null = null;

  for (let floor = 1; floor <= FLOORS; floor++) {
    const { entry, boss } = buildFloor(floor, rng, nodes);
    if (previousBoss) nodes[previousBoss].next = entry;
    previousBoss = boss;
  }

  const firstFloorEntry = Object.values(nodes)
    .filter((n) => n.floor === 1 && n.depth === 0)
    .map((n) => n.id);

  return {
    seed,
    loadout: makeLoadout(heroId),
    nodes,
    currentNodeId: '',
    available: firstFloorEntry,
    floor: 1,
    fightsWon: 0,
    status: 'inProgress',
    rngState: rng.state,
    history: [],
  };
}

/** L'RNG della run, ripreso dallo stato salvato: la run è riproducibile. */
export function runRng(run: RunState): Rng {
  const rng = makeRng(run.rngState);
  return rng;
}

export function commitRng(run: RunState, rng: Rng): void {
  run.rngState = rng.state;
}

// ─────────────────────────────────────────────────────────────
// Scala degli HP
// ─────────────────────────────────────────────────────────────

const FLOOR_HP_SCALE = [1, 1.9, 3.0];
const BOSS_HP_SCALE = [0.55, 1.3, 2.6];

export function hpScaleFor(node: MapNode): number {
  const i = Math.max(0, Math.min(2, node.floor - 1));
  if (node.kind === 'boss') return BOSS_HP_SCALE[i];
  const base = FLOOR_HP_SCALE[i];
  return node.kind === 'elite' ? base * 1.6 : base;
}

// ─────────────────────────────────────────────────────────────
// Movimento
// ─────────────────────────────────────────────────────────────

export function enterNode(run: RunState, nodeId: string): MapNode {
  if (!run.available.includes(nodeId)) throw new Error(`Nodo non raggiungibile: ${nodeId}`);
  run.currentNodeId = nodeId;
  run.history.push(nodeId);
  const node = run.nodes[nodeId];
  run.floor = node.floor;
  return node;
}

export function clearNode(run: RunState): void {
  const node = run.nodes[run.currentNodeId];
  if (!node) return;
  node.cleared = true;
  run.available = node.next.slice();
  if (run.available.length === 0) run.status = 'won';
}

// ─────────────────────────────────────────────────────────────
// Fine combattimento
// ─────────────────────────────────────────────────────────────

export interface CombatOutcome {
  won: boolean;
  goldEarned: number;
  leveledUp: boolean;
}

export function finishCombat(run: RunState, state: CombatState): CombatOutcome {
  const ctx = makeCtx(state, run.loadout);
  for (const h of everyHook(ctx)) h.onCombatEnd?.(ctx);

  const lo = run.loadout;
  // Il ♥ Vigore alza gli HP massimi in modo permanente: va riportato nella run.
  lo.maxHp = state.hero.maxHp;
  lo.hp = Math.max(0, Math.min(state.hero.maxHp, state.hero.hp));
  if (!lo.relics.includes('clessidraFerro')) lo.bankedRerolls = 0;

  if (state.phase !== 'won') {
    run.status = 'dead';
    return { won: false, goldEarned: 0, leveledUp: false };
  }

  const node = run.nodes[run.currentNodeId];
  const gold = node?.kind === 'boss' ? 120 : node?.kind === 'elite' ? 70 : 40;
  lo.gold += gold;
  run.fightsWon += 1;

  // XP e livelli: automatico, zero decisioni. È il metronomo della curva.
  lo.xp += 1;
  let leveled = false;
  while (lo.xp >= XP_PER_LEVEL) {
    lo.xp -= XP_PER_LEVEL;
    lo.level += 1;
    lo.maxHp += HP_PER_LEVEL;
    lo.hp = lo.maxHp;
    leveled = true;
  }

  return { won: true, goldEarned: gold, leveledUp: leveled };
}

// ─────────────────────────────────────────────────────────────
// Ricompense: 1 scelta su 3 dopo ogni combattimento
// ─────────────────────────────────────────────────────────────

export type Reward =
  | { kind: 'upgradeFace'; dieId: string; faceIndex: FaceIndex; toFaceId: string; label: string; desc: string }
  | { kind: 'newDie'; defId: string; label: string; desc: string }
  | { kind: 'relic'; relicId: string; label: string; desc: string }
  | { kind: 'accessory'; accessoryId: string; label: string; desc: string }
  | { kind: 'gold'; amount: number; label: string; desc: string };

function upgradeReward(run: RunState, rng: Rng): Reward | null {
  const candidates: { die: Die; index: FaceIndex; to: Face }[] = [];
  for (const die of run.loadout.dice) {
    die.faces.forEach((f, i) => {
      for (const opt of upgradeOptions(f)) {
        candidates.push({ die, index: i as FaceIndex, to: opt });
      }
    });
  }
  if (candidates.length === 0) return null;
  const c = rng.pick(candidates);
  return {
    kind: 'upgradeFace',
    dieId: c.die.id,
    faceIndex: c.index,
    toFaceId: c.to.id,
    label: `${c.die.name}: ${c.die.faces[c.index].label} → ${c.to.label}`,
    desc: `Potenzia la faccia all'indice ${c.index}.`,
  };
}

function dieReward(rng: Rng, floor: number): Reward {
  const weights: Record<string, number> = floor === 1
    ? { common: 6, uncommon: 3, rare: 1, legendary: 0 }
    : floor === 2
      ? { common: 3, uncommon: 5, rare: 3, legendary: 1 }
      : { common: 1, uncommon: 4, rare: 5, legendary: 3 };
  const pool = REWARD_DICE.filter((d) => (weights[d.rarity] ?? 0) > 0);
  const def = weightedPick(pool, (d) => weights[d.rarity] ?? 0, rng);
  return { kind: 'newDie', defId: def.id, label: def.name, desc: def.profile };
}

function trinketReward(run: RunState, rng: Rng, floor: number): Reward {
  const owned = new Set(run.loadout.relics);
  const relics = RELIC_LIST.filter((r) => !owned.has(r.id));
  const wantRelic = relics.length > 0 && rng.chance(0.55);
  if (wantRelic) {
    const weights: Record<string, number> = floor === 1
      ? { common: 6, uncommon: 3, rare: 1, legendary: 0 }
      : floor === 2
        ? { common: 3, uncommon: 4, rare: 3, legendary: 1 }
        : { common: 1, uncommon: 3, rare: 4, legendary: 3 };
    const pool = relics.filter((r) => (weights[r.rarity] ?? 0) > 0);
    if (pool.length > 0) {
      const r = weightedPick(pool, (x) => weights[x.rarity] ?? 0, rng);
      return { kind: 'relic', relicId: r.id, label: r.name, desc: r.desc };
    }
  }
  const acc = rng.pick(ACCESSORY_LIST);
  return { kind: 'accessory', accessoryId: acc.id, label: acc.name, desc: acc.desc };
}

function weightedPick<T>(items: readonly T[], weight: (t: T) => number, rng: Rng): T {
  const total = items.reduce((s, x) => s + weight(x), 0);
  let roll = rng() * total;
  for (const item of items) {
    roll -= weight(item);
    if (roll <= 0) return item;
  }
  return items[items.length - 1];
}

/** Le tre scelte post-combattimento: potenziamento / dado / accessorio-reliquia. */
export function rewardChoices(run: RunState, rng: Rng): Reward[] {
  const out: Reward[] = [];
  const up = upgradeReward(run, rng);
  out.push(up ?? { kind: 'gold', amount: 30, label: '30 oro', desc: 'Non c\'è più niente da potenziare.' });
  out.push(dieReward(rng, run.floor));
  out.push(trinketReward(run, rng, run.floor));
  return out;
}

/**
 * Applica una ricompensa. `dieId` serve solo per gli accessori: la UI chiede
 * su quale dado montarli.
 */
export function applyReward(run: RunState, reward: Reward, opts: { dieId?: string } = {}): void {
  const lo = run.loadout;
  switch (reward.kind) {
    case 'upgradeFace': {
      const die = lo.dice.find((d) => d.id === reward.dieId);
      if (die) potenziamento(die, reward.faceIndex, reward.toFaceId);
      break;
    }
    case 'newDie':
      lo.dice.push(makeDie(reward.defId));
      break;
    case 'relic': {
      if (lo.relics.includes(reward.relicId)) break;
      lo.relics.push(reward.relicId);
      RELICS[reward.relicId]?.onAcquire?.(lo);
      break;
    }
    case 'accessory': {
      const die = opts.dieId ? lo.dice.find((d) => d.id === opts.dieId) : lo.dice[0];
      if (die) die.accessory = reward.accessoryId;
      break;
    }
    case 'gold':
      lo.gold += reward.amount;
      break;
  }
}

// ─────────────────────────────────────────────────────────────
// Riposo
// ─────────────────────────────────────────────────────────────

export type RestChoice = 'heal' | 'upgrade' | 'remove';

export function rest(run: RunState, choice: RestChoice, opts: { dieId?: string; faceIndex?: FaceIndex } = {}): void {
  const lo = run.loadout;
  if (choice === 'heal') {
    lo.hp = Math.min(lo.maxHp, lo.hp + Math.max(3, Math.ceil(lo.maxHp * 0.35)));
    return;
  }
  if (choice === 'upgrade' && opts.dieId && opts.faceIndex !== undefined) {
    const die = lo.dice.find((d) => d.id === opts.dieId);
    if (die) potenziamento(die, opts.faceIndex);
    return;
  }
  if (choice === 'remove' && opts.dieId) {
    const i = lo.dice.findIndex((d) => d.id === opts.dieId);
    // Il dado firma non si toglie: è l'ancoraggio della build.
    if (i >= 0 && !lo.dice[i].isSignature) lo.dice.splice(i, 1);
  }
}

// ─────────────────────────────────────────────────────────────
// Negozio
// ─────────────────────────────────────────────────────────────

export type ShopItem =
  | { id: string; kind: 'die'; defId: string; label: string; desc: string; price: number }
  | { id: string; kind: 'relic'; relicId: string; label: string; desc: string; price: number }
  | { id: string; kind: 'accessory'; accessoryId: string; label: string; desc: string; price: number }
  | { id: string; kind: 'surgery'; op: 'potenziamento' | 'innesto' | 'incisione' | 'frattura'; label: string; desc: string; price: number };

const RARITY_PRICE: Record<string, number> = {
  starter: 30, common: 45, uncommon: 70, rare: 110, legendary: 170,
};

export function stockShop(run: RunState, rng: Rng): ShopItem[] {
  const out: ShopItem[] = [];
  const diceOffer = rng.sample(REWARD_DICE, 3);
  diceOffer.forEach((d, i) =>
    out.push({ id: `die${i}`, kind: 'die', defId: d.id, label: d.name, desc: d.profile, price: RARITY_PRICE[d.rarity] }),
  );

  const owned = new Set(run.loadout.relics);
  const relics = rng.sample(RELIC_LIST.filter((r) => !owned.has(r.id)), 2);
  relics.forEach((r, i) =>
    out.push({ id: `relic${i}`, kind: 'relic', relicId: r.id, label: r.name, desc: r.desc, price: RARITY_PRICE[r.rarity] }),
  );

  const accs = rng.sample(ACCESSORY_LIST, 2);
  accs.forEach((a, i) =>
    out.push({ id: `acc${i}`, kind: 'accessory', accessoryId: a.id, label: a.name, desc: a.desc, price: 55 }),
  );

  out.push({ id: 'op-incisione', kind: 'surgery', op: 'incisione', label: 'Incisione', desc: 'Sposta una faccia da un indice a un altro.', price: 20 });
  out.push({ id: 'op-innesto', kind: 'surgery', op: 'innesto', label: 'Innesto', desc: 'Sostituisce una faccia con una dal pool.', price: 45 });
  out.push({ id: 'op-frattura', kind: 'surgery', op: 'frattura', label: 'Frattura', desc: 'Distrugge una faccia per farne saltare un\'altra di due rank.', price: 60 });
  return out;
}

export interface SurgeryArgs {
  dieId: string;
  faceIndex?: FaceIndex;
  otherIndex?: FaceIndex;
  faceId?: string;
  toFaceId?: string;
}

export function buy(run: RunState, item: ShopItem, args: Partial<SurgeryArgs> & { dieId?: string } = {}): boolean {
  const lo = run.loadout;
  if (lo.gold < item.price) return false;

  switch (item.kind) {
    case 'die':
      lo.dice.push(makeDie(item.defId));
      break;
    case 'relic':
      if (lo.relics.includes(item.relicId)) return false;
      lo.relics.push(item.relicId);
      RELICS[item.relicId]?.onAcquire?.(lo);
      break;
    case 'accessory': {
      const die = lo.dice.find((d) => d.id === args.dieId);
      if (!die) return false;
      die.accessory = item.accessoryId;
      break;
    }
    case 'surgery': {
      const die = lo.dice.find((d) => d.id === args.dieId);
      if (!die || args.faceIndex === undefined) return false;
      try {
        if (item.op === 'potenziamento') potenziamento(die, args.faceIndex, args.toFaceId);
        else if (item.op === 'innesto') innesto(die, args.faceIndex, args.faceId ?? 'dmg2');
        else if (item.op === 'incisione') incisione(die, args.faceIndex, args.otherIndex ?? args.faceIndex);
        else frattura(die, args.faceIndex, args.otherIndex ?? 0);
      } catch {
        return false;
      }
      break;
    }
  }

  lo.gold -= item.price;
  return true;
}

/** Le facce che l'Innesto può offrire a questo piano. */
export function graftOffer(floor: number, rng: Rng): string[] {
  const pool = floor === 1
    ? [...GRAFT_POOL.common, ...GRAFT_POOL.uncommon]
    : floor === 2
      ? [...GRAFT_POOL.common, ...GRAFT_POOL.uncommon, ...GRAFT_POOL.rare]
      : [...GRAFT_POOL.uncommon, ...GRAFT_POOL.rare, ...GRAFT_POOL.legendary];
  return rng.sample(pool, 4);
}

// ─────────────────────────────────────────────────────────────
// Evoluzione di classe (dopo ogni boss)
// ─────────────────────────────────────────────────────────────

export function evolutionOffer(run: RunState, rng: Rng): string[] {
  const options = evolutionChoices(run.loadout.heroId, run.loadout.evolutions);
  return rng.sample(options, 2).map((e) => e.id);
}

export function applyEvolution(run: RunState, evolutionId: string): void {
  const evo = EVOLUTIONS[evolutionId];
  if (!evo || run.loadout.evolutions.includes(evolutionId)) return;
  run.loadout.evolutions.push(evolutionId);
  run.loadout.bonusRerolls += evo.bonusRerolls ?? 0;
  run.loadout.bonusDraw += evo.bonusDraw ?? 0;
  if (evo.rewrite) for (const die of run.loadout.dice) evo.rewrite(die);
}

// ─────────────────────────────────────────────────────────────
// Statistiche
// ─────────────────────────────────────────────────────────────

export function totalFights(): number {
  return FLOORS * (FIGHTS_PER_FLOOR + 1);
}

export const CATALOG_SIZES = {
  dice: DICE.length,
  relics: RELIC_LIST.length,
  accessories: ACCESSORY_LIST.length,
  enemies: ENEMY_LIST.length,
};
