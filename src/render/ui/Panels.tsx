/** Pannelli HUD: eroe, nemici, reliquie, log. */
import type { Ctx, Enemy, Status } from '../../core/types';
import { HERO_ID } from '../../core/types';
import { legalTargets } from '../../core/combat';
import { GLYPH, KIND_NAME } from '../../core/faces';
import { RELICS } from '../../core/relics';
import { BOSS_MODIFIERS } from '../../core/bossModifiers';
import { HEROES } from '../../core/heroes';
import { useGame } from '../../store/gameStore';
import { Bar, Panel, Tag, Ticker, fmt } from './atoms';

function StatusPips({ statuses }: { statuses: Status[] }) {
  if (statuses.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {statuses.map((s) => (
        <span
          key={s.kind}
          title={`${KIND_NAME[s.kind as keyof typeof KIND_NAME] ?? s.kind}: ${s.value}`}
          className="rounded bg-ink/70 px-1 font-hud text-[10px] text-bone/90"
        >
          {GLYPH[s.kind as keyof typeof GLYPH] ?? '•'}{fmt(s.value)}
        </span>
      ))}
    </div>
  );
}

export function EnemyCard({ enemy, ctx }: { enemy: Enemy; ctx: Ctx }) {
  const selectedUid = useGame((s) => s.selectedUid);
  const pendingOpts = useGame((s) => s.pendingOpts);
  const clickTarget = useGame((s) => s.clickTarget);
  useGame((s) => s.rev);

  const targetable =
    selectedUid !== null && legalTargets(ctx, selectedUid, pendingOpts).includes(enemy.id);

  return (
    <div className="flex w-[136px] flex-col items-center gap-1">
      <button
        type="button"
        disabled={!targetable}
        onClick={() => clickTarget(enemy.id)}
        className={`w-full rounded-lg border p-2 text-left backdrop-blur-sm transition
          shadow-[0_4px_14px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.06)]
          ${enemy.alive ? 'bg-wood-dark/88' : 'bg-ink/70 opacity-40 grayscale'}
          ${targetable
            ? 'cursor-pointer border-gold shadow-[0_0_20px_rgba(212,163,68,0.5)] hover:bg-blood/40 hover:scale-[1.03]'
            : 'border-ink/60'}`}
      >
        <div className="mb-1 flex items-baseline gap-1.5">
          <span className="text-lg leading-none">{enemy.glyph}</span>
          <span className="truncate text-xs font-semibold text-bone/95">{enemy.name}</span>
          {enemy.armor > 0 && (
            <span
              className="ml-auto rounded bg-pewter-dark/90 px-1 font-hud text-[10px] text-bone"
              title="Armatura: riduzione piatta su ogni colpo"
            >
              🛡{enemy.armor}
            </span>
          )}
        </div>
        <Bar value={enemy.hp} max={enemy.maxHp} tone="#c0433f" ghost="#f0a08a" />
        <div className="mt-1"><StatusPips statuses={enemy.statuses} /></div>
      </button>
    </div>
  );
}

export function HeroPanel({ ctx }: { ctx: Ctx }) {
  const selectedUid = useGame((s) => s.selectedUid);
  const pendingOpts = useGame((s) => s.pendingOpts);
  const clickTarget = useGame((s) => s.clickTarget);
  const run = useGame((s) => s.run);
  useGame((s) => s.rev);

  const st = ctx.state;
  const hero = HEROES[ctx.loadout.heroId];
  const targetable = selectedUid !== null && legalTargets(ctx, selectedUid, pendingOpts).includes(HERO_ID);

  return (
    <Panel className="w-[260px]">
      <button
        type="button"
        disabled={!targetable}
        onClick={() => clickTarget(HERO_ID)}
        className={`w-full rounded-md border p-2 text-left transition
          ${targetable ? 'cursor-pointer border-gold shadow-[0_0_16px_rgba(212,163,68,0.45)] hover:bg-venom/25' : 'border-transparent'}`}
      >
        <div className="mb-1 flex items-baseline gap-2">
          <span className="text-lg leading-none">{hero?.glyph}</span>
          <span className="text-sm">{hero?.name}</span>
          <span className="ml-auto font-hud text-[10px] text-bone/60">liv. {run?.loadout.level ?? 1}</span>
        </div>
        <Bar value={st.hero.hp} max={st.hero.maxHp} tone="#5fae6b" ghost="#e0685f" />
        <div className="mt-1 flex items-center gap-2">
          {st.hero.shield > 0 && (
            <span className="rounded bg-frost/30 px-1.5 font-hud text-[11px] text-frost">🛡 {fmt(st.hero.shield)}</span>
          )}
          <StatusPips statuses={st.hero.statuses} />
        </div>
      </button>

      <div className="mt-2 grid grid-cols-2 gap-1.5 font-hud text-[11px] text-bone/75">
        <span title="Rilanci: rilanciano tutti i dadi non assegnati">↻ rilanci <b className="text-gold">{st.rerolls}</b>/{st.maxRerolls}</span>
        <span title="Dadi nel sacchetto">🎒 sacchetto <b>{st.bag.length}</b></span>
        <span title="Dadi negli scarti">♻ scarti <b>{st.discard.length}</b></span>
        <span title="Valore messo da parte dalla faccia ⌛">⌛ riserva <b>{fmt(st.stored)}</b></span>
      </div>
      {run && (
        <div className="mt-1.5 flex items-center gap-1.5 font-hud text-sm text-gold">
          <span className="text-base leading-none">🪙</span>
          <Ticker value={run.loadout.gold} className="font-bold" />
          <span className="text-[11px] text-gold/60">oro</span>
        </div>
      )}
    </Panel>
  );
}

