/** Titolo, mappa, ricompense, negozio, riposo, evoluzione, fine partita. */
import { useState } from 'react';
import type { FaceIndex, MapNode, NodeKind } from '../../core/types';
import { HERO_LIST } from '../../core/heroes';
import { dieDef } from '../../core/dice';
import { FACES } from '../../core/faces';
import { EVOLUTIONS } from '../../core/evolutions';
import { RELICS } from '../../core/relics';
import { ACCESSORIES } from '../../core/accessories';
import { ENEMIES } from '../../core/enemies';
import { BOSS_MODIFIERS } from '../../core/bossModifiers';
import { seedToString } from '../../core/rng';
import { hpScaleFor, totalFights } from '../../core/run';
import { useGame } from '../../store/gameStore';
import { Btn, DieStrip, FaceChip, Panel, Tag, Ticker } from './atoms';

// ─────────────────────────────────────────────────────────────
// Titolo
// ─────────────────────────────────────────────────────────────

export function TitleScreen() {
  const startRun = useGame((s) => s.startRun);
  const seedText = useGame((s) => s.seedText);
  const setSeedText = useGame((s) => s.setSeedText);
  const [hero, setHero] = useState(HERO_LIST[0].id);

  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <div className="w-full max-w-4xl">
        <header className="mb-6 text-center">
          <h1 className="font-display text-5xl tracking-wide text-gold drop-shadow-[0_3px_0_rgba(0,0,0,0.5)]">
            Dice &amp; Dungeon
          </h1>
          <p className="mt-1 text-bone/70">
            Un eroe, un sacchetto di dadi, un tavolo da D&amp;D. La dea bendata decide il tiro, mai il codice.
          </p>
        </header>

        <div className="grid gap-3 md:grid-cols-3">
          {HERO_LIST.map((h) => {
            const sig = dieDef(h.signatureDieId);
            const selected = h.id === hero;
            return (
              <button
                key={h.id}
                type="button"
                onClick={() => setHero(h.id)}
                className={`rounded-lg border-2 p-4 text-left transition
                  ${selected ? 'border-gold bg-wood/80 shadow-[0_0_24px_rgba(212,163,68,0.3)]' : 'border-ink/50 bg-wood-dark/70 hover:bg-wood/60'}`}
              >
                <div className="mb-2 flex items-baseline gap-2">
                  <span className="text-2xl">{h.glyph}</span>
                  <span className="font-display text-xl">{h.name}</span>
                  <span className="ml-auto font-hud text-sm text-blood">❤ {h.hp}</span>
                </div>
                <p className="mb-2 min-h-[40px] text-sm text-bone/75">{h.passive}</p>
                <div className="font-hud text-[10px] uppercase tracking-wider text-bone/50">Dado firma — {sig.name}</div>
                <div className="mt-1 flex gap-1">
                  {sig.faces.map((f, i) => (
                    <FaceChip key={i} face={FACES[f]} size="sm" index={i as FaceIndex} />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <label className="flex items-center gap-2 text-sm text-bone/70">
            Seed
            <input
              value={seedText}
              onChange={(e) => setSeedText(e.target.value)}
              placeholder="a caso"
              className="w-40 rounded border border-ink/60 bg-ink/60 px-2 py-1 font-hud text-sm text-bone outline-none focus:border-gold"
            />
          </label>
          <Btn tone="gold" className="!px-6 !py-2 !text-base" onClick={() => startRun(hero)}>
            Comincia la discesa
          </Btn>
        </div>

        <p className="mt-6 text-center font-hud text-[11px] text-bone/40">
          {totalFights()} combattimenti · 3 piani · la progressione è chirurgia sul dado
        </p>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Mappa
// ─────────────────────────────────────────────────────────────

const NODE_LOOK: Record<NodeKind, { glyph: string; label: string; tone: string }> = {
  combat: { glyph: '⚔', label: 'Combattimento', tone: '#b1453f' },
  elite: { glyph: '☠', label: 'Élite', tone: '#8c2f39' },
  shop: { glyph: '🪙', label: 'Negozio', tone: '#d4a344' },
  rest: { glyph: '🔥', label: 'Riposo', tone: '#d97b32' },
  boss: { glyph: '👑', label: 'Boss', tone: '#6a5aa0' },
};

function NodeButton({ node, available }: { node: MapNode; available: boolean }) {
  const travelTo = useGame((s) => s.travelTo);
  const look = NODE_LOOK[node.kind];
  const enemies = node.enemyDefIds.map((id) => ENEMIES[id]?.name ?? id);
  const boss = node.bossModifierId ? BOSS_MODIFIERS[node.bossModifierId] : undefined;

  return (
    <button
      type="button"
      disabled={!available}
      onClick={() => travelTo(node.id)}
      title={
        boss ? `${boss.name} — ${boss.rule}`
          : enemies.length > 0 ? enemies.join(', ') : look.label
      }
      className={`flex w-[132px] flex-col items-center gap-1 rounded-lg border-2 px-2 py-2 transition
        ${node.cleared ? 'border-ink/25 bg-black/10 opacity-45' : ''}
        ${available ? 'border-gold bg-black/10 hover:bg-gold/20 shadow-[0_0_18px_rgba(212,163,68,0.35)]' : 'border-ink/25 bg-black/5 opacity-55'}`}
    >
      <span className="text-2xl leading-none" style={{ color: look.tone }}>{look.glyph}</span>
      <span className="font-hud text-[10px] uppercase tracking-wide">{look.label}</span>
      {enemies.length > 0 && (
        <span className="line-clamp-2 text-center text-[11px] leading-tight opacity-70">
          {enemies.join(', ')}
        </span>
      )}
      {boss && <span className="text-center text-[10px] leading-tight text-blood">{boss.name}</span>}
    </button>
  );
}

export function MapParchment() {
  const run = useGame((s) => s.run);
  const toggleSheet = useGame((s) => s.toggleSheet);
  useGame((s) => s.rev);
  if (!run) return null;

  const byFloorDepth = new Map<string, MapNode[]>();
  for (const node of Object.values(run.nodes)) {
    const key = `${node.floor}:${node.depth}`;
    byFloorDepth.set(key, [...(byFloorDepth.get(key) ?? []), node]);
  }
  const floors = [1, 2, 3];

  return (
    <div className="flex h-full w-full flex-col items-center overflow-y-auto p-4">
      <div className="parchment w-full max-w-5xl rounded-lg p-5">
        <header className="mb-4 flex flex-wrap items-center gap-3 border-b border-ink/25 pb-3">
          <h2 className="font-display text-2xl">La discesa</h2>
          <Tag tone="#2b2118">seed {seedToString(run.seed)}</Tag>
          <span className="font-hud text-xs opacity-70">
            ❤ {run.loadout.hp}/{run.loadout.maxHp} · 🪙 {run.loadout.gold} · 🎲 {run.loadout.dice.length} dadi ·
            {' '}{run.fightsWon}/{totalFights()} vinti
          </span>
          <Btn tone="wood" className="ml-auto" onClick={toggleSheet}>Scheda &amp; dadi</Btn>
        </header>

        {floors.map((floor) => (
          <section key={floor} className="mb-5">
            <h3 className="mb-2 font-hud text-xs uppercase tracking-widest opacity-60">
              Piano {floor} — nemici ×{hpScaleFor({ floor, kind: 'combat' } as MapNode).toFixed(1)} HP
            </h3>
            <div className="flex flex-wrap items-start gap-3">
              {Array.from({ length: 6 }, (_, depth) => {
                const nodes = byFloorDepth.get(`${floor}:${depth}`) ?? [];
                if (nodes.length === 0) return null;
                return (
                  <div key={depth} className="flex items-center gap-3">
                    <div className="flex flex-col gap-2">
                      {nodes.map((n) => (
                        <NodeButton key={n.id} node={n} available={run.available.includes(n.id)} />
                      ))}
                    </div>
                    {depth < 5 && <span className="text-xl opacity-30">→</span>}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Ricompense
// ─────────────────────────────────────────────────────────────

/** Le monete che sbocciano dal mucchio quando incassi il bottino. */
function CoinBurst({ amount }: { amount: number }) {
  const coins = Math.min(14, 5 + Math.round(amount / 12));
  return (
    <span className="relative inline-block h-0 w-0 align-middle">
      {Array.from({ length: coins }, (_, i) => {
        const a = (i / coins) * Math.PI * 2 + 0.4;
        return (
          <span
            key={i}
            className="coin-fly"
            style={{
              // le variabili le legge l'animazione in index.css
              ['--dx' as string]: `${Math.cos(a) * (44 + (i % 3) * 22)}px`,
              ['--dy' as string]: `${Math.sin(a) * (34 + (i % 4) * 16) - 26}px`,
              ['--rot' as string]: `${(i % 2 ? 1 : -1) * 220}deg`,
              animationDelay: `${i * 34}ms`,
            }}
          >
            🪙
          </span>
        );
      })}
    </span>
  );
}

export function RewardScreen() {
  const rewards = useGame((s) => s.rewards);
  const run = useGame((s) => s.run);
  const lastGold = useGame((s) => s.lastGold);
  const takeReward = useGame((s) => s.takeReward);
  const [accessoryFor, setAccessoryFor] = useState<number | null>(null);
  useGame((s) => s.rev);
  if (!run) return null;

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-5 p-6">
      <h2 className="font-display text-3xl text-gold">Bottino</h2>

      {lastGold > 0 && (
        <div className="pop -mt-3 flex items-center gap-2 rounded-full border border-gold/50 bg-gold/12 px-5 py-2">
          <span className="text-2xl leading-none">🪙</span>
          <CoinBurst amount={lastGold} />
          <span className="numero text-2xl text-gold" style={{ WebkitTextStrokeWidth: '3px' }}>
            +{lastGold}
          </span>
          <span className="font-hud text-xs text-gold/70">oro</span>
          <span className="ml-3 font-hud text-xs text-bone/50">
            in tasca: <Ticker value={run.loadout.gold} className="text-gold" />
          </span>
        </div>
      )}

      <p className="-mt-1 text-sm text-bone/60">Una scelta su tre. La build è una configurazione, non un inventario.</p>

      <div className="grid w-full max-w-4xl gap-3 md:grid-cols-3">
        {rewards.map((r, i) => (
          <Panel
            key={i}
            className="flex flex-col gap-2 transition hover:-translate-y-1 hover:border-gold/60
              hover:shadow-[0_10px_28px_rgba(0,0,0,0.5),0_0_22px_rgba(212,163,68,0.25)]"
          >
            <div className="font-hud text-[10px] uppercase tracking-widest text-bone/50">
              {r.kind === 'upgradeFace' ? 'Potenziamento' : r.kind === 'newDie' ? 'Dado nuovo'
                : r.kind === 'relic' ? 'Reliquia' : r.kind === 'accessory' ? 'Accessorio' : 'Oro'}
            </div>
            <div className="text-base text-bone">{r.label}</div>
            <div className="min-h-[48px] text-sm text-bone/70">{r.desc}</div>

            {r.kind === 'newDie' && (
              <div className="flex gap-1">
                {dieDef(r.defId).faces.map((f, k) => (
                  <FaceChip key={k} face={FACES[f]} size="sm" index={k as FaceIndex} />
                ))}
              </div>
            )}
            {r.kind === 'relic' && <div className="text-3xl">{RELICS[r.relicId]?.glyph}</div>}
            {r.kind === 'accessory' && <div className="text-3xl">{ACCESSORIES[r.accessoryId]?.glyph}</div>}

            {r.kind === 'accessory' && accessoryFor === i ? (
              <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                <span className="font-hud text-[11px] text-bone/60">Su quale dado?</span>
                {run.loadout.dice.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => takeReward(i, d.id)}
                    className="rounded border border-ink/50 bg-wood/60 px-2 py-1 text-left text-sm hover:bg-wood-light/70"
                  >
                    {d.name}{d.accessory ? ` (sostituisce ${ACCESSORIES[d.accessory]?.name})` : ''}
                  </button>
                ))}
              </div>
            ) : (
              <Btn
                tone="gold"
                className="mt-auto"
                onClick={() => (r.kind === 'accessory' ? setAccessoryFor(i) : takeReward(i))}
              >
                Prendi
              </Btn>
            )}
          </Panel>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Negozio
// ─────────────────────────────────────────────────────────────

export function ShopScreen() {
  const items = useGame((s) => s.shopItems);
  const run = useGame((s) => s.run);
  const buyItem = useGame((s) => s.buyItem);
  const leaveShop = useGame((s) => s.leaveShop);
  const toggleSheet = useGame((s) => s.toggleSheet);
  const [accFor, setAccFor] = useState<string | null>(null);
  useGame((s) => s.rev);
  if (!run) return null;

  return (
    <div className="flex h-full w-full flex-col items-center gap-4 overflow-y-auto p-6">
      <header className="flex items-center gap-4">
        <h2 className="font-display text-3xl text-gold">Il mercante</h2>
        <span className="font-hud text-sm text-gold">🪙 {run.loadout.gold}</span>
        <Btn tone="wood" onClick={toggleSheet}>Scheda &amp; dadi</Btn>
        <Btn tone="ghost" onClick={leaveShop}>Esci ▸</Btn>
      </header>

      <div className="grid w-full max-w-5xl gap-3 md:grid-cols-3">
        {items.map((item) => {
          const affordable = run.loadout.gold >= item.price;
          return (
            <Panel key={item.id} className="flex flex-col gap-2">
              <div className="flex items-baseline gap-2">
                <span className="font-hud text-[10px] uppercase tracking-widest text-bone/50">
                  {item.kind === 'die' ? 'Dado' : item.kind === 'relic' ? 'Reliquia'
                    : item.kind === 'accessory' ? 'Accessorio' : 'Operazione'}
                </span>
                <span className="ml-auto font-hud text-sm text-gold">🪙 {item.price}</span>
              </div>
              <div className="text-base">{item.label}</div>
              <div className="min-h-[44px] text-sm text-bone/70">{item.desc}</div>
              {item.kind === 'die' && (
                <div className="flex gap-1">
                  {dieDef(item.defId).faces.map((f, k) => (
                    <FaceChip key={k} face={FACES[f]} size="sm" index={k as FaceIndex} />
                  ))}
                </div>
              )}
              {item.kind === 'accessory' && accFor === item.id ? (
                <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                  {run.loadout.dice.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => { buyItem(item, d.id); setAccFor(null); }}
                      className="rounded border border-ink/50 bg-wood/60 px-2 py-1 text-left text-sm hover:bg-wood-light/70"
                    >
                      {d.name}
                    </button>
                  ))}
                </div>
              ) : (
                <Btn
                  tone="gold"
                  className="mt-auto"
                  disabled={!affordable}
                  onClick={() => (item.kind === 'accessory' ? setAccFor(item.id) : buyItem(item))}
                >
                  {affordable ? 'Compra' : 'Non basta'}
                </Btn>
              )}
            </Panel>
          );
        })}
        {items.length === 0 && <p className="text-bone/60">Il banco è vuoto.</p>}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Riposo
// ─────────────────────────────────────────────────────────────

export function RestScreen() {
  const run = useGame((s) => s.run);
  const doRest = useGame((s) => s.doRest);
  const [mode, setMode] = useState<'menu' | 'upgrade' | 'remove'>('menu');
  useGame((s) => s.rev);
  if (!run) return null;
  const lo = run.loadout;

  return (
    <div className="flex h-full w-full flex-col items-center gap-4 overflow-y-auto p-6">
      <h2 className="font-display text-3xl text-ember">Il fuoco</h2>

      {mode === 'menu' && (
        <div className="grid w-full max-w-3xl gap-3 md:grid-cols-3">
          <Panel className="flex flex-col gap-2">
            <div className="text-lg">🔥 Dormire</div>
            <p className="min-h-[48px] text-sm text-bone/70">
              Recuperi il 35% degli HP massimi (almeno 3).
            </p>
            <Btn tone="gold" onClick={() => doRest('heal')}>Riposa</Btn>
          </Panel>
          <Panel className="flex flex-col gap-2">
            <div className="text-lg">🔨 Affilare</div>
            <p className="min-h-[48px] text-sm text-bone/70">
              Potenzia una faccia di un dado: sale di un rank lungo l'albero.
            </p>
            <Btn tone="wood" onClick={() => setMode('upgrade')}>Scegli il dado</Btn>
          </Panel>
          <Panel className="flex flex-col gap-2">
            <div className="text-lg">🕳 Buttare</div>
            <p className="min-h-[48px] text-sm text-bone/70">
              Togli un dado dal sacchetto. Meno diluizione, più densità. Il firma non si tocca.
            </p>
            <Btn tone="blood" onClick={() => setMode('remove')}>Scegli il dado</Btn>
          </Panel>
        </div>
      )}

      {mode !== 'menu' && (
        <div className="w-full max-w-3xl">
          <Btn tone="ghost" className="mb-3" onClick={() => setMode('menu')}>← Indietro</Btn>
          <div className="flex flex-col gap-2">
            {lo.dice.map((die) => (
              <Panel key={die.id} className="flex items-center gap-3">
                <div className="min-w-[140px]">
                  <div className="text-sm">{die.name}</div>
                  {die.isSignature && <span className="font-hud text-[10px] text-gold">FIRMA</span>}
                </div>
                {mode === 'upgrade' ? (
                  <DieStrip die={die} size="md" onFaceClick={(i) => doRest('upgrade', { dieId: die.id, faceIndex: i })} />
                ) : (
                  <>
                    <DieStrip die={die} size="sm" />
                    <Btn
                      tone="blood"
                      className="ml-auto"
                      disabled={die.isSignature}
                      onClick={() => doRest('remove', { dieId: die.id })}
                    >
                      Butta
                    </Btn>
                  </>
                )}
              </Panel>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Evoluzione di classe
// ─────────────────────────────────────────────────────────────

export function EvolutionScreen() {
  const offer = useGame((s) => s.evolutions);
  const choose = useGame((s) => s.chooseEvolution);
  useGame((s) => s.rev);

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-5 p-6">
      <h2 className="font-display text-3xl text-arcane">Evoluzione</h2>
      <p className="-mt-3 max-w-xl text-center text-sm text-bone/60">
        Il boss è caduto. Quello che scegli riscrive <b>tutti</b> i dadi che possiedi, per sempre.
      </p>
      <div className="grid w-full max-w-3xl gap-3 md:grid-cols-2">
        {offer.map((id) => {
          const e = EVOLUTIONS[id];
          if (!e) return null;
          return (
            <Panel key={id} className="flex flex-col gap-2">
              <div className="font-display text-xl text-gold">{e.name}</div>
              <p className="min-h-[56px] text-sm text-bone/75">{e.desc}</p>
              <Btn tone="gold" onClick={() => choose(id)}>Diventa {e.name}</Btn>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Fine partita
// ─────────────────────────────────────────────────────────────

export function EndScreen({ won }: { won: boolean }) {
  const run = useGame((s) => s.run);
  const backToTitle = useGame((s) => s.backToTitle);
  const startRun = useGame((s) => s.startRun);
  useGame((s) => s.rev);

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-6">
      <h2 className={`font-display text-5xl ${won ? 'text-gold' : 'text-blood'}`}>
        {won ? 'Il fondo è tuo' : 'La discesa finisce qui'}
      </h2>
      {run && (
        <div className="parchment rounded-lg px-6 py-4 text-center font-hud text-sm">
          <div>seed <b>{seedToString(run.seed)}</b></div>
          <div>{run.fightsWon}/{totalFights()} combattimenti vinti · piano {run.floor}</div>
          <div>livello {run.loadout.level} · {run.loadout.maxHp} HP massimi · {run.loadout.dice.length} dadi</div>
          <div className="mt-2 flex flex-wrap justify-center gap-1">
            {run.loadout.relics.map((id) => (
              <span key={id} title={RELICS[id]?.name} className="text-2xl">{RELICS[id]?.glyph}</span>
            ))}
          </div>
        </div>
      )}
      <div className="flex gap-3">
        <Btn tone="gold" onClick={() => run && startRun(run.loadout.heroId, '')}>Un'altra run</Btn>
        <Btn tone="ghost" onClick={backToTitle}>Torna al titolo</Btn>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Toast
// ─────────────────────────────────────────────────────────────

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-1.5">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pop rounded-md border px-3 py-1.5 text-sm shadow-lg
            ${t.kind === 'error' ? 'border-blood/70 bg-blood/85 text-bone' : 'border-gold/60 bg-ink/90 text-gold'}`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
