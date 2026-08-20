import { describe, expect, it } from 'vitest';
import { assign, endTurn, reroll } from '../combat';
import { HERO_ID } from '../types';
import { MAX_CHAIN, getStatus } from '../resolve';
import { customDie, fight, monoDie, setFaces } from './helpers';

const uidOf = (ctx: ReturnType<typeof fight>['ctx'], dieId: string) =>
  ctx.state.hand.find((r) => r.dieId === dieId && !r.assigned)!.uid;

describe('stadio 1 — valore e bonus piatti', () => {
  it('il danno base è il valore della faccia', () => {
    const { ctx } = fight([monoDie('a', 'dmg3')], ['bruto']);
    assign(ctx, uidOf(ctx, 'a'), 'bruto@0');
    expect(ctx.state.enemies[0].hp).toBe(8 - 3);
  });

  it('l\'armatura è una riduzione piatta su ogni colpo', () => {
    const { ctx } = fight([monoDie('a', 'dmg3')], ['cavaliere']); // armatura 2
    assign(ctx, uidOf(ctx, 'a'), 'cavaliere@0');
    expect(ctx.state.enemies[0].hp).toBe(6 - 1);
  });

  it('⚡ Catalizzatore dà +1 a tutti gli altri dadi da danno del turno', () => {
    const { ctx } = fight([monoDie('c', 'cat1'), monoDie('a', 'dmg2')], ['bruto']);
    assign(ctx, uidOf(ctx, 'c'), HERO_ID);
    assign(ctx, uidOf(ctx, 'a'), 'bruto@0');
    expect(ctx.state.enemies[0].hp).toBe(8 - 3);
  });

  it('⌛ Riserva si somma al tiro dopo', () => {
    const { ctx } = fight([monoDie('s', 'sto2'), monoDie('a', 'dmg2')], ['golem']);
    assign(ctx, uidOf(ctx, 's'), HERO_ID);
    expect(ctx.state.stored).toBe(2);
    endTurn(ctx);
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'golem@0');
    // (2 + 2) − armatura 3 = 1
    expect(ctx.state.enemies[0].hp).toBe(hp - 1);
    expect(ctx.state.stored).toBe(0);
  });
});

describe('stadio 2 — moltiplicatori', () => {
  it('Scala: 4 dadi su 4 posizioni diverse ⇒ ×3 al turno', () => {
    const dice = ['a', 'b', 'c', 'd'].map((id) => monoDie(id, 'dmg2'));
    const { ctx } = fight(dice, ['bossMetronomo']);
    setFaces(ctx, { a: 0, b: 1, c: 2, d: 3 });
    expect(ctx.state.turnMods.straight).toBe(true);
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossMetronomo@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(2 * 3 - 1); // armatura 1
  });

  it('Coppia: due dadi sulla stessa posizione ⇒ quei due ×2', () => {
    const dice = ['a', 'b', 'c'].map((id) => monoDie(id, 'dmg2'));
    const { ctx } = fight(dice, ['bossMuto']);
    setFaces(ctx, { a: 0, b: 0, c: 3 });
    expect(ctx.state.turnMods.straight).toBe(false);
    expect(ctx.state.turnMods.pairUids.length).toBe(2);
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossMuto@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(4);
    const hp2 = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'c'), 'bossMuto@0');
    // fuori dalla coppia, ma dentro la catena di bersaglio (×2)
    expect(hp2 - ctx.state.enemies[0].hp).toBe(4);
  });

  it('Catena di bersaglio: ogni dado consecutivo sullo stesso nemico vale +1 mult', () => {
    const dice = ['a', 'b', 'c'].map((id) => monoDie(id, 'dmg2'));
    const { ctx } = fight(dice, ['bossMuto']);
    setFaces(ctx, { a: 0, b: 1, c: 5 }); // niente scala (3 indici), niente coppia
    const start = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossMuto@0');
    expect(start - ctx.state.enemies[0].hp).toBe(2);
    const h1 = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'b'), 'bossMuto@0');
    expect(h1 - ctx.state.enemies[0].hp).toBe(4);
    const h2 = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'c'), 'bossMuto@0');
    expect(h2 - ctx.state.enemies[0].hp).toBe(6);
  });

  it('assegnare all\'eroe spezza la catena di bersaglio', () => {
    const { ctx } = fight([monoDie('a', 'dmg2'), monoDie('s', 'shd1'), monoDie('b', 'dmg2')], ['bossMuto']);
    setFaces(ctx, { a: 0, s: 1, b: 5 });
    assign(ctx, uidOf(ctx, 'a'), 'bossMuto@0');
    assign(ctx, uidOf(ctx, 's'), HERO_ID);
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'b'), 'bossMuto@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(2);
  });

  it('🎯 Marchio: ×1,5, stacca, e si consuma', () => {
    const { ctx } = fight([monoDie('m', 'mark1'), monoDie('a', 'dmg4')], ['bossMuto']);
    setFaces(ctx, { m: 0, a: 3 });
    assign(ctx, uidOf(ctx, 'm'), 'bossMuto@0');
    expect(getStatus(ctx.state.enemies[0], 'mark')).toBe(1);
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossMuto@0');
    // 4 × 1,5 × catena 2 = 12
    expect(hp - ctx.state.enemies[0].hp).toBe(12);
    expect(getStatus(ctx.state.enemies[0], 'mark')).toBe(0);
  });
});

