/** La bolla di intento: i nemici dichiarano in anticipo cosa faranno (§1). */
import type { Enemy } from '../../core/types';
import { intentAhead } from '../../core/combat';
import { getStatus } from '../../core/resolve';

export function intentText(e: Enemy, offset = 0): { glyph: string; label: string } {
  const intent = intentAhead(e, offset);
  return { glyph: intent.glyph, label: intent.label };
}

export default function IntentBubble({ enemy, depth = 1 }: { enemy: Enemy; depth?: number }) {
  if (!enemy.alive) return null;
  const frozen = getStatus(enemy, 'freeze') > 0;
  const now = intentText(enemy, 0);
  const soon = depth > 1 ? intentText(enemy, 1) : null;

  return (
    <div className="pointer-events-none flex select-none flex-col items-center">
      <div
        className={`whitespace-nowrap rounded-md border px-2 py-0.5 font-hud text-[11px] shadow-md
          ${frozen ? 'border-frost/70 bg-frost/25 text-frost' : 'border-ink/70 bg-parchment text-ink'}`}
      >
        {frozen ? '❄ Congelato' : `${now.glyph} ${now.label}`}
      </div>
      {soon && !frozen && (
        <div className="mt-0.5 whitespace-nowrap rounded border border-arcane/60 bg-ink/80 px-1.5 font-hud text-[9px] text-arcane">
          👁 poi: {soon.glyph} {soon.label}
        </div>
      )}
      <div className="h-2 w-2 rotate-45 border-b border-r border-ink/70 bg-parchment" style={{ marginTop: -4 }} />
    </div>
  );
}
