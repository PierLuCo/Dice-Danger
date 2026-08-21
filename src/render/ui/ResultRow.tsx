/**
 * ResultRow (§11 — Leggibilità).
 *
 * In prospettiva le facce non si leggono. Questa riga duplica **sempre** i
 * risultati in 2D, grandi e chiari, sotto il vassoio. Il dado fisico è lo
 * spettacolo, l'HUD è l'informazione: il giocatore non deve mai strizzare gli
 * occhi.
 */
import type { Ctx, RolledDie } from '../../core/types';
import { effectiveFace } from '../../core/resolve';
import { useGame } from '../../store/gameStore';
import { FaceChip, Tag } from './atoms';

function multTags(ctx: Ctx, r: RolledDie): string[] {
  const st = ctx.state;
  const out: string[] = [];
  if (st.turnMods.straight) out.push('Scala ×3');
  if (st.turnMods.pairUids.includes(r.uid)) out.push('Coppia ×2');
  const chain = st.targetChain;
  if (chain && chain.count >= 1) out.push(`Catena ×${chain.count + 1}`);
  if (st.turnMods.catalyst > 0) out.push(`⚡ +${st.turnMods.catalyst}`);
  if (st.stored > 0) out.push(`⌛ +${st.stored}`);
  if (st.pendingReps > 0) out.push(`♻ ×${Math.pow(2, st.pendingReps)}`);
  return out;
}

export default function ResultRow() {
  const ctx = useGame((s) => s.ctx);
  const selectedUid = useGame((s) => s.selectedUid);
  const pending = useGame((s) => s.pending);
  const pendingOpts = useGame((s) => s.pendingOpts);
  const clickDie = useGame((s) => s.clickDie);
  useGame((s) => s.rev);

  if (!ctx) return null;
  const st = ctx.state;
  const hand = st.hand.filter((r) => !r.assigned);
  const spent = st.hand.filter((r) => r.assigned);

  const rolling = st.phase === 'rolling';
  const companion = pendingOpts.wildUid ?? pendingOpts.sacrificeUid ?? pendingOpts.anchorUid;
  const prompt =
    pending === 'wild' ? '★ Scegli il dado da copiare'
      : pending === 'sacrifice' ? '♻ Scegli il dado da bruciare'
        : pending === 'anchor' ? '🔒 Scegli il dado da bloccare per il turno prossimo'
          : null;

  return (
    <div className="pointer-events-auto flex flex-col items-center gap-1.5">
      {prompt && (
        <div className="pop rounded-md border border-gold/70 bg-ink/85 px-3 py-1 font-hud text-xs text-gold">
          {prompt}
        </div>
      )}

      {rolling && (
        <div className="pop rounded-md border border-bone/25 bg-ink/85 px-3 py-1 font-hud text-xs text-bone/70">
          I dadi stanno rotolando…
        </div>
      )}

      <div className="flex flex-wrap items-end justify-center gap-2">
        {hand.map((r) => {
          if (r.pending) {
            return (
              <div
                key={r.uid}
                className="flex w-[92px] flex-col items-center gap-1 rounded-lg border border-ink/60 bg-wood-dark/60 p-1.5"
              >
                <span className="w-full truncate text-center text-[11px] text-bone/50">
                  {ctx.die(r.dieId)?.name ?? '—'}
                </span>
                <span className="flex h-14 w-14 animate-pulse items-center justify-center rounded-md bg-ink/60 text-2xl text-bone/40">
                  🎲
                </span>
                <span className="font-hud text-[10px] text-bone/40">per aria</span>
              </div>
            );
          }
          const die = ctx.die(r.dieId);
          const face = effectiveFace(ctx, r);
          const isSelected = r.uid === selectedUid;
          const isCompanion = r.uid === companion;
          return (
            <button
              key={r.uid}
              type="button"
              onClick={() => clickDie(r.uid)}
              className={`group flex w-[92px] flex-col items-center gap-1 rounded-lg border p-1.5 transition
                ${isSelected ? 'border-gold bg-gold/15' : isCompanion ? 'border-arcane bg-arcane/20' : 'border-ink/60 bg-wood-dark/80 hover:bg-wood/80'}
                ${r.locked ? 'ring-1 ring-pewter/60' : ''}`}
              title={die?.name}
            >
              <span className="w-full truncate text-center text-[11px] text-bone/70">{die?.name ?? '—'}</span>
              <FaceChip face={face} size="lg" index={r.faceIndex} />
              <span className="font-hud text-[10px] text-bone/55">
                {r.locked ? '🔒 bloccato' : `indice ${r.faceIndex}`}
              </span>
            </button>
          );
        })}

        {hand.length === 0 && (
          <div className="rounded-md border border-ink/50 bg-wood-dark/70 px-4 py-3 text-sm text-bone/60">
            Mano vuota — chiudi il turno.
          </div>
        )}
      </div>

      <div className="flex min-h-[22px] flex-wrap items-center justify-center gap-1.5">
        {!rolling && multTags(ctx, hand.find((r) => r.uid === selectedUid) ?? hand[0] ?? { uid: '' } as RolledDie).map((t) => (
          <Tag key={t} tone="#d4a344">{t}</Tag>
        ))}
        {spent.length > 0 && (
          <span className="ml-2 flex items-center gap-1 opacity-45">
            {spent.slice(-6).map((r) => (
              <FaceChip key={r.uid} face={effectiveFace(ctx, r)} size="sm" dim />
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
