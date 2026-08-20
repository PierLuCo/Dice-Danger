/**
 * La pipeline del danno (§8) — il cuore del gioco.
 *
 *     danno = (valore + bonus piatti) × moltiplicatori × ripetizioni
 *
 * Tre stadi separati, toccati da progressioni diverse. Nessun RNG qui dentro:
 * tutta la varianza sta nel tiro. Nessun `if` per contenuto specifico: le
 * reliquie, gli accessori e i boss modifier entrano solo dagli hook.
 */
import type {
  Assignment,
  Ctx,
  Enemy,
  Face,
  Packet,
  RolledDie,
  Status,
  StatusKind,
} from './types';
import { HERO_ID, faceSide } from './types';
import { face as faceById } from './faces';
import { globalHooks, dieHooks } from './hooks';

export { MAX_CHAIN } from './constants';
import { MAX_CHAIN } from './constants';

// ─────────────────────────────────────────────────────────────
// Stati
// ─────────────────────────────────────────────────────────────

export function getStatus(target: { statuses: Status[] }, kind: StatusKind): number {
  return target.statuses.find((s) => s.kind === kind)?.value ?? 0;
}

export function setStatus(target: { statuses: Status[] }, kind: StatusKind, value: number): void {
  const existing = target.statuses.find((s) => s.kind === kind);
  if (value <= 0) {
    target.statuses = target.statuses.filter((s) => s.kind !== kind);
    return;
  }
  if (existing) existing.value = value;
  else target.statuses.push({ kind, value });
}

export function addStatus(target: { statuses: Status[] }, kind: StatusKind, value: number): void {
  setStatus(target, kind, getStatus(target, kind) + value);
}

// ─────────────────────────────────────────────────────────────
// Numeri osceni
// ─────────────────────────────────────────────────────────────

/**
 * I numeri che sfondano `Number.MAX_SAFE_INTEGER` sono una feature, non un bug:
 * qui li lasciamo passare e alziamo solo la bandierina. L'unica cosa che non
 * si tollera è NaN/Infinity, che romperebbero il confronto con gli HP.
 */
function sane(ctx: Ctx, n: number): number {
  if (!Number.isFinite(n)) {
    ctx.state.overflowed = true;
    ctx.log({ t: 'overflow' });
    return Number.MAX_VALUE;
  }
  if (n > Number.MAX_SAFE_INTEGER && !ctx.state.overflowed) {
    ctx.state.overflowed = true;
    ctx.log({ t: 'overflow' });
  }
  return n;
}

// ─────────────────────────────────────────────────────────────
// La faccia effettiva
// ─────────────────────────────────────────────────────────────

/** Cosa fa davvero un dado in mano: il tiro, salvo override (Jolly, Ruggine). */
export function effectiveFace(ctx: Ctx, r: RolledDie): Face {
  if (r.override) return faceById(r.override);
  const die = ctx.die(r.dieId);
  if (!die) return faceById('empty');
  return die.faces[r.faceIndex];
}

// ─────────────────────────────────────────────────────────────
// Bersagli
// ─────────────────────────────────────────────────────────────

export function aliveEnemies(ctx: Ctx): Enemy[] {
  return ctx.state.enemies.filter((e) => e.alive);
}

function expandTargets(ctx: Ctx, face: Face, targetId: string): string[] {
  if (faceSide(face.kind) !== 'enemy') return [HERO_ID];
  const alive = aliveEnemies(ctx);
  if (face.targets === 'all') return alive.map((e) => e.id);
  if (face.targets === 2) {
    const primary = alive.find((e) => e.id === targetId);
    const others = alive.filter((e) => e.id !== targetId);
    return primary ? [primary.id, ...others.slice(0, 1).map((e) => e.id)] : [];
  }
  return alive.some((e) => e.id === targetId) ? [targetId] : [];
}

// ─────────────────────────────────────────────────────────────
// Stadio 1-2-3: costruzione del pacchetto
// ─────────────────────────────────────────────────────────────

function buildPacket(ctx: Ctx, a: Assignment, f: Face, targetId: string, reps: number): Packet {
  const st = ctx.state;
  const p: Packet = {
    kind: f.kind,
    base: f.value,
    flat: 0,
    mult: 1,
    reps,
    targetId,
    sourceDieId: a.dieId,
    faceIndex: a.faceIndex,
    ignoreArmor: f.kind === 'poison' || f.kind === 'burn',
    tags: [],
  };

  if (f.kind === 'damage') {
    // ── Stadio 1: bonus piatti ──────────────────────────────
    if (st.turnMods.catalyst > 0) {
      p.flat += st.turnMods.catalyst;
      p.tags.push(`⚡+${st.turnMods.catalyst}`);
    }
    if (st.stored > 0) {
      p.flat += st.stored;
      p.tags.push(`⌛+${st.stored}`);
      st.stored = 0;
    }

    // ── Stadio 2: moltiplicatori ────────────────────────────
    if (st.turnMods.straight) {
      p.mult *= 3;
      p.tags.push('Scala ×3');
    }
    if (st.turnMods.pairUids.includes(a.uid)) {
      p.mult *= 2;
      p.tags.push('Coppia ×2');
    }
    const chain = st.targetChain;
    if (chain && chain.targetId === targetId && chain.count > 1) {
      p.mult *= chain.count;
      p.tags.push(`Catena ×${chain.count}`);
    }
  }

  // Il marchio moltiplica qualunque danno, anche veleno e brucia.
  if (f.kind === 'damage' || f.kind === 'poison' || f.kind === 'burn') {
    const target = ctx.enemy(targetId);
    if (target) {
      const marks = getStatus(target, 'mark');
      if (marks > 0) {
        p.mult *= Math.pow(1.5, marks);
        p.tags.push(`🎯 ×${(Math.pow(1.5, marks)).toFixed(2)}`);
        p.tags.push('consumeMark');
      }
    }
  }

  for (const h of [...globalHooks(ctx), ...dieHooks(ctx, a.dieId)]) h.modifyPacket?.(ctx, p, a);

  p.mult = sane(ctx, p.mult);
  p.flat = sane(ctx, p.flat);
  return p;
}

