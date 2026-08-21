/**
 * Tutti i tipi condivisi del core.
 * Nessun import da three/react/@react-three: questo file gira in Node.
 */
import type { Rng } from './rng';

// ─────────────────────────────────────────────────────────────
// FACCE
// ─────────────────────────────────────────────────────────────

export type FaceKind =
  | 'empty'     // ∅
  | 'damage'    // ⚔
  | 'shield'    // 🛡
  | 'heal'      // ✚
  | 'poison'    // ☠  ignora armatura, raddoppia ogni turno
  | 'burn'      // 🔥 ignora armatura, si dimezza ogni turno
  | 'freeze'    // ❄  salta il turno
  | 'mark'      // 🎯 prossimo danno ×1.5, stacca
  | 'thorns'    // 🌵 rimanda danno a chi colpisce
  | 'vigor'     // ♥  +1 HP MASSIMO permanente
  | 'reroll'    // ↻  +1 reroll
  | 'store'     // ⌛ metti da parte, si somma al tiro dopo
  | 'echo'      // ⟳  ripete l'ultimo dado assegnato
  | 'wild'      // ★  copia una faccia di un altro dado
  | 'catalyst'  // ⚡ +1 a tutti gli altri dadi da danno del turno
  | 'barter'    // ♻  scarta un altro dado non assegnato, raddoppia questo
  | 'anchor'    // 🔒 questa faccia resta bloccata anche il turno dopo
  | 'omen';     // 👁 vedi l'intento di due turni

export interface Rider {
  kind: FaceKind;
  value: number;
}

export interface Face {
  /** id di catalogo, stabile: le operazioni di chirurgia lo usano. */
  id: string;
  kind: FaceKind;
  value: number;
  /** quanti bersagli colpisce (default 1). */
  targets?: 1 | 2 | 'all';
  /** effetto secondario appiccicato alla faccia (es. ⚔3 + veleno 2). */
  rider?: Rider;
  /** id della faccia successiva nell'albero di potenziamento. */
  upgradesTo?: string;
  /** etichetta breve mostrata a schermo, es. "⚔3". */
  label: string;
  glyph: string;
}

export type FaceIndex = 0 | 1 | 2 | 3 | 4 | 5;
export const FACE_INDICES: readonly FaceIndex[] = [0, 1, 2, 3, 4, 5];

/** Le facce opposte sul cubo: 0↔5, 1↔4, 2↔3. */
export const OPPOSITE_FACE: Record<FaceIndex, FaceIndex> = { 0: 5, 1: 4, 2: 3, 3: 2, 4: 1, 5: 0 };

export type FaceTuple = [Face, Face, Face, Face, Face, Face];

/** Dove finisce l'effetto di una faccia. */
export type TargetSide = 'enemy' | 'hero' | 'none';

export function faceSide(kind: FaceKind): TargetSide {
  switch (kind) {
    case 'damage':
    case 'poison':
    case 'burn':
    case 'freeze':
    case 'mark':
      return 'enemy';
    case 'shield':
    case 'heal':
    case 'vigor':
    case 'thorns':
      return 'hero';
    default:
      return 'none';
  }
}

// ─────────────────────────────────────────────────────────────
// DADI
// ─────────────────────────────────────────────────────────────

export type AccessoryId = string;

export interface Die {
  /** id di istanza, unico nella run. */
  id: string;
  /** id di catalogo (`dice.ts`). */
  defId: string;
  name: string;
  /** posizione = indice 0-5, pubblico e stabile. Non rimescolare mai. */
  faces: FaceTuple;
  accessory?: AccessoryId;
  /** true = mai nel sacchetto, sempre in mano. */
  isSignature: boolean;
  /** colore del materiale nel layer 3D. Il core non lo legge. */
  tint: string;
}

export interface DieDef {
  id: string;
  name: string;
  profile: string;
  faces: [string, string, string, string, string, string];
  tint: string;
  rarity: Rarity;
}

export type Rarity = 'starter' | 'common' | 'uncommon' | 'rare' | 'legendary';

// ─────────────────────────────────────────────────────────────
// STATI
// ─────────────────────────────────────────────────────────────

export type StatusKind = 'poison' | 'burn' | 'freeze' | 'mark' | 'thorns' | 'charge' | 'armorUp';

export interface Status {
  kind: StatusKind;
  value: number;
}

// ─────────────────────────────────────────────────────────────
// COMBATTENTI
// ─────────────────────────────────────────────────────────────

export const HERO_ID = 'hero';

