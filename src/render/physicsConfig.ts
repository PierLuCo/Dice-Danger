/**
 * Parametri della fisica, condivisi fra il generatore offline dei lanci e il
 * runtime del browser. **Devono restare identici**: la libreria di lanci vale
 * solo se il mondo che la rigioca è lo stesso che l'ha registrata.
 *
 * §11 — Taratura: peso, restitution, attrito e altezza di caduta non sono
 * automatizzabili, li guarda un umano. Sono tutti qui, in un posto solo.
 */
import { DIE_SIZE, TRAY } from './scene/layout';

export const PHYSICS = {
  gravity: [0, -42, 0] as [number, number, number],
  /** passo fisso: la riproducibilità dipende da questo. */
  timeStep: 1 / 120,
  /** oltre questo il lancio è scartato in generazione (~1,25 s). */
  maxSteps: 150,
  /** budget di pazienza: 0,6 s per lancio (§11). */
  maxSettleSeconds: 0.6,
  settleLinVel: 0.08,
  settleAngVel: 0.15,

  die: {
    half: DIE_SIZE / 2,
    density: 1.8,
    restitution: 0.22,
    friction: 0.86,
    linearDamping: 0.6,
    angularDamping: 2.1,
  },

  tray: {
    restitution: 0.12,
    friction: 0.92,
    wallThickness: 0.3,
  },

  /** quota di partenza: i dadi partono già vicini al piano (§11). */
  spawnHeight: 0.95,

  /** corsie: un dado per corsia, così i lanci registrati da soli restano validi. */
  lanes: 6,
} as const;

/** Il piano del vassoio, in coordinate mondo. */
export const TRAY_FLOOR_Y = TRAY.thickness / 2;

export function laneCenterX(lane: number): number {
  const usable = TRAY.w - 0.9;
  const step = usable / PHYSICS.lanes;
  return -usable / 2 + step * (lane + 0.5);
}

/**
 * Gruppi di collisione: i dadi urtano il vassoio, mai fra loro.
 * È il prezzo — piccolo e invisibile, perché ognuno ha la sua corsia — per
 * poter rigiocare esattamente il lancio registrato.
 */
export const GROUP_TRAY = 0x0001;
export const GROUP_DIE = 0x0002;

/** Formato che Rapier si aspetta: 16 bit di appartenenza, 16 di filtro. */
export function interactionGroup(memberships: number, filter: number): number {
  return ((memberships & 0xffff) << 16) | (filter & 0xffff);
}

export const TRAY_GROUPS = interactionGroup(GROUP_TRAY, GROUP_DIE);
export const DIE_GROUPS = interactionGroup(GROUP_DIE, GROUP_TRAY);