// ─────────────────────────────────────────────────────────────
// Applicazione
// ─────────────────────────────────────────────────────────────

export function applyPacket(ctx: Ctx, p: Packet): void {
  const st = ctx.state;
  const perHit = sane(ctx, Math.floor((p.base + p.flat) * p.mult));
  if (perHit <= 0 && p.kind !== 'freeze') return;

  if (p.tags.includes('consumeMark')) {
    const target = ctx.enemy(p.targetId);
    if (target) setStatus(target, 'mark', 0);
  }

  switch (p.kind) {
    case 'damage': {
      const enemy = ctx.enemy(p.targetId);
      if (!enemy || !enemy.alive) return;
      const armor = p.ignoreArmor ? 0 : enemy.armor;
      const per = Math.max(0, perHit - armor);
      const total = sane(ctx, per * p.reps);
      dealDamage(ctx, enemy, total, p.mult, p.tags);
      break;
    }
    case 'poison':
    case 'burn': {
      const enemy = ctx.enemy(p.targetId);
      if (!enemy || !enemy.alive) return;
      addStatus(enemy, p.kind, sane(ctx, perHit * p.reps));
      ctx.log({ t: 'status', targetId: enemy.id, kind: p.kind, value: getStatus(enemy, p.kind) });
      break;
    }
    case 'freeze': {
      const enemy = ctx.enemy(p.targetId);
      if (!enemy || !enemy.alive) return;
      addStatus(enemy, 'freeze', Math.max(1, perHit) * p.reps);
      ctx.log({ t: 'status', targetId: enemy.id, kind: 'freeze', value: getStatus(enemy, 'freeze') });
      break;
    }
    case 'mark': {
      const enemy = ctx.enemy(p.targetId);
      if (!enemy || !enemy.alive) return;
      addStatus(enemy, 'mark', perHit * p.reps);
      ctx.log({ t: 'status', targetId: enemy.id, kind: 'mark', value: getStatus(enemy, 'mark') });
      break;
    }
    case 'shield': {
      st.hero.shield = sane(ctx, st.hero.shield + perHit * p.reps);
      ctx.log({ t: 'shield', amount: perHit * p.reps });
      break;
    }
    case 'heal': {
      const before = st.hero.hp;
      st.hero.hp = Math.min(st.hero.maxHp, st.hero.hp + perHit * p.reps);
      if (st.hero.hp > before) ctx.log({ t: 'heal', amount: st.hero.hp - before });
      break;
    }
    case 'vigor': {
      const amount = perHit * p.reps;
      st.hero.maxHp += amount;
      st.hero.hp += amount;
      ctx.log({ t: 'vigor', amount });
      break;
    }
    case 'thorns': {
      addStatus(st.hero, 'thorns', perHit * p.reps);
      ctx.log({ t: 'status', targetId: HERO_ID, kind: 'thorns', value: getStatus(st.hero, 'thorns') });
      break;
    }
    default:
      break;
  }
}

export function dealDamage(ctx: Ctx, enemy: Enemy, amount: number, mult = 1, tags: string[] = []): void {
  if (!enemy.alive || amount <= 0) return;
  const st = ctx.state;
  const before = enemy.hp;
  enemy.hp = enemy.hp - amount;
  st.totalDamage = sane(ctx, st.totalDamage + Math.min(amount, before));
  if (amount > st.biggestHit) st.biggestHit = amount;
  ctx.log({
    t: 'damage',
    targetId: enemy.id,
    amount,
    mult,
    chain: st.chainDepth,
    overkill: amount > before,
  });
  void tags;
  for (const h of globalHooks(ctx)) h.onDamageDealt?.(ctx, enemy.id, amount);
  if (enemy.hp <= 0) {
    enemy.hp = 0;
    enemy.alive = false;
    st.deaths += 1;
    ctx.log({ t: 'death', targetId: enemy.id });
  }
}

