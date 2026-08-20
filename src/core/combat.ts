/**
 * La macchina a stati del combattimento (§7).
 *
 * Sequenza del turno:
 *  1. status di inizio turno (veleno raddoppia, brucia si dimezza)
 *  2. pesca N dadi + firma + Cera
 *  3. tira
 *  4. il giocatore assegna uno alla volta
 *  5. reroll: rilancia *tutti* i non assegnati, mai un sottoinsieme
 *  6. i dadi assegnati vanno negli scarti
 *  7. i nemici eseguono l'intento
 *  8. lo scudo svanisce
 */
import type {
  Assignment,
  CombatState,
  Ctx,
  Die,
  Enemy,
  Face,
  FaceIndex,
  Loadout,
  LogEntry,
  Packet,
  RolledDie,
  TurnMods,
} from './types';
import { HERO_ID, faceSide } from './types';
import { makeRng } from './rng';
import { face as faceById } from './faces';
import { draw, discardDie, fixedHandDice, makeBag, returnToBag } from './bag';
import {
  applyPacket,
  effectiveFace,
  getStatus,
  resolveAssignment,
  setStatus,
  tickStatuses,
} from './resolve';
import { everyHook, globalHooks, dieHooks, rolledHooks } from './hooks';
import { HEROES } from './heroes';
import { EVOLUTIONS } from './evolutions';
import { makeEnemy, executeIntent } from './enemies';

import { BASE_REROLLS, MAX_CHAIN, MAX_HAND } from './constants';
export { BASE_REROLLS, MAX_HAND };

export interface CombatOpts {
  seed: number;
  bossModifierId?: string;
  /** moltiplicatore HP dei nemici, cresce di piano. */
  hpScale?: number;
}

// ─────────────────────────────────────────────────────────────
// Costruzione
// ─────────────────────────────────────────────────────────────

export function startCombat(loadout: Loadout, enemyDefIds: string[], opts: CombatOpts): CombatState {
  const rng = makeRng(opts.seed);
  const hero = HEROES[loadout.heroId];

  const state: CombatState = {
    hero: { hp: loadout.hp, maxHp: loadout.maxHp, shield: 0, statuses: [] },
    enemies: enemyDefIds.map((id, i) => makeEnemy(id, i, opts.hpScale ?? 1)),
    bag: makeBag(loadout, rng),
    discard: [],
    hand: [],
    rerolls: 0,
    maxRerolls: 0,
    turn: 0,
    chainDepth: 0,
    phase: 'upkeep',
    rng,
    log: [],
    turnMods: { straight: false, pairUids: [], catalyst: 0 },
    stored: 0,
    lastAssignment: null,
    assignedThisTurn: 0,
    targetChain: null,
    sealed: [],
    pendingReps: 0,
    rustPending: 0,
    omenDepth: 1,
    lastAssignedIndex: -1,
    deaths: 0,
    drawCount: 0,
    flags: {},
    uidSeq: 0,
    bossModifierId: opts.bossModifierId,
    overflowed: false,
    totalDamage: 0,
    biggestHit: 0,
  };

  const rerolls = BASE_REROLLS + loadout.bonusRerolls + loadout.bankedRerolls;
  state.rerolls = Math.max(0, rerolls);
  state.maxRerolls = state.rerolls;

  const ctx = makeCtx(state, loadout);
  for (const h of everyHook(ctx)) h.onCombatStart?.(ctx);
  void hero;

  beginTurn(ctx);
  return state;
}

export function makeCtx(state: CombatState, loadout: Loadout): Ctx {
  const dieIndex = new Map(loadout.dice.map((d) => [d.id, d]));

  const ctx: Ctx = {
    state,
    loadout,
    die: (id: string): Die | undefined => dieIndex.get(id),
    enemy: (id: string): Enemy | undefined => state.enemies.find((e) => e.id === id),
    log: (e: LogEntry) => {
      state.log.push(e);
    },
    applyPacket: (p: Packet) => applyPacket(ctx, p),
    chain: (a: Assignment) => {
      state.chainDepth += 1;
      if (state.chainDepth > MAX_CHAIN) {
        ctx.log({ t: 'chainCap' });
        return;
      }
      resolveAssignment(ctx, a);
    },
    drawExtra: (n: number) => drawAndRollExtra(ctx, n),
    addToHand: (dieId: string, faceIndex: FaceIndex, ephemeral: boolean) => {
      pushHand(ctx, dieId, { faceIndex, ephemeral, rolled: true });
    },
    rerollOne: (uid: string) => {
      const r = state.hand.find((x) => x.uid === uid);
      if (!r || r.locked || r.assigned) return;
      r.faceIndex = state.rng.int(6) as FaceIndex;
      r.retried = true;
    },
    faceOf: (r: RolledDie) => effectiveFace(ctx, r),
  };

  return ctx;
}

