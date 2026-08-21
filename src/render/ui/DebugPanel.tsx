/** Il pannello di taratura (§11). Si apre con D. */
import { useEffect, useState } from 'react';
import { DEFAULT_TUNING, PHYSICAL_KEYS, useTuning, type Tuning } from '../../store/tuningStore';
import { PHYSICS } from '../physicsConfig';
import { Btn } from './atoms';

interface Lever {
  key: keyof Tuning;
  label: string;
  min: number;
  max: number;
  step: number;
}

const LEVERS: Lever[] = [
  { key: 'gravityY', label: 'Gravità', min: -80, max: -8, step: 1 },
  { key: 'density', label: 'Peso del dado', min: 0.3, max: 6, step: 0.1 },
  { key: 'restitution', label: 'Rimbalzo del dado', min: 0, max: 0.9, step: 0.01 },
  { key: 'friction', label: 'Attrito del dado', min: 0, max: 2, step: 0.02 },
  { key: 'linearDamping', label: 'Smorzamento lineare', min: 0, max: 3, step: 0.05 },
  { key: 'angularDamping', label: 'Smorzamento angolare', min: 0, max: 6, step: 0.05 },
  { key: 'trayRestitution', label: 'Rimbalzo del feltro', min: 0, max: 0.9, step: 0.01 },
  { key: 'trayFriction', label: 'Attrito del feltro', min: 0, max: 2, step: 0.02 },
  { key: 'keyLight', label: 'Luce principale', min: 0, max: 4, step: 0.05 },
  { key: 'ambient', label: 'Luce ambiente', min: 0, max: 2, step: 0.05 },
  { key: 'fillLight', label: 'Candela laterale', min: 0, max: 60, step: 1 },
];

export default function DebugPanel() {
  const t = useTuning();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'd' || e.key === 'D') t.toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [t]);

  if (!t.open) return null;
  const dirty = t.dirty();

  return (
    <div className="fixed bottom-3 left-3 z-40 max-h-[80vh] w-[320px] overflow-y-auto rounded-lg border border-ink/60 bg-ink/95 p-3 font-hud text-[11px] shadow-2xl">
      <div className="mb-2 flex items-center gap-2">
        <span className="text-sm text-gold">Taratura</span>
        <span className="ml-auto opacity-50">D per chiudere</span>
      </div>

      <p className="mb-2 leading-snug opacity-60">
        Tiro libero: nessun risultato deciso prima. I dadi partono da {PHYSICS.spawnHeight.toFixed(1)} unità
        di altezza e la faccia che resta in alto è quella che esce.
      </p>

      {LEVERS.map((lever) => (
        <label key={lever.key} className="mb-2 block">
          <span className="flex justify-between">
            <span className={PHYSICAL_KEYS.includes(lever.key) ? 'text-frost' : 'text-bone/80'}>
              {lever.label}
            </span>
            <b>{Number(t[lever.key]).toFixed(2)}</b>
          </span>
          <input
            type="range"
            min={lever.min}
            max={lever.max}
            step={lever.step}
            value={t[lever.key]}
            onChange={(e) => t.set(lever.key, Number(e.target.value))}
            className="w-full accent-gold"
          />
        </label>
      ))}

      {dirty && (
        <p className="mb-2 rounded border border-gold/50 bg-gold/15 p-2 leading-snug">
          Hai toccato una leva fisica (in azzurro). Il tiro resta valido — decide comunque il vassoio —
          ma equità e tempo di posa cambiano. Riporta questi valori in
          {' '}<code>src/render/physicsConfig.ts</code> e ricontrolla con
          {' '}<code>npx vitest run src/render</code>.
        </p>
      )}

      <div className="flex gap-2">
        <Btn
          tone="gold"
          onClick={() => {
            void navigator.clipboard?.writeText(t.asJson());
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? 'Copiato' : 'Copia JSON'}
        </Btn>
        <Btn tone="ghost" onClick={() => t.reset()}>Ripristina</Btn>
      </div>

      <pre className="mt-2 max-h-32 overflow-auto rounded bg-black/40 p-2 text-[10px] leading-tight opacity-70">
{t.asJson()}
      </pre>

      <p className="mt-2 opacity-40">
        Default: {JSON.stringify(DEFAULT_TUNING.gravityY)} di gravità, passo fisso 1/120.
      </p>
    </div>
  );
}
