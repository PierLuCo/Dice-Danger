# Dice & Dungeon

> Roguelite tattico a turni. Un eroe, un sacchetto di dadi, un tavolo da D&D in 3D.

Il documento di riferimento è [`DESIGN.md`](DESIGN.md). Questo file dice solo come si
avvia e dov'è cosa.

```bash
npm install
npm run dev          # gioca su http://localhost:5173
npm test             # 230 test sul core, sui contenuti e sulla libreria di lanci
npm run sim -- --runs 50000 --out out/balance.csv
npm run gen:throws   # rigenera la libreria di lanci (serve solo se tocchi la fisica)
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

### La fisica recita, non decide

1. Il core estrae il risultato (`faceIndex`).
2. *Poi* i dadi volano, con Rapier.
3. Il risultato era già scritto.

Come: `scripts/gen-throws.ts` registra offline ~210 lanci e, per ognuno, quale
faccia è finita in alto. A runtime si moltiplica l'orientazione iniziale per una
delle **24 rotazioni del gruppo di simmetria del cubo** — quella che porta la
faccia voluta dove il lancio registrato faceva finire la sua. Il solido occupa
esattamente lo stesso spazio, quindi la traiettoria non cambia: cambia solo
l'etichetta di cosa arriva su.

Il criterio di accettazione è un test, non una speranza: `throwLibrary.test.ts`
rigioca 210 × 6 = **1260 lanci** e pretende che ognuno atterri sulla faccia
voluta, piatto e dentro il vassoio, con tempo medio sotto i 600 ms.

Due dettagli che il documento non poteva prevedere e che sono stati necessari:

- **Corsie e gruppi di collisione.** I lanci sono registrati con un dado solo. A
  runtime ce ne sono cinque o sei: se si urtassero, il risultato registrato non
  varrebbe più. Quindi i dadi collidono col vassoio ma non fra loro, e ognuno ha
  la sua corsia — così non si sovrappongono nemmeno visivamente.
- **Il lancio parte due frame dopo il mount.** Rapier avanza a passo fisso ma
  recupera fino a mezzo secondo di ritardo in un frame solo; il frame in cui
  nascono i corpi rigidi è lungo abbastanza da far volare *e posare* il dado
  tutto insieme. Le condizioni iniziali restano quelle registrate: cambia solo
  quando comincia il volo.

### Taratura

Il §11 dice che peso, restitution, attrito, altezza di caduta e luci li guarda un
umano. Il tasto **D** apre il pannello con le leve e il JSON da copiare. Le leve
fisiche sono marcate in azzurro: toccarne una invalida la libreria di lanci, e il
pannello lo dice. Dopo averle tarate si riportano in `src/render/physicsConfig.ts`
e si rigenera con `npm run gen:throws`.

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
| `R` | rilancia (tutti i non assegnati, mai un sottoinsieme) |
| `Spazio` | chiude il turno |
| `D` | pannello di taratura |
| click durante il volo | posa subito i dadi |

---

## Cosa manca

La **Fase 8 — Polish** del §14 non è stata affrontata: mancano gli SFX (jsfxr),
lo screen shake sulle catene, il glitch a schermo sull'overflow e gli achievement.
La notazione scientifica sui numeri osceni c'è già (`fmt` in `render/ui/atoms.tsx`),
e le bolle di intento e le animazioni delle miniature sono arrivate con la Fase 6.