export interface HeroState {
  hp: number;
  maxHp: number;
  shield: number;
  statuses: Status[];
}

export interface Enemy {
  id: string;
  defId: string;
  name: string;
  hp: number;
  maxHp: number;
  /** riduzione piatta su ogni colpo. */
  armor: number;
  statuses: Status[];
  /** ciclico, indicizzato dal turno. */
  intentCycle: Intent[];
  intentIndex: number;
  alive: boolean;
  /** posizione nella fila, per il layer 3D. */
  slot: number;
  glyph: string;
}

export type IntentEffect =
  | { kind: 'attack'; value: number; times?: number }
  | { kind: 'charge'; label?: string }
  | { kind: 'healAlly'; value: number; soloDamage: number }
  | { kind: 'armorUp'; value: number }
  | { kind: 'armorAllies'; value: number }
  | { kind: 'healSelf'; value: number }
  | { kind: 'poison'; value: number }
  | { kind: 'rust' }
  | { kind: 'seal' }
  | { kind: 'drainReroll'; value: number }
  | { kind: 'nothing' };

export interface Intent {
  label: string;
  glyph: string;
  effect: IntentEffect;
}

export interface EnemyDef {
  id: string;
  name: string;
  hp: number;
  armor: number;
  glyph: string;
  tier: 1 | 2 | 3;
  elite?: boolean;
  /** true = gli HP non scalano di piano (L'Impaziente). */
  noScale?: boolean;
  intentCycle: Intent[];
}

// ─────────────────────────────────────────────────────────────
// MANO E STATO DI COMBATTIMENTO
// ─────────────────────────────────────────────────────────────

export interface RolledDie {
  /** id unico dell'istanza in mano (un dado può comparire due volte: Gemello, Eco). */
  uid: string;
  dieId: string;
  faceIndex: FaceIndex;
  assigned: boolean;
  /** Ruggine / Ancora: la faccia non cambia col reroll. */
  locked: boolean;
  /** ★ Jolly: indice della faccia copiata, scelto all'assegnazione. */
  wildFrom?: { dieId: string; faceIndex: FaceIndex };
  /**
   * Faccia che sovrascrive quella tirata: Jolly, Ruggine, L'Ordinatore.
   * Il tiro resta quello che è — cambia solo cosa fa la faccia.
   */
  override?: string;
  /** vero se generato da Eco o da una catena: a fine turno non va negli scarti. */
  ephemeral: boolean;
  /** Piombo: già ritirato una volta questo turno. */
  retried: boolean;
  /**
   * Il dado è per aria: il risultato non c'è ancora.
   * Con `rollSource: 'physics'` lo riempie il vassoio quando il dado si posa.
   */
  pending: boolean;
  /** gli hook per-dado di questo tiro sono già stati eseguiti. */
  hooked: boolean;
  /** 🔒 Ancora: torna in mano il turno prossimo sulla stessa faccia. */
  anchored: boolean;
}

export type CombatPhase = 'upkeep' | 'rolling' | 'assign' | 'enemy' | 'won' | 'lost';

/**
 * Chi decide che faccia esce.
 *
 * - `'rng'`: la estrae il core dall'RNG seedato. È la modalità headless — bot,
 *   test, bilanciamento — dove un vassoio 3D non c'è.
 * - `'physics'`: la decide il dado cadendo. Il core mette i dadi "per aria" e
 *   aspetta che il vassoio riporti dove si sono posati.
 */
export type RollSource = 'rng' | 'physics';

/** Moltiplicatori di layout, calcolati quando i dadi atterrano. */
export interface TurnMods {
  /** ×3 al turno: 4+ dadi su 4 posizioni diverse. */
  straight: boolean;
  /** uid dei dadi che hanno formato una coppia di posizione: quei due ×2. */
  pairUids: string[];
  /** +1 per ogni ⚡ Catalizzatore assegnato questo turno. */
  catalyst: number;
}

