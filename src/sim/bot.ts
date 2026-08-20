/**
 * Il bot di simulazione (§13).
 *
 * Non è opzionale: con moltiplicatori componibili il bilanciamento a mano è
 * impossibile. Gioca run intere con euristiche semplici — massimizza il danno,
 * si copre se l'intento supera gli HP — e non ha nessuna informazione
 * privilegiata: legge solo quello che legge il giocatore.
 */
import {
  assign,
  currentIntent,
  endTurn,
  legalTargets,
  makeCtx,
  reroll,
  startCombat,
} from '../core/combat';
import type { Ctx, Face, RolledDie, RunState } from '../core/types';
import { HERO_ID } from '../core/types';
import { effectiveFace, getStatus } from '../core/resolve';
import { makeRng, type Rng } from '../core/rng';
import {
  applyEvolution,
  applyReward,
  buy,
  clearNode,
  enterNode,
  evolutionOffer,
  finishCombat,
  hpScaleFor,
  newRun,
  rest,
  rewardChoices,
  stockShop,
  type Reward,
} from '../core/run';

export type Strategy = 'damage' | 'defense' | 'combo' | 'mass';
export const STRATEGIES: Strategy[] = ['damage', 'defense', 'combo', 'mass'];

export interface BotOptions {
  heroId: string;
  seed: number;
  strategy?: Strategy;
  /** taglia i turni infiniti: un combattimento che non finisce è un bug. */
  maxTurnsPerFight?: number;
}

export interface RunResult {
  seed: number;
  heroId: string;
  strategy: Strategy;
  won: boolean;
  fightsWon: number;
  floorReached: number;
  turns: number;
  totalDamage: number;
  damagePerTurn: number;
  biggestHit: number;
  chainCaps: number;
  overflow: boolean;
  level: number;
  maxHp: number;
  diceCount: number;
  relics: string[];
  evolutions: string[];
  dice: string[];
  killedBy: string;
}

// ─────────────────────────────────────────────────────────────
// Valutazione di una faccia
// ─────────────────────────────────────────────────────────────

/** Danno in arrivo il prossimo turno nemico, per decidere se coprirsi. */
export function incomingDamage(ctx: Ctx): number {
  let total = 0;
  for (const e of ctx.state.enemies) {
    if (!e.alive || getStatus(e, 'freeze') > 0) continue;
    const eff = currentIntent(e).effect;
    if (eff.kind === 'attack') total += eff.value * (eff.times ?? 1);
  }
  return total;
}

interface Need {
  /** quanto serve difendersi, 0..1 */
  defense: number;
  missingHp: number;
  remainingDamageDice: number;
}

function assess(ctx: Ctx): Need {
  const st = ctx.state;
  const incoming = incomingDamage(ctx);
  const buffer = st.hero.hp + st.hero.shield;
  const defense = buffer <= 0 ? 1 : Math.max(0, Math.min(1.5, incoming / buffer));
  const remainingDamageDice = st.hand.filter(
    (r) => !r.assigned && effectiveFace(ctx, r).kind === 'damage',
  ).length;
  return { defense, missingHp: st.hero.maxHp - st.hero.hp, remainingDamageDice };
}

/** Stima grossolana del moltiplicatore che questo dado prenderebbe adesso. */
function estimateMult(ctx: Ctx, r: RolledDie, targetId: string): number {
  const st = ctx.state;
  let mult = 1;
  if (st.turnMods.straight) mult *= 3;
  if (st.turnMods.pairUids.includes(r.uid)) mult *= 2;
  const chain = st.targetChain;
  if (chain && chain.targetId === targetId) mult *= chain.count + 1;
  const enemy = ctx.enemy(targetId);
  if (enemy) {
    const marks = getStatus(enemy, 'mark');
    if (marks > 0) mult *= Math.pow(1.5, marks);
  }
  return mult;
}

/** Quanto vale assegnare questo dado a questo bersaglio, adesso. */
function scoreAssignment(ctx: Ctx, r: RolledDie, targetId: string, need: Need): number {
  const f = effectiveFace(ctx, r);
  return scoreFace(ctx, f, r, targetId, need);
}

