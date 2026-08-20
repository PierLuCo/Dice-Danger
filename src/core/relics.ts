/**
 * Reliquie: globali, permanenti, sempre attive (§10.5).
 * Sono l'unico stadio della pipeline che scala in modo moltiplicativo senza
 * chiedere layout — per questo sono rare e poche.
 */
import type { Assignment, FaceIndex, Relic } from './types';
import { OPPOSITE_FACE } from './types';
import { advance, face } from './faces';
import { BASE_REROLLS } from './constants';

const R: Relic[] = [
  {
    id: 'dadoPesato',
    name: 'Dado Pesato',
    glyph: '⚖',
    rarity: 'legendary',
    desc: 'Faccia pari → ritira il dado e somma i due effetti. Massimo 3 link.',
    onAssignResolved(ctx, a) {
      if (a.depth >= 3) return;
      if (a.faceIndex % 2 !== 0) return;
      const die = ctx.die(a.dieId);
      if (!die) return;
      const idx = ctx.state.rng.int(6) as FaceIndex;
      const f = die.faces[idx];
      ctx.log({ t: 'note', text: `⚖ Dado Pesato → ${f.label}` });
      const next: Assignment = {
        uid: `${a.uid}~peso${a.depth}`,
        dieId: a.dieId,
        faceIndex: idx,
        face: { ...f },
        targetId: a.targetId,
        depth: a.depth + 1,
      };
      ctx.chain(next);
    },
  },
  {
    id: 'specchioIncrinato',
    name: 'Specchio Incrinato',
    glyph: '🪞',
    rarity: 'rare',
    desc: 'Ogni faccia applica anche metà dell\'effetto della faccia opposta (0↔5, 1↔4, 2↔3).',
    onAssignResolved(ctx, a) {
      if (a.depth !== 0) return;
      const die = ctx.die(a.dieId);
      if (!die) return;
      const opp = die.faces[OPPOSITE_FACE[a.faceIndex]];
      const half = Math.floor(opp.value / 2);
      if (half <= 0) return;
      ctx.chain({
        ...a,
        uid: `${a.uid}~specchio`,
        face: { ...opp, value: half, rider: undefined },
        depth: a.depth + 1,
      });
    },
  },
  {
    id: 'clessidraFerro',
    name: 'Clessidra di Ferro',
    glyph: '⏳',
    rarity: 'rare',
    desc: 'I rilanci non si azzerano tra combattimenti: si accumulano fino a 6.',
    onCombatEnd(ctx) {
      const room = Math.max(0, 6 - (BASE_REROLLS + ctx.loadout.bonusRerolls));
      ctx.loadout.bankedRerolls = Math.max(0, Math.min(room, ctx.state.rerolls));
    },
  },
  {
    id: 'chiodoArrugginito',
    name: 'Chiodo Arrugginito',
    glyph: '🔩',
    rarity: 'uncommon',
    desc: 'Ogni ∅ che assegni infligge 1 danno a un nemico a caso.',
    onAssignResolved(ctx, a) {
      if (a.face.kind !== 'empty') return;
      const alive = ctx.state.enemies.filter((e) => e.alive);
      if (alive.length === 0) return;
      const target = alive[ctx.state.rng.int(alive.length)];
      ctx.applyPacket({
        kind: 'damage', base: 1, flat: 0, mult: 1, reps: 1,
        targetId: target.id, ignoreArmor: false, tags: ['chiodo'],
      });
    },
  },
  {
    id: 'sestoSenso',
    name: 'Sesto Senso',
    glyph: '👁',
    rarity: 'rare',
    desc: 'La faccia all\'indice 5 di ogni dado è potenziata di un rank.',
    onFaceLand(_ctx, a) {
      if (a.faceIndex !== 5) return;
      a.face = advance(a.face, 1);
    },
  },
  {
    id: 'mareaOssa',
    name: 'Marea di Ossa',
    glyph: '🌊',
    rarity: 'uncommon',
    desc: '+1 danno a tutto ogni 5 dadi posseduti.',
    modifyPacket(ctx, p) {
      if (p.kind !== 'damage') return;
      p.flat += Math.floor(ctx.loadout.dice.length / 5);
    },
  },
  {
    id: 'cuorePietra',
    name: 'Cuore di Pietra',
    glyph: '🪨',
    rarity: 'common',
    desc: '−1 rilancio, +4 HP massimi.',
    onAcquire(loadout) {
      loadout.maxHp += 4;
      loadout.hp += 4;
    },
    onCombatStart(ctx) {
      ctx.state.rerolls = Math.max(0, ctx.state.rerolls - 1);
      ctx.state.maxRerolls = ctx.state.rerolls;
    },
  },
  {
    id: 'ditaleSarto',
    name: 'Ditale del Sarto',
    glyph: '🪡',
    rarity: 'common',
    desc: 'La prima faccia ∅ che assegni ogni turno diventa ↻1.',
    onFaceLand(ctx, a) {
      if (a.face.kind !== 'empty' || ctx.state.flags['turn.ditale']) return;
      ctx.state.flags['turn.ditale'] = 1;
      a.face = { ...face('rr1') };
    },
  },
  {
    id: 'cordaBoia',
    name: 'Corda del Boia',
    glyph: '🪝',
    rarity: 'common',
    desc: '+2 danno al primo dado che assegni ogni turno.',
    modifyPacket(ctx, p) {
      if (p.kind !== 'damage' || ctx.state.assignedThisTurn !== 1) return;
      p.flat += 2;
    },
  },
  {
    id: 'bussolaRotta',
    name: 'Bussola Rotta',
    glyph: '🧭',
    rarity: 'uncommon',
    desc: 'Nei turni dispari peschi 1 dado in più.',
    onDraw(ctx) {
      if (ctx.state.turn % 2 === 1) ctx.drawExtra(1);
    },
  },
  {
    id: 'guantoPiombo',
    name: 'Guanto di Piombo',
    glyph: '🧤',
    rarity: 'rare',
    desc: 'Le facce all\'indice 0 fanno danno ×2.',
    modifyPacket(_ctx, p) {
      if (p.kind === 'damage' && p.faceIndex === 0) {
        p.mult *= 2;
        p.tags.push('Guanto ×2');
      }
    },
  },
  {
    id: 'teschioCerato',
    name: 'Teschio Cerato',
    glyph: '💀',
    rarity: 'uncommon',
    desc: '+1 danno per ogni nemico già morto in questo combattimento.',
    modifyPacket(ctx, p) {
      if (p.kind !== 'damage') return;
      p.flat += ctx.state.deaths;
    },
  },
  {
    id: 'livella',
    name: 'Livella',
    glyph: '📐',
    rarity: 'rare',
    desc: 'Se dopo il tiro tutti i dadi in mano sono su indice pari, ×2 a tutto il turno.',
    onRoll(ctx) {
      const active = ctx.state.hand.filter((r) => !r.assigned);
      const allEven = active.length > 0 && active.every((r) => r.faceIndex % 2 === 0);
      ctx.state.flags['turn.livella'] = allEven ? 1 : 0;
      if (allEven) ctx.log({ t: 'note', text: '📐 Livella: tutto pari, ×2 al turno' });
    },
    modifyPacket(ctx, p) {
      if (ctx.state.flags['turn.livella']) p.mult *= 2;
    },
  },
  {
    id: 'saccoBucato',
    name: 'Sacco Bucato',
    glyph: '🕳',
    rarity: 'uncommon',
    desc: 'A fine turno i dadi non assegnati tornano nel sacchetto invece che negli scarti.',
    onCombatStart(ctx) {
      ctx.state.flags.saccoBucato = 1;
    },
  },
  {
    id: 'candelaCorta',
    name: 'Candela Corta',
    glyph: '🕯',
    rarity: 'common',
    desc: 'Al primo turno di ogni combattimento, +3 rilanci.',
    onTurnStart(ctx) {
      if (ctx.state.turn !== 1) return;
      ctx.state.rerolls += 3;
      ctx.state.maxRerolls += 3;
    },
  },
  {
    id: 'nodoScorsoio',
    name: 'Nodo Scorsoio',
    glyph: '🪢',
    rarity: 'legendary',
    desc: 'Il 🎯 marchio non si consuma mai.',
    modifyPacket(_ctx, p) {
      const i = p.tags.indexOf('consumeMark');
      if (i >= 0) p.tags.splice(i, 1);
    },
  },
  {
    id: 'ferroCavallo',
    name: 'Ferro di Cavallo',
    glyph: '🍀',
    rarity: 'common',
    desc: 'La prima faccia ∅ di ogni combattimento diventa ⚔3.',
    onFaceLand(ctx, a) {
      if (a.face.kind !== 'empty' || ctx.state.flags.ferroCavallo) return;
      ctx.state.flags.ferroCavallo = 1;
      a.face = { ...face('dmg3') };
    },
  },
  {
    id: 'monetaDueTeste',
    name: 'Moneta a Due Teste',
    glyph: '🪙',
    rarity: 'rare',
    desc: 'Le coppie di posizione valgono ×3 invece di ×2.',
    modifyPacket(_ctx, p) {
      if (!p.tags.includes('Coppia ×2')) return;
      p.mult = (p.mult / 2) * 3;
      p.tags.push('Moneta');
    },
  },
  {
    id: 'scalaArgento',
    name: 'Scala d\'Argento',
    glyph: '🪜',
    rarity: 'legendary',
    desc: 'La Scala vale ×5 invece di ×3.',
    modifyPacket(_ctx, p) {
      if (!p.tags.includes('Scala ×3')) return;
      p.mult = (p.mult / 3) * 5;
      p.tags.push('Argento');
    },
  },
  {
    id: 'catenaCorta',
    name: 'Catena Corta',
    glyph: '⛓',
    rarity: 'rare',
    desc: 'La catena di bersaglio conta doppio: il secondo dado vale ×3, il terzo ×5.',
    modifyPacket(ctx, p) {
      const chain = ctx.state.targetChain;
      if (!chain || chain.targetId !== p.targetId || chain.count < 2) return;
      p.mult = (p.mult / chain.count) * (chain.count * 2 - 1);
      p.tags.push('Catena Corta');
    },
  },
  {
    id: 'saleGrosso',
    name: 'Sale Grosso',
    glyph: '🧂',
    rarity: 'uncommon',
    desc: 'Il veleno parte già raddoppiato.',
    modifyPacket(_ctx, p) {
      if (p.kind === 'poison') p.mult *= 2;
    },
  },
  {
    id: 'legaccio',
    name: 'Legaccio',
    glyph: '🎗',
    rarity: 'legendary',
    desc: 'I dadi firma vengono pescati due volte.',
    onDraw(ctx) {
      const snapshot = ctx.state.hand.slice();
      for (const r of snapshot) {
        const die = ctx.die(r.dieId);
        if (die?.isSignature) ctx.addToHand(r.dieId, r.faceIndex, true);
      }
    },
  },
];

export const RELIC_LIST: readonly Relic[] = R;
export const RELICS: Readonly<Record<string, Relic>> = Object.fromEntries(R.map((x) => [x.id, x]));

export function relic(id: string): Relic | undefined {
  return RELICS[id];
}