export interface CombatState {
  hero: HeroState;
  enemies: Enemy[];
  /** id dei dadi ancora nel sacchetto. */
  bag: string[];
  discard: string[];
  /** pescati e tirati questo turno. */
  hand: RolledDie[];
  rerolls: number;
  maxRerolls: number;
  turn: number;
  /** guardrail anti-loop, vedi §9. */
  chainDepth: number;
  phase: CombatPhase;
  rng: Rng;
  log: LogEntry[];
  turnMods: TurnMods;
  /** ⌛ Riserva: valore messo da parte, si somma al tiro dopo. */
  stored: number;
  lastAssignment: Assignment | null;
  assignedThisTurn: number;
  /** catena di bersaglio: dadi consecutivi sullo stesso nemico. */
  targetChain: { targetId: string; count: number } | null;
  /** Sigillo: id di dadi non pescabili il prossimo turno. */
  sealed: string[];
  /** ♻ Baratto: ripetizioni in sospeso per la prossima assegnazione. */
  pendingReps: number;
  /** Ruggine: quanti dadi arrugginire alla prossima pescata. */
  rustPending: number;
  /** 👁 Presagio: quanti turni di intento sono visibili. */
  omenDepth: number;
  /** Il Metronomo: indice dell'ultima faccia assegnata questo turno. */
  lastAssignedIndex: number;
  /** nemici uccisi in questo combattimento. */
  deaths: number;
  /** dadi pescati questo turno, per gli hook che ne aggiungono. */
  drawCount: number;
  /**
   * Lavagna condivisa degli hook: contatori e bandierine per-turno o
   * per-combattimento. È la valvola che tiene i contenuti fuori da `resolve.ts`.
   */
  flags: Record<string, number>;
  /** progressivo per gli uid dei dadi in mano: deterministico, quindi replayabile. */
  uidSeq: number;
  bossModifierId?: string;
  /** chi decide il tiro in questo combattimento. */
  rollSource: RollSource;
  /** true quando un numero ha sfondato Number.MAX_SAFE_INTEGER. */
  overflowed: boolean;
  /** danno totale inflitto, per le statistiche del bot. */
  totalDamage: number;
  /** colpo singolo più grosso della run. */
  biggestHit: number;
}

export interface Assignment {
  uid: string;
  dieId: string;
  faceIndex: FaceIndex;
  face: Face;
  targetId: string;
  /** profondità nella catena (0 = assegnazione diretta del giocatore). */
  depth: number;
}

// ─────────────────────────────────────────────────────────────
// PIPELINE DEL DANNO
// ─────────────────────────────────────────────────────────────

/**
 * danno = (valore + bonus piatti) × moltiplicatori × ripetizioni
 * Tre stadi separati, toccati da progressioni diverse (§8).
 */
export interface Packet {
  kind: FaceKind;
  base: number;
  flat: number;
  mult: number;
  reps: number;
  targetId: string;
  sourceDieId?: string;
  faceIndex?: FaceIndex;
  ignoreArmor: boolean;
  tags: string[];
}

export function packetTotal(p: Packet): number {
  const per = Math.floor((p.base + p.flat) * p.mult);
  return Math.max(0, per) * p.reps;
}

// ─────────────────────────────────────────────────────────────
// LOG (il ponte verso il layer 3D: dati, mai comandi di rendering)
// ─────────────────────────────────────────────────────────────

export type LogEntry =
  | { t: 'turnStart'; turn: number }
  | { t: 'draw'; uids: string[] }
  | { t: 'roll'; rolls: { uid: string; faceIndex: FaceIndex }[] }
  | { t: 'mods'; mods: TurnMods }
  | { t: 'assign'; uid: string; dieId: string; faceIndex: FaceIndex; targetId: string; depth: number }
  | { t: 'damage'; targetId: string; amount: number; mult: number; chain: number; overkill: boolean }
  | { t: 'shield'; amount: number }
  | { t: 'heal'; amount: number }
  | { t: 'vigor'; amount: number }
  | { t: 'status'; targetId: string; kind: StatusKind; value: number }
  | { t: 'death'; targetId: string }
  | { t: 'enemyIntent'; enemyId: string; label: string }
  | { t: 'heroHurt'; amount: number; from: string }
  | { t: 'reroll'; uids: string[] }
  | { t: 'chainCap' }
  | { t: 'overflow' }
  | { t: 'win' }
  | { t: 'lose' }
  | { t: 'note'; text: string };

// ─────────────────────────────────────────────────────────────
// HOOK: accessori, reliquie, boss modifier, passivi eroe
// ─────────────────────────────────────────────────────────────

