/** Accessori: uno slot per dado (§10.4). */
import type { Accessory } from './types';

const A: Accessory[] = [
  {
    id: 'cera',
    name: 'Cera',
    glyph: '🕯',
    desc: 'Sempre in mano, non entra mai nel sacchetto. Il tutor: garantisce il pezzo chiave.',
    // Letto da `bag.isAlwaysInHand`: non serve nessun hook.
  },
  {
    id: 'feltro',
    name: 'Feltro',
    glyph: '🧵',
    desc: 'Dopo l\'assegnazione torna subito nel sacchetto invece che negli scarti.',
    // Letto da `bag.discardDie`.
  },
  {
    id: 'gemello',
    name: 'Gemello',
    glyph: '👯',
    desc: 'Quando lo peschi, peschi anche una sua copia.',
    onDrawDie(ctx, r) {
      if (r.ephemeral) return; // la copia non genera un'altra copia
      ctx.addToHand(r.dieId, r.faceIndex, true);
    },
  },
  {
    id: 'runa',
    name: 'Runa',
    glyph: 'ᚱ',
    desc: 'Le facce da danno di questo dado applicano anche 🔥1.',
    onFaceLand(_ctx, a) {
      if (a.face.kind === 'damage' && !a.face.rider) {
        a.face = { ...a.face, rider: { kind: 'burn', value: 1 } };
      }
    },
  },
  {
    id: 'piombo',
    name: 'Piombo',
    glyph: '⚓',
    desc: 'Se esce ∅, il dado si ritira una volta.',
    onRollDie(ctx, r) {
      if (r.retried || r.assigned || r.locked) return;
      if (ctx.faceOf(r).kind !== 'empty') return;
      ctx.rerollOne(r.uid);
      ctx.log({ t: 'note', text: '⚓ Piombo: ritirato un ∅' });
    },
  },
  {
    id: 'catena',
    name: 'Catena',
    glyph: '⛓',
    desc: 'Se esce su una faccia pari, peschi un dado in più. Al massimo 3 volte per turno.',
    onRollDie(ctx, r) {
      if (r.assigned || r.faceIndex % 2 !== 0) return;
      const st = ctx.state;
      const used = st.flags['turn.catena'] ?? 0;
      if (used >= 3) return;
      st.flags['turn.catena'] = used + 1;
      ctx.drawExtra(1);
    },
  },
  {
    id: 'cordicella',
    name: 'Cordicella',
    glyph: '🪢',
    desc: 'Quando assegni questo dado, ne peschi subito un altro.',
    onAssignResolved(ctx, a) {
      if (a.depth !== 0) return;
      ctx.drawExtra(1);
    },
  },
  {
    id: 'cristallo',
    name: 'Cristallo',
    glyph: '💎',
    desc: 'Le facce da danno di questo dado ignorano l\'armatura.',
    modifyPacket(_ctx, p) {
      if (p.kind === 'damage') p.ignoreArmor = true;
    },
  },
];

export const ACCESSORY_LIST: readonly Accessory[] = A;
export const ACCESSORIES: Readonly<Record<string, Accessory>> = Object.fromEntries(
  A.map((x) => [x.id, x]),
);

export function accessory(id: string): Accessory | undefined {
  return ACCESSORIES[id];
}
