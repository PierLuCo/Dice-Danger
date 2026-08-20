/**
 * Catalogo delle facce + alberi di potenziamento.
 *
 * Le facce sono dati dichiarativi puri. `resolve.ts` non conosce nessun id:
 * legge `kind`, `value`, `targets`, `rider`. Aggiungere una faccia qui non
 * richiede mai un `if` nel motore.
 */
import type { Face, FaceKind, Rider } from './types';

export const GLYPH: Record<FaceKind, string> = {
  empty: '∅',
  damage: '⚔',
  shield: '🛡',
  heal: '✚',
  poison: '☠',
  burn: '🔥',
  freeze: '❄',
  mark: '🎯',
  thorns: '🌵',
  vigor: '♥',
  reroll: '↻',
  store: '⌛',
  echo: '⟳',
  wild: '★',
  catalyst: '⚡',
  barter: '♻',
  anchor: '🔒',
  omen: '👁',
};

/** Nome esteso italiano, per i tooltip. */
export const KIND_NAME: Record<FaceKind, string> = {
  empty: 'Vuoto',
  damage: 'Danno',
  shield: 'Scudo',
  heal: 'Cura',
  poison: 'Veleno',
  burn: 'Brucia',
  freeze: 'Gelo',
  mark: 'Marchio',
  thorns: 'Spine',
  vigor: 'Vigore',
  reroll: 'Rilancio',
  store: 'Riserva',
  echo: 'Eco',
  wild: 'Jolly',
  catalyst: 'Catalizzatore',
  barter: 'Baratto',
  anchor: 'Ancora',
  omen: 'Presagio',
};

export const KIND_DESC: Record<FaceKind, string> = {
  empty: 'Non fa niente. È il prezzo che paghi per il resto del dado.',
  damage: 'Danno diretto. L\'armatura lo riduce.',
  shield: 'Scudo all\'eroe. Svanisce a fine turno.',
  heal: 'Cura l\'eroe, mai oltre gli HP massimi.',
  poison: 'Ignora l\'armatura. Raddoppia ogni turno.',
  burn: 'Ignora l\'armatura. Si dimezza ogni turno.',
  freeze: 'Il bersaglio salta il turno.',
  mark: 'Il prossimo danno su quel bersaglio ×1,5. Stacca.',
  thorns: 'Chi colpisce l\'eroe si ferisce.',
  vigor: '+1 HP massimo, permanente per tutta la run.',
  reroll: '+1 carica di rilancio.',
  store: 'Metti da parte il valore: si somma al primo dado da danno del turno dopo.',
  echo: 'Ripete l\'ultimo dado assegnato.',
  wild: 'Copia la faccia in alto di un altro dado in mano.',
  catalyst: '+1 a tutti gli altri dadi da danno del turno.',
  barter: 'Scarta un altro dado non assegnato: questo raddoppia.',
  anchor: 'Questa faccia resta bloccata anche il turno dopo.',
  omen: 'Vedi l\'intento di due turni avanti. E +1 rilancio.',
};

const CATALOG: Record<string, Face> = {};

interface DefOpts {
  targets?: 1 | 2 | 'all';
  rider?: Rider;
  upgradesTo?: string;
  label?: string;
}

function def(id: string, kind: FaceKind, value: number, opts: DefOpts = {}): Face {
  const glyph = GLYPH[kind];
  let label = opts.label;
  if (!label) {
    label = kind === 'empty' ? glyph : value > 0 ? `${glyph}${value}` : glyph;
    if (opts.targets === 2) label += '×2';
    if (opts.targets === 'all') label += ' AoE';
    if (opts.rider) label += `+${GLYPH[opts.rider.kind]}${opts.rider.value || ''}`;
  }
  const face: Face = { id, kind, value, label, glyph, ...opts };
  CATALOG[id] = face;
  return face;
}

// ── ∅ ────────────────────────────────────────────────────────
def('empty', 'empty', 0, { upgradesTo: 'dmg1' });

