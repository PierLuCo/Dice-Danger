/** I tre eroi di partenza (§10.1). Il dado firma non entra mai nel sacchetto. */
import type { HeroDef } from './types';

const H: HeroDef[] = [
  {
    id: 'mercenario',
    name: 'Mercenario',
    hp: 12,
    glyph: '🗡',
    signatureDieId: 'spadone',
    startingDiceIds: ['spadaCorta', 'spadaCorta', 'brocchiere', 'mazza', 'bende'],
    passive: 'Gli scudi in eccesso non svaniscono a fine turno.',
    drawCount: 4,
    onTurnEnd(ctx) {
      ctx.state.flags.keepShield = 1;
    },
  },
  {
    id: 'ladro',
    name: 'Ladro',
    hp: 9,
    glyph: '🎭',
    signatureDieId: 'pugnale',
    startingDiceIds: ['spadaCorta', 'stiletto', 'clessidraLegno', 'fiaccola', 'bende'],
    passive: 'Pesca 5 dadi invece di 4.',
    drawCount: 5,
  },
  {
    id: 'mago',
    name: 'Mago',
    hp: 8,
    glyph: '🔮',
    signatureDieId: 'bastone',
    startingDiceIds: ['fialaOlio', 'fiaccola', 'clessidraLegno', 'spadaCorta', 'bende'],
    passive: 'Ogni ∅ nel primo tiro del turno dà +1 rilancio.',
    drawCount: 4,
    onRoll(ctx) {
      const st = ctx.state;
      if (st.flags['turn.mago']) return;
      st.flags['turn.mago'] = 1;
      const empties = st.hand.filter((r) => !r.assigned && ctx.faceOf(r).kind === 'empty').length;
      if (empties > 0) {
        st.rerolls += empties;
        ctx.log({ t: 'note', text: `∅ ×${empties} → +${empties} rilanci` });
      }
    },
  },
];

export const HERO_LIST: readonly HeroDef[] = H;
export const HEROES: Readonly<Record<string, HeroDef>> = Object.fromEntries(H.map((h) => [h.id, h]));
