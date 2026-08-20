/**
 * Palette hardcoded (§11): mai scelte a runtime.
 * Tutto è materiale da gioco da tavolo — legno, feltro, pergamena, stagno.
 */
import type { FaceKind } from '../core/types';

export const PALETTE = {
  wood: '#4a3728',
  woodDark: '#35281d',
  woodLight: '#6b5137',
  felt: '#2f5d50',
  feltDark: '#24483f',
  parchment: '#e6d7b8',
  parchmentDark: '#cbb68e',
  ink: '#2b2118',
  bone: '#efe6d5',
  pewter: '#9aa3ad',
  pewterDark: '#6d757e',
  gold: '#d4a344',
  blood: '#8c2f39',
  ember: '#d97b32',
  venom: '#6f9b4a',
  frost: '#7fb0c4',
  arcane: '#6a5aa0',
} as const;

/** Un colore per tipo di faccia: la mappa mentale del dado passa da qui. */
export const FACE_COLOR: Record<FaceKind, string> = {
  empty: '#6d757e',
  damage: '#b1453f',
  shield: '#5f7d94',
  heal: '#63a06b',
  poison: '#6f9b4a',
  burn: '#d97b32',
  freeze: '#7fb0c4',
  mark: '#c9772f',
  thorns: '#7d8b52',
  vigor: '#c0555f',
  reroll: '#8e7cc3',
  store: '#a98a5a',
  echo: '#7e9ec9',
  wild: '#d4a344',
  catalyst: '#e0c04a',
  barter: '#a6785c',
  anchor: '#8b8b83',
  omen: '#9b7fc0',
};

/** Sfondo del pip 2D: leggibile a colpo d'occhio nella ResultRow. */
export function faceTone(kind: FaceKind): { bg: string; fg: string } {
  const bg = FACE_COLOR[kind];
  return { bg, fg: kind === 'catalyst' || kind === 'wild' ? PALETTE.ink : PALETTE.bone };
}