// ── ⚔ Danno: ∅ → ⚔1 → ⚔2 → ⚔3 → ⚔3 + marchio ───────────────
def('dmg1', 'damage', 1, { upgradesTo: 'dmg2' });
def('dmg2', 'damage', 2, { upgradesTo: 'dmg3' });
def('dmg3', 'damage', 3, { upgradesTo: 'dmg3mark' });
def('dmg3mark', 'damage', 3, { rider: { kind: 'mark', value: 1 }, upgradesTo: 'dmg4mark' });
def('dmg4', 'damage', 4, { upgradesTo: 'dmg5' });
def('dmg4mark', 'damage', 4, { rider: { kind: 'mark', value: 1 } });
def('dmg5', 'damage', 5, { upgradesTo: 'dmg6' });
def('dmg6', 'damage', 6);

// multibersaglio: ⚔2 → ⚔2 su 2 bersagli → AoE
def('dmg1x2', 'damage', 1, { targets: 2, upgradesTo: 'dmg2x2' });
def('dmg2x2', 'damage', 2, { targets: 2, upgradesTo: 'dmg2all' });
def('dmg2all', 'damage', 2, { targets: 'all', upgradesTo: 'dmg3all' });
def('dmg3all', 'damage', 3, { targets: 'all' });

// danno con rider elementale
def('dmg2burn', 'damage', 2, { rider: { kind: 'burn', value: 1 }, upgradesTo: 'dmg3burn' });
def('dmg3burn', 'damage', 3, { rider: { kind: 'burn', value: 2 } });
def('dmg2poison', 'damage', 2, { rider: { kind: 'poison', value: 1 }, upgradesTo: 'dmg2poison2' });
def('dmg2poison2', 'damage', 2, { rider: { kind: 'poison', value: 2 } });

// ── 🛡 Scudo: ∅ → 🛡1 → 🛡2 → 🛡3 → 🛡2 + spine 2 ────────────
def('shd1', 'shield', 1, { upgradesTo: 'shd2' });
def('shd2', 'shield', 2, { upgradesTo: 'shd3' });
def('shd3', 'shield', 3, { upgradesTo: 'shd2thorns' });
def('shd2thorns', 'shield', 2, { rider: { kind: 'thorns', value: 2 }, upgradesTo: 'shd4' });
def('shd4', 'shield', 4);

// ── ✚ Cura ──────────────────────────────────────────────────
def('heal1', 'heal', 1, { upgradesTo: 'heal2' });
def('heal2', 'heal', 2, { upgradesTo: 'heal3' });
def('heal3', 'heal', 3, { upgradesTo: 'heal4' });
def('heal4', 'heal', 4);

// ── ☠ Veleno (raddoppia ogni turno: tenerlo basso) ───────────
def('poi1', 'poison', 1, { upgradesTo: 'poi2' });
def('poi2', 'poison', 2, { upgradesTo: 'poi3' });
def('poi3', 'poison', 3, { upgradesTo: 'poi2all' });
def('poi2all', 'poison', 2, { targets: 'all' });

// ── 🔥 Brucia (si dimezza: può partire alto) ─────────────────
def('bur1', 'burn', 1, { upgradesTo: 'bur2' });
def('bur2', 'burn', 2, { upgradesTo: 'bur3' });
def('bur3', 'burn', 3, { upgradesTo: 'bur5' });
def('bur5', 'burn', 5, { upgradesTo: 'bur4all' });
def('bur4all', 'burn', 4, { targets: 'all' });

// ── ❄ Gelo ──────────────────────────────────────────────────
def('frz1', 'freeze', 1, { upgradesTo: 'frz1shd' });
def('frz1shd', 'freeze', 1, { rider: { kind: 'shield', value: 2 } });

// ── 🎯 Marchio ──────────────────────────────────────────────
def('mark1', 'mark', 1, { upgradesTo: 'mark2' });
def('mark2', 'mark', 2, { upgradesTo: 'mark2all' });
def('mark2all', 'mark', 2, { targets: 'all' });

// ── 🌵 Spine ────────────────────────────────────────────────
def('thorns2', 'thorns', 2, { upgradesTo: 'thorns4' });
def('thorns4', 'thorns', 4);

