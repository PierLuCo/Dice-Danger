/** Mattoncini condivisi della UI 2D. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Die, Face, FaceIndex } from '../../core/types';
import { KIND_DESC, KIND_NAME } from '../../core/faces';
import { ACCESSORIES } from '../../core/accessories';
import { faceTone } from '../palette';

export function Btn({
  children, onClick, disabled, tone = 'wood', className = '', title,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: 'wood' | 'gold' | 'blood' | 'ghost';
  className?: string;
  title?: string;
}) {
  const tones: Record<string, string> = {
    wood: 'bg-gradient-to-b from-wood-light to-wood text-bone border-ink/70 hover:from-wood-light hover:brightness-110',
    gold: 'bg-gradient-to-b from-[#e8bd5c] to-[#c08f2c] text-ink border-[#7a5a15] font-bold hover:brightness-110',
    blood: 'bg-gradient-to-b from-[#a53a44] to-[#7a2630] text-bone border-ink/70 hover:brightness-110',
    ghost: 'bg-ink/40 text-bone/80 border-bone/20 hover:bg-bone/10 hover:text-bone',
  };
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-md border px-3.5 py-1.5 text-sm transition-[filter,transform,background]
        shadow-[0_3px_0_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.18)]
        active:translate-y-[2px] active:shadow-[0_1px_0_rgba(0,0,0,0.5)]
        disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none disabled:active:translate-y-0
        ${tones[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-lg border border-ink/60 bg-wood-dark/88 p-3 backdrop-blur-sm
        shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.07)] ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * La barra con la scia.
 *
 * Dietro la barra vera ne resta una pallida ferma al valore di prima, che si
 * ritira con calma: è il modo più economico di far *vedere* quanto è stato il
 * colpo, invece di limitarsi a mostrare quanto è rimasto.
 */
