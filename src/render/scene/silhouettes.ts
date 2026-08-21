/**
 * Che forma ha ogni pupazzetto.
 *
 * Restano miniature di plastica low-poly (§11): monocromatiche, spigolose,
 * fatte di primitive. Quello che cambia è la **sagoma** — uno slime non deve
 * assomigliare a un cavaliere nemmeno da lontano, perché è dalla sagoma che il
 * giocatore capisce chi ha davanti prima ancora di leggere il nome.
 *
 * La mappa sta nel layer di rendering, non nel core: è presentazione, e
 * `src/core` continua a non sapere che esiste un tavolo.
 */

export type Silhouette =
  | 'humanoid'   // di riserva
  | 'hero'       // l'eroe, poi specializzato per classe
  | 'slime'      // cupola molle che pulsa
  | 'goblin'     // piccolo, curvo, arco
  | 'brute'      // spalle larghe, ascia
  | 'swarm'      // tre cosini che sfarfallano
  | 'knight'     // scudo e elmo, squadrato
  | 'golem'      // blocchi di pietra
  | 'spider'     // corpo basso e zampe
  | 'shade'      // fluttua, non tocca terra
  | 'cleric'     // veste lunga e bastone
  | 'rogue'      // cappuccio, mantello corto, due pugnali
  | 'mage'       // cappello a punta e bastone runico
  | 'ghoul'      // curvo, braccia lunghe
  | 'sigil'      // anello che ruota a mezz'aria
  | 'boss';      // alto, mantello, corona

/** Come si muove da fermo. */
export type Idle = 'breathe' | 'pulse' | 'float' | 'jitter' | 'sway' | 'still';

export interface MiniSpec {
  silhouette: Silhouette;
  idle: Idle;
  /** altezza relativa: moltiplica la scala della miniatura. */
  bulk: number;
}

const SPEC: Record<Silhouette, { idle: Idle; bulk: number }> = {
  humanoid: { idle: 'breathe', bulk: 1 },
  hero: { idle: 'breathe', bulk: 1.05 },
  slime: { idle: 'pulse', bulk: 1.0 },
  goblin: { idle: 'breathe', bulk: 0.95 },
  brute: { idle: 'breathe', bulk: 1.25 },
  swarm: { idle: 'jitter', bulk: 0.95 },
  knight: { idle: 'still', bulk: 1.05 },
  golem: { idle: 'still', bulk: 1.3 },
  spider: { idle: 'jitter', bulk: 0.9 },
  shade: { idle: 'float', bulk: 1 },
  cleric: { idle: 'sway', bulk: 1 },
  rogue: { idle: 'breathe', bulk: 1 },
  mage: { idle: 'sway', bulk: 1 },
  ghoul: { idle: 'breathe', bulk: 0.95 },
  sigil: { idle: 'float', bulk: 0.95 },
  boss: { idle: 'sway', bulk: 1.45 },
};

/** Da id di nemico a sagoma. Chi non è in elenco resta un umanoide. */
const BY_ENEMY: Record<string, Silhouette> = {
  slime: 'slime',
  arciere: 'goblin',
  sciame: 'swarm',
  vespaio: 'swarm',
  ragno: 'spider',
  bruto: 'brute',
  ariete: 'brute',
  sciamano: 'cleric',
  cultista: 'cleric',
  chiericoNero: 'cleric',
  cavaliere: 'knight',
  ruggine: 'slime',
  sigillo: 'sigil',
  necrofago: 'ghoul',
  ombra: 'shade',
  golem: 'golem',
  bossOrdinatore: 'boss',
  bossMuto: 'boss',
  bossEsattore: 'boss',
  bossSpecchio: 'boss',
  bossMetronomo: 'boss',
  bossImpaziente: 'boss',
};

/** Da eroe a sagoma: la classe si deve riconoscere dalla silhouette. */
const BY_HERO: Record<string, Silhouette> = {
  mercenario: 'knight',
  ladro: 'rogue',
  mago: 'mage',
};

export function enemyMini(defId: string): MiniSpec {
  const silhouette = BY_ENEMY[defId] ?? 'humanoid';
  return { silhouette, ...SPEC[silhouette] };
}

export function heroMini(heroId: string): MiniSpec {
  const silhouette = BY_HERO[heroId] ?? 'hero';
  return { silhouette, ...SPEC[silhouette] };
}

/**
 * Il colore della plastica. I nemici restano grigio primer; l'eroe ha un
 * avorio caldo così si distingue a colpo d'occhio da chi ha davanti.
 */
export const PLASTIC = {
  enemy: '#b0b6bf',
  enemyDark: '#848b95',
  elite: '#b6a2a6',
  boss: '#c0a48c',
  hero: '#d8c39a',
  heroDark: '#a08a63',
  dead: '#4a4a46',
  metal: '#c3cad3',
  metalDark: '#8b939d',
} as const;
