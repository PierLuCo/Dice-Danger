# Dice & Dungeon

> Roguelite tattico a turni. Un eroe, un sacchetto di dadi, un tavolo da D&D in 3D.

Il documento di riferimento è [`DESIGN.md`](DESIGN.md). Questo file dice solo come si
avvia e dov'è cosa.

```bash
npm install
npm run dev          # gioca su http://localhost:5173
npm test             # 230 test sul core, sui contenuti e sulla libreria di lanci
npm run sim -- --runs 50000 --out out/balance.csv
npm run smoke        # guida il gioco con Playwright e cattura le schermate
```

---

## Com'è fatto

L'invariante non negoziabile del §4 regge: **`src/core` non importa nulla da
`three`, `react` o `@react-three/*`.** Gira in Node, si testa headless, e il bot
di simulazione ne esegue decine di migliaia di copie al secondo.

```
src/
  core/          TS puro. Funzioni, dati, RNG seedato. Zero rendering.
  sim/           il bot che gioca da solo e il bilanciamento su CSV.
  render/        R3F, fisica, UI. Non contiene mai logica di gioco.
  store/         zustand: un guscio sottile sul core.
scripts/         generatore della libreria di lanci, smoke test della UI.
```

### Il core

| File | Cosa contiene |
|---|---|
| `rng.ts` | mulberry32 seedato, stato serializzabile. Mai `Math.random()`. |
| `types.ts` | tutti i tipi condivisi, compresa l'interfaccia degli hook. |
| `faces.ts` | catalogo facce e alberi di potenziamento. |
| `dice.ts` `relics.ts` `accessories.ts` `enemies.ts` `heroes.ts` `evolutions.ts` `bossModifiers.ts` | contenuti dichiarativi. |
| `bag.ts` | pesca, scarti, rimescolo. |
| `combat.ts` | la macchina a stati del turno. |
| `resolve.ts` | la pipeline del danno. |
| `surgery.ts` | le quattro operazioni sul dado. |
| `run.ts` | mappa, ricompense, negozio, XP, evoluzioni. |
| `hooks.ts` | registro degli hook attivi, in ordine deterministico. |

**Nessun `if` per contenuto specifico dentro `resolve.ts`.** Reliquie, accessori,
passivi degli eroi e boss modifier entrano solo dagli hook (`onFaceLand`,
`modifyPacket`, `canAssign`, …). Aggiungere una reliquia è scrivere un oggetto in
`relics.ts` e un test.

Quando un contenuto ha bisogno di ricordarsi qualcosa per un turno o per un
combattimento, usa `state.flags` — è la valvola che tiene il motore pulito senza
inventare un campo nuovo per ogni idea.

### Contenuti

33 dadi · 22 reliquie · 8 accessori · 22 nemici (di cui 6 boss) · 6 boss modifier ·
3 eroi · 12 evoluzioni di classe.

Ognuno ha un test che ne verifica l'effetto in isolamento (`core/__tests__/content.test.ts`).

### Il layer 3D

Camera fissa in 3/4 dall'alto, mai orbit. La cornice è diegetica: legno, feltro,
pergamena, miniature di plastica grigia. Le texture delle facce sono generate da
canvas a runtime — nessun asset esterno da scaricare.

`ResultRow.tsx` duplica **sempre** i risultati in 2D sotto il vassoio. Il dado
fisico è lo spettacolo, l'HUD è l'informazione.

### La fisica decide il tiro

1. Il core mette i dadi *per aria* — senza risultato.
2. I dadi cadono da cinque unità di altezza, con orientamento e velocità casuali.
3. Quando si posano, il vassoio riporta al core la faccia rimasta in alto.

Non c'è nessun lancio precalcolato. Il 3D continua a non conoscere nessuna regola:
riporta un fatto fisico — «questo dado si è posato su questa faccia» — e cosa
quel fatto significhi lo decide `src/core`. L'unico punto di contatto è
`reportRoll`.

Tre cose che il tavolo vero fa e che serviva riprodurre:

- **Un dado in bilico non ha un risultato.** Si dà una spinta, poi lo si ributta.
  Quello che non si fa mai è fermarlo a metà rimbalzo: la faccia che ha in quel
  momento non è casuale, è la faccia che stava capitando.
- **Un dado fuori dal vassoio non ha tirato** e si ributta. Le sponde sono alte
  davvero, perché un dado buttato da lassù scavalca un bordino.
