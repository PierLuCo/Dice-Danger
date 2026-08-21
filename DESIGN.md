# DICE & DUNGEON — Design Document

> Roguelite tattico a turni. Un eroe, un sacchetto di dadi, un tavolo da D&D in 3D.
> Documento di riferimento per l'implementazione. Da tenere nella root della repo.

---

## 1. Il gioco in trenta secondi

Sei un eroe seduto a un tavolo. Ogni turno peschi **4 dadi** dal tuo sacchetto e li lanci in un vassoio di feltro. Ogni dado è un pezzo del tuo equipaggiamento e ogni sua faccia è cosa quel pezzo sa fare: danno, scudo, cura, veleno, o poteri strani.

Assegni i dadi **uno alla volta** ai nemici o a te stesso, vedendo il risultato di ognuno prima di decidere il successivo. Hai 3 reroll. I nemici dichiarano in anticipo cosa faranno.

Tra un combattimento e l'altro non trovi oggetti generici: **modifichi i dadi**. Potenzi una faccia, ne innesti una nuova, ne spezzi una per rendere devastanti le altre. A fine run i numeri devono essere osceni.

**Loop:** ~18 combattimenti su 3 piani, 25-35 minuti a run.

---

## 2. I tre pilastri (da non tradire mai)

1. **La dea bendata decide il tiro, mai il codice.** Il risultato dei dadi è casuale puro — e la dea bendata *è la fisica*. I dadi cadono da alto, rotolano, si urtano, e la faccia che resta in alto è il risultato: il codice lo scopre in quel momento, non prima. Nessun tiro precalcolato, nessuna faccia decisa e poi recitata.
2. **La progressione è chirurgia sul dado.** Non "trovi la spada +2". Riscrivi le facce. La build è una configurazione, non un inventario.
3. **Rompere il gioco è l'obiettivo.** Numeri giganti, moltiplicatori a catena, overflow celebrato. L'unica cosa che si taglia sono i turni che non finiscono.

---

## 3. Stack

```
Vite + React + TypeScript
three + @react-three/fiber + @react-three/drei
@react-three/rapier          fisica dadi (WASM)
zustand                      stato di gioco
tailwindcss                  overlay 2D
vitest                       test sul core
```

**Perché R3F e non Three.js imperativo:** scene graph dichiarativo, niente `dispose()` manuale, niente leak silenziosi. `<Html>` di drei è il ponte per la UI 2D ancorata a posizioni 3D (bolle di intento sopra i nemici).

**Escluso:** Unity/Godot (scene binarie + GUI obbligatoria, non lavorabili da agente), Babylon/PlayCanvas (validi ma meno idiomatici).

---

## 4. Architettura: la regola d'oro

```
┌──────────────────────────────────────────────┐
│  src/core/          ← TS puro, zero import    │
│                       da three/react          │
│  Funzioni pure. RNG seedato. Testabile        │
│  headless. Gira in Node senza browser.        │
└──────────────────────────────────────────────┘
                    ↓ legge stato, emette azioni
┌──────────────────────────────────────────────┐
│  src/render/        ← R3F, fisica, UI         │
│  Non contiene MAI logica di gioco.            │
└──────────────────────────────────────────────┘
```

**Invariante non negoziabile:** `src/core` non importa nulla da `three`, `react` o `@react-three/*`. Se un file in `core` ha bisogno di sapere dove sta un dado sullo schermo, il design è sbagliato.

**RNG seedato.** Mai `Math.random()` nel core. La casualità c'è tutta, ma è riproducibile: serve per i test, per il bot di bilanciamento e per i seed condivisibili.

```ts
// src/core/rng.ts
export function makeRng(seed: number) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
```

---

## 5. Struttura cartelle

```
src/
  core/
    rng.ts               RNG seedato
    types.ts             tutti i tipi condivisi
    faces.ts             catalogo facce + alberi di upgrade
    dice.ts              catalogo dadi
    accessories.ts       catalogo accessori
    relics.ts            catalogo reliquie
    enemies.ts           catalogo nemici + boss
    bag.ts               pesca / scarti / rimescolo
    combat.ts            macchina a stati del combattimento
    resolve.ts           pipeline del danno (il cuore)
    run.ts               generazione mappa, progressione, XP
    __tests__/
  sim/
    bot.ts               IA che gioca da sola
    balance.ts           esegue N run, esporta CSV
  render/
    scene/
      Table.tsx          tavolo, luci, camera
      DiceTray.tsx       vassoio + pareti fisiche
      Die.tsx            singolo dado (RigidBody)
      Miniature.tsx      pupazzetto (eroe o nemico)
      IntentBubble.tsx   <Html> sopra le mini nemiche
    ui/
      ResultRow.tsx      i 4 risultati in 2D, leggibili
      CharacterSheet.tsx scheda + chirurgia dadi
      RelicShelf.tsx     gettoni reliquia sul bordo
      MapParchment.tsx   mappa della run
    throwLibrary.ts      lanci precalcolati (vedi §11)
  store/
    gameStore.ts         zustand, wrappa il core
assets/
  models/                .glb — dadi, mini, tavolo
  icons/                 SVG facce (game-icons.net)
DESIGN.md                questo file
```

