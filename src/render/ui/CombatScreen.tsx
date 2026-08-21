/** La schermata di combattimento: la scena 3D fa lo spettacolo, l'HUD informa. */
import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import Table from '../scene/Table';
import ResultRow from './ResultRow';
import { BossBanner, EnemyCard, HeroPanel, LogFeed, RelicShelf, TurnBanner } from './Panels';
import { HERO_ID } from '../../core/types';
import { Btn, fmt } from './atoms';

interface Numero {
  id: number;
  targetId: string;
  text: string;
  color: string;
  crit: boolean;
  scale: number;
}

let numSeq = 0;

/** Quanto è "grosso" un numero, da 0 a 1. */
function power(amount: number): number {
  if (amount <= 0) return 0;
  return Math.max(0.12, Math.min(1, Math.log10(1 + amount) / 2.2));
}

/**
 * I numeri che saltano.
 *
 * Stanno nell'HUD e non nella scena: sopra il tavolo, fra dadi che rotolano e
 * schegge che volano, un numero si perde. Il 3D fa lo spettacolo — l'impatto,
 * la scossa, le schegge — e l'HUD dice quanto (§11).
 */
function useNumeri(): Numero[] {
  const ctx = useGame((s) => s.ctx);
  const rev = useGame((s) => s.rev);
  const cursor = useRef(0);
  const [numeri, setNumeri] = useState<Numero[]>([]);

  useEffect(() => {
    if (!ctx) return;
    const log = ctx.state.log;
    if (cursor.current > log.length) cursor.current = 0;

    const fresh: Numero[] = [];
    const add = (targetId: string, text: string, color: string, amount: number, crit = false) => {
      numSeq += 1;
      fresh.push({ id: numSeq, targetId, text, color, crit, scale: 0.9 + power(amount) * 1.1 });
    };

    for (let i = cursor.current; i < log.length; i++) {
      const e = log[i];
      if (e.t === 'damage') {
        add(e.targetId, `−${fmt(e.amount)}`, e.mult >= 2 ? '#ffd479' : '#ff9d86', e.amount, e.mult >= 2 || e.amount >= 15);
      } else if (e.t === 'heroHurt' && e.amount > 0) {
        add(HERO_ID, `−${fmt(e.amount)}`, '#ff6b6b', e.amount);
      } else if (e.t === 'heal') {
        add(HERO_ID, `+${fmt(e.amount)}`, '#8fe89a', e.amount);
      } else if (e.t === 'shield') {
        add(HERO_ID, `🛡+${fmt(e.amount)}`, '#a8e0f5', e.amount);
      } else if (e.t === 'vigor') {
        add(HERO_ID, `♥+${e.amount}`, '#ff9aa4', e.amount);
      }
    }
    cursor.current = log.length;
    if (fresh.length === 0) return;

    setNumeri((prev) => [...prev.slice(-8), ...fresh]);
    const ids = new Set(fresh.map((n) => n.id));
    window.setTimeout(() => setNumeri((prev) => prev.filter((n) => !ids.has(n.id))), 1250);
  }, [rev, ctx]);

  return numeri;
}

/**
 * `place` non è un vezzo: le schede nemiche stanno a otto pixel dal bordo, e un
 * numero che sale da lì esce dallo schermo prima di farsi leggere. Sotto la
 * scheda ha tutto lo spazio per salirci sopra.
 */
function Numeri({
  targetId, numeri, place = 'below',
}: { targetId: string; numeri: Numero[]; place?: 'above' | 'below' }) {
  const mine = numeri.filter((n) => n.targetId === targetId);
  if (mine.length === 0) return null;
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 z-30 flex flex-col items-center
        ${place === 'below' ? 'top-full' : '-top-2'}`}
    >
      {mine.map((n) => (
        <span
          key={n.id}
          className={`numero ${n.crit ? 'crit-pop' : 'hit-pop'}`}
          style={{
            color: n.color,
            fontSize: `${Math.round(21 * n.scale)}px`,
            textShadow: n.crit ? `0 0 22px ${n.color}` : `0 0 12px ${n.color}`,
          }}
        >
          {n.text}
        </span>
      ))}
    </div>
  );
}

/**
 * I veli a schermo intero: rosso quando l'eroe incassa, dorato quando entra oro.
 * Sono l'unico effetto che copre tutto lo schermo, e durano mezzo secondo: più a
 * lungo diventerebbero fastidio invece che colpo.
 */
function useVeils(): { blood: number; gold: number } {
  const ctx = useGame((s) => s.ctx);
  const rev = useGame((s) => s.rev);
  const cursor = useRef(0);
  const [veils, setVeils] = useState({ blood: 0, gold: 0 });

  useEffect(() => {
    if (!ctx) return;
    const log = ctx.state.log;
    if (cursor.current > log.length) cursor.current = 0;
    let blood = 0;
    let gold = 0;
    for (let i = cursor.current; i < log.length; i++) {
      const e = log[i];
      if (e.t === 'heroHurt' && e.amount > 0) blood = Date.now();
      if (e.t === 'death') gold = Date.now();
    }
    cursor.current = log.length;
    if (blood || gold) setVeils((v) => ({ blood: blood || v.blood, gold: gold || v.gold }));
  }, [rev, ctx]);

  return veils;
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
  const veils = useVeils();
  const numeri = useNumeri();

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

      {veils.blood > 0 && <div key={`b${veils.blood}`} className="blood-veil" />}
      {veils.gold > 0 && <div key={`g${veils.gold}`} className="gold-veil" />}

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
            <Numeri targetId={e.id} numeri={numeri} />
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
          <Numeri targetId={HERO_ID} numeri={numeri} place="above" />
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