// ── Utility ─────────────────────────────────────────────────
def('vig1', 'vigor', 1, { upgradesTo: 'vig2' });
def('vig2', 'vigor', 2);
def('rr1', 'reroll', 1, { upgradesTo: 'rr2' });
def('rr2', 'reroll', 2);
def('sto2', 'store', 2, { upgradesTo: 'sto4' });
def('sto4', 'store', 4);
def('echo1', 'echo', 1, { upgradesTo: 'echo2' });
def('echo2', 'echo', 2);
def('wild1', 'wild', 1);
def('cat1', 'catalyst', 1, { upgradesTo: 'cat2' });
def('cat2', 'catalyst', 2);
def('barter1', 'barter', 1);
def('anchor1', 'anchor', 1);
def('omen1', 'omen', 1);

export const FACES: Readonly<Record<string, Face>> = CATALOG;

export function face(id: string): Face {
  const f = CATALOG[id];
  if (!f) throw new Error(`Faccia sconosciuta: ${id}`);
  return f;
}

export function faceExists(id: string): boolean {
  return id in CATALOG;
}

// ─────────────────────────────────────────────────────────────
// Alberi di potenziamento
// ─────────────────────────────────────────────────────────────

/**
 * Le radici alternative del ∅: il Potenziamento su una faccia vuota
 * offre una scelta, non una strada obbligata.
 */
export const EMPTY_BRANCHES = ['dmg1', 'shd1', 'heal1', 'bur1', 'poi1', 'rr1'];

/** Le opzioni di potenziamento per una faccia. Vuota ⇒ è già in cima all'albero. */
export function upgradeOptions(f: Face): Face[] {
  if (f.kind === 'empty') return EMPTY_BRANCHES.map(face);
  return f.upgradesTo ? [face(f.upgradesTo)] : [];
}

export function isMaxed(f: Face): boolean {
  return upgradeOptions(f).length === 0;
}

/** Quanti passi di potenziamento ha già fatto una faccia (per il prezzo del negozio). */
export function faceRank(f: Face): number {
  let rank = 0;
  for (const root of ['empty', ...EMPTY_BRANCHES]) {
    let cur: Face | undefined = CATALOG[root];
    let depth = 0;
    while (cur) {
      if (cur.id === f.id) return Math.max(rank, depth);
      cur = cur.upgradesTo ? CATALOG[cur.upgradesTo] : undefined;
      depth++;
    }
  }
  return rank;
}

// ─────────────────────────────────────────────────────────────
// Pool per l'Innesto
// ─────────────────────────────────────────────────────────────

/** Facce che l'operazione Innesto può offrire, divise per rarità. */
export const GRAFT_POOL = {
  common: ['dmg1', 'dmg2', 'shd1', 'shd2', 'heal1', 'bur1', 'poi1', 'rr1'],
  uncommon: ['dmg3', 'shd3', 'heal2', 'bur2', 'poi2', 'mark1', 'cat1', 'sto2', 'anchor1'],
  rare: ['dmg4', 'dmg2x2', 'dmg2burn', 'dmg2poison', 'shd2thorns', 'frz1', 'echo1', 'wild1', 'barter1', 'omen1', 'vig1', 'mark2'],
  legendary: ['dmg5', 'dmg2all', 'dmg3mark', 'bur5', 'poi3', 'echo2', 'cat2', 'sto4', 'heal4', 'rr2'],
} as const;

export const ALL_GRAFTABLE: string[] = [
  ...GRAFT_POOL.common,
  ...GRAFT_POOL.uncommon,
  ...GRAFT_POOL.rare,
  ...GRAFT_POOL.legendary,
];

/**
 * Frattura: distruggi una faccia (→ ∅) e in cambio un'altra faccia
 * salta di `FRACTURE_STEPS` rank in un colpo solo.
 */
export const FRACTURE_STEPS = 2;

/** Applica n passi di potenziamento a una faccia, fermandosi in cima all'albero. */
export function advance(f: Face, steps: number): Face {
  let cur = f;
  for (let i = 0; i < steps; i++) {
    const opts = upgradeOptions(cur);
    if (opts.length === 0) break;
    cur = opts[0];
  }
  return cur;
}