export function Bar({
  value, max, tone, label, ghost = '#e0685f',
}: { value: number; max: number; tone: string; label?: string; ghost?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const trail = useRef(pct);
  const [shown, setShown] = useState(pct);

  useEffect(() => {
    if (pct >= trail.current) {
      trail.current = pct;
      setShown(pct);
      return;
    }
    const t = window.setTimeout(() => {
      trail.current = pct;
      setShown(pct);
    }, 260);
    return () => window.clearTimeout(t);
  }, [pct]);

  return (
    <div className="relative h-4 w-full overflow-hidden rounded border border-ink/60 bg-ink/70">
      <div
        className="absolute inset-y-0 left-0 transition-[width] duration-500 ease-out"
        style={{ width: `${Math.max(shown, pct)}%`, background: ghost, opacity: 0.55 }}
      />
      <div
        className="absolute inset-y-0 left-0 transition-[width] duration-150 ease-out"
        style={{ width: `${pct}%`, background: tone }}
      />
      <span className="absolute inset-0 flex items-center justify-center font-hud text-[11px] font-bold text-bone drop-shadow-[0_1px_0_rgba(0,0,0,0.9)]">
        {label ?? `${fmt(value)} / ${fmt(max)}`}
      </span>
    </div>
  );
}

/**
 * Un numero che non salta al valore nuovo ma ci corre: l'oro che entra si deve
 * *vedere* entrare, altrimenti è solo una cifra che cambia.
 */
export function Ticker({
  value, className = '', duration = 700,
}: { value: number; className?: string; duration?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const [bump, setBump] = useState(0);

  useEffect(() => {
    if (value === shown) return;
    const start = performance.now();
    const a = from.current;
    const b = value;
    setBump((n) => n + 1);
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(a + (b - a) * ease));
      if (p < 1) raf = requestAnimationFrame(step);
      else from.current = b;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <span key={bump} className={`inline-block ${bump ? 'tick-pop' : ''} ${className}`}>
      {fmt(shown)}
    </span>
  );
}

/** I numeri osceni sono una feature: oltre il sicuro si passa a notazione scientifica (§9). */
export function fmt(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  if (Math.abs(n) > Number.MAX_SAFE_INTEGER) return n.toExponential(2).replace('e+', '·10^');
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(1)}G`;
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 10000) return `${Math.round(n / 1000)}k`;
  return String(Math.round(n));
}

export function faceTitle(f: Face): string {
  const rider = f.rider ? ` + ${KIND_NAME[f.rider.kind]} ${f.rider.value}` : '';
  const targets = f.targets === 'all' ? ' — tutti i nemici' : f.targets === 2 ? ' — due bersagli' : '';
  return `${KIND_NAME[f.kind]} ${f.value || ''}${rider}${targets}\n${KIND_DESC[f.kind]}`;
}

/** Il pip di una faccia. È l'unità di lettura del gioco: deve essere leggibile sempre. */
export function FaceChip({
  face, size = 'md', index, dim, className = '', onClick, selected,
}: {
  face: Face;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  index?: FaceIndex;
  dim?: boolean;
  className?: string;
  onClick?: () => void;
  selected?: boolean;
}) {
  const tone = faceTone(face.kind);
  const sizes = {
    sm: 'h-7 w-7 text-[11px]',
    md: 'h-10 w-10 text-sm',
    lg: 'h-14 w-14 text-lg',
    xl: 'h-20 w-20 text-2xl',
  };
  return (
    <div
      role={onClick ? 'button' : undefined}
      onClick={onClick}
      title={faceTitle(face)}
      className={`pip relative shrink-0 flex-col leading-none ${sizes[size]} ${dim ? 'opacity-35' : ''}
        ${onClick ? 'cursor-pointer hover:brightness-115' : ''} ${selected ? 'chip-glow' : ''} ${className}`}
      style={{ background: tone.bg, color: tone.fg }}
    >
      <span className="text-[1.15em]">{face.glyph}</span>
      {face.value > 0 && face.kind !== 'empty' && (
        <span className="text-[0.75em] font-black">{face.value}</span>
      )}
      {face.rider && (
        <span className="absolute -bottom-1 -right-1 rounded-sm bg-ink/85 px-[3px] text-[9px] leading-tight">
          {face.rider.value}
        </span>
      )}
      {face.targets && face.targets !== 1 && (
        <span className="absolute -top-1 -right-1 rounded-sm bg-ink/85 px-[3px] text-[9px] leading-tight">
          {face.targets === 'all' ? '∀' : '×2'}
        </span>
      )}
      {index !== undefined && (
        <span className="absolute -top-1 -left-1 rounded-sm bg-ink/85 px-[3px] font-hud text-[9px] leading-tight text-bone/80">
          {index}
        </span>
      )}
    </div>
  );
}

/** Il dado disteso: sei facce in fila, con l'indice sopra. La mappa mentale. */
export function DieStrip({
  die, size = 'md', highlight, onFaceClick, selectedIndex,
}: {
  die: Die;
  size?: 'sm' | 'md' | 'lg';
  highlight?: FaceIndex;
  onFaceClick?: (i: FaceIndex) => void;
  selectedIndex?: FaceIndex;
}) {
  return (
    <div className="flex gap-1">
      {die.faces.map((f, i) => (
        <FaceChip
          key={i}
          face={f}
          size={size}
          index={i as FaceIndex}
          selected={selectedIndex === i || highlight === i}
          onClick={onFaceClick ? () => onFaceClick(i as FaceIndex) : undefined}
        />
      ))}
    </div>
  );
}

export function DieCard({
  die, children, className = '', onClick, selected,
}: {
  die: Die;
  children?: ReactNode;
  className?: string;
  onClick?: () => void;
  selected?: boolean;
}) {
  const acc = die.accessory ? ACCESSORIES[die.accessory] : undefined;
  return (
    <div
      role={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`rounded-md border border-ink/50 bg-wood/70 p-2 transition
        ${onClick ? 'cursor-pointer hover:bg-wood-light/60' : ''} ${selected ? 'chip-glow' : ''} ${className}`}
    >
      <div className="mb-1.5 flex items-center gap-2">
        <span className="h-3 w-3 shrink-0 rounded-sm border border-ink/60" style={{ background: die.tint }} />
        <span className="truncate text-sm text-bone/90">{die.name}</span>
        {die.isSignature && (
          <span className="rounded bg-gold/85 px-1 font-hud text-[10px] text-ink" title="Dado firma: sempre in mano">
            FIRMA
          </span>
        )}
        {acc && (
          <span className="rounded bg-arcane/80 px-1 font-hud text-[10px] text-bone" title={`${acc.name} — ${acc.desc}`}>
            {acc.glyph} {acc.name}
          </span>
        )}
      </div>
      <DieStrip die={die} size="sm" />
      {children}
    </div>
  );
}

export function Tag({ children, tone = '#efe6d5' }: { children: ReactNode; tone?: string }) {
  return (
    <span
      className="rounded px-1.5 py-0.5 font-hud text-[10px] font-bold uppercase tracking-wider"
      style={{
        background: 'rgba(0,0,0,0.45)',
        color: tone,
        border: `1px solid ${tone}33`,
        boxShadow: `0 0 10px ${tone}22`,
      }}
    >
      {children}
    </span>
  );
}
