/**
 * Parametri della fisica dei dadi.
 *
 * Il tiro è libero: nessun risultato deciso prima, nessuna libreria di lanci
 * registrati. I dadi partono da alto, rotolano, si urtano fra loro e contro le
 * sponde, e la faccia che resta in alto è il risultato. La dea bendata decide
 * il tiro — e qui la dea bendata è Rapier.
 *
 * §11 — Taratura: peso, restitution, attrito e altezza di caduta non sono
 * automatizzabili, li guarda un umano. Sono tutti qui, in un posto solo, e il
 * pannello del tasto D li espone come leve.
 */
import { DIE_SIZE, TRAY } from './scene/layout';

export const PHYSICS = {
  gravity: [0, -30, 0] as [number, number, number],
  /** passo fisso: la simulazione non dipende dal frame rate. */
  timeStep: 1 / 120,

  die: {
    half: DIE_SIZE / 2,
    density: 1.4,
    /** rimbalzo vivo: un dado che non rimbalza non è un dado. */
    restitution: 0.22,
    friction: 0.98,
    linearDamping: 0.55,
    angularDamping: 1.7,
  },

  tray: {
    restitution: 0.14,
    friction: 0.98,
    wallThickness: 0.3,
  },

  /** da quanto in alto parte il dado: deve avere tempo di girare davvero. */
  spawnHeight: 5.4,
  /** quanto si sparpagliano i punti di partenza dentro il vassoio. */
  spawnSpread: 0.5,

  /** sotto queste velocità, per abbastanza frame, il dado è considerato posato. */
  settleLinVel: 0.09,
  settleAngVel: 0.18,
  settleFrames: 10,

  /**
   * Quanto è verticale l'asse della faccia in alto perché il dado sia "piatto".
   * Sotto questa soglia è in bilico — appoggiato a una sponda o a un altro dado
   * — e va toccato, come si fa al tavolo vero.
   */
  flatThreshold: 0.96,

  /** oltre questo tempo, al dado si dà una spinta invece di aspettarlo. */
  maxFlightSeconds: 5,
  /** un dado finito fuori dal vassoio non ha tirato: si ributta. */
  maxRethrows: 3,
  /** forza della spinta che raddrizza un dado in bilico. */
  nudgeImpulse: 2.4,
  /**
   * Quante spinte prima di rinunciare e ributtare il dado. Senza un tetto un
   * dado incastrato fra una sponda e un altro dado si fa spingere per sempre,
   * e il turno non comincia mai.
   */
  maxNudges: 4,
} as const;

/** Il piano del vassoio, in coordinate mondo. */
export const TRAY_FLOOR_Y = TRAY.thickness / 2;
