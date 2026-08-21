/** La schermata di combattimento: la scena 3D fa lo spettacolo, l'HUD informa. */
import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import Table from '../scene/Table';
import ResultRow from './ResultRow';
import { BossBanner, EnemyCard, HeroPanel, LogFeed, RelicShelf, TurnBanner } from './Panels';
import { Btn, fmt } from './atoms';

interface Floater {
  id: number;
  text: string;
  targetId: string;
  tone: string;
}

let floaterSeq = 0;

/** Numeri che salgono sopra il bersaglio, letti dal log del core. */
function useFloaters(): [Floater[], (n: number) => void] {
  const ctx = useGame((s) => s.ctx);
  const rev = useGame((s) => s.rev);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const cursor = useRef(0);

  useEffect(() => {
    if (!ctx) return;
    const log = ctx.state.log;
    if (cursor.current > log.length) cursor.current = 0;
    const fresh: Floater[] = [];
    for (let i = cursor.current; i < log.length; i++) {
      const e = log[i];
      if (e.t === 'damage') {
        floaterSeq += 1;
        fresh.push({ id: floaterSeq, text: `−${fmt(e.amount)}`, targetId: e.targetId, tone: '#ff8b7a' });
      } else if (e.t === 'heroHurt' && e.amount > 0) {
        floaterSeq += 1;
        fresh.push({ id: floaterSeq, text: `−${fmt(e.amount)}`, targetId: 'hero', tone: '#ff8b7a' });
      } else if (e.t === 'heal') {
        floaterSeq += 1;
        fresh.push({ id: floaterSeq, text: `+${fmt(e.amount)}`, targetId: 'hero', tone: '#9be08a' });
      } else if (e.t === 'shield') {
        floaterSeq += 1;
        fresh.push({ id: floaterSeq, text: `🛡+${fmt(e.amount)}`, targetId: 'hero', tone: '#a8d8e8' });
      }
    }
    cursor.current = log.length;
    if (fresh.length === 0) return;
    setFloaters((prev) => [...prev.slice(-12), ...fresh]);
    const ids = fresh.map((f) => f.id);
    const timer = setTimeout(() => setFloaters((prev) => prev.filter((f) => !ids.includes(f.id))), 950);
    return () => clearTimeout(timer);
  }, [rev, ctx]);

  return [floaters, () => { cursor.current = 0; }];
}

export default function CombatScreen() {
  const ctx = useGame((s) => s.ctx);
  const node = useGame((s) => s.node);
  const logOpen = useGame((s) => s.logOpen);
  const fastDice = useGame((s) => s.fastDice);
  const toggleLog = useGame((s) => s.toggleLog);
  const toggleSheet = useGame((s) => s.toggleSheet);
  const toggleFastDice = useGame((s) => s.toggleFastDice);
  const doReroll = useGame((s) => s.doReroll);
  const doEndTurn = useGame((s) => s.doEndTurn);
  const rerollBlocked = useGame((s) => s.rerollBlocked);
  useGame((s) => s.rev);
  const [floaters] = useFloaters();

  /*
   * Il trascinamento finisce dovunque si molli il pulsante, anche fuori dal
   * canvas: senza questo, mollare sopra l'HUD lascerebbe un dado appeso al
   * puntatore per sempre.
   */
  useEffect(() => {
    const onUp = () => {
      const s = useGame.getState();
      if (s.dragUid) s.dropDrag(s.dragPoint);
    };
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  // Scorciatoie: R rilancia, spazio chiude il turno, 1-9 selezionano un dado.
  const clickDie = useGame((s) => s.clickDie);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'r' || e.key === 'R') doReroll();
      else if (e.key === ' ') { e.preventDefault(); doEndTurn(); }
      else if (/^[1-9]$/.test(e.key)) {
        const hand = useGame.getState().ctx?.state.hand.filter((r) => !r.assigned) ?? [];
        const r = hand[Number(e.key) - 1];
        if (r) clickDie(r.uid);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doReroll, doEndTurn, clickDie]);

  if (!ctx) return null;
  const st = ctx.state;
  const rolling = st.phase === 'rolling';
  const rerollWhy = rerollBlocked();

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div className="absolute inset-0">
        <Table ctx={ctx} />
      </div>

      {/* ── barra alta ── */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3">
        <div className="pointer-events-auto flex flex-col gap-2">
          <TurnBanner ctx={ctx} />
          {node?.kind === 'boss' && <BossBanner ctx={ctx} />}
        </div>
        <div className="pointer-events-auto flex gap-2">
          <Btn tone="ghost" onClick={toggleFastDice} title="Salta l'animazione dei dadi">
            {fastDice ? '⚡ Dadi rapidi' : '🎲 Dadi animati'}
          </Btn>
          <Btn tone="ghost" onClick={toggleLog}>{logOpen ? 'Chiudi log' : 'Log'}</Btn>
          <Btn tone="ghost" onClick={toggleSheet}>Scheda</Btn>
        </div>
      </div>

      {/* ── nemici ── */}
      <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center gap-2 px-4">
        {st.enemies.map((e) => (
          <div key={e.id} className="pointer-events-auto relative">
            <EnemyCard enemy={e} ctx={ctx} />
            <div className="pointer-events-none absolute inset-x-0 top-6 flex flex-col items-center">
              {floaters.filter((f) => f.targetId === e.id).map((f) => (
                <span key={f.id} className="float-up font-hud text-xl font-black" style={{ color: f.tone }}>
                  {f.text}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {logOpen && (
        <div className="absolute right-3 top-24"><LogFeed ctx={ctx} /></div>
      )}

      {/* ── fondo ── */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3">
        <div className="pointer-events-auto relative">
          <HeroPanel ctx={ctx} />
          <div className="pointer-events-none absolute inset-x-0 -top-2 flex flex-col items-center">
            {floaters.filter((f) => f.targetId === 'hero').map((f) => (
              <span key={f.id} className="float-up font-hud text-xl font-black" style={{ color: f.tone }}>
                {f.text}
              </span>
            ))}
          </div>
        </div>

        <div className="pointer-events-auto flex flex-col items-center gap-2 pb-1">
          <ResultRow />
          <div className="flex items-center gap-2">
            <Btn
              onClick={doReroll}
              disabled={rerollWhy !== null}
              title={rerollWhy ?? 'R — ributta tutti i dadi non assegnati'}
            >
              ↻ Rilancia ({st.rerolls})
            </Btn>
            <Btn tone="gold" onClick={doEndTurn} disabled={rolling} title="Spazio — chiudi il turno">
              Fine turno ▸
            </Btn>
          </div>
          <p className="font-hud text-[10px] text-bone/40">
            {rolling
              ? 'la dea bendata sta decidendo'
              : st.assignedThisTurn === 0
                ? 'trascina un dado sul bersaglio · il rilancio si chiude col primo dado assegnato'
                : 'trascina un dado sul bersaglio'}
          </p>
        </div>

        <div className="pointer-events-auto"><RelicShelf /></div>
      </div>
    </div>
  );
}