// ─────────────────────────────────────────────────────────────
// Turno
// ─────────────────────────────────────────────────────────────

export function heroDrawCount(loadout: Loadout): number {
  const hero = HEROES[loadout.heroId];
  let n = hero?.drawCount ?? 4;
  n += loadout.bonusDraw;
  for (const id of loadout.evolutions) n += EVOLUTIONS[id]?.bonusDraw ?? 0;
  return Math.max(1, n);
}

function nextUid(state: CombatState): string {
  state.uidSeq += 1;
  return `d${state.uidSeq}`;
}

interface PushOpts {
  faceIndex?: FaceIndex;
  ephemeral?: boolean;
  locked?: boolean;
  rolled?: boolean;
}

function pushHand(ctx: Ctx, dieId: string, opts: PushOpts = {}): RolledDie | null {
  const st = ctx.state;
  if (st.hand.length >= MAX_HAND) return null;
  const r: RolledDie = {
    uid: nextUid(st),
    dieId,
    faceIndex: opts.faceIndex ?? 0,
    assigned: false,
    locked: opts.locked ?? false,
    ephemeral: opts.ephemeral ?? false,
    retried: false,
    anchored: false,
  };
  st.hand.push(r);
  if (opts.rolled !== true && !r.locked) r.faceIndex = st.rng.int(6) as FaceIndex;
  return r;
}

export function beginTurn(ctx: Ctx): void {
  const st = ctx.state;
  if (st.phase === 'won' || st.phase === 'lost') return;

  st.turn += 1;
  st.chainDepth = 0;
  st.assignedThisTurn = 0;
  st.lastAssignedIndex = -1;
  st.targetChain = null;
  st.lastAssignment = null;
  st.turnMods = { straight: false, pairUids: [], catalyst: 0 };
  st.pendingReps = 0;
  for (const key of Object.keys(st.flags)) {
    if (key.startsWith('turn.')) delete st.flags[key];
  }
  ctx.log({ t: 'turnStart', turn: st.turn });

  tickStatuses(ctx);
  if (checkEnd(ctx)) return;

  for (const h of everyHook(ctx)) h.onTurnStart?.(ctx);
  if (checkEnd(ctx)) return;

  drawPhase(ctx);
  rollPhase(ctx);
  st.phase = 'assign';
}

function drawPhase(ctx: Ctx): void {
  const st = ctx.state;

  // I dadi ancorati sopravvivono al cambio turno mantenendo la faccia.
  const carried = st.hand.filter((r) => r.anchored && !r.assigned);
  st.hand = carried.map((r) => ({ ...r, anchored: false, locked: true, assigned: false }));

  const carriedIds = new Set(st.hand.map((r) => r.dieId));

  for (const die of fixedHandDice(ctx.loadout)) {
    if (carriedIds.has(die.id)) continue;
    pushHand(ctx, die.id);
  }

  const n = heroDrawCount(ctx.loadout);
  st.drawCount = n;
  for (const id of draw(st, n)) pushHand(ctx, id);
  st.sealed = [];

  ctx.log({ t: 'draw', uids: st.hand.map((r) => r.uid) });

  // Hook per-dado (Gemello può allungare la mano mentre la percorriamo).
  for (let i = 0; i < st.hand.length; i++) {
    const r = st.hand[i];
    for (const h of rolledHooks(ctx, r)) h.onDrawDie?.(ctx, r);
  }
  for (const h of globalHooks(ctx)) h.onDraw?.(ctx);
}

function rollPhase(ctx: Ctx): void {
  const st = ctx.state;

  for (const r of st.hand) {
    if (r.locked || r.assigned) continue;
    r.faceIndex = st.rng.int(6) as FaceIndex;
    r.override = undefined;
    r.retried = false;
  }

  applyRust(ctx);

  ctx.log({ t: 'roll', rolls: st.hand.map((r) => ({ uid: r.uid, faceIndex: r.faceIndex })) });

  for (let i = 0; i < st.hand.length; i++) {
    const r = st.hand[i];
    if (r.assigned) continue;
    for (const h of rolledHooks(ctx, r)) h.onRollDie?.(ctx, r);
  }
  for (const h of globalHooks(ctx)) h.onRoll?.(ctx);

  computeMods(ctx);
}