function scoreFace(ctx: Ctx, f: Face, r: RolledDie, targetId: string, need: Need): number {
  const st = ctx.state;
  const enemy = ctx.enemy(targetId);

  switch (f.kind) {
    case 'damage': {
      if (!enemy) return 0;
      const mult = estimateMult(ctx, r, targetId);
      const raw = Math.max(0, (f.value + st.turnMods.catalyst + st.stored) * mult - enemy.armor);
      const useful = Math.min(raw, enemy.hp);
      // uccidere è meglio che spalmare: un nemico morto non attacca più
      const killBonus = raw >= enemy.hp ? 6 : 0;
      const targets = f.targets === 'all' ? ctx.state.enemies.filter((e) => e.alive).length
        : f.targets === 2 ? 2 : 1;
      return useful * targets + killBonus + riderValue(f, need);
    }
    case 'poison':
      // raddoppia ogni turno: vale molto più del suo valore nominale
      return enemy ? f.value * 3.5 + riderValue(f, need) : 0;
    case 'burn':
      return enemy ? f.value * 1.8 + riderValue(f, need) : 0;
    case 'freeze': {
      if (!enemy) return 0;
      const eff = currentIntent(enemy).effect;
      const threat = eff.kind === 'attack' ? eff.value * (eff.times ?? 1) : 1;
      return threat * 1.5;
    }
    case 'mark':
      return enemy && need.remainingDamageDice > 0 ? 3 * f.value : 0.5;
    case 'shield':
      return f.value * (0.4 + need.defense * 2.2) + riderValue(f, need);
    case 'heal':
      return Math.min(f.value, need.missingHp) * (0.8 + need.defense);
    case 'thorns':
      return f.value * need.defense;
    case 'vigor':
      // sui trash fight la giochi sempre, sul boss mai
      return need.defense < 0.4 ? f.value * 2.2 : 0.2;
    case 'reroll':
      return st.rerolls < 2 ? f.value * 2 : f.value * 0.8;
    case 'catalyst':
      return need.remainingDamageDice * f.value * 1.4;
    case 'store':
      return f.value * 0.9;
    case 'echo': {
      const last = st.lastAssignment;
      if (!last) return 0;
      return scoreFace(ctx, last.face, r, last.targetId, need) * f.value * 0.9;
    }
    case 'omen':
      return 1.2;
    case 'anchor':
      return 1.0;
    case 'barter':
      return 1.5;
    case 'wild':
      return 0; // gestito a parte
    case 'empty':
      return 0;
    default:
      return 0;
  }
}

function riderValue(f: Face, need: Need): number {
  if (!f.rider) return 0;
  switch (f.rider.kind) {
    case 'poison': return f.rider.value * 3;
    case 'burn': return f.rider.value * 1.6;
    case 'mark': return f.rider.value * 2;
    case 'shield': return f.rider.value * (0.4 + need.defense);
    case 'thorns': return f.rider.value * need.defense;
    default: return f.rider.value;
  }
}

// ─────────────────────────────────────────────────────────────
// Il turno
// ─────────────────────────────────────────────────────────────

interface Move {
  uid: string;
  targetId: string;
  score: number;
  wildUid?: string;
  sacrificeUid?: string;
  anchorUid?: string;
}

function bestMoves(ctx: Ctx): Move[] {
  const need = assess(ctx);
  const out: Move[] = [];
  const active = ctx.state.hand.filter((r) => !r.assigned);

  for (const r of active) {
    const f = effectiveFace(ctx, r);

    if (f.kind === 'wild') {
      for (const src of active) {
        if (src.uid === r.uid) continue;
        const copied = effectiveFace(ctx, src);
        if (copied.kind === 'wild') continue;
        for (const t of legalTargets(ctx, r.uid, { wildUid: src.uid })) {
          out.push({ uid: r.uid, targetId: t, wildUid: src.uid, score: scoreFace(ctx, copied, r, t, need) });
        }
      }
      continue;
    }

    const extra: Partial<Move> = {};
    if (f.kind === 'barter') {
      // sacrifica il dado peggiore
      const worst = worstOther(ctx, r.uid, need);
      if (!worst) continue;
      extra.sacrificeUid = worst;
    }
    if (f.kind === 'anchor') {
      const best = bestOther(ctx, r.uid, need);
      if (!best) continue;
      extra.anchorUid = best;
    }

    for (const t of legalTargets(ctx, r.uid, extra)) {
      out.push({ uid: r.uid, targetId: t, score: scoreAssignment(ctx, r, t, need), ...extra });
    }
  }

  return out.sort((a, b) => b.score - a.score);
}

function worstOther(ctx: Ctx, selfUid: string, need: Need): string | undefined {
  const others = ctx.state.hand.filter((r) => !r.assigned && r.uid !== selfUid);
  if (others.length === 0) return undefined;
  let worst = others[0];
  let worstScore = Infinity;
  for (const r of others) {
    const s = scoreFace(ctx, effectiveFace(ctx, r), r, HERO_ID, need);
    if (s < worstScore) { worstScore = s; worst = r; }
  }
  return worst.uid;
}

