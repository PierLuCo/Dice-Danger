/**
 * RNG seedato. È l'unica sorgente di casualità del gioco.
 * Regola d'oro: `Math.random()` non compare mai in `src/core`.
 *
 * mulberry32 — stato a 32 bit, riproducibile, serializzabile.
 */

export interface Rng {
  /** Prossimo float in [0,1). */
  (): number;
  /** Intero in [0, maxExclusive). */
  int(maxExclusive: number): number;
  /** Intero in [min, max] inclusi. */
  range(min: number, max: number): number;
  /** Elemento a caso da un array non vuoto. */
  pick<T>(arr: readonly T[]): T;
  /** n elementi distinti (o meno, se l'array è più corto). */
  sample<T>(arr: readonly T[], n: number): T[];
  /** Fisher-Yates in place, ritorna lo stesso array. */
  shuffle<T>(arr: T[]): T[];
  /** true con probabilità p. */
  chance(p: number): boolean;
  /** Stato corrente: salvarlo e ricrearlo riproduce la stessa sequenza. */
  readonly state: number;
  /** Un RNG figlio indipendente, derivato deterministicamente. */
  fork(): Rng;
}

export function makeRng(seed: number): Rng {
  let s = seed | 0;

  const next = (() => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as Rng;

  next.int = (maxExclusive: number) => Math.floor(next() * maxExclusive);
  next.range = (min: number, max: number) => min + next.int(max - min + 1);
  next.pick = <T,>(arr: readonly T[]): T => arr[next.int(arr.length)];
  next.chance = (p: number) => next() < p;

  next.shuffle = <T,>(arr: T[]): T[] => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = next.int(i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  };

  next.sample = <T,>(arr: readonly T[], n: number): T[] =>
    next.shuffle(arr.slice()).slice(0, Math.min(n, arr.length));

  next.fork = () => makeRng((s ^ 0x9e3779b9) | 0);

  Object.defineProperty(next, 'state', { get: () => s });

  return next;
}

/** Seed leggibile a partire da una stringa (per i seed condivisibili). */
export function seedFromString(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h | 0;
}

/** Stringa condivisibile a partire da un seed (base36, maiuscolo). */
export function seedToString(seed: number): string {
  return (seed >>> 0).toString(36).toUpperCase().padStart(7, '0');
}
