/**
 * Catalogo dadi = catalogo equipaggiamento.
 * Dati dichiarativi: aggiungerne uno è un task meccanico.
 */
import type { Die, DieDef, FaceTuple, Rarity } from './types';
import { face } from './faces';

const D: DieDef[] = [];

function d(
  id: string,
  name: string,
  rarity: Rarity,
  tint: string,
  faces: [string, string, string, string, string, string],
  profile: string,
): DieDef {
  const def: DieDef = { id, name, profile, faces, tint, rarity };
  D.push(def);
  return def;
}

// ── Dadi firma (uno per eroe, mai nel sacchetto) ─────────────
d('spadone', 'Spadone', 'starter', '#8a94a6', ['dmg3', 'dmg2', 'dmg2', 'shd2', 'dmg1', 'empty'], 'Il ferro dell\'eroe: colpisce sempre, sorprende mai.');
d('pugnale', 'Pugnale', 'starter', '#9aa7b0', ['dmg2', 'dmg1', 'mark1', 'dmg1', 'rr1', 'empty'], 'Poco danno, tanto tempo. Il marchio fa il resto.');
d('bastone', 'Bastone', 'starter', '#5a4f8c', ['dmg2', 'bur2', 'wild1', 'rr1', 'sto2', 'empty'], 'Un attrezzo per tutto, buono per niente. Finché non lo incidi.');

// ── I sette del documento ────────────────────────────────────
d('spadaCorta', 'Spada Corta', 'common', '#8a94a6', ['dmg2', 'dmg2', 'dmg1', 'dmg1', 'shd1', 'empty'], 'Noioso, affidabile.');
d('asciaPesante', 'Ascia Pesante', 'common', '#b4553c', ['dmg5', 'empty', 'empty', 'dmg2', 'empty', 'dmg1'], 'O disastro o niente.');
d('brocchiere', 'Brocchiere', 'common', '#7d8794', ['shd2', 'shd3', 'shd2', 'shd1', 'dmg1', 'empty'], 'Difesa pura.');
d('fialaOlio', 'Fiala d\'Olio', 'uncommon', '#d97b32', ['bur2', 'bur1', 'bur3', 'empty', 'empty', 'rr1'], 'Anti-armatura.');
d('grimorio', 'Grimorio', 'uncommon', '#5a4f8c', ['dmg2all', 'sto2', 'wild1', 'dmg1', 'empty', 'empty'], 'Utility.');
d('rampino', 'Rampino', 'rare', '#6b6152', ['mark1', 'mark1', 'cat1', 'rr1', 'dmg1', 'empty'], 'Zero danno, pezzo da ×40.');
d('talismano', 'Talismano', 'uncommon', '#d4a344', ['vig1', 'vig1', 'heal2', 'empty', 'empty', 'shd1'], 'Investimento a lungo termine.');

// ── Armi ─────────────────────────────────────────────────────
d('mazza', 'Mazza Ferrata', 'common', '#6f7683', ['dmg2', 'dmg2', 'dmg2', 'empty', 'dmg1', 'shd1'], 'Tre facce identiche. La coppia di posizione è quasi garantita.');
d('lancia', 'Lancia', 'common', '#a08b6a', ['dmg1x2', 'dmg2', 'dmg1', 'dmg1x2', 'empty', 'empty'], 'Colpisce due file. Ama gli sciami.');
d('balestra', 'Balestra', 'uncommon', '#7a6a55', ['dmg4', 'empty', 'dmg2', 'empty', 'rr1', 'empty'], 'Ricarica lenta, buco grosso.');
d('stiletto', 'Stiletto', 'uncommon', '#c0c6cf', ['dmg1', 'mark1', 'dmg1', 'mark1', 'dmg2', 'empty'], 'Ogni marchio è un moltiplicatore che aspetta.');
d('martello', 'Martello da Guerra', 'rare', '#8c6239', ['dmg5', 'dmg1', 'empty', 'empty', 'dmg3', 'empty'], 'Metà del dado non esiste. L\'altra metà sfonda.');
d('falcione', 'Falcione', 'rare', '#6d7a54', ['dmg2x2', 'dmg1x2', 'dmg2', 'empty', 'dmg1', 'empty'], 'L\'arma degli sciami. Due bersagli per faccia.');
d('gladio', 'Gladio', 'common', '#96a0ad', ['dmg2', 'dmg1', 'dmg2', 'dmg1', 'dmg2', 'dmg1'], 'Sei facce da danno. Nessuna sorpresa, nessun buco.');
d('scure', 'Scure da Boia', 'legendary', '#8c2f39', ['dmg6', 'empty', 'empty', 'empty', 'dmg3mark', 'empty'], 'Quattro facce su sei non fanno niente. Le altre due chiudono il combattimento.');