export interface Ctx {
  state: CombatState;
  loadout: Loadout;
  /** lookup di un dado posseduto dall'id. */
  die(id: string): Die | undefined;
  /** lookup di un bersaglio (eroe o nemico). */
  enemy(id: string): Enemy | undefined;
  log(e: LogEntry): void;
  /** applica un pacchetto già calcolato (usato dagli hook, es. Chiodo Arrugginito). */
  applyPacket(p: Packet): void;
  /** rilancio interno di un'assegnazione (Eco, Dado Pesato): rispetta MAX_CHAIN. */
  chain(a: Assignment): void;
  /** pesca n dadi dal sacchetto e li tira (Catena, Gemello). */
  drawExtra(n: number): void;
  /** aggiunge in mano una copia già tirata di un dado posseduto (Gemello). */
  addToHand(dieId: string, faceIndex: FaceIndex, ephemeral: boolean): void;
  /** ritira un dado in mano (Piombo). */
  rerollOne(uid: string): void;
  /** la faccia effettiva di un dado in mano (tiene conto di override). */
  faceOf(r: RolledDie): Face;
}

export interface Hooks {
  onCombatStart?(ctx: Ctx): void;
  onTurnStart?(ctx: Ctx): void;
  /** globale: può aggiungere dadi alla mano prima del tiro. */
  onDraw?(ctx: Ctx): void;
  /** per-dado, prima del tiro (Gemello). */
  onDrawDie?(ctx: Ctx, r: RolledDie): void;
  /** globale, a tiro avvenuto. */
  onRoll?(ctx: Ctx): void;
  /** per-dado, a tiro avvenuto: può ritirarlo (Piombo) o pescarne altri (Catena). */
  onRollDie?(ctx: Ctx, r: RolledDie): void;
  /** veto sull'assegnazione: ritorna un motivo, o null se è lecita. */
  canAssign?(ctx: Ctx, a: Assignment): string | null;
  /** può riscrivere l'assegnazione (faccia, bersaglio) prima della risoluzione. */
  onAssign?(ctx: Ctx, a: Assignment): void;
  /** modifica la faccia effettiva appena "atterra" (Specchio Incrinato, Sesto Senso). */
  onFaceLand?(ctx: Ctx, a: Assignment): void;
  /** i tre stadi della pipeline. */
  modifyPacket?(ctx: Ctx, p: Packet, a: Assignment | null): void;
  onDamageDealt?(ctx: Ctx, targetId: string, amount: number): void;
  onAssignResolved?(ctx: Ctx, a: Assignment): void;
  onTurnEnd?(ctx: Ctx): void;
  /** a combattimento chiuso: serve alle reliquie che spostano stato nella run. */
  onCombatEnd?(ctx: Ctx): void;
}

export interface Accessory extends Hooks {
  id: AccessoryId;
  name: string;
  desc: string;
  glyph: string;
}

export interface Relic extends Hooks {
  id: string;
  name: string;
  desc: string;
  glyph: string;
  rarity: Rarity;
  /** effetto una tantum al momento della raccolta (es. +4 HP massimi). */
  onAcquire?(loadout: Loadout): void;
}

export interface BossModifier extends Hooks {
  id: string;
  name: string;
  rule: string;
  kills: string;
}

export interface HeroDef extends Hooks {
  id: string;
  name: string;
  hp: number;
  signatureDieId: string;
  startingDiceIds: string[];
  passive: string;
  drawCount: number;
  glyph: string;
}

export interface Evolution extends Hooks {
  id: string;
  heroId: string;
  name: string;
  desc: string;
  /** riscrittura permanente di tutti i dadi posseduti. */
  rewrite?(die: Die): void;
  bonusRerolls?: number;
  bonusDraw?: number;
}

// ─────────────────────────────────────────────────────────────
// LOADOUT E RUN
// ─────────────────────────────────────────────────────────────

export interface Loadout {
  heroId: string;
  dice: Die[];
  relics: string[];
  evolutions: string[];
  /** reroll extra permanenti (Clessidra, Baro, Cuore di Pietra). */
  bonusRerolls: number;
  bonusDraw: number;
  maxHp: number;
  hp: number;
  level: number;
  xp: number;
  gold: number;
  /** reroll accumulati fra i combattimenti (Clessidra di Ferro). */
  bankedRerolls: number;
}

export type NodeKind = 'combat' | 'elite' | 'shop' | 'rest' | 'boss';

export interface MapNode {
  id: string;
  kind: NodeKind;
  floor: number;
  depth: number;
  /** id dei nodi raggiungibili dal nodo corrente. */
  next: string[];
  enemyDefIds: string[];
  bossModifierId?: string;
  cleared: boolean;
}

export interface RunState {
  seed: number;
  loadout: Loadout;
  nodes: Record<string, MapNode>;
  currentNodeId: string;
  /** nodi su cui il giocatore può muoversi adesso. */
  available: string[];
  floor: number;
  fightsWon: number;
  status: 'inProgress' | 'won' | 'dead';
  rngState: number;
  history: string[];
}
