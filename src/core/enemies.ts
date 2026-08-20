/**
 * Catalogo nemici + boss (§10.6, §10.7).
 *
 * Gli intenti sono dati: la bolla sopra la miniatura li legge e li mostra,
 * `executeIntent` li applica. Nessun effetto nemico tocca i dadi posseduti —
 * solo la mano, solo temporaneamente (regola 7).
 */
import type { Ctx, Enemy, EnemyDef, Intent } from './types';
import { damageHero, addStatus, dealDamage } from './resolve';

function atk(value: number, times = 1): Intent {
  return {
    label: times > 1 ? `${value} danni ×${times}` : `${value} danni`,
    glyph: '⚔',
    effect: { kind: 'attack', value, times },
  };
}

const E: EnemyDef[] = [
  // ── Tier 1 ────────────────────────────────────────────────
  { id: 'slime', name: 'Slime', hp: 4, armor: 0, glyph: '🟢', tier: 1, intentCycle: [atk(2)] },
  { id: 'arciere', name: 'Arciere Goblin', hp: 3, armor: 0, glyph: '🏹', tier: 1, intentCycle: [atk(3)] },
  { id: 'sciame', name: 'Sciame', hp: 2, armor: 0, glyph: '🦟', tier: 1, intentCycle: [atk(1)] },
  {
    id: 'ragno', name: 'Ragno', hp: 3, armor: 0, glyph: '🕷', tier: 1,
    intentCycle: [
      { label: 'Veleno 2', glyph: '☠', effect: { kind: 'poison', value: 2 } },
      atk(1),
    ],
  },
  {
    id: 'bruto', name: 'Bruto', hp: 8, armor: 0, glyph: '🪓', tier: 1,
    intentCycle: [
      { label: 'Carica…', glyph: '💢', effect: { kind: 'charge' } },
      atk(6),
    ],
  },

  // ── Tier 2 ────────────────────────────────────────────────
  {
    id: 'sciamano', name: 'Sciamano', hp: 5, armor: 0, glyph: '🪶', tier: 2,
    intentCycle: [
      { label: 'Cura 3 a un alleato', glyph: '✚', effect: { kind: 'healAlly', value: 3, soloDamage: 2 } },
    ],
  },
  { id: 'cavaliere', name: 'Cavaliere', hp: 6, armor: 2, glyph: '🛡', tier: 2, intentCycle: [atk(3)] },
  {
    id: 'ruggine', name: 'Ruggine', hp: 5, armor: 1, glyph: '🦠', tier: 2, elite: true,
    intentCycle: [
      { label: 'Blocca un dado su ∅', glyph: '🔒', effect: { kind: 'rust' } },
      atk(2),
    ],
  },
  {
    id: 'sigillo', name: 'Sigillo', hp: 6, armor: 0, glyph: '🔯', tier: 2, elite: true,
    intentCycle: [
      { label: 'Sigilla l\'ultimo dado', glyph: '🚫', effect: { kind: 'seal' } },
      atk(2),
    ],
  },
  {
    id: 'necrofago', name: 'Necrofago', hp: 6, armor: 0, glyph: '🧟', tier: 2,
    intentCycle: [atk(2), { label: 'Si rimargina 3', glyph: '✚', effect: { kind: 'healSelf', value: 3 } }],
  },
  {
    id: 'cultista', name: 'Cultista', hp: 4, armor: 0, glyph: '🕯', tier: 2,
    intentCycle: [
      { label: '+2 armatura a tutti', glyph: '🛡', effect: { kind: 'armorAllies', value: 2 } },
      atk(2),
    ],
  },
  {
    id: 'ombra', name: 'Ombra', hp: 4, armor: 0, glyph: '🌑', tier: 2, elite: true,
    intentCycle: [
      { label: 'Ruba 1 rilancio', glyph: '↻', effect: { kind: 'drainReroll', value: 1 } },
      atk(2),
    ],
  },

  // ── Tier 3 ────────────────────────────────────────────────
  {
    id: 'golem', name: 'Golem', hp: 10, armor: 3, glyph: '🗿', tier: 3,
    intentCycle: [{ label: 'Carica…', glyph: '💢', effect: { kind: 'charge' } }, atk(5)],
  },
  {
    id: 'ariete', name: 'Ariete', hp: 12, armor: 1, glyph: '🐏', tier: 3, elite: true,
    intentCycle: [{ label: 'Carica…', glyph: '💢', effect: { kind: 'charge' } }, atk(8)],
  },
  {
    id: 'chiericoNero', name: 'Chierico Nero', hp: 5, armor: 1, glyph: '⛧', tier: 3,
    intentCycle: [
      { label: 'Veleno 3', glyph: '☠', effect: { kind: 'poison', value: 3 } },
      { label: 'Cura 3 a un alleato', glyph: '✚', effect: { kind: 'healAlly', value: 3, soloDamage: 3 } },
    ],
  },
  { id: 'vespaio', name: 'Vespaio', hp: 3, armor: 0, glyph: '🐝', tier: 3, intentCycle: [atk(2), atk(1, 2)] },

  // ── Boss (uno per modificatore) ───────────────────────────
  {
    id: 'bossOrdinatore', name: 'L\'Ordinatore', hp: 40, armor: 1, glyph: '📏', tier: 3,
    intentCycle: [atk(4), atk(3), { label: 'Ordina il campo', glyph: '📏', effect: { kind: 'armorUp', value: 2 } }],
  },
  {
    id: 'bossMuto', name: 'Il Muto', hp: 45, armor: 0, glyph: '🤐', tier: 3,
    intentCycle: [atk(5), { label: 'Silenzio', glyph: '🤐', effect: { kind: 'drainReroll', value: 3 } }, atk(3)],
  },
  {
    id: 'bossEsattore', name: 'L\'Esattore', hp: 42, armor: 2, glyph: '💰', tier: 3,
    intentCycle: [atk(4), { label: 'Riscuote', glyph: '💰', effect: { kind: 'seal' } }, atk(6)],
  },
  {
    id: 'bossSpecchio', name: 'Lo Specchio', hp: 44, armor: 1, glyph: '🪞', tier: 3,
    intentCycle: [atk(4), atk(2, 2), { label: 'Si riflette', glyph: '🪞', effect: { kind: 'healSelf', value: 6 } }],
  },
  {
    id: 'bossMetronomo', name: 'Il Metronomo', hp: 46, armor: 1, glyph: '⏱', tier: 3,
    intentCycle: [atk(3), atk(4), atk(5), atk(6)],
  },
  {
    id: 'bossImpaziente', name: 'L\'Impaziente', hp: 8000, armor: 0, glyph: '⏳', tier: 3, noScale: true,
    intentCycle: [atk(2), atk(3), atk(4), atk(5), atk(6)],
  },
];

