/**
 * Il punto d'innesto per le mesh fatte a mano.
 *
 * Le miniature di default sono costruite con primitive (`Miniature.tsx`), ma
 * ognuna può essere sostituita da un `.glb` senza toccare una riga di logica:
 * si mette il file in `public/models/` e si aggiunge una voce qui sotto.
 *
 * Ordine di risoluzione, dal più specifico al più generico:
 *   1. `BY_ENEMY[defId]` / `BY_HERO[heroId]` — una mesh per quel nemico o eroe
 *   2. `BY_SILHOUETTE[silhouette]` — una mesh per tutto l'archetipo
 *   3. nessuna voce → restano le primitive
 *
 * Convenzioni che il modello deve rispettare:
 *   - **origine ai piedi**, non al centro: il pupazzetto poggia su y = 0
 *   - **rivolto verso +Z**: la scena gira la miniatura da sé (i nemici guardano
 *     l'eroe, l'eroe guarda i nemici)
 *   - **alto circa 1,4 unità**: è l'altezza delle sagome di default, e un dado
 *     è largo 0,86. Se il tuo modello ha un'altra scala, aggiusta `scale`
 *     invece di riesportare
 *   - materiali già dentro il `.glb`: `tint` serve solo se vuoi che la scena
 *     ricolori la mesh (per esempio per tenere il grigio primer di §11)
 */
import type { Silhouette } from './silhouettes';

export interface CustomModel {
  /** percorso servito dal web server: i file in `public/models/` stanno su `/models/…`. */
  url: string;
  /** moltiplicatore rispetto all'altezza di riferimento (1,4 unità). */
  scale?: number;
  /** alza o abbassa il modello se l'origine non è esattamente ai piedi. */
  offsetY?: number;
  /** rotazione extra attorno a Y, in radianti, se il modello non guarda +Z. */
  rotationY?: number;
  /**
   * Se valorizzato, tutte le mesh del modello vengono ricolorate con questo
   * colore. Serve a tenere l'estetica "plastica monocromatica" del §11 anche
   * con modelli che arrivano già texturizzati.
   */
  tint?: string;
}

/** Una mesh per un nemico preciso. Chiave: il `defId` in `core/enemies.ts`. */
export const BY_ENEMY: Record<string, CustomModel> = {
  // slime: { url: '/models/slime.glb' },
  // bossImpaziente: { url: '/models/impaziente.glb', scale: 1.6 },
};

/** Una mesh per un eroe. Chiave: il `heroId` in `core/heroes.ts`. */
export const BY_HERO: Record<string, CustomModel> = {
  // mercenario: { url: '/models/mercenario.glb' },
};

/** Una mesh per un intero archetipo: vale per tutti i nemici con quella sagoma. */
export const BY_SILHOUETTE: Partial<Record<Silhouette, CustomModel>> = {
  // goblin: { url: '/models/goblin.glb', rotationY: Math.PI },
};

/** Il modello da usare, o `undefined` per lasciare le primitive. */
export function resolveModel(
  silhouette: Silhouette,
  key?: string,
  side: 'enemy' | 'hero' = 'enemy',
): CustomModel | undefined {
  if (key) {
    const exact = side === 'hero' ? BY_HERO[key] : BY_ENEMY[key];
    if (exact) return exact;
  }
  return BY_SILHOUETTE[silhouette];
}

/** Quanto è alta una miniatura di default: la scala dei modelli parte da qui. */
export const MINI_HEIGHT = 1.4;
