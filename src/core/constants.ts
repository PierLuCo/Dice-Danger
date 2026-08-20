/** Costanti condivise. Stanno qui per non creare cicli fra combat/resolve/contenuti. */

/** Rilanci di base a ogni combattimento (§7). */
export const BASE_REROLLS = 3;

/** Tetto duro sulla mano: gli accessori che pescano non devono poter esplodere. */
export const MAX_HAND = 40;

/** Oltre 100 link la catena si chiude e il turno si risolve pagando tutto (§9). */
export const MAX_CHAIN = 100;

/** Piani della run, combattimenti per piano. */
export const FLOORS = 3;
export const FIGHTS_PER_FLOOR = 5;

/** XP per salire di livello, e cosa dà il livello. */
export const XP_PER_LEVEL = 3;
export const HP_PER_LEVEL = 3;
