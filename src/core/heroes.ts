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
    startingDiceIds: ['spadaCorta', 'stiletto', 'brocchiere', 'clessidraLegno', 'bende'],
    passive: 'Pesca 5 dadi invece di 4.',
    drawCount: 5,
  },
  {
    id: 'mago',
    name: 'Mago',
    hp: 8,
    glyph: '🔮',
    signatureDieId: 'bastone',
    startingDiceIds: ['spadaCorta', 'fialaOlio', 'grimorio', 'fiaccola', 'bende'],
    passive: 'Ogni ∅ ti ridà un rilancio. Fino a 4 volte per turno.',
    drawCount: 4,
    /**
     * Il motore del Mago: ogni ∅ ridà la carica spesa, così rilanciare costa
     * quasi niente. Il tetto a 4 per turno è il solo freno — un loop senza
     * condizione d'uscita non è dopamina, è un softlock (§9).
     */
    onRoll(ctx) {
      const st = ctx.state;
      const used = st.flags['turn.magoRefund'] ?? 0;
      if (used >= 4) return;
      const empties = st.hand.filter((r) => !r.assigned && ctx.faceOf(r).kind === 'empty').length;
      if (empties === 0) return;
      const refund = Math.min(empties, 4 - used);
      st.flags['turn.magoRefund'] = used + refund;
      st.rerolls += refund;
      ctx.log({ t: 'note', text: `∅ ×${refund} → +${refund} rilanci` });
    },
  },
];

export const HERO_LIST: readonly HeroDef[] = H;
export const HEROES: Readonly<Record<string, HeroDef>> = Object.fromEntries(H.map((h) => [h.id, h]));