export function RelicShelf() {
  const run = useGame((s) => s.run);
  useGame((s) => s.rev);
  if (!run || run.loadout.relics.length === 0) return null;
  return (
    <div className="flex max-w-[54px] flex-col gap-1">
      {run.loadout.relics.map((id) => {
        const r = RELICS[id];
        if (!r) return null;
        return (
          <div
            key={id}
            title={`${r.name} — ${r.desc}`}
            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-gold/60 bg-wood-dark/90 text-xl shadow-md"
          >
            {r.glyph}
          </div>
        );
      })}
    </div>
  );
}

export function BossBanner({ ctx }: { ctx: Ctx }) {
  const id = ctx.state.bossModifierId;
  if (!id) return null;
  const mod = BOSS_MODIFIERS[id];
  if (!mod) return null;
  return (
    <div className="pop rounded-md border border-blood/70 bg-blood/25 px-3 py-1.5 text-center">
      <div className="font-hud text-[11px] uppercase tracking-widest text-blood">Regola del boss</div>
      <div className="text-sm text-bone">{mod.name} — {mod.rule}</div>
      <div className="font-hud text-[10px] text-bone/55">uccide: {mod.kills}</div>
    </div>
  );
}

export function LogFeed({ ctx }: { ctx: Ctx }) {
  useGame((s) => s.rev);
  const entries = ctx.state.log.slice(-40).reverse();
  return (
    <Panel className="max-h-[45vh] w-[300px] overflow-y-auto font-hud text-[11px] leading-relaxed">
      {entries.map((e, i) => (
        <div key={i} className="border-b border-bone/5 py-0.5 text-bone/75">
          {describe(e, ctx)}
        </div>
      ))}
    </Panel>
  );
}

function describe(e: Ctx['state']['log'][number], ctx: Ctx): string {
  const name = (id: string) => (id === HERO_ID ? 'Eroe' : ctx.enemy(id)?.name ?? id);
  switch (e.t) {
    case 'turnStart': return `── Turno ${e.turn} ──`;
    case 'damage': return `⚔ ${name(e.targetId)} subisce ${fmt(e.amount)}${e.mult > 1 ? ` (×${e.mult.toFixed(2)})` : ''}`;
    case 'shield': return `🛡 +${fmt(e.amount)} scudo`;
    case 'heal': return `✚ +${fmt(e.amount)} HP`;
    case 'vigor': return `♥ +${fmt(e.amount)} HP massimi, per sempre`;
    case 'status': return `${GLYPH[e.kind as keyof typeof GLYPH] ?? '•'} ${name(e.targetId)}: ${fmt(e.value)}`;
    case 'death': return `💀 ${name(e.targetId)} è morto`;
    case 'enemyIntent': return `${name(e.enemyId)}: ${e.label}`;
    case 'heroHurt': return `💥 l'eroe perde ${fmt(e.amount)}`;
    case 'reroll': return `↻ rilancio (${e.uids.length} dadi)`;
    case 'chainCap': return '⛓ la catena ha toccato il limite e si chiude';
    case 'overflow': return '🌌 il numero ha sfondato il limite del linguaggio';
    case 'win': return '🏆 vittoria';
    case 'lose': return '☠ sconfitta';
    case 'note': return e.text;
    default: return '';
  }
}

export function TurnBanner({ ctx }: { ctx: Ctx }) {
  useGame((s) => s.rev);
  const st = ctx.state;
  return (
    <div className="flex items-center gap-2">
      <Tag tone="#efe6d5">Turno {st.turn}</Tag>
      {st.turnMods.straight && <Tag tone="#d4a344">Scala ×3</Tag>}
      {st.turnMods.pairUids.length > 0 && <Tag tone="#d4a344">Coppia ×2</Tag>}
      {st.turnMods.catalyst > 0 && <Tag tone="#e0c04a">⚡ +{st.turnMods.catalyst}</Tag>}
      {st.targetChain && st.targetChain.count > 1 && (
        <Tag tone="#d97b32">Catena ×{st.targetChain.count}</Tag>
      )}
      {st.overflowed && <Tag tone="#ff9de2">OVERFLOW</Tag>}
    </div>
  );
}