// ── Difesa e sostegno ────────────────────────────────────────
d('scudoTorre', 'Scudo a Torre', 'uncommon', '#69737f', ['shd3', 'shd3', 'shd2', 'shd1', 'empty', 'empty'], 'Muro. Ricordati che a fine turno svanisce.');
d('corazza', 'Piastre di Ricambio', 'common', '#7d8794', ['shd2', 'shd1', 'shd1', 'thorns2', 'empty', 'shd1'], 'Spine: chi ti picchia si fa male.');
d('bende', 'Bende Pulite', 'common', '#d9c9a3', ['heal2', 'heal1', 'heal1', 'empty', 'empty', 'shd1'], 'Il pronto soccorso del sacchetto.');
d('cornoBattaglia', 'Corno di Battaglia', 'uncommon', '#b98a4d', ['cat1', 'cat1', 'shd2', 'rr1', 'empty', 'empty'], 'Non fa danno, lo moltiplica.');
d('calice', 'Calice Incrinato', 'rare', '#c9a227', ['heal3', 'vig1', 'heal1', 'empty', 'empty', 'vig1'], 'Vigore: HP massimi che restano per tutta la run.');
d('reliquiario', 'Reliquiario', 'rare', '#d4a344', ['vig1', 'vig1', 'vig1', 'heal2', 'empty', 'empty'], 'Sui trash fight lo giochi sempre, sul boss mai.');

// ── Elementali ───────────────────────────────────────────────
d('fiaccola', 'Fiaccola', 'common', '#d97b32', ['bur1', 'bur1', 'dmg1', 'empty', 'bur2', 'empty'], 'Brucia ignora l\'armatura.');
d('ampollaVeleno', 'Ampolla di Veleno', 'uncommon', '#6f9b4a', ['poi1', 'poi2', 'poi1', 'empty', 'dmg1', 'empty'], 'Il veleno raddoppia ogni turno. Metti presto, guarda dopo.');
d('brinaAntica', 'Brina Antica', 'rare', '#7fb0c4', ['frz1', 'shd2', 'frz1', 'empty', 'shd1', 'empty'], 'Un turno saltato è un turno guadagnato.');
d('braciere', 'Braciere Portatile', 'legendary', '#e0622a', ['bur4all', 'bur3', 'bur2', 'empty', 'empty', 'bur1'], 'Tutto il campo in fiamme.');
d('caldaia', 'Caldaia', 'legendary', '#4f7a3c', ['poi2all', 'poi3', 'poi1', 'empty', 'empty', 'dmg1'], 'Veleno su tutti. Poi conta fino a quattro.');

// ── Utility e combo ──────────────────────────────────────────
d('clessidraLegno', 'Clessidra di Legno', 'common', '#a08b6a', ['sto2', 'rr1', 'sto2', 'empty', 'dmg1', 'empty'], 'Sposta valore da un turno all\'altro.');
d('specchietto', 'Specchietto', 'uncommon', '#b8c4cc', ['wild1', 'wild1', 'dmg1', 'empty', 'rr1', 'empty'], 'Due Jolly: il dado diventa quello che ti serve.');
d('tamburo', 'Tamburo di Guerra', 'rare', '#8c6239', ['echo1', 'dmg2', 'empty', 'dmg1', 'empty', 'cat1'], 'Eco: l\'ultimo dado suona due volte.');
d('ancoraOssa', 'Ancora d\'Ossa', 'uncommon', '#e8dcc8', ['anchor1', 'dmg2', 'anchor1', 'shd1', 'empty', 'empty'], 'Blocca la faccia buona anche per il turno dopo.');
d('bilancia', 'Bilancia del Mercante', 'rare', '#c9a227', ['barter1', 'dmg2', 'barter1', 'rr1', 'empty', 'empty'], 'Brucia un dado per raddoppiarne un altro.');
d('occhioVetro', 'Occhio di Vetro', 'uncommon', '#7fb0c4', ['omen1', 'rr1', 'mark1', 'empty', 'dmg1', 'empty'], 'Sapere cosa arriva vale più di due danni.');
d('dadoTruccato', 'Dado Truccato', 'legendary', '#d4a344', ['echo2', 'cat2', 'wild1', 'rr2', 'empty', 'empty'], 'Zero danno stampato. Il pezzo più forte del gioco.');
d('sassolino', 'Sassolino', 'common', '#8b8b83', ['dmg1', 'empty', 'empty', 'empty', 'empty', 'empty'], 'Fa schifo. Ma diluisce, e con Marea di Ossa la diluizione è potenza.');

export const DICE: readonly DieDef[] = D;

const BY_ID = new Map(D.map((x) => [x.id, x]));

export function dieDef(id: string): DieDef {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`Dado sconosciuto: ${id}`);
  return def;
}

export function dieDefExists(id: string): boolean {
  return BY_ID.has(id);
}

/** Dadi che possono comparire come ricompensa (esclusi i firma). */
export const REWARD_DICE = D.filter((x) => x.rarity !== 'starter');

let counter = 0;

/** Azzera il contatore degli id d'istanza: serve alla riproducibilità dei test. */
export function resetDieCounter(): void {
  counter = 0;
}

/** Istanzia un dado dal catalogo. Le facce sono copiate: la chirurgia è per istanza. */
export function makeDie(defId: string, opts: { signature?: boolean } = {}): Die {
  const def = dieDef(defId);
  const faces = def.faces.map((f) => ({ ...face(f) })) as FaceTuple;
  counter += 1;
  return {
    id: `${defId}#${counter}`,
    defId,
    name: def.name,
    faces,
    isSignature: opts.signature ?? false,
    tint: def.tint,
  };
}

export function cloneDie(die: Die, idSuffix: string): Die {
  return {
    ...die,
    id: `${die.id}${idSuffix}`,
    faces: die.faces.map((f) => ({ ...f })) as FaceTuple,
  };
}