---

## 6. Schema dati

```ts
// ---------- FACCE ----------
type FaceKind =
  | 'empty'      // ∅
  | 'damage'     // ⚔
  | 'shield'     // 🛡
  | 'heal'       // ✚
  | 'poison'     // ☠  ignora armatura, raddoppia ogni turno
  | 'burn'       // 🔥 ignora armatura, si dimezza ogni turno
  | 'freeze'     // ❄  salta il turno
  | 'mark'       // 🎯 prossimo danno ×1.5, stacca
  | 'vigor'      // ♥  +1 HP MASSIMO permanente
  | 'reroll'     // ↻  +1 reroll
  | 'store'      // ⌛ metti da parte, si somma al tiro dopo
  | 'echo'       // ⟳  ripete l'ultimo dado assegnato
  | 'wild'       // ★  copia una faccia di un altro dado
  | 'catalyst'   // ⚡ +1 a tutti gli altri dadi da danno del turno
  | 'barter'     // ♻  scarta un altro dado non assegnato, raddoppia questo
  | 'anchor'     // 🔒 questa faccia resta bloccata anche il turno dopo
  | 'omen';      // 👁 vedi l'intento di due turni

interface Face {
  kind: FaceKind;
  value: number;
  targets?: 1 | 2 | 'all';
  rider?: { kind: FaceKind; value: number };  // es. ⚔3 + veleno 2
  upgradesTo?: string;                        // id della faccia successiva
}

// ---------- DADO ----------
interface Die {
  id: string;
  name: string;
  faces: [Face, Face, Face, Face, Face, Face];  // posizione = indice 0-5
  accessory?: Accessory;
  isSignature: boolean;   // true = mai nel sacchetto, sempre in mano
}
```

> **Le facce sono ordinate.** L'indice 0-5 è pubblico e conta: reliquie e accessori leggono parità, posizione e facce opposte (0↔5, 1↔4, 2↔3). L'operazione **Incisione** sposta una faccia da un indice all'altro. Non rimescolare mai le facce a runtime.

```ts
// ---------- ACCESSORI (1 slot per dado) ----------
interface Accessory {
  id: string;
  hook: 'onDraw' | 'onRoll' | 'onAssign' | 'onFaceLand' | 'passive';
  apply: (ctx: CombatContext, die: Die, face: Face) => void;
}

// ---------- STATO DI COMBATTIMENTO ----------
interface CombatState {
  hero: { hp: number; maxHp: number; shield: number; statuses: Status[] };
  enemies: Enemy[];
  bag: string[];        // id dei dadi ancora nel sacchetto
  discard: string[];
  hand: RolledDie[];    // pescati e tirati questo turno
  rerolls: number;
  turn: number;
  chainDepth: number;   // guardrail anti-loop, vedi §9
  rng: () => number;
}

interface RolledDie {
  dieId: string;
  faceIndex: 0|1|2|3|4|5;
  assigned: boolean;
}

// ---------- NEMICO ----------
interface Enemy {
  id: string;
  hp: number; maxHp: number;
  armor: number;              // riduzione piatta su ogni colpo
  statuses: Status[];
  intentCycle: Intent[];      // ciclico, indicizzato dal turno
}

interface Intent {
  label: string;              // testo mostrato nella bolla
  effect: (ctx: CombatContext, self: Enemy) => void;
}
```

---

## 7. Regole di combattimento

**Sequenza del turno:**