function bestOther(ctx: Ctx, selfUid: string, need: Need): string | undefined {
  const others = ctx.state.hand.filter((r) => !r.assigned && r.uid !== selfUid);
  if (others.length === 0) return undefined;
  let best = others[0];
  let bestScore = -Infinity;
  for (const r of others) {
    const s = scoreFace(ctx, effectiveFace(ctx, r), r, HERO_ID, need);
    if (s > bestScore) { bestScore = s; best = r; }
  }
  return best.uid;
}

/** Quanto vale la mano attuale: serve solo a decidere se rilanciare. */
function handValue(ctx: Ctx): number {
  const need = assess(ctx);
  let total = 0;
  for (const r of ctx.state.hand) {
    if (r.assigned) continue;
    const f = effectiveFace(ctx, r);
    const target = ctx.state.enemies.find((e) => e.alive)?.id ?? HERO_ID;
    total += Math.max(0, scoreFace(ctx, f, r, target, need));
  }
  return total;
}

function playTurn(ctx: Ctx): void {
  const st = ctx.state;

  // 1. rilancia finché la mano fa schifo (e senza sprecare l'ultima carica sul boss)
  let rerollsUsed = 0;
  while (st.rerolls > 0 && rerollsUsed < 3) {
    const active = st.hand.filter((r) => !r.assigned);
    if (active.length === 0) break;
    const empties = active.filter((r) => effectiveFace(ctx, r).kind === 'empty').length;
    const value = handValue(ctx);
    const bad = empties / active.length >= 0.34 || value < active.length * 1.6;
    if (!bad) break;
    if (!reroll(ctx)) break;
    rerollsUsed += 1;
  }

  // 2. assegna uno alla volta, rivalutando dopo ogni dado
  //    (L'Esattore scarta il primo: gli si dà il peggiore)
  const feedWorstFirst = st.bossModifierId === 'esattore';
  let guard = 0;
  while (st.phase === 'assign' && guard++ < 80) {
    const moves = bestMoves(ctx);
    if (moves.length === 0) break;
    const move = feedWorstFirst && st.assignedThisTurn === 0
      ? moves[moves.length - 1]
      : moves[0];
    const res = assign(ctx, move.uid, move.targetId, {
      wildUid: move.wildUid,
      sacrificeUid: move.sacrificeUid,
      anchorUid: move.anchorUid,
    });
    if (!res.ok) {
      // mossa illecita (Metronomo): prova la successiva, poi arrenditi
      const alt = moves.find((m) => m !== move && assign(ctx, m.uid, m.targetId, {
        wildUid: m.wildUid, sacrificeUid: m.sacrificeUid, anchorUid: m.anchorUid,
      }).ok);
      if (!alt) break;
    }
  }

  if (st.phase === 'assign') endTurn(ctx);
}

export interface CombatStats {
  turns: number;
  damage: number;
  biggestHit: number;
  chainCaps: number;
  overflow: boolean;
  won: boolean;
}

export function playCombat(ctx: Ctx, maxTurns = 40): CombatStats {
  let guard = 0;
  while (ctx.state.phase === 'assign' && guard++ < maxTurns) playTurn(ctx);
  const st = ctx.state;
  return {
    turns: st.turn,
    damage: st.totalDamage,
    biggestHit: st.biggestHit,
    chainCaps: st.log.filter((l) => l.t === 'chainCap').length,
    overflow: st.overflowed,
    won: st.phase === 'won',
  };
}

// ─────────────────────────────────────────────────────────────
// Scelte fuori dal combattimento
// ─────────────────────────────────────────────────────────────

function choosePath(run: RunState, rng: Rng): string {
  const lo = run.loadout;
  const hpRatio = lo.hp / Math.max(1, lo.maxHp);
  let best = run.available[0];
  let bestScore = -Infinity;
  for (const id of run.available) {
    const node = run.nodes[id];
    let score = 0;
    switch (node.kind) {
      case 'rest': score = hpRatio < 0.6 ? 10 : 2; break;
      case 'shop': score = lo.gold >= 80 ? 8 : 3; break;
      case 'elite': score = hpRatio > 0.7 ? 6 : 1.5; break;
      case 'combat': score = 5; break;
      case 'boss': score = 5; break;
    }
    score += rng() * 0.5;
    if (score > bestScore) { bestScore = score; best = id; }
  }
  return best;
}