export const ENEMY_LIST: readonly EnemyDef[] = E;
export const ENEMIES: Readonly<Record<string, EnemyDef>> = Object.fromEntries(E.map((x) => [x.id, x]));

export function enemyDef(id: string): EnemyDef {
  const def = ENEMIES[id];
  if (!def) throw new Error(`Nemico sconosciuto: ${id}`);
  return def;
}

export const BOSS_IDS = [
  'bossOrdinatore', 'bossMuto', 'bossEsattore', 'bossSpecchio', 'bossMetronomo', 'bossImpaziente',
] as const;

/**
 * L'Impaziente non è un muro di HP: è un timer. Chiede 1600 danni a turno e
 * non c'è build al piano 1 che ce la faccia — quindi vive solo al piano 3,
 * dove la domanda "hai un piano B?" ha una risposta possibile.
 * Spostare in rarità, non indebolire (§13).
 */
export function bossPoolForFloor(floor: number): string[] {
  return BOSS_IDS.filter((id) => id !== 'bossImpaziente' || floor >= 3);
}

export const BOSS_MODIFIER_FOR: Record<string, string> = {
  bossOrdinatore: 'ordinatore',
  bossMuto: 'muto',
  bossEsattore: 'esattore',
  bossSpecchio: 'specchio',
  bossMetronomo: 'metronomo',
  bossImpaziente: 'impaziente',
};

export function makeEnemy(defId: string, slot: number, hpScale = 1): Enemy {
  const def = enemyDef(defId);
  const hp = Math.max(1, Math.round(def.hp * (def.noScale ? 1 : hpScale)));
  return {
    id: `${defId}@${slot}`,
    defId,
    name: def.name,
    hp,
    maxHp: hp,
    armor: def.armor,
    statuses: [],
    intentCycle: def.intentCycle,
    intentIndex: 0,
    alive: true,
    slot,
    glyph: def.glyph,
  };
}

// ─────────────────────────────────────────────────────────────
// Esecuzione degli intenti
// ─────────────────────────────────────────────────────────────

export function executeIntent(ctx: Ctx, self: Enemy, intent: Intent): void {
  const st = ctx.state;
  const e = intent.effect;

  switch (e.kind) {
    case 'attack': {
      for (let i = 0; i < (e.times ?? 1); i++) {
        if (!self.alive) break;
        damageHero(ctx, e.value, self.id);
      }
      break;
    }
    case 'charge':
    case 'nothing':
      break;

    case 'healAlly': {
      const hurt = st.enemies.filter((x) => x.alive && x.id !== self.id && x.hp < x.maxHp);
      if (hurt.length === 0) {
        const others = st.enemies.filter((x) => x.alive && x.id !== self.id);
        if (others.length === 0) {
          damageHero(ctx, e.soloDamage, self.id);
        } else {
          const t = others[st.rng.int(others.length)];
          t.hp = Math.min(t.maxHp, t.hp + e.value);
        }
      } else {
        const t = hurt[st.rng.int(hurt.length)];
        t.hp = Math.min(t.maxHp, t.hp + e.value);
        ctx.log({ t: 'note', text: `${self.name} cura ${t.name} di ${e.value}` });
      }
      break;
    }

    case 'healSelf':
      self.hp = Math.min(self.maxHp, self.hp + e.value);
      break;

    case 'armorUp':
      self.armor += e.value;
      break;

    case 'armorAllies':
      for (const x of st.enemies) if (x.alive) x.armor += e.value;
      break;

    case 'poison':
      addStatus(st.hero, 'poison', e.value);
      ctx.log({ t: 'status', targetId: 'hero', kind: 'poison', value: e.value });
      break;

    case 'rust':
      st.rustPending += 1;
      break;

    case 'seal': {
      const last = st.lastAssignment;
      if (last) {
        const die = ctx.die(last.dieId);
        if (die && !die.isSignature) {
          st.sealed.push(last.dieId);
          ctx.log({ t: 'note', text: `${die.name} è sigillato: salta il prossimo turno` });
        }
      }
      break;
    }

    case 'drainReroll':
      st.rerolls = Math.max(0, st.rerolls - e.value);
      break;
  }

  // Le spine rispondono anche agli attacchi non fisici.
  void dealDamage;
}