1. Applica status a inizio turno (veleno raddoppia, brucia si dimezza)
2. Pesca 4 dadi dal sacchetto + tutti i dadi `isSignature` e quelli con accessorio **Cera**
3. Tira tutti i dadi pescati
4. Il giocatore assegna, **uno alla volta**, vedendo il risultato di ciascuno prima del successivo
5. **Reroll** (3 cariche): ributta *tutti* i dadi non ancora assegnati, mai un sottoinsieme — e **solo finché non hai assegnato niente**. Il rilancio serve a sistemare la mano di partenza: appena tocchi il primo dado hai cominciato a giocare il turno, e quello che è in tavola resta in tavola
6. I dadi assegnati vanno negli scarti
7. I nemici eseguono l'intento
8. **Lo scudo svanisce.** Overshieldare è spreco.

**Sacchetto:** quando è vuoto, gli scarti rientrano e si rimescola. Nessun limite al numero di dadi posseduti — il costo di averne tanti è la **diluizione**, non un divieto.

**Nessun RNG nel danno.** Tutta la varianza sta nel tiro. Questo rende il gioco leggibile e il bot di simulazione affidabile.

---

## 8. La pipeline del danno

```
danno = (valore + bonus piatti) × moltiplicatori × ripetizioni
```

Tre stadi separati, toccati da progressioni diverse:

| Stadio | Fonte | Scala |
|---|---|---|
| **1. Valore** | chirurgia del dado | lineare, non supera mai ~6 |
| **2. Moltiplicatori** | reliquie, marchi, combo di posizione | moltiplicativo |
| **3. Ripetizioni** | Eco, catene, Dado Pesato | moltiplicativo e componibile |

**La faccia dice sempre `⚔4`.** È quello che ci passa attraverso a esplodere. Il momento in cui il giocatore guarda un dado da 4 e vede uscire 380 è tutto il piacere del gioco.

**Fonti di moltiplicatore:**

| Fonte | Effetto |
|---|---|
| Catena di bersaglio | ogni dado consecutivo sullo stesso nemico: +1 mult |
| Scala | 4 dadi su 4 posizioni diverse: ×3 al turno |
| Coppia | due dadi sulla stessa posizione: quei due ×2 |
| Marchio | ×1.5, stacca |
| Veleno virale | raddoppia ogni turno invece di restare fisso |

Quasi tutte richiedono **layout**, non potenza. Il mult si costruisce con l'Incisione, non si compra.

---

## 9. Il guardrail (unico)

```ts
const MAX_CHAIN = 100;
```

Oltre 100 link, la catena si chiude e il turno si risolve pagando tutto. Chi ci arriva ha già vinto: vede comunque i numeri giganti, semplicemente il turno **finisce**.

**Nessun altro nerf.** I loop degeneri restano degeneri. I numeri che sfondano `Number.MAX_SAFE_INTEGER` sono una feature: display in notazione scientifica, glitch a schermo e achievement dedicato. Il giocatore deve capire che è arrivato al confine e che il gioco lo sapeva.

L'unica cosa vietata è il loop **senza condizione di uscita** — quello non è dopamina, è un softlock con la grafica bella.

---

## 10. Contenuti

### 10.1 Eroi (scelta di partenza)

| Eroe | HP | Dado firma | Passivo |
|---|---|---|---|
| **Mercenario** | 12 | Spadone | Gli scudi in eccesso non svaniscono |
| **Ladro** | 9 | Pugnale | Pesca 5 dadi invece di 4 |
| **Mago** | 8 | Bastone | Ogni `∅` dà +1 reroll |

Il dado firma **non entra mai nel sacchetto**: è sempre in mano, ogni turno. È l'ancoraggio della build.

### 10.2 Dadi (= equipaggiamento)

| Dado | Facce (indici 0→5) | Profilo |
|---|---|---|
| Spada Corta | `⚔2` `⚔2` `⚔1` `⚔1` `🛡1` `∅` | Noioso, affidabile |
| Ascia Pesante | `⚔5` `∅` `∅` `⚔2` `∅` `⚔1` | O disastro o niente |
| Brocchiere | `🛡2` `🛡3` `🛡2` `🛡1` `⚔1` `∅` | Difesa pura |
| Fiala d'Olio | `🔥2` `🔥1` `🔥3` `∅` `∅` `↻` | Anti-armatura |
| Grimorio | `⚔2 AoE` `⌛` `★` `⚔1` `∅` `∅` | Utility |
| Rampino | `🎯` `🎯` `⚡` `↻` `⚔1` `∅` | Zero danno, pezzo da ×40 |
| Talismano | `♥` `♥` `✚2` `∅` `∅` `🛡1` | Investimento a lungo termine |

Target: ~30 dadi al lancio. Sono dati dichiarativi, aggiungerne è un task meccanico.