function applyRust(ctx: Ctx): void {
  const st = ctx.state;
  if (st.rustPending <= 0) return;
  const candidates = st.hand.filter((r) => !r.locked && !r.assigned);
  for (let i = 0; i < st.rustPending && candidates.length > 0; i++) {
    const idx = st.rng.int(candidates.length);
    const r = candidates.splice(idx, 1)[0];
    r.override = 'empty';
    r.locked = true;
    ctx.log({ t: 'note', text: 'Ruggine: un dado è bloccato su ∅' });
  }
  st.rustPending = 0;
}

/** Pesca extra a turno già iniziato (Catena, Bussola Rotta). */
function drawAndRollExtra(ctx: Ctx, n: number): void {
  const st = ctx.state;
  const ids = draw(st, n);
  for (const id of ids) {
    const r = pushHand(ctx, id);
    if (!r) break;
    for (const h of rolledHooks(ctx, r)) h.onDrawDie?.(ctx, r);
    for (const h of rolledHooks(ctx, r)) h.onRollDie?.(ctx, r);
  }
  computeMods(ctx);
}

/**
 * I moltiplicatori di layout si leggono dal tiro, non dall'assegnazione:
 * il giocatore li vede appena i dadi atterrano (§8).
 */
export function computeMods(ctx: Ctx): void {
  const st = ctx.state;
  const active = st.hand.filter((r) => !r.assigned);
  const byIndex = new Map<number, string[]>();
  for (const r of active) {
    const list = byIndex.get(r.faceIndex) ?? [];
    list.push(r.uid);
    byIndex.set(r.faceIndex, list);
  }

  const mods: TurnMods = {
    straight: byIndex.size >= 4,
    pairUids: [],
    catalyst: st.turnMods.catalyst,
  };
  for (const uids of byIndex.values()) {
    if (uids.length >= 2) mods.pairUids.push(...uids);
  }
  st.turnMods = mods;
  ctx.log({ t: 'mods', mods: { ...mods, pairUids: [...mods.pairUids] } });
}

// ─────────────────────────────────────────────────────────────
// Assegnazione
// ─────────────────────────────────────────────────────────────

export interface AssignOpts {
  /** ★ Jolly: uid del dado in mano di cui copiare la faccia. */
  wildUid?: string;
  /** ♻ Baratto: uid del dado non assegnato da sacrificare. */
  sacrificeUid?: string;
  /** 🔒 Ancora: uid del dado da tenere in mano il turno prossimo. */
  anchorUid?: string;
}

export interface AssignResult {
  ok: boolean;
  reason?: string;
}

/** Perché questa assegnazione non si può fare. `null` se è lecita. */
export function assignVeto(ctx: Ctx, uid: string, targetId: string, opts: AssignOpts = {}): string | null {
  const st = ctx.state;
  if (st.phase !== 'assign') return 'Non è il momento di assegnare.';
  const r = st.hand.find((x) => x.uid === uid);
  if (!r) return 'Dado non in mano.';
  if (r.assigned) return 'Dado già assegnato.';

  const f = resolveFaceForAssign(ctx, r, opts);
  if (!f) return 'Il Jolly ha bisogno di un dado da copiare.';

  if (faceSide(f.kind) === 'enemy') {
    const target = ctx.enemy(targetId);
    if (!target || !target.alive) return 'Bersaglio non valido.';
  }
  if (f.kind === 'barter') {
    const sac = opts.sacrificeUid && st.hand.find((x) => x.uid === opts.sacrificeUid);
    if (!sac || sac.assigned || sac.uid === uid) return 'Il Baratto ha bisogno di un dado da bruciare.';
  }
  if (f.kind === 'anchor') {
    const anc = opts.anchorUid && st.hand.find((x) => x.uid === opts.anchorUid);
    if (!anc || anc.assigned || anc.uid === uid) return 'L\'Ancora ha bisogno di un dado da bloccare.';
  }

  const a: Assignment = {
    uid, dieId: r.dieId, faceIndex: r.faceIndex, face: { ...f }, targetId, depth: 0,
  };
  for (const h of [...globalHooks(ctx), ...dieHooks(ctx, r.dieId)]) {
    const why = h.canAssign?.(ctx, a);
    if (why) return why;
  }
  return null;
}

