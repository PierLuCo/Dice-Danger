/**
 * Boss modifier (§10.7).
 * La sfida non sono gli HP: sono le regole che invalidano **un asse** della
 * build. Nessuno è un muro. Ognuno chiede: la tua build ha un piano B?
 */
import type { BossModifier } from './types';
import { face } from './faces';

const B: BossModifier[] = [
  {
    id: 'ordinatore',
    name: 'L\'Ordinatore',
    rule: 'Le facce a indice dispari (1, 3, 5) non fanno nulla.',
    kills: 'le build di layout',
    onFaceLand(ctx, a) {
      if (a.faceIndex % 2 === 0) return;
      a.face = { ...face('empty') };
      ctx.log({ t: 'note', text: 'L\'Ordinatore: indice dispari, la faccia tace' });
    },
  },
  {
    id: 'muto',
    name: 'Il Muto',
    rule: 'Zero rilanci. Quello che esce, esce.',
    kills: 'il Loop',
    onCombatStart(ctx) {
      ctx.state.rerolls = 0;
      ctx.state.maxRerolls = 0;
    },
    onTurnStart(ctx) {
      ctx.state.rerolls = 0;
      ctx.state.maxRerolls = 0;
    },
    onRoll(ctx) {
      ctx.state.rerolls = 0;
    },
  },
  {
    id: 'esattore',
    name: 'L\'Esattore',
    rule: 'Il primo dado assegnato ogni turno viene scartato senza effetto.',
    kills: 'il Picco',
    onFaceLand(ctx, a) {
      if (ctx.state.assignedThisTurn !== 1 || a.depth !== 0) return;
      a.face = { ...face('empty') };
      ctx.log({ t: 'note', text: 'L\'Esattore riscuote il primo dado' });
    },
  },
  {
    id: 'specchio',
    name: 'Lo Specchio',
    rule: 'Ogni moltiplicatore sopra ×3 viene azzerato a ×1.',
    kills: 'le catene',
    modifyPacket(_ctx, p) {
      if (p.mult > 3) p.mult = 1;
    },
  },
  {
    id: 'metronomo',
    name: 'Il Metronomo',
    rule: 'Assegnazione obbligata in ordine crescente di indice di faccia.',
    kills: 'il freestyle',
    canAssign(ctx, a) {
      if (a.faceIndex < ctx.state.lastAssignedIndex) {
        return `Il Metronomo pretende ordine: dopo l'indice ${ctx.state.lastAssignedIndex} non puoi tornare a ${a.faceIndex}.`;
      }
      return null;
    },
  },
  {
    id: 'impaziente',
    name: 'L\'Impaziente',
    rule: '8000 HP, ma al turno 5 se ne va — e ti porta con sé.',
    kills: 'la Marea',
    onTurnStart(ctx) {
      if (ctx.state.turn <= 5) return;
      ctx.log({ t: 'note', text: 'L\'Impaziente si stufa. Fine.' });
      ctx.state.hero.hp = 0;
    },
  },
];

export const BOSS_MODIFIER_LIST: readonly BossModifier[] = B;
export const BOSS_MODIFIERS: Readonly<Record<string, BossModifier>> = Object.fromEntries(
  B.map((x) => [x.id, x]),
);