### 10.3 Le quattro operazioni sul dado

Le facce restano **sempre 6**. Non si aggiunge mai, si scambia.

| Operazione | Cosa fa | Rarità |
|---|---|---|
| **Potenziamento** | sale di rank lungo l'albero (`⚔2 → ⚔3`) | comune |
| **Innesto** | sostituisce una faccia con una dal pool | non comune |
| **Incisione** | sposta una faccia da un indice a un altro | economica |
| **Frattura** | distrugge una faccia (`→ ∅`) per un upgrade grosso su un'altra | rara |

Alberi di upgrade tipo:
```
∅ → ⚔1 → ⚔2 → ⚔3 → ⚔3 + marchio
∅ → 🛡1 → 🛡2 → 🛡3 → 🛡2 + spine 2
⚔2 → ⚔2 su 2 bersagli
```

### 10.4 Accessori (1 slot per dado)

| Accessorio | Effetto |
|---|---|
| **Cera** | Sempre in mano, non entra nel sacchetto (il tutor: garantisce il pezzo chiave) |
| **Feltro** | Dopo l'assegnazione torna subito nel sacchetto |
| **Gemello** | Quando lo peschi, peschi anche una sua copia |
| **Runa** | Le facce da danno applicano brucia 1 |
| **Piombo** | Se esce `∅`, si ritira una volta |
| **Catena** | Se esce su faccia pari, peschi un dado in più |

### 10.5 Reliquie (globali, permanenti, ~20 al lancio)

| Reliquia | Effetto |
|---|---|
| **Dado Pesato** | Faccia pari → ritira e somma i due effetti. Max 3 link. |
| **Specchio Incrinato** | Ogni faccia applica metà dell'effetto della faccia opposta |
| **Clessidra di Ferro** | I reroll non si azzerano tra combattimenti, si accumulano fino a 6 |
| **Chiodo Arrugginito** | Ogni `∅` infligge 1 danno a un nemico casuale |
| **Sesto Senso** | La faccia all'indice 5 di ogni dado è potenziata di un rank |
| **Marea di Ossa** | +1 danno a tutto ogni 5 dadi posseduti |
| **Cuore di Pietra** | −1 reroll, +4 HP massimi |

> **Dado Pesato, regole precise:** se il reroll esce di nuovo pari, si incatena — massimo 3 volte. Se i due effetti sono di tipo diverso (`⚔2` + `🛡3`), il dado combinato **fa entrambe le cose e si assegna come azione singola**: il danno al bersaglio scelto, lo scudo/cura all'eroe.

**Marea di Ossa** + **Chiodo Arrugginito** è l'archetipo massa: venti dadi scarsi che competono alla pari con sei dadi ottimi. Va supportato, non punito.

### 10.6 Nemici

| Nemico | HP | Armatura | Intento |
|---|---|---|---|
| Slime | 4 | 0 | 2 danni |
| Arciere goblin | 3 | 0 | 3 danni |
| Bruto | 8 | 0 | T1 carica → T2 **6 danni** |
| Sciamano | 5 | 0 | Cura 3 a un altro nemico (se solo: 2 danni) |
| Sciame ×3 | 2 | 0 | 1 danno ciascuno |
| Cavaliere | 6 | 2 | 3 danni |
| **Ruggine** | 5 | 1 | Blocca un dado in mano su `∅` per un turno |
| **Sigillo** | 6 | 0 | L'ultimo dado assegnato non è pescabile il turno dopo |

> Ruggine e Sigillo colpiscono la **mano**, mai i dadi posseduti. Nessun effetto nemico modifica o distrugge permanentemente un dado: la build del giocatore è intoccabile.

### 10.7 Boss modifier

La sfida non sono gli HP (che scalano ×3 a piano). Sono le regole che invalidano **un asse** della build:

| Boss | Regola | Uccide |
|---|---|---|
| **L'Ordinatore** | Le facce a indice dispari non fanno nulla | build di layout |
| **Il Muto** | Zero reroll | il Loop |
| **L'Esattore** | Il primo dado assegnato ogni turno viene scartato | il Picco |
| **Lo Specchio** | I moltiplicatori sopra ×3 vengono azzerati | le catene |
| **Il Metronomo** | Assegnazione obbligata in ordine crescente di indice | il freestyle |
| **L'Impaziente** | 8000 HP ma muore da solo al turno 5 — se non l'hai ucciso, sei morto | la Marea |

Nessuno è un muro di HP. Ognuno chiede: *la tua build ha un piano B?*