describe('stadio 3 — ripetizioni', () => {
  it('⟳ Eco ripete l\'ultimo dado assegnato', () => {
    const { ctx } = fight([monoDie('a', 'dmg3'), monoDie('e', 'echo1')], ['bossMuto']);
    setFaces(ctx, { a: 0, e: 3 });
    assign(ctx, uidOf(ctx, 'a'), 'bossMuto@0');
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'e'), 'bossMuto@0');
    expect(hp - ctx.state.enemies[0].hp).toBeGreaterThan(0);
  });

  it('⟳ Eco senza un dado precedente non fa nulla', () => {
    const { ctx } = fight([monoDie('e', 'echo1'), monoDie('x', 'empty')], ['bossMuto']);
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'e'), 'bossMuto@0');
    expect(ctx.state.enemies[0].hp).toBe(hp);
    expect(ctx.state.log.some((l) => l.t === 'note' && l.text.includes('Nessun dado'))).toBe(true);
  });

  it('♻ Baratto brucia un dado e raddoppia il successivo', () => {
    const { ctx } = fight([monoDie('b', 'barter1'), monoDie('a', 'dmg3'), monoDie('x', 'empty')], ['bossMuto']);
    setFaces(ctx, { b: 0, a: 1, x: 5 });
    const sacrifice = uidOf(ctx, 'x');
    assign(ctx, uidOf(ctx, 'b'), HERO_ID, { sacrificeUid: sacrifice });
    expect(ctx.state.hand.find((r) => r.uid === sacrifice)!.assigned).toBe(true);
    expect(ctx.state.pendingReps).toBe(1);
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossMuto@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(6);
    expect(ctx.state.pendingReps).toBe(0);
  });

  it('♻ Baratto senza sacrificio è illecito', () => {
    const { ctx } = fight([monoDie('b', 'barter1')], ['bossMuto']);
    expect(assign(ctx, uidOf(ctx, 'b'), HERO_ID).ok).toBe(false);
  });
});

describe('il guardrail della catena', () => {
  it('oltre MAX_CHAIN link la catena si chiude', () => {
    const { ctx } = fight([monoDie('a', 'dmg1')], ['bossImpaziente']);
    const uid = uidOf(ctx, 'a');
    assign(ctx, uid, 'bossImpaziente@0');
    const a = ctx.state.lastAssignment!;
    for (let i = 0; i < MAX_CHAIN + 50; i++) ctx.chain({ ...a, depth: 1 });
    expect(ctx.state.chainDepth).toBeGreaterThan(MAX_CHAIN);
    expect(ctx.state.log.some((l) => l.t === 'chainCap')).toBe(true);
    // e il turno è ancora giocabile: la catena si chiude, non blocca il gioco
    expect(ctx.state.phase === 'assign' || ctx.state.phase === 'won').toBe(true);
  });
});

describe('stati', () => {
  it('☠ Veleno ignora l\'armatura e raddoppia ogni turno', () => {
    const { ctx } = fight([monoDie('p', 'poi2'), monoDie('x', 'empty')], ['golem']); // armatura 3
    assign(ctx, uidOf(ctx, 'p'), 'golem@0');
    expect(getStatus(ctx.state.enemies[0], 'poison')).toBe(2);
    const hp = ctx.state.enemies[0].hp;
    endTurn(ctx); // inizio turno 2: 2 danni, poi raddoppia
    expect(ctx.state.enemies[0].hp).toBe(hp - 2);
    expect(getStatus(ctx.state.enemies[0], 'poison')).toBe(4);
    endTurn(ctx);
    expect(ctx.state.enemies[0].hp).toBe(hp - 6);
    expect(getStatus(ctx.state.enemies[0], 'poison')).toBe(8);
  });

  it('🔥 Brucia ignora l\'armatura e si dimezza', () => {
    const { ctx } = fight([monoDie('b', 'bur5'), monoDie('x', 'empty')], ['golem']);
    assign(ctx, uidOf(ctx, 'b'), 'golem@0');
    const hp = ctx.state.enemies[0].hp;
    endTurn(ctx);
    expect(ctx.state.enemies[0].hp).toBe(hp - 5);
    expect(getStatus(ctx.state.enemies[0], 'burn')).toBe(2);
    endTurn(ctx);
    expect(ctx.state.enemies[0].hp).toBe(hp - 7);
    expect(getStatus(ctx.state.enemies[0], 'burn')).toBe(1);
  });

  it('♥ Vigore alza gli HP massimi in modo permanente', () => {
    const { ctx } = fight([monoDie('v', 'vig1')], ['bossMuto']);
    const max = ctx.state.hero.maxHp;
    assign(ctx, uidOf(ctx, 'v'), HERO_ID);
    expect(ctx.state.hero.maxHp).toBe(max + 1);
    expect(ctx.state.hero.hp).toBe(max + 1);
  });

  it('🌵 Spine ferisce chi colpisce l\'eroe', () => {
    const { ctx } = fight([monoDie('t', 'shd2thorns'), monoDie('x', 'empty')], ['arciere']);
    assign(ctx, uidOf(ctx, 't'), HERO_ID);
    expect(getStatus(ctx.state.hero, 'thorns')).toBe(2);
    const enemyHp = ctx.state.enemies[0].hp;
    endTurn(ctx);
    expect(ctx.state.enemies[0].hp).toBe(enemyHp - 2);
  });

  it('✚ Cura non supera gli HP massimi', () => {
    const { ctx } = fight([monoDie('h', 'heal4')], ['bossMuto'], { hp: 18, maxHp: 20 });
    assign(ctx, uidOf(ctx, 'h'), HERO_ID);
    expect(ctx.state.hero.hp).toBe(20);
  });
});

