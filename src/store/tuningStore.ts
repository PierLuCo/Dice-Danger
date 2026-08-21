/**
 * Taratura della fisica e delle luci (§11).
 *
 * «Peso dei dadi, restitution, attrito, altezza di caduta, luci: non sono
 *  automatizzabili, li guarda un umano. Esporre tutto in un pannello debug con
 *  slider e salvare i valori in un JSON.»
 *
 * I valori partono da `physicsConfig`. Quelli fisici, se cambiati, **invalidano
 * la libreria di lanci**: vanno riportati in `physicsConfig.ts` e la libreria
 * va rigenerata con `npm run gen:throws`. Il pannello lo dice a chiare lettere.
 */
import { create } from 'zustand';
import { PHYSICS } from '../render/physicsConfig';

export interface Tuning {
  gravityY: number;
  restitution: number;
  friction: number;
  linearDamping: number;
  angularDamping: number;
  density: number;
  trayRestitution: number;
  trayFriction: number;
  keyLight: number;
  ambient: number;
  fillLight: number;
}

export const DEFAULT_TUNING: Tuning = {
  gravityY: PHYSICS.gravity[1],
  restitution: PHYSICS.die.restitution,
  friction: PHYSICS.die.friction,
  linearDamping: PHYSICS.die.linearDamping,
  angularDamping: PHYSICS.die.angularDamping,
  density: PHYSICS.die.density,
  trayRestitution: PHYSICS.tray.restitution,
  trayFriction: PHYSICS.tray.friction,
  keyLight: 1.85,
  ambient: 0.72,
  fillLight: 26,
};

/** Quali leve, se toccate, obbligano a rigenerare la libreria di lanci. */
export const PHYSICAL_KEYS: (keyof Tuning)[] = [
  'gravityY', 'restitution', 'friction', 'linearDamping',
  'angularDamping', 'density', 'trayRestitution', 'trayFriction',
];

interface TuningStore extends Tuning {
  open: boolean;
  set<K extends keyof Tuning>(key: K, value: Tuning[K]): void;
  reset(): void;
  toggle(): void;
  /** true se la libreria di lanci non vale più per questi valori. */
  dirty(): boolean;
  asJson(): string;
}

export const useTuning = create<TuningStore>((setState, get) => ({
  ...DEFAULT_TUNING,
  open: false,
  set: (key, value) => setState({ [key]: value } as never),
  reset: () => setState({ ...DEFAULT_TUNING }),
  toggle: () => setState((s) => ({ open: !s.open })),
  dirty: () => PHYSICAL_KEYS.some((k) => get()[k] !== DEFAULT_TUNING[k]),
  asJson: () => {
    const s = get();
    const out: Record<string, number> = {};
    for (const k of Object.keys(DEFAULT_TUNING) as (keyof Tuning)[]) out[k] = s[k];
    return JSON.stringify(out, null, 2);
  },
}));