---

## 11. Il layer 3D

### Cornice
Un tavolo da D&D visto in 3/4 dall'alto, **camera fissa** (mai orbit). Miniatura dell'eroe da una parte, miniature nemiche dall'altra, vassoio di feltro al centro. Il sacchetto sta accanto alla scheda personaggio e si vede gonfiare run dopo run.

La cornice diegetica risolve la coerenza artistica: è tutto materiale da gioco da tavolo, quindi cartoncini, gettoni, pergamene e miniature convivono senza stridere. Le mini **devono** essere low-poly monocolore (grigio primer o plastica stile HeroQuest) — non è un compromesso, è accurato.

```
        [ mini nemiche + bolle intento sopra ]
     ─────────────────────────────────────────
            ┃   dice tray (feltro)   ┃
     ─────────────────────────────────────────
        [ mini eroe ]      [ sacchetto ]
     ─────────────────────────────────────────
     [ HUD 2D: i risultati · reroll · reliquie ]
```

### La fisica decide

**Ordine obbligatorio:**
1. Il core mette i dadi *per aria* — senza risultato
2. I dadi cadono, con fisica vera e condizioni iniziali casuali
3. Quando si posano, il vassoio riporta al core la faccia rimasta in alto

Non c'è nessuna libreria di lanci registrati e nessuna rotazione iniziale
calcolata: il dado parte da cinque unità di altezza con orientamento e velocità
casuali, sbatte contro le sponde e contro gli altri dadi, e quello che esce esce.

**Un dado in bilico non ha un risultato.** Se si ferma appoggiato a una sponda o
a un altro dado, gli si dà una spinta e si aspetta ancora — e se proprio non ne
vuole sapere, si ributta. Quello che non si fa mai è fermarlo a metà rimbalzo:
la faccia che aveva in quel momento non è una faccia estratta a caso, è la faccia
che stava capitando. Sarebbe un dado truccato.

**Un dado fuori dal vassoio non ha tirato** e si ributta, come al tavolo vero.

La disposizione delle facce sul cubo **non cambia mai**. Il giocatore deve poter
costruire la mappa mentale del dado — quella mappa *è* la build.

### Il dado è equo, e si dimostra