const REWARD_WEIGHT: Record<Strategy, Record<Reward['kind'], number>> = {
  damage: { upgradeFace: 3, newDie: 2, relic: 4, accessory: 2, gold: 1 },
  defense: { upgradeFace: 3.5, newDie: 1.5, relic: 3.5, accessory: 2, gold: 1 },
  combo: { upgradeFace: 2, newDie: 2, relic: 5, accessory: 3, gold: 1 },
  mass: { upgradeFace: 1.5, newDie: 5, relic: 3, accessory: 2, gold: 1 },
};

function pickReward(choices: Reward[], strategy: Strategy, rng: Rng): Reward {
  let best = choices[0];
  let bestScore = -Infinity;
  for (const c of choices) {
    const score = REWARD_WEIGHT[strategy][c.kind] + rng() * 0.4;
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best;
}

function doShop(run: RunState, rng: Rng, strategy: Strategy): void {
  const items = stockShop(run, rng);
  const order = strategy === 'mass'
    ? ['die', 'relic', 'accessory', 'surgery']
    : ['relic', 'die', 'surgery', 'accessory'];
  for (const kind of order) {
    for (const item of items) {
      if (item.kind !== kind) continue;
      if (run.loadout.gold < item.price) continue;
      const die = run.loadout.dice[rng.int(run.loadout.dice.length)];
      buy(run, item, { dieId: die.id, faceIndex: 0, otherIndex: 5, faceId: 'dmg3' });
    }
  }
}

function doRest(run: RunState, rng: Rng, strategy: Strategy): void {
  const lo = run.loadout;
  if (lo.hp / Math.max(1, lo.maxHp) < 0.7) {
    rest(run, 'heal');
    return;
  }
  if (strategy === 'mass') {
    rest(run, 'heal');
    return;
  }
  const die = lo.dice[rng.int(lo.dice.length)];
  const idx = rng.int(6);
  try {
    rest(run, 'upgrade', { dieId: die.id, faceIndex: idx as 0 | 1 | 2 | 3 | 4 | 5 });
  } catch {
    rest(run, 'heal');
  }
}

// ─────────────────────────────────────────────────────────────
// Una run intera
// ─────────────────────────────────────────────────────────────

export function playRun(opts: BotOptions): RunResult {
  const strategy = opts.strategy ?? 'damage';
  const run = newRun(opts.seed, opts.heroId);
  const rng = makeRng((opts.seed ^ 0x5f375a86) | 0);

  let turns = 0;
  let damage = 0;
  let biggestHit = 0;
  let chainCaps = 0;
  let overflow = false;
  let killedBy = '';

  let guard = 0;
  while (run.status === 'inProgress' && guard++ < 60) {
    const nodeId = choosePath(run, rng);
    const node = enterNode(run, nodeId);

    if (node.kind === 'shop') { doShop(run, rng, strategy); clearNode(run); continue; }
    if (node.kind === 'rest') { doRest(run, rng, strategy); clearNode(run); continue; }

    const state = startCombat(run.loadout, node.enemyDefIds, {
      seed: rng.int(0x3fffffff),
      bossModifierId: node.bossModifierId,
      hpScale: hpScaleFor(node),
    });
    const ctx = makeCtx(state, run.loadout);
    const stats = playCombat(ctx, opts.maxTurnsPerFight ?? 40);

    turns += stats.turns;
    damage += stats.damage;
    biggestHit = Math.max(biggestHit, stats.biggestHit);
    chainCaps += stats.chainCaps;
    overflow = overflow || stats.overflow;

    const outcome = finishCombat(run, state);
    if (!outcome.won) {
      killedBy = node.enemyDefIds.join('+');
      break;
    }

    const choices = rewardChoices(run, rng);
    const reward = pickReward(choices, strategy, rng);
    const dieForAccessory = run.loadout.dice[rng.int(run.loadout.dice.length)];
    applyReward(run, reward, { dieId: dieForAccessory.id });

    if (node.kind === 'boss') {
      const offer = evolutionOffer(run, rng);
      if (offer.length > 0) applyEvolution(run, offer[rng.int(offer.length)]);
    }

    clearNode(run);
  }

  return {
    seed: opts.seed,
    heroId: opts.heroId,
    strategy,
    won: run.status === 'won',
    fightsWon: run.fightsWon,
    floorReached: run.floor,
    turns,
    totalDamage: damage,
    damagePerTurn: turns > 0 ? damage / turns : 0,
    biggestHit,
    chainCaps,
    overflow,
    level: run.loadout.level,
    maxHp: run.loadout.maxHp,
    diceCount: run.loadout.dice.length,
    relics: run.loadout.relics.slice(),
    evolutions: run.loadout.evolutions.slice(),
    dice: run.loadout.dice.map((d) => d.defId),
    killedBy,
  };
}