export function damageHero(ctx: Ctx, amount: number, from: string): void {
  const st = ctx.state;
  if (amount <= 0) return;
  const absorbed = Math.min(st.hero.shield, amount);
  st.hero.shield -= absorbed;
  const through = amount - absorbed;
  if (through > 0) st.hero.hp -= through;
  ctx.log({ t: 'heroHurt', amount: through, from });

  const thorns = getStatus(st.hero, 'thorns');
  if (thorns > 0) {
    const attacker = ctx.enemy(from);
    if (attacker && attacker.alive) dealDamage(ctx, attacker, thorns);
  }
}

// ─────────────────────────────────────────────────────────────
// Risoluzione di un'assegnazione
// ─────────────────────────────────────────────────────────────

export function resolveAssignment(ctx: Ctx, a: Assignment): void {
  const st = ctx.state;

  if (st.chainDepth >= MAX_CHAIN) {
    ctx.log({ t: 'chainCap' });
    return;
  }

  const hooks = [...globalHooks(ctx), ...dieHooks(ctx, a.dieId)];
  for (const h of hooks) h.onFaceLand?.(ctx, a);

  const f = a.face;

  // ♻ Baratto: le ripetizioni in sospeso valgono per tutta l'assegnazione.
  const reps = Math.min(Math.pow(2, st.pendingReps), 1 << 20);
  if (st.pendingReps > 0) st.pendingReps = 0;

  applyFace(ctx, a, f, reps);

  if (f.rider) {
    const riderFace: Face = {
      id: `${f.id}:rider`,
      kind: f.rider.kind,
      value: f.rider.value,
      label: '',
      glyph: '',
      targets: f.targets,
    };
    applyFace(ctx, a, riderFace, reps);
  }

  for (const h of hooks) h.onAssignResolved?.(ctx, a);
}

function applyFace(ctx: Ctx, a: Assignment, f: Face, reps: number): void {
  const st = ctx.state;

  switch (f.kind) {
    case 'empty':
      // Non fa niente di suo. Chiodo Arrugginito & co. reagiscono via hook.
      break;

    case 'reroll':
      st.rerolls += f.value * reps;
      ctx.log({ t: 'note', text: `↻ +${f.value * reps} rilanci` });
      break;

    case 'store':
      st.stored += f.value * reps;
      ctx.log({ t: 'note', text: `⌛ ${st.stored} messi da parte` });
      break;

    case 'catalyst':
      st.turnMods.catalyst += f.value * reps;
      ctx.log({ t: 'mods', mods: { ...st.turnMods } });
      break;

    case 'omen':
      st.omenDepth = Math.max(st.omenDepth, 2);
      st.rerolls += f.value * reps;
      ctx.log({ t: 'note', text: '👁 Vedi due turni avanti' });
      break;

    case 'echo': {
      const last = st.lastAssignment;
      if (!last) {
        ctx.log({ t: 'note', text: '⟳ Nessun dado da ripetere' });
        break;
      }
      for (let i = 0; i < f.value * reps; i++) {
        ctx.chain({ ...last, depth: a.depth + 1, uid: `${a.uid}~echo${i}` });
      }
      break;
    }

    case 'barter':
      // Il dado sacrificato è già stato scartato in `combat.assign`.
      st.pendingReps += f.value * reps;
      ctx.log({ t: 'note', text: '♻ Il prossimo dado raddoppia' });
      break;

    case 'anchor':
      // L'ancoraggio del dado scelto è gestito in `combat.assign`.
      ctx.log({ t: 'note', text: '🔒 Dado ancorato al turno prossimo' });
      break;

    case 'wild':
      // Il Jolly è già stato risolto in override prima di arrivare qui.
      break;

    default: {
      const targets = expandTargets(ctx, f, a.targetId);
      for (const tid of targets) {
        const p = buildPacket(ctx, a, f, tid, reps);
        ctx.applyPacket(p);
      }
      break;
    }
  }
}

// ─────────────────────────────────────────────────────────────
// Status di inizio turno
// ─────────────────────────────────────────────────────────────

/** Veleno raddoppia, brucia si dimezza. Entrambi ignorano l'armatura. */
export function tickStatuses(ctx: Ctx): void {
  const st = ctx.state;

  for (const e of st.enemies) {
    if (!e.alive) continue;
    const poison = getStatus(e, 'poison');
    if (poison > 0) {
      dealDamage(ctx, e, poison);
      if (e.alive) setStatus(e, 'poison', sane(ctx, poison * 2));
    }
    const burn = getStatus(e, 'burn');
    if (burn > 0) {
      dealDamage(ctx, e, burn);
      if (e.alive) setStatus(e, 'burn', Math.floor(burn / 2));
    }
  }

  const hPoison = getStatus(st.hero, 'poison');
  if (hPoison > 0) {
    st.hero.hp -= hPoison;
    ctx.log({ t: 'heroHurt', amount: hPoison, from: 'poison' });
    setStatus(st.hero, 'poison', hPoison * 2);
  }
  const hBurn = getStatus(st.hero, 'burn');
  if (hBurn > 0) {
    st.hero.hp -= hBurn;
    ctx.log({ t: 'heroHurt', amount: hBurn, from: 'burn' });
    setStatus(st.hero, 'burn', Math.floor(hBurn / 2));
  }
}
