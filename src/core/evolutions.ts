/**
 * Evoluzione di classe: si sceglie dopo ogni boss e riscrive **tutti** i dadi
 * posseduti, una volta sola, in modo permanente (§12).
 */
import type { Die, Evolution, Face, FaceKind, Rider } from './types';
import { GLYPH } from './faces';
import { face } from './faces';

/** Deriva una faccia nuova da una esistente: id e label restano leggibili. */
function derive(base: Face, patch: Partial<Face> & { rider?: Rider }): Face {
  const next: Face = { ...base, ...patch };
  const riderTag = next.rider ? `+${GLYPH[next.rider.kind]}${next.rider.value || ''}` : '';
  const valueTag = next.kind === 'empty' ? '' : `${next.value}`;
  next.glyph = GLYPH[next.kind];
  next.label = `${next.glyph}${valueTag}${next.targets === 2 ? '×2' : next.targets === 'all' ? ' AoE' : ''}${riderTag}`;
  next.id = `${base.id}*${next.kind}${next.value}${riderTag}`;
  return next;
}

function eachFace(die: Die, fn: (f: Face, i: number) => Face | null): void {
  for (let i = 0; i < 6; i++) {
    const out = fn(die.faces[i], i);
    if (out) die.faces[i] = out;
  }
}

const isDamaging = (k: FaceKind) => k === 'damage';

const E: Evolution[] = [
  // ── Mercenario ────────────────────────────────────────────
  {
    id: 'berserker',
    heroId: 'mercenario',
    name: 'Berserker',
    desc: 'Ogni faccia 🛡 diventa ⚔ dello stesso valore. Niente più difesa, solo ferro.',
    rewrite(die) {
      eachFace(die, (f) => (f.kind === 'shield' ? derive(f, { kind: 'damage', rider: undefined }) : null));
    },
  },
  {
    id: 'guardiano',
    heroId: 'mercenario',
    name: 'Guardiano',
    desc: 'Ogni faccia ⚔ senza rider applica anche 🛡1.',
    rewrite(die) {
      eachFace(die, (f) =>
        isDamaging(f.kind) && !f.rider ? derive(f, { rider: { kind: 'shield', value: 1 } }) : null,
      );
    },
  },
  {
    id: 'campione',
    heroId: 'mercenario',
    name: 'Campione',
    desc: '+1 al valore di ogni faccia ⚔.',
    rewrite(die) {
      eachFace(die, (f) => (isDamaging(f.kind) ? derive(f, { value: f.value + 1 }) : null));
    },
  },

  // ── Ladro ─────────────────────────────────────────────────
  {
    id: 'baro',
    heroId: 'ladro',
    name: 'Baro',
    desc: '+2 rilanci fissi e peschi 1 dado in più ogni turno.',
    bonusRerolls: 2,
    bonusDraw: 1,
  },
  {
    id: 'avvelenatore',
    heroId: 'ladro',
    name: 'Avvelenatore',
    desc: 'Ogni faccia ⚔ senza rider applica ☠1. Il veleno raddoppia ogni turno.',
    rewrite(die) {
      eachFace(die, (f) =>
        isDamaging(f.kind) && !f.rider ? derive(f, { rider: { kind: 'poison', value: 1 } }) : null,
      );
    },
  },
  {
    id: 'fantasma',
    heroId: 'ladro',
    name: 'Fantasma',
    desc: 'Ogni faccia ∅ diventa ↻1.',
    rewrite(die) {
      eachFace(die, (f) => (f.kind === 'empty' ? { ...face('rr1') } : null));
    },
  },

  // ── Mago ──────────────────────────────────────────────────
  {
    id: 'piromante',
    heroId: 'mago',
    name: 'Piromante',
    desc: 'Ogni faccia ⚔ senza rider applica 🔥1. Brucia ignora l\'armatura.',
    rewrite(die) {
      eachFace(die, (f) =>
        isDamaging(f.kind) && !f.rider ? derive(f, { rider: { kind: 'burn', value: 1 } }) : null,
      );
    },
  },
  {
    id: 'aritmante',
    heroId: 'mago',
    name: 'Aritmante',
    desc: '+1 al valore delle facce a indice pari (0, 2, 4).',
    rewrite(die) {
      eachFace(die, (f, i) => (i % 2 === 0 && f.kind !== 'empty' ? derive(f, { value: f.value + 1 }) : null));
    },
  },
  {
    id: 'evocatore',
    heroId: 'mago',
    name: 'Evocatore',
    desc: 'Ogni faccia ∅ diventa ⚔1. Niente più buchi.',
    rewrite(die) {
      eachFace(die, (f) => (f.kind === 'empty' ? { ...face('dmg1') } : null));
    },
  },

  // ── Comuni a tutti ────────────────────────────────────────
  {
    id: 'alchimista',
    heroId: '*',
    name: 'Alchimista',
    desc: '+1 al valore di ogni faccia ☠ e 🔥.',
    rewrite(die) {
      eachFace(die, (f) =>
        f.kind === 'poison' || f.kind === 'burn' ? derive(f, { value: f.value + 1 }) : null,
      );
    },
  },
  {
    id: 'tessitore',
    heroId: '*',
    name: 'Tessitore',
    desc: 'La prima faccia ∅ di ogni dado diventa ⚡1.',
    rewrite(die) {
      let done = false;
      eachFace(die, (f) => {
        if (done || f.kind !== 'empty') return null;
        done = true;
        return { ...face('cat1') };
      });
    },
  },
  {
    id: 'ossessionato',
    heroId: '*',
    name: 'Ossessionato',
    desc: 'La faccia a indice 5 di ogni dado diventa 🎯1. Il marchio moltiplica tutto.',
    rewrite(die) {
      die.faces[5] = { ...face('mark1') };
    },
  },
];

export const EVOLUTION_LIST: readonly Evolution[] = E;
export const EVOLUTIONS: Readonly<Record<string, Evolution>> = Object.fromEntries(
  E.map((e) => [e.id, e]),
);

/** Le evoluzioni offerte a un eroe dopo un boss, escluse quelle già prese. */
export function evolutionChoices(heroId: string, taken: string[]): Evolution[] {
  return E.filter((e) => (e.heroId === heroId || e.heroId === '*') && !taken.includes(e.id));
}