- **I dadi si urtano fra loro** e ogni tanto si impilano.

Il criterio di accettazione non è più la riproducibilità — non c'è più niente da
riprodurre — ma l'**equità**: `freeThrow.test.ts` tira qualche migliaio di dadi e
verifica che nessuna faccia sia favorita. Sulla misura completa, 45.000 dadi,
il chi quadro è 1,60 contro una soglia al 5% di 11,07.

Il seed della run resta e fissa mappa, nemici e ricompense. I dadi no.

### Effetti

Il core racconta cos'è successo nel suo log (`damage`, `heal`, `shield`,
`death`…) e `src/render/fx/` trasforma quel racconto in schegge, monete, onde
d'urto e scosse. Vale ancora la regola 9: la scena legge un fatto e lo mette in
scena, non decide niente.

- **Particelle** (`fx/particles.tsx`): due `InstancedMesh` — schegge e monete —
  riempiti a mano frame per frame. Per quanti effetti partano insieme, le draw
  call restano due. Le monete sanno *puntare*: quando un nemico muore sbocciano
  e poi filano dritte nel sacchetto.
- **Onde e lampi** (`fx/shockwave.tsx`): anelli che si allargano e due luci
  riciclate. Le luci dinamiche costano, quindi ce ne sono due in tutto.
- **Scossa di camera** (`fx/cameraShake.tsx`): la camera resta fissa (§11), si
  sposta di qualche centesimo per due decimi di secondo e torna dov'era.
  L'intensità scala col logaritmo del danno.
- **Numeri**: stanno nell'HUD, non sulla scena. Sopra il tavolo, fra dadi che
  rotolano e schegge che volano, un numero si perde — il 3D fa l'impatto, l'HUD
  dice quanto.

### Sostituire le miniature con mesh tue

Le miniature di default sono costruite con primitive, ma ognuna si sostituisce
con un `.glb` senza toccare la logica: file in `public/models/`, una riga in
`src/render/scene/customModels.ts`. I dettagli — convenzioni di origine, scala e
orientamento — stanno in [`public/models/README.md`](public/models/README.md).

Si sostituisce un pezzo alla volta: quello che non colleghi resta con le
primitive.

### Trascinare il dado sul bersaglio

Si prende il dado dal vassoio e lo si porta addosso al nemico. Mentre trascini,
il tavolo accende un anello sotto ogni bersaglio lecito: un dado che non può
colpire nessuno si vede subito. Al rilascio il dado vola addosso al bersaglio, e
l'assegnazione si chiude quando arriva.

Il click resta per chi preferisce: dado, poi bersaglio.

### Taratura

Il §11 dice che peso, restitution, attrito, altezza di caduta e luci li guarda un
umano. Il tasto **D** apre il pannello con le leve e il JSON da copiare. Le leve
fisiche sono marcate in azzurro: il tiro resta valido comunque — decide sempre il
vassoio — ma equità e tempo di posa cambiano. Dopo averle tarate si riportano in
`src/render/physicsConfig.ts` e si ricontrolla con `npx vitest run src/render`.

### Il bot

`npm run sim` esegue N run in parallelo su worker e sputa un CSV più un report
leggibile: win rate per eroe e per strategia, durata, distribuzione del danno per
turno, lift delle reliquie, dove si muore, e le combinazioni che toccano
`MAX_CHAIN`. 50.000 run in ~28 s su quattro thread.

Si legge come **gatekeeping**, non come lista di nerf: un loop che chiede tre
pezzi specifici va benissimo che faccia diecimila danni. Uno che parte con due
pezzi comuni si sposta più in alto nella rarità.

---

## Comandi in gioco

| Tasto | Cosa fa |
|---|---|
| `1`–`9` | seleziona un dado in mano |
| trascinare un dado | portarlo sul bersaglio e mollarlo |
| `R` | rilancia — solo prima di aver assegnato il primo dado |
| `Spazio` | chiude il turno |
| `D` | pannello di taratura |

---

## Cosa manca

La **Fase 8 — Polish** del §14 non è stata affrontata: mancano gli SFX (jsfxr),
lo screen shake sulle catene, il glitch a schermo sull'overflow e gli achievement.
La notazione scientifica sui numeri osceni c'è già (`fmt` in `render/ui/atoms.tsx`),
e le bolle di intento e le animazioni delle miniature sono arrivate con la Fase 6.