Se è la fisica a decidere, la fisica va interrogata. `freeThrow.test.ts` tira
qualche migliaio di dadi headless con gli stessi parametri e le stesse regole di
posa del gioco, e verifica che nessuna faccia sia favorita (chi quadro sotto la
soglia all'1%). Sulla misura completa — 45.000 dadi — il chi quadro è **1,60**
contro una soglia al 5% di 11,07: nessuna faccia devia dal sesto più dello 0,2%.

Non c'è più niente di deterministico nel tiro, e non deve esserci: il seed della
run continua a fissare mappa, nemici e ricompense, ma i dadi no.

### Il vassoio non è decorativo
I dadi con fisica schizzano ovunque. Il dice tray con sponde alzate è insieme elemento diegetico e necessità fisica.

### Il budget di pazienza
~2 tiri per combattimento × 18 combattimenti = **oltre 35 lanci a run**. Un tiro
vero costa tempo, e quel tempo va speso una volta sola per turno.

- Posa in **~1,7s** in media, 2,3s nel novanta per cento dei casi
- Il rilancio è una risorsa scarsa e si chiude col primo dado assegnato: i lanci
  per turno restano pochi
- Chi ha fretta ha l'interruttore **Dadi rapidi**, che salta la fisica

### Leggibilità
In prospettiva le facce non si leggono. **`ResultRow.tsx` duplica sempre i risultati in 2D**, grandi e chiari, sotto il vassoio. Il dado fisico è lo spettacolo, l'HUD è l'informazione. Il giocatore non deve mai strizzare gli occhi.

### Trascinare, non cliccare

Il dado si assegna **prendendolo e portandolo addosso al bersaglio**. Mentre lo
trascini il tavolo accende un anello sotto ogni bersaglio lecito e lo illumina su
quello agganciato: un dado che non può colpire nessuno si vede subito, invece di
sembrare rotto. Al rilascio il dado vola addosso al bersaglio con un arco, e
l'assegnazione si chiude **quando arriva** — così il numero che salta fuori è
sincronizzato col colpo.

Il click resta, per chi preferisce: seleziona il dado, poi il bersaglio.

### Asset

| Cosa | Dove |
|---|---|
| Icone facce | game-icons.net (CC BY, 4000+ SVG) → texture sui cubi |
| Miniature | Quaternius, Kenney, Poly Pizza (CC0, GLTF low-poly) |
| Generazione custom | skill `generate-3d-model` (image→GLB via Fal.ai, output R3F+Rapier) installabile in `.claude/skills` |
| SFX | jsfxr, parametri tarabili da codice |
| Palette | hardcoded da Lospec, mai scelte a runtime |

**Nota:** Claude Design produce HTML/CSS e ha un handoff verso Claude Code, ma va avviato a mano e non è chiamabile dall'agente in autonomia. Usalo per il layer 2D (schede, HUD, schermata upgrade), non per le mesh.

### Taratura
Peso dei dadi, restitution, attrito, altezza di caduta, luci: **non sono automatizzabili**, li guarda un umano. Esporre tutto in un pannello debug con slider (leva) e salvare i valori in un JSON.

---

## 12. Progressione della run

- **3 piani × (5 combattimenti + 1 boss)** ≈ 18 fight
- Mappa lineare con biforcazione a 2 rami ogni 2 nodi: combat / élite / negozio / riposo
- Dopo ogni combattimento: **1 scelta su 3** (potenziamento faccia / dado nuovo / accessorio o reliquia)
- **XP e livelli:** +3 HP massimi e cura completa a ogni livello. Automatico, zero decisioni: è il metronomo che tiene la curva agganciata a quella dei nemici
- **Faccia `♥ Vigore`:** +1 HP massimo permanente. Si autolimita perché quel dado quel turno non ha fatto altro. Sui trash fight la giochi sempre, sul boss mai
- **Evoluzione di classe** dopo ogni boss: modifica **tutti** i dadi (es. *Piromante*: ogni faccia da danno applica brucia; *Baro*: +2 reroll fissi e pesca 1 dado in più)

---

## 13. Il bot di simulazione

Non è opzionale: con moltiplicatori componibili il bilanciamento a mano è impossibile.

`sim/bot.ts` gioca run intere con euristiche semplici (massimizza danno, blocca se l'intento supera gli HP). `sim/balance.ts` esegue 50.000 run e esporta CSV con: win rate per eroe, durata media, distribuzione del damage-per-turn, quali dadi/reliquie compaiono nelle run vincenti.

**Come si legge l'output:** la regola non è "nerfa i picchi". È **gatekeeping** — un loop che richiede 3 pezzi specifici va benissimo che faccia 10.000 danni, lo vedi una run su quaranta e quel giorno lo racconti a qualcuno. Un loop che parte con 2 pezzi comuni si sposta più in alto nella rarità, non si indebolisce.

L'unico intervento correttivo automatico: segnalare le combinazioni che superano `MAX_CHAIN`, per verificare che escano solo dove ci si aspetta.

---

## 14. Fasi di implementazione

Ogni fase deve essere **giocabile o testabile** alla fine. Non si passa alla successiva con la precedente rotta.

### Fase 1 — Core headless
`rng`, `types`, `bag`, `combat`, `resolve`. Un solo eroe, un dado, uno slime. Nessuna UI: si gioca da test.
✅ **Fatto quando:** `vitest` esegue un combattimento completo e `simulate(seed, azioni)` dà lo stesso risultato due volte.

### Fase 2 — UI 2D throwaway
DOM e bottoni brutti. Zero 3D. Serve solo per giocare col pollice e sentire se il turno è divertente.
✅ **Fatto quando:** si completa un combattimento cliccando, e l'assegnazione uno-alla-volta si sente bene.

### Fase 3 — Contenuti
Popolare `faces`, `dice`, `accessories`, `relics`, `enemies`. È lavoro dichiarativo, va veloce.
✅ **Fatto quando:** 30 dadi, 20 reliquie, 15 nemici, 6 boss modifier, tutti raggiungibili.

### Fase 4 — Struttura della run
Mappa, scelte post-combattimento, XP, chirurgia del dado, negozio.
✅ **Fatto quando:** si finisce una run intera dal piano 1 al boss finale.

### Fase 5 — Bot e bilanciamento
`sim/bot.ts` + `sim/balance.ts`. Prima analisi dei dati.
✅ **Fatto quando:** 50.000 run girano in meno di un minuto e sputano un CSV leggibile.

### Fase 6 — Scena 3D statica
Tavolo, vassoio, mini, luci, camera. Nessuna fisica: i dadi appaiono già col risultato giusto.
✅ **Fatto quando:** la scena è bella da guardare e il gioco della Fase 2 funziona identico.

### Fase 7 — Fisica
Rapier, tiro libero da alto, lettura della faccia posata, gestione dei dadi in
bilico e di quelli fuori vassoio, trascinamento sul bersaglio.
✅ **Fatto quando:** qualche migliaio di lanci headless non favorisce nessuna faccia (chi quadro sotto la soglia all'1%), nessun dado resta per aria, e la mediana di posa sta sotto i 3s.

### Fase 8 — Polish
Bolle di intento, animazioni delle mini, SFX, screen shake sulle catene, notazione scientifica e glitch sull'overflow, achievement.

---

## 15. Regole per l'agente

1. **Mai `Math.random()`.** Solo `rng()` passato nel contesto.
2. **Mai import di three/react dentro `src/core`.** Se serve, il design è sbagliato.
3. **Le facce sono 6, sempre.** Nessuna operazione ne aggiunge o toglie.
4. **L'indice della faccia è pubblico e stabile.** Non rimescolare a runtime.
5. **Ogni contenuto nuovo è un dato dichiarativo**, mai un `if` speciale in `resolve.ts`. Se un effetto non è esprimibile coi tipi esistenti, si estende il tipo — non si tratta il caso a parte.
6. **Ogni faccia/dado/reliquia nuovo ha un test** che ne verifica l'effetto in isolamento.
7. **Nessun effetto nemico tocca i dadi posseduti.** Solo la mano, solo temporaneamente.
8. **Prima di indebolire qualcosa, controllare l'output del bot.** Il default è spostare in rarità, non nerfare.
9. **Il 3D non sa nulla di gioco.** È il vassoio che decide il tiro, ma non conosce nessuna regola: riporta un fatto fisico — «questo dado si è posato su questa faccia» — e cosa quel fatto significhi lo stabilisce `src/core`. L'unico punto di contatto è `reportRoll`.
10. **Non fermare mai un dado a metà volo.** Un dado bloccato si posa sulla faccia che stava capitando, e quella non è casuale. Se ci mette troppo si ributta.

---

## Appendice A — Note di implementazione

Aggiunta durante la stesura del codice. Registra i punti in cui il documento
lasciava spazio a più letture, e quale è stata scelta. Non sostituisce niente di
quanto sta sopra: lo precisa.

### A.1 Facce che il documento descriveva in una riga

| Faccia | Testo del §6 | Come è implementata | Perché |
|---|---|---|---|
| **♻ Baratto** | «scarta un altro dado non assegnato, raddoppia questo» | Scarti un dado non assegnato a scelta; il **prossimo** dado che assegni questo turno vale doppio. Si accumula. | «Questo» non poteva essere la faccia Baratto stessa: non ha un effetto da raddoppiare. Sacrificio in cambio di un moltiplicatore è la lettura che rende la faccia degna di uno slot. |
| **🔒 Ancora** | «questa faccia resta bloccata anche il turno dopo» | Scegli **un altro** dado non assegnato: resta in mano il turno prossimo, sulla stessa faccia, e il rilancio non lo tocca. | Ancorare la faccia Ancora stessa produce un dado morto che torna ogni turno senza fare niente. Ancorare il ⚔5 che hai appena tirato è una decisione vera. |
| **👁 Presagio** | «vedi l'intento di due turni» | Vedi due turni avanti **e** ottieni +1 rilancio. | La sola informazione non regge il confronto con una faccia da danno nello stesso slot. |
| **⌛ Riserva** | «metti da parte, si somma al tiro dopo» | Il valore si somma al primo dado **da danno** che assegni dopo, anche se è nello stesso turno. | Nessuna regola dice di aspettare il turno successivo, e un ⌛ giocato per ultimo sarebbe carta straccia. |

### A.2 Passivo del Mago

Il §10.1 dice «Ogni `∅` dà +1 reroll». Preso alla lettera è un loop: rilanciare
costa una carica e ne restituisce almeno una ogni volta che esce un vuoto, e la
condizione di uscita è solo probabilistica. Il §9 vieta esattamente questo — «il
loop **senza condizione di uscita**, quello non è dopamina, è un softlock con la
grafica bella».

Implementato con un tetto di **4 cariche restituite per turno**. Resta il motore
di rilanci che definisce la classe, ma il turno finisce sempre.

### A.3 L'Impaziente

Il §10.7 gli dà 8000 HP e una morte automatica al turno 5: servono 1600 danni a
turno. Il bot ha mostrato che, comparendo a caso su qualunque piano, al piano 1 è
una sconfitta automatica — nessuna build a sei dadi ci arriva.

Applicata la regola del §13: **si sposta in rarità, non si indebolisce**. Gli 8000
HP restano, ma l'Impaziente compare solo al piano 3, dove la domanda «la tua build
ha un piano B?» ha una risposta possibile.

### A.4 Scala e Coppia si leggono dal tiro

Il §8 elenca Scala («4 dadi su 4 posizioni diverse») e Coppia («due dadi sulla
stessa posizione») fra i moltiplicatori. Sono calcolati **quando i dadi
atterrano**, sugli indici di faccia della mano, non sull'ordine di assegnazione.

Così il giocatore li vede prima di decidere, e restano leggibili anche mentre la
mano si svuota. È anche il motivo per cui l'Incisione — spostare una faccia da un
indice a un altro — è potenza e non estetica.

### A.5 Il ponte verso il 3D

`CombatState.log` è una lista di eventi tipizzati (`damage`, `status`, `death`,
`chainCap`, `overflow`…). Il layer 3D e l'HUD leggono quella, non lo stato: è così
che il rendering resta ignorante delle regole (regola 9) e che i numeri che
volano, lo screen shake e i futuri SFX sanno cosa è successo senza chiederlo al
motore.

### A.6 Mutabilità dello stato di combattimento

`CombatState` viene mutato in place invece di essere ricostruito a ogni azione.
È una scelta, non una svista: il bot ne esegue milioni di transizioni e la
riproducibilità è garantita dall'RNG seedato, non dall'immutabilità. Lo store
zustand incrementa un contatore `rev` a ogni mutazione per far ridisegnare React.

### A.7 Il tiro libero, e cosa è costato

Nella prima stesura la fisica *recitava*: il core estraeva la faccia, e una
libreria di ~210 lanci registrati offline veniva ruotata con una delle 24
simmetrie del cubo per far uscire quella voluta. Funzionava — 1260 lanci
verificati — ma il tiro non era un tiro.

Adesso decide la fisica. Quello che è andato via:

- la libreria di lanci (`throwLibrary`) e il generatore offline;
- la mappatura per simmetria del cubo (`symmetryMapping`, le 24 rotazioni);
- i test di determinismo del tiro e le corsie che li tenevano validi.

Quello che è arrivato al loro posto:

- **i dadi si urtano fra loro.** Non c'è più un risultato registrato da
  proteggere, quindi non servono più gruppi di collisione separati: due dadi
  possono impilarsi, ed è giusto così.
- **le sponde sono diventate vere.** Da 0,5 a 1,15 unità: un dado buttato da
  cinque unità scavalca un bordino, e un dado uscito dal vassoio non ha tirato.
  Sotto c'è anche un pavimento, perché il primo tentativo li faceva cadere nel
  vuoto e restavano per aria per sempre.
- **un'escalation per i dadi in bilico**: qualche spinta, poi si ributta, e solo
  all'ultimo lo si appoggia sulla faccia più vicina.
- **il test di determinismo è diventato un test di equità.** Non c'è più niente
  da riprodurre, ma c'è qualcosa di più importante da dimostrare: che il dado non
  sia truccato.

Il seed della run resta: fissa mappa, nemici e ricompense. I dadi no.

### A.8 Il rilancio si chiude col primo dado

Il §7 dà tre cariche di rilancio senza dire fino a quando. Se restassero
disponibili a turno iniziato, il giocatore potrebbe assegnare i due dadi buoni e
poi ributtare i tre scarti — cioè scegliere due volte, tenendo il meglio di
entrambe le mani.

Il rilancio serve a sistemare **la mano di partenza**, e si chiude appena tocchi
il primo dado. Quello che è in tavola resta in tavola.

### A.9 Perché il core ha due sorgenti di tiro

`CombatState.rollSource` vale `'physics'` nel gioco e `'rng'` in headless.

Non è un doppione: senza la modalità `'rng'` il bot di simulazione dovrebbe
istanziare un mondo Rapier per ogni tiro — decine di milioni per una tornata di
bilanciamento — e `src/core` dovrebbe conoscere la fisica, violando l'invariante
del §4. Con `'rng'` il core resta puro e il bot gira a 600 run al secondo.

Le due sorgenti sono statisticamente la stessa cosa, ed è il test di equità a
garantirlo: se la fisica smettesse di essere uniforme, i dati del bot
smetterebbero di descrivere il gioco, e il test cadrebbe prima.