function resolveFaceForAssign(ctx: Ctx, r: RolledDie, opts: AssignOpts): Face | null {
  const f = effectiveFace(ctx, r);
  if (f.kind !== 'wild') return f;
  const src = opts.wildUid ? ctx.state.hand.find((x) => x.uid === opts.wildUid) : undefined;
  if (!src || src.uid === r.uid) return null;
  const copied = effectiveFace(ctx, src);
  return copied.kind === 'wild' ? null : copied;
}

export function assign(ctx: Ctx, uid: string, targetId: string, opts: AssignOpts = {}): AssignResult {
  const st = ctx.state;
  const veto = assignVeto(ctx, uid, targetId, opts);
  if (veto) return { ok: false, reason: veto };

  const r = st.hand.find((x) => x.uid === uid)!;
  const f = resolveFaceForAssign(ctx, r, opts)!;
  if (effectiveFace(ctx, r).kind === 'wild') r.override = f.id;

  const a: Assignment = {
    uid, dieId: r.dieId, faceIndex: r.faceIndex, face: { ...f }, targetId, depth: 0,
  };

  const hooks = [...globalHooks(ctx), ...dieHooks(ctx, r.dieId)];
  for (const h of hooks) h.onAssign?.(ctx, a);

  // ♻ Baratto: il sacrificio avviene prima della risoluzione.
  if (a.face.kind === 'barter' && opts.sacrificeUid) {
    const sac = st.hand.find((x) => x.uid === opts.sacrificeUid)!;
    sac.assigned = true;
    if (!sac.ephemeral) discardDie(st, sac.dieId, ctx.loadout);
    ctx.log({ t: 'note', text: `♻ Bruciato un dado per raddoppiare` });
  }

  // 🔒 Ancora: il dado scelto resta in mano il turno prossimo, sulla stessa faccia.
  if (a.face.kind === 'anchor' && opts.anchorUid) {
    const anc = st.hand.find((x) => x.uid === opts.anchorUid)!;
    anc.anchored = true;
  }

  // Catena di bersaglio: dadi consecutivi sullo stesso nemico.
  if (faceSide(a.face.kind) === 'enemy') {
    if (st.targetChain && st.targetChain.targetId === targetId) st.targetChain.count += 1;
    else st.targetChain = { targetId, count: 1 };
  } else if (faceSide(a.face.kind) === 'hero') {
    st.targetChain = null;
  }

  r.assigned = true;
  st.assignedThisTurn += 1;
  st.lastAssignedIndex = r.faceIndex;
  ctx.log({
    t: 'assign', uid, dieId: r.dieId, faceIndex: r.faceIndex, targetId, depth: 0,
  });

  resolveAssignment(ctx, a);
  if (a.face.kind !== 'echo') st.lastAssignment = a;

  if (!r.ephemeral) discardDie(st, r.dieId, ctx.loadout);

  checkEnd(ctx);
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────
// Reroll
// ─────────────────────────────────────────────────────────────

/** Rilancia *tutti* i dadi non ancora assegnati, mai un sottoinsieme (§7). */
export function reroll(ctx: Ctx): boolean {
  const st = ctx.state;
  if (st.phase !== 'assign' || st.rerolls <= 0) return false;
  const targets = st.hand.filter((r) => !r.assigned && !r.locked);
  if (targets.length === 0) return false;

  st.rerolls -= 1;
  for (const r of targets) {
    r.faceIndex = st.rng.int(6) as FaceIndex;
    r.override = undefined;
    r.retried = false;
  }
  ctx.log({ t: 'reroll', uids: targets.map((r) => r.uid) });

  for (const r of targets) for (const h of rolledHooks(ctx, r)) h.onRollDie?.(ctx, r);
  for (const h of globalHooks(ctx)) h.onRoll?.(ctx);
  computeMods(ctx);
  return true;
}

// ─────────────────────────────────────────────────────────────
// Fine turno
// ─────────────────────────────────────────────────────────────

export function endTurn(ctx: Ctx): void {
  const st = ctx.state;
  if (st.phase !== 'assign') return;
  st.phase = 'enemy';

  // 6. i dadi restano negli scarti (assegnati e non), tranne gli ancorati.
  for (const r of st.hand) {
    if (r.assigned || r.ephemeral || r.anchored) continue;
    if (st.flags.saccoBucato) returnToBag(st, r.dieId, ctx.loadout);
    else discardDie(st, r.dieId, ctx.loadout);
  }

  // 7. i nemici eseguono l'intento.
  for (const e of st.enemies) {
    if (!e.alive) continue;
    const frozen = getStatus(e, 'freeze');
    if (frozen > 0) {
      setStatus(e, 'freeze', frozen - 1);
      ctx.log({ t: 'enemyIntent', enemyId: e.id, label: '❄ Congelato' });
      continue;
    }
    const intent = currentIntent(e);
    ctx.log({ t: 'enemyIntent', enemyId: e.id, label: intent.label });
    executeIntent(ctx, e, intent);
    e.intentIndex += 1;
    if (checkEnd(ctx)) return;
  }

  for (const h of everyHook(ctx)) h.onTurnEnd?.(ctx);

  // 8. lo scudo svanisce. Overshieldare è spreco — salvo il Mercenario.
  if (!st.flags.keepShield) st.hero.shield = 0;
  setStatus(st.hero, 'thorns', 0);

  st.hand = st.hand.filter((r) => r.anchored && !r.assigned);

  if (checkEnd(ctx)) return;
  beginTurn(ctx);
}

export function currentIntent(e: Enemy) {
  return e.intentCycle[e.intentIndex % e.intentCycle.length];
}

/** L'intento fra `offset` turni: serve al 👁 Presagio e alle bolle. */
export function intentAhead(e: Enemy, offset: number) {
  return e.intentCycle[(e.intentIndex + offset) % e.intentCycle.length];
}

export function checkEnd(ctx: Ctx): boolean {
  const st = ctx.state;
  if (st.phase === 'won' || st.phase === 'lost') return true;
  if (st.hero.hp <= 0) {
    st.hero.hp = 0;
    st.phase = 'lost';
    ctx.log({ t: 'lose' });
    return true;
  }
  if (st.enemies.every((e) => !e.alive)) {
    st.phase = 'won';
    ctx.log({ t: 'win' });
    return true;
  }
  return false;
}

// ─────────────────────────────────────────────────────────────
// Aiuti per UI e bot
// ─────────────────────────────────────────────────────────────

/** I bersagli leciti per un dado in mano. */
export function legalTargets(ctx: Ctx, uid: string, opts: AssignOpts = {}): string[] {
  const st = ctx.state;
  const r = st.hand.find((x) => x.uid === uid);
  if (!r || r.assigned) return [];
  const f = resolveFaceForAssign(ctx, r, opts);
  if (!f) return [];
  const side = faceSide(f.kind);
  if (side === 'enemy') {
    return st.enemies.filter((e) => e.alive && !assignVeto(ctx, uid, e.id, opts)).map((e) => e.id);
  }
  return assignVeto(ctx, uid, HERO_ID, opts) ? [] : [HERO_ID];
}

export function handFace(ctx: Ctx, r: RolledDie): Face {
  return effectiveFace(ctx, r);
}

export function unassigned(state: CombatState): RolledDie[] {
  return state.hand.filter((r) => !r.assigned);
}

// ─────────────────────────────────────────────────────────────
// Replay deterministico
// ─────────────────────────────────────────────────────────────

export type CombatAction =
  | ({ type: 'assign'; uid: string; targetId: string } & AssignOpts)
  | { type: 'reroll' }
  | { type: 'endTurn' };

/**
 * Rigioca una sequenza di azioni da un seed. Stesso seed + stesse azioni ⇒
 * stesso stato finale, sempre. È la garanzia su cui poggiano test e bot.
 */
export function simulate(
  loadout: Loadout,
  enemyDefIds: string[],
  opts: CombatOpts,
  actions: CombatAction[],
): CombatState {
  const state = startCombat(loadout, enemyDefIds, opts);
  const ctx = makeCtx(state, loadout);
  for (const action of actions) {
    if (state.phase === 'won' || state.phase === 'lost') break;
    switch (action.type) {
      case 'assign':
        assign(ctx, action.uid, action.targetId, action);
        break;
      case 'reroll':
        reroll(ctx);
        break;
      case 'endTurn':
        endTurn(ctx);
        break;
    }
  }
  return state;
}

export { faceById };
