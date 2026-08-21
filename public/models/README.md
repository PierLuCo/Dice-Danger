# Mesh delle miniature

Metti qui i tuoi `.glb` e collegali in
[`src/render/scene/customModels.ts`](../../src/render/scene/customModels.ts).

I file di questa cartella sono serviti alla radice: `public/models/slime.glb`
diventa `/models/slime.glb`.

## Cosa deve rispettare il modello

| Cosa | Perché |
|---|---|
| **Origine ai piedi**, non al centro | il pupazzetto poggia su `y = 0`, come la basetta |
| **Rivolto verso +Z** | la scena gira le miniature da sé: i nemici guardano l'eroe, l'eroe guarda i nemici |
| **Alto circa 1,4 unità** | è l'altezza delle sagome di default. Un dado è largo 0,86, quindi il pupazzetto è poco meno del doppio di un dado |
| **Poligoni bassi** | §11: sono miniature di plastica su un tavolo, non personaggi da cutscene |

Se la scala non torna non riesportare: usa `scale` nella voce del registro.

## Collegarlo

```ts
// src/render/scene/customModels.ts
export const BY_ENEMY: Record<string, CustomModel> = {
  slime: { url: '/models/slime.glb' },
  bossImpaziente: { url: '/models/impaziente.glb', scale: 1.6 },
};
```

Tre livelli, dal più specifico al più generico:

- `BY_ENEMY[defId]` — un nemico solo (gli id stanno in `src/core/enemies.ts`)
- `BY_HERO[heroId]` — un eroe (`mercenario`, `ladro`, `mago`)
- `BY_SILHOUETTE[silhouette]` — tutto un archetipo in un colpo (`slime`, `goblin`,
  `brute`, `swarm`, `knight`, `golem`, `spider`, `shade`, `cleric`, `ghoul`,
  `rogue`, `mage`, `sigil`, `boss`)

Quello che non colleghi resta con le primitive: si può sostituire un pezzo alla
volta senza rompere niente.

## Colore

Se vuoi tenere il grigio primer del §11 anche su modelli già texturizzati, metti
`tint: '#b0b6bf'` nella voce: la scena rifà i materiali in plastica monocromatica.
Senza `tint`, il modello arriva com'è.

## Animazioni

Il contraccolpo quando le prendono, il respiro da fermi, il crollo alla morte e
l'anello di bersaglio restano gestiti dalla scena e valgono anche per i modelli
custom: sono applicati al gruppo che contiene la mesh, non alle primitive.
Eventuali clip di animazione dentro il `.glb` **non** vengono riprodotte.
