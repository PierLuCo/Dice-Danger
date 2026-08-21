/** Le misure del tavolo, in unità di mondo. Camera fissa, mai orbit (§11). */
export const TABLE = { w: 34, d: 30 };

export const TRAY = {
  x: 0,
  z: 0.3,
  w: 8.8,
  d: 3.4,
  /**
   * Sponde vere, non un bordino decorativo: un dado buttato da cinque unità
   * schizza ovunque, e quello che esce dal vassoio non ha tirato (§11).
   */
  wall: 1.15,
  thickness: 0.28,
};

export const DIE_SIZE = 0.86;

export const CAMERA = {
  position: [0, 12.0, 12.0] as [number, number, number],
  fov: 32,
  target: [0, 0.7, -1.0] as [number, number, number],
};

export const HERO_SPOT: [number, number, number] = [-6.3, 0, -0.3];
export const BAG_SPOT: [number, number, number] = [6.3, 0, -0.3];
export const ENEMY_ROW_Z = -3.4;

export function enemySpot(slot: number, total: number): [number, number, number] {
  const span = Math.min(8.4, Math.max(2.4, total * 2.2));
  const step = total > 1 ? span / (total - 1) : 0;
  const x = total > 1 ? -span / 2 + slot * step : 0;
  return [x, 0, ENEMY_ROW_Z];
}

/**
 * Dove atterra un dado nel vassoio. Deterministico dall'indice: la scena non
 * inventa niente, si limita a disporre quello che il core ha già estratto.
 */
export function traySlot(i: number, total: number): [number, number, number] {
  const perRow = Math.min(6, Math.max(3, Math.ceil(total / Math.ceil(total / 6))));
  const row = Math.floor(i / perRow);
  const rows = Math.ceil(total / perRow);
  const inRow = i % perRow;
  const countInRow = Math.min(perRow, total - row * perRow);
  const spanX = TRAY.w - 1.9;
  const stepX = countInRow > 1 ? spanX / (countInRow - 1) : 0;
  const x = countInRow > 1 ? -spanX / 2 + inRow * stepX : 0;
  const spanZ = Math.min(TRAY.d - 1.8, rows * 1.35);
  const stepZ = rows > 1 ? spanZ / (rows - 1) : 0;
  const z = TRAY.z + (rows > 1 ? -spanZ / 2 + row * stepZ : 0);
  return [x, DIE_SIZE / 2 + TRAY.thickness / 2, z];
}

/** Rumore stabile in [0,1) a partire da una stringa: niente Math.random nella scena. */
export function hash01(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** Rumore stabile in [-1,1] a partire da una stringa: niente Math.random nella scena. */
export function jitter(seed: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) / 4294967295) * 2 - 1;
}