describe('bersagli multipli e rider', () => {
  it('AoE colpisce tutti i nemici vivi', () => {
    const { ctx } = fight([monoDie('a', 'dmg2all')], ['slime', 'slime', 'arciere']);
    assign(ctx, uidOf(ctx, 'a'), 'slime@0');
    expect(ctx.state.enemies.map((e) => e.hp)).toEqual([2, 2, 1]);
  });

  it('targets: 2 colpisce il bersaglio e un altro', () => {
    const { ctx } = fight([monoDie('a', 'dmg2x2')], ['slime', 'slime', 'slime']);
    assign(ctx, uidOf(ctx, 'a'), 'slime@1');
    const hit = ctx.state.enemies.filter((e) => e.hp < 4).length;
    expect(hit).toBe(2);
  });

  it('il rider si applica dopo l\'effetto principale', () => {
    const { ctx } = fight([monoDie('a', 'dmg2burn')], ['golem']);
    assign(ctx, uidOf(ctx, 'a'), 'golem@0');
    expect(getStatus(ctx.state.enemies[0], 'burn')).toBe(1);
  });
});

describe('★ Jolly', () => {
  it('copia la faccia in alto di un altro dado', () => {
    const { ctx } = fight([monoDie('w', 'wild1'), monoDie('a', 'dmg5')], ['bossMuto']);
    const wUid = uidOf(ctx, 'w');
    const aUid = uidOf(ctx, 'a');
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, wUid, 'bossMuto@0', { wildUid: aUid });
    expect(hp - ctx.state.enemies[0].hp).toBe(5);
  });

  it('senza sorgente è illecito, e non può copiare un altro Jolly', () => {
    const { ctx } = fight([monoDie('w', 'wild1'), monoDie('w2', 'wild1')], ['bossMuto']);
    expect(assign(ctx, uidOf(ctx, 'w'), 'bossMuto@0').ok).toBe(false);
    expect(assign(ctx, uidOf(ctx, 'w'), 'bossMuto@0', { wildUid: uidOf(ctx, 'w2') }).ok).toBe(false);
  });
});

describe('🔒 Ancora', () => {
  it('tiene un dado in mano sulla stessa faccia anche il turno dopo', () => {
    const { ctx } = fight(
      [monoDie('anc', 'anchor1'), customDie('big', ['dmg5', 'empty', 'empty', 'empty', 'empty', 'empty'])],
      ['bossImpaziente'],
    );
    const bigUid = uidOf(ctx, 'big');
    ctx.state.hand.find((r) => r.uid === bigUid)!.faceIndex = 0;
    assign(ctx, uidOf(ctx, 'anc'), HERO_ID, { anchorUid: bigUid });
    endTurn(ctx);
    const carried = ctx.state.hand.find((r) => r.dieId === 'big');
    expect(carried).toBeDefined();
    expect(carried!.faceIndex).toBe(0);
    expect(carried!.locked).toBe(true);
    // e il reroll non lo tocca
    reroll(ctx);
    expect(ctx.state.hand.find((r) => r.dieId === 'big')!.faceIndex).toBe(0);
  });
});

describe('↻ e 👁', () => {
  it('↻ Rilancio aggiunge cariche', () => {
    const { ctx } = fight([monoDie('r', 'rr2')], ['bossMuto']);
    const before = ctx.state.rerolls;
    assign(ctx, uidOf(ctx, 'r'), HERO_ID);
    expect(ctx.state.rerolls).toBe(before + 2);
  });

  it('👁 Presagio apre la visuale a due turni', () => {
    const { ctx } = fight([monoDie('o', 'omen1')], ['bossMuto']);
    assign(ctx, uidOf(ctx, 'o'), HERO_ID);
    expect(ctx.state.omenDepth).toBe(2);
  });
});
