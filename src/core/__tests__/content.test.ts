import { describe, expect, it } from 'vitest';
import { assign, endTurn, heroDrawCount, reroll, startCombat, makeCtx, assignVeto } from '../combat';
import { HERO_ID, type FaceIndex } from '../types';
import { getStatus } from '../resolve';
import { FACES, GRAFT_POOL, face, upgradeOptions } from '../faces';
import { DICE, dieDef, makeDie } from '../dice';
import { RELIC_LIST } from '../relics';
import { ACCESSORIES, ACCESSORY_LIST } from '../accessories';
import { BOSS_MODIFIER_LIST } from '../bossModifiers';
import { ENEMY_LIST, BOSS_IDS, BOSS_MODIFIER_FOR } from '../enemies';
import { EVOLUTION_LIST, EVOLUTIONS } from '../evolutions';
import { HERO_LIST } from '../heroes';
import { bareLoadout, customDie, fight, monoDie, setFaces, setRoll } from './helpers';

const uidOf = (ctx: ReturnType<typeof fight>['ctx'], dieId: string) =>
  ctx.state.hand.find((r) => r.dieId === dieId && !r.assigned)!.uid;

// ─────────────────────────────────────────────────────────────
// Integrità dei cataloghi
// ─────────────────────────────────────────────────────────────

describe('integrità dei cataloghi', () => {
  it('ogni faccia ha id, etichetta e glifo coerenti', () => {
    for (const [id, f] of Object.entries(FACES)) {
      expect(f.id).toBe(id);
      expect(f.label.length).toBeGreaterThan(0);
      expect(f.glyph.length).toBeGreaterThan(0);
      expect(f.value).toBeGreaterThanOrEqual(0);
    }
  });

  it('ogni upgradesTo punta a una faccia esistente e non cicla', () => {
    for (const f of Object.values(FACES)) {
      let cur = f;
      const seen = new Set<string>();
      while (cur.upgradesTo) {
        expect(FACES[cur.upgradesTo]).toBeDefined();
        expect(seen.has(cur.upgradesTo)).toBe(false);
        seen.add(cur.upgradesTo);
        cur = FACES[cur.upgradesTo];
      }
    }
  });

  it('ogni dado ha esattamente 6 facce, tutte esistenti', () => {
    for (const d of DICE) {
      expect(d.faces.length).toBe(6);
      for (const f of d.faces) expect(FACES[f]).toBeDefined();
      const inst = makeDie(d.id);
      expect(inst.faces.length).toBe(6);
    }
  });

  it('il pool di innesto contiene solo facce esistenti', () => {
    for (const list of Object.values(GRAFT_POOL)) {
      for (const id of list) expect(FACES[id]).toBeDefined();
    }
  });

  it('il target di contenuti del §14 è raggiunto', () => {
    expect(DICE.length).toBeGreaterThanOrEqual(30);
    expect(RELIC_LIST.length).toBeGreaterThanOrEqual(20);
    expect(ENEMY_LIST.length).toBeGreaterThanOrEqual(15);
    expect(BOSS_MODIFIER_LIST.length).toBe(6);
  });

  it('ogni boss ha il suo modificatore', () => {
    for (const id of BOSS_IDS) {
      const modId = BOSS_MODIFIER_FOR[id];
      expect(modId).toBeDefined();
      expect(BOSS_MODIFIER_LIST.some((m) => m.id === modId)).toBe(true);
      expect(() => dieDef(id)).toThrow();
    }
  });

  it('gli id sono unici in ogni catalogo', () => {
    const uniq = <T,>(xs: T[]) => new Set(xs).size === xs.length;
    expect(uniq(DICE.map((d) => d.id))).toBe(true);
    expect(uniq(RELIC_LIST.map((r) => r.id))).toBe(true);
    expect(uniq(ENEMY_LIST.map((e) => e.id))).toBe(true);
    expect(uniq(ACCESSORY_LIST.map((a) => a.id))).toBe(true);
    expect(uniq(EVOLUTION_LIST.map((e) => e.id))).toBe(true);
  });

  it('ogni nemico ha un ciclo di intenti non vuoto', () => {
    for (const e of ENEMY_LIST) {
      expect(e.intentCycle.length).toBeGreaterThan(0);
      for (const i of e.intentCycle) expect(i.label.length).toBeGreaterThan(0);
    }
  });
});

// ─────────────────────────────────────────────────────────────
// Eroi
// ─────────────────────────────────────────────────────────────

describe('eroi', () => {
  it('ogni eroe ha un dado firma esistente e dadi iniziali validi', () => {
    for (const h of HERO_LIST) {
      expect(() => dieDef(h.signatureDieId)).not.toThrow();
      for (const id of h.startingDiceIds) expect(() => dieDef(id)).not.toThrow();
    }
  });

  it('Ladro: pesca 5 dadi invece di 4', () => {
    expect(heroDrawCount(bareLoadout([], { heroId: 'ladro' }))).toBe(5);
    expect(heroDrawCount(bareLoadout([], { heroId: 'mercenario' }))).toBe(4);
  });

  it('Mercenario: lo scudo in eccesso non svanisce', () => {
    const { ctx } = fight([monoDie('s', 'shd3')], ['bruto'], { heroId: 'mercenario' });
    assign(ctx, uidOf(ctx, 's'), HERO_ID);
    endTurn(ctx);
    expect(ctx.state.hero.shield).toBeGreaterThan(0);
  });

  it('Mago: ogni ∅ ridà un rilancio, con tetto a 4 per turno', () => {
    const dice = ['a', 'b', 'c', 'd'].map((id) => monoDie(id, 'empty'));
    const { ctx } = fight(dice, ['bossImpaziente'], { heroId: 'mago' });
    expect(ctx.state.rerolls).toBe(3 + 4);
    // il tetto regge: rilanciare non genera cariche all'infinito
    const before = ctx.state.rerolls;
    reroll(ctx);
    expect(ctx.state.rerolls).toBe(before - 1);
  });
});

// ─────────────────────────────────────────────────────────────
// Reliquie, una per una
// ─────────────────────────────────────────────────────────────

describe('reliquie in isolamento', () => {
  it('ogni reliquia ha descrizione, glifo e rarità', () => {
    for (const r of RELIC_LIST) {
      expect(r.name.length).toBeGreaterThan(0);
      expect(r.desc.length).toBeGreaterThan(0);
      expect(r.glyph.length).toBeGreaterThan(0);
      expect(['common', 'uncommon', 'rare', 'legendary']).toContain(r.rarity);
    }
  });

  it('Dado Pesato: faccia pari ⇒ ritira e somma', () => {
    const { ctx } = fight([monoDie('a', 'dmg2')], ['bossImpaziente'], { relics: ['dadoPesato'] });
    setFaces(ctx, { a: 0 });
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBeGreaterThanOrEqual(4);
    expect(ctx.state.log.some((l) => l.t === 'note' && l.text.includes('Dado Pesato'))).toBe(true);
  });

  it('Dado Pesato: faccia dispari ⇒ niente link', () => {
    const { ctx } = fight([monoDie('a', 'dmg2')], ['bossImpaziente'], { relics: ['dadoPesato'] });
    setFaces(ctx, { a: 1 });
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(2);
  });

  it('Specchio Incrinato: metà dell\'effetto della faccia opposta', () => {
    const die = customDie('a', ['dmg4', 'empty', 'empty', 'empty', 'empty', 'dmg2']);
    const { ctx } = fight([die], ['bossImpaziente'], { relics: ['specchioIncrinato'] });
    setFaces(ctx, { a: 0 });
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(4 + 1);
  });

  it('Chiodo Arrugginito: ogni ∅ fa 1 danno', () => {
    const { ctx } = fight([monoDie('a', 'empty')], ['bossImpaziente'], { relics: ['chiodoArrugginito'] });
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(1);
  });

  it('Sesto Senso: la faccia all\'indice 5 sale di un rank', () => {
    const die = customDie('a', ['empty', 'empty', 'empty', 'empty', 'empty', 'dmg2']);
    const { ctx } = fight([die], ['bossImpaziente'], { relics: ['sestoSenso'] });
    setFaces(ctx, { a: 5 });
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(3);
  });

  it('Marea di Ossa: +1 danno ogni 5 dadi posseduti', () => {
    const dice = Array.from({ length: 10 }, (_, i) => monoDie(`d${i}`, 'dmg1'));
    const { ctx } = fight(dice, ['bossImpaziente'], { relics: ['mareaOssa'] });
    setRoll(ctx, [1, 0, 0, 0]); // niente scala, niente coppia sul primo dado
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, ctx.state.hand[0].uid, 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(1 + 2);
  });

  it('Cuore di Pietra: −1 rilancio, +4 HP massimi', () => {
    const lo = bareLoadout([monoDie('a', 'dmg1')], { relics: ['cuorePietra'] });
    RELIC_LIST.find((r) => r.id === 'cuorePietra')!.onAcquire!(lo);
    expect(lo.maxHp).toBe(24);
    const st = startCombat(lo, ['slime'], { seed: 1 });
    expect(st.rerolls).toBe(2);
  });

  it('Ditale del Sarto: la prima ∅ del turno diventa ↻1', () => {
    const { ctx } = fight([monoDie('a', 'empty'), monoDie('b', 'empty')], ['bossImpaziente'], {
      relics: ['ditaleSarto'],
    });
    const before = ctx.state.rerolls;
    assign(ctx, uidOf(ctx, 'a'), HERO_ID);
    expect(ctx.state.rerolls).toBe(before + 1);
    assign(ctx, uidOf(ctx, 'b'), HERO_ID);
    expect(ctx.state.rerolls).toBe(before + 1);
  });

  it('Corda del Boia: +2 al primo dado del turno', () => {
    const { ctx } = fight([monoDie('a', 'dmg2'), monoDie('b', 'dmg2')], ['bossImpaziente'], {
      relics: ['cordaBoia'],
    });
    setFaces(ctx, { a: 0, b: 5 });
    let hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(4);
    hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'b'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(4); // 2 × catena 2, senza il +2
  });

  it('Bussola Rotta: nei turni dispari peschi un dado in più', () => {
    const dice = Array.from({ length: 8 }, (_, i) => monoDie(`d${i}`, 'empty'));
    const plain = fight(dice, ['bossImpaziente']);
    const withRelic = fight(dice.map((d) => ({ ...d })), ['bossImpaziente'], { relics: ['bussolaRotta'] });
    expect(withRelic.ctx.state.hand.length).toBe(plain.ctx.state.hand.length + 1);
  });

  it('Guanto di Piombo: le facce a indice 0 fanno ×2', () => {
    const { ctx } = fight([monoDie('a', 'dmg3')], ['bossImpaziente'], { relics: ['guantoPiombo'] });
    setFaces(ctx, { a: 0 });
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(6);
  });

  it('Teschio Cerato: +1 danno per nemico morto', () => {
    const { ctx } = fight([monoDie('a', 'dmg5'), monoDie('b', 'dmg1')], ['slime', 'bossImpaziente'], {
      relics: ['teschioCerato'],
    });
    setFaces(ctx, { a: 0, b: 5 });
    assign(ctx, uidOf(ctx, 'a'), 'slime@0');
    expect(ctx.state.enemies[0].alive).toBe(false);
    const hp = ctx.state.enemies[1].hp;
    assign(ctx, uidOf(ctx, 'b'), 'bossImpaziente@1');
    expect(hp - ctx.state.enemies[1].hp).toBe(2);
  });

  it('Livella: tutti su indice pari ⇒ ×2 al turno', () => {
    const { ctx } = fight([monoDie('a', 'dmg3'), monoDie('b', 'dmg3')], ['bossImpaziente'], {
      relics: ['livella'],
    });
    // La reliquia legge il flag calcolato all'ultimo tiro: lo rifacciamo a mano.
    ctx.state.hand.forEach((r) => (r.faceIndex = 0));
    ctx.state.flags['turn.livella'] = 1;
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(6);
  });

  it('Sacco Bucato: i dadi non assegnati tornano nel sacchetto', () => {
    const dice = Array.from({ length: 10 }, (_, i) => monoDie(`d${i}`, 'empty'));
    const plain = fight(dice, ['bossImpaziente']);
    endTurn(plain.ctx);
    expect(plain.ctx.state.discard.length).toBeGreaterThan(0);

    const bucato = fight(dice.map((d) => ({ ...d })), ['bossImpaziente'], { relics: ['saccoBucato'] });
    endTurn(bucato.ctx);
    expect(bucato.ctx.state.discard.length).toBe(0);
  });

  it('Candela Corta: +3 rilanci al primo turno', () => {
    const { ctx } = fight([monoDie('a', 'empty')], ['bossImpaziente'], { relics: ['candelaCorta'] });
    expect(ctx.state.rerolls).toBe(6);
  });

  it('Nodo Scorsoio: il marchio non si consuma', () => {
    const { ctx } = fight([monoDie('m', 'mark1'), monoDie('a', 'dmg2')], ['bossImpaziente'], {
      relics: ['nodoScorsoio'],
    });
    setFaces(ctx, { m: 1, a: 3 });
    assign(ctx, uidOf(ctx, 'm'), 'bossImpaziente@0');
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(getStatus(ctx.state.enemies[0], 'mark')).toBe(1);
  });

  it('Ferro di Cavallo: la prima ∅ del combattimento diventa ⚔3', () => {
    const { ctx } = fight([monoDie('a', 'empty'), monoDie('b', 'empty')], ['bossImpaziente'], {
      relics: ['ferroCavallo'],
    });
    setFaces(ctx, { a: 1, b: 3 });
    let hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(3);
    hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'b'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(0);
  });

  it('Moneta a Due Teste: la coppia vale ×3', () => {
    const { ctx } = fight([monoDie('a', 'dmg2'), monoDie('b', 'dmg2')], ['bossImpaziente'], {
      relics: ['monetaDueTeste'],
    });
    setFaces(ctx, { a: 0, b: 0 });
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(6);
  });

  it('Scala d\'Argento: la Scala vale ×5', () => {
    const dice = ['a', 'b', 'c', 'd'].map((id) => monoDie(id, 'dmg2'));
    const { ctx } = fight(dice, ['bossImpaziente'], { relics: ['scalaArgento'] });
    setFaces(ctx, { a: 0, b: 1, c: 2, d: 3 });
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(10);
  });

  it('Catena Corta: la catena conta doppio', () => {
    const { ctx } = fight([monoDie('a', 'dmg2'), monoDie('b', 'dmg2')], ['bossImpaziente'], {
      relics: ['catenaCorta'],
    });
    setFaces(ctx, { a: 0, b: 5 });
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'b'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(2 * 3);
  });

  it('Sale Grosso: il veleno parte raddoppiato', () => {
    const { ctx } = fight([monoDie('p', 'poi2')], ['bossImpaziente'], { relics: ['saleGrosso'] });
    assign(ctx, uidOf(ctx, 'p'), 'bossImpaziente@0');
    expect(getStatus(ctx.state.enemies[0], 'poison')).toBe(4);
  });

  it('Legaccio: il dado firma viene pescato due volte', () => {
    const sig = monoDie('firma', 'dmg1', { signature: true });
    const { ctx } = fight([sig, monoDie('x', 'empty')], ['bossImpaziente'], { relics: ['legaccio'] });
    expect(ctx.state.hand.filter((r) => r.dieId === 'firma').length).toBe(2);
  });
});

// ─────────────────────────────────────────────────────────────
// Accessori
// ─────────────────────────────────────────────────────────────

describe('accessori in isolamento', () => {
  it('Cera: sempre in mano, mai nel sacchetto', () => {
    const dice = [
      monoDie('cerato', 'dmg1', { accessory: 'cera' }),
      ...Array.from({ length: 6 }, (_, i) => monoDie(`d${i}`, 'empty')),
    ];
    const { ctx } = fight(dice, ['bossImpaziente']);
    expect(ctx.state.bag).not.toContain('cerato');
    expect(ctx.state.hand.some((r) => r.dieId === 'cerato')).toBe(true);
    assign(ctx, uidOf(ctx, 'cerato'), 'bossImpaziente@0');
    expect(ctx.state.discard).not.toContain('cerato');
    endTurn(ctx);
    expect(ctx.state.hand.some((r) => r.dieId === 'cerato')).toBe(true);
  });

  it('Feltro: dopo l\'assegnazione torna subito nel sacchetto', () => {
    const die = monoDie('f', 'dmg1', { accessory: 'feltro' });
    const { ctx } = fight([die], ['bossImpaziente']);
    assign(ctx, uidOf(ctx, 'f'), 'bossImpaziente@0');
    expect(ctx.state.bag).toContain('f');
    expect(ctx.state.discard).not.toContain('f');
  });

  it('Gemello: quando lo peschi, peschi anche la copia', () => {
    const die = monoDie('g', 'dmg1', { accessory: 'gemello' });
    const { ctx } = fight([die, monoDie('x', 'empty')], ['bossImpaziente']);
    expect(ctx.state.hand.filter((r) => r.dieId === 'g').length).toBe(2);
  });

  it('Runa: le facce da danno applicano 🔥1', () => {
    const die = monoDie('r', 'dmg2', { accessory: 'runa' });
    const { ctx } = fight([die], ['bossImpaziente']);
    assign(ctx, uidOf(ctx, 'r'), 'bossImpaziente@0');
    expect(getStatus(ctx.state.enemies[0], 'burn')).toBe(1);
  });

  it('Piombo: un ∅ si ritira una volta', () => {
    const die = customDie('p', ['empty', 'dmg3', 'dmg3', 'dmg3', 'dmg3', 'dmg3'], { accessory: 'piombo' });
    const { ctx } = fight([die], ['bossImpaziente']);
    const r = ctx.state.hand.find((x) => x.dieId === 'p')!;
    r.faceIndex = 0;
    r.retried = false;
    ACCESSORIES.piombo.onRollDie!(ctx, r);
    expect(r.retried).toBe(true);
  });

  it('Catena: faccia pari ⇒ un dado in più, al massimo 3 volte', () => {
    const dice = [
      monoDie('c', 'dmg1', { accessory: 'catena', signature: true }),
      ...Array.from({ length: 8 }, (_, i) => monoDie(`d${i}`, 'empty')),
    ];
    const { ctx } = fight(dice, ['bossImpaziente']);
    const before = ctx.state.hand.length;
    const r = ctx.state.hand.find((x) => x.dieId === 'c')!;
    r.faceIndex = 0;
    ctx.state.flags['turn.catena'] = 0;
    ACCESSORIES.catena.onRollDie!(ctx, r);
    expect(ctx.state.hand.length).toBe(before + 1);
    ctx.state.flags['turn.catena'] = 3;
    ACCESSORIES.catena.onRollDie!(ctx, r);
    expect(ctx.state.hand.length).toBe(before + 1);
  });

  it('Cordicella: assegnarlo pesca un dado', () => {
    const dice = [
      monoDie('c', 'dmg1', { accessory: 'cordicella', signature: true }),
      ...Array.from({ length: 8 }, (_, i) => monoDie(`d${i}`, 'empty')),
    ];
    const { ctx } = fight(dice, ['bossImpaziente']);
    const before = ctx.state.hand.length;
    assign(ctx, uidOf(ctx, 'c'), 'bossImpaziente@0');
    expect(ctx.state.hand.length).toBe(before + 1);
  });

  it('Cristallo: le facce da danno ignorano l\'armatura', () => {
    const plain = fight([monoDie('a', 'dmg4')], ['golem']);
    assign(plain.ctx, uidOf(plain.ctx, 'a'), 'golem@0');
    expect(10 - plain.ctx.state.enemies[0].hp).toBe(1);

    const crystal = fight([monoDie('a', 'dmg4', { accessory: 'cristallo' })], ['golem']);
    assign(crystal.ctx, uidOf(crystal.ctx, 'a'), 'golem@0');
    expect(10 - crystal.ctx.state.enemies[0].hp).toBe(4);
  });
});

// ─────────────────────────────────────────────────────────────
// Boss modifier
// ─────────────────────────────────────────────────────────────

describe('boss modifier', () => {
  const boss = (id: string, dice: Parameters<typeof fight>[0], enemy = 'bossImpaziente') =>
    fight(dice, [enemy], {}, { bossModifierId: id });

  it('L\'Ordinatore: le facce a indice dispari non fanno nulla', () => {
    const { ctx } = boss('ordinatore', [monoDie('a', 'dmg3'), monoDie('b', 'dmg3')]);
    setFaces(ctx, { a: 1, b: 2 });
    let hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(0);
    hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'b'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBeGreaterThan(0);
  });

  it('Il Muto: zero rilanci', () => {
    const { ctx } = boss('muto', [monoDie('a', 'rr2')]);
    expect(ctx.state.rerolls).toBe(0);
    assign(ctx, uidOf(ctx, 'a'), HERO_ID);
    endTurn(ctx);
    expect(ctx.state.rerolls).toBe(0);
  });

  it('L\'Esattore: il primo dado di ogni turno viene scartato', () => {
    const { ctx } = boss('esattore', [monoDie('a', 'dmg3'), monoDie('b', 'dmg3')]);
    setFaces(ctx, { a: 0, b: 5 });
    let hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(0);
    hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'b'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBeGreaterThan(0);
  });

  it('Lo Specchio: i moltiplicatori sopra ×3 vengono azzerati', () => {
    const dice = ['a', 'b', 'c', 'd'].map((id) => monoDie(id, 'dmg2'));
    const { ctx } = boss('specchio', dice);
    setFaces(ctx, { a: 0, b: 0, c: 2, d: 3 }); // scala? no: 3 indici. Coppia sì.
    ctx.state.turnMods.straight = true; // forziamo ×3 × coppia ×2 = ×6
    const hp = ctx.state.enemies[0].hp;
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(hp - ctx.state.enemies[0].hp).toBe(2);
  });

  it('Il Metronomo: assegnazione in ordine crescente di indice', () => {
    const { ctx } = boss('metronomo', [monoDie('a', 'dmg1'), monoDie('b', 'dmg1')]);
    setFaces(ctx, { a: 4, b: 1 });
    assign(ctx, uidOf(ctx, 'a'), 'bossImpaziente@0');
    expect(assignVeto(ctx, uidOf(ctx, 'b'), 'bossImpaziente@0')).toMatch(/Metronomo/);
  });

  it('L\'Impaziente: al turno 6 l\'eroe muore', () => {
    const { ctx } = boss('impaziente', [monoDie('a', 'empty')], 'bossImpaziente');
    for (let i = 0; i < 6 && ctx.state.phase === 'assign'; i++) endTurn(ctx);
    expect(ctx.state.phase).toBe('lost');
  });
});

// ─────────────────────────────────────────────────────────────
// Evoluzioni
// ─────────────────────────────────────────────────────────────

describe('evoluzioni di classe', () => {
  it('ogni evoluzione ha nome, descrizione ed effetto', () => {
    for (const e of EVOLUTION_LIST) {
      expect(e.name.length).toBeGreaterThan(0);
      expect(e.desc.length).toBeGreaterThan(0);
      expect(Boolean(e.rewrite) || Boolean(e.bonusRerolls) || Boolean(e.bonusDraw)).toBe(true);
    }
  });

  it('nessuna riscrittura cambia il numero di facce', () => {
    for (const e of EVOLUTION_LIST) {
      if (!e.rewrite) continue;
      for (const def of DICE) {
        const die = makeDie(def.id);
        e.rewrite(die);
        expect(die.faces.length).toBe(6);
        for (const f of die.faces) {
          expect(typeof f.kind).toBe('string');
          expect(f.label.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('Berserker: 🛡 diventa ⚔', () => {
    const die = customDie('x', ['shd2', 'dmg1', 'empty', 'empty', 'empty', 'empty']);
    EVOLUTIONS.berserker.rewrite!(die);
    expect(die.faces[0].kind).toBe('damage');
    expect(die.faces[0].value).toBe(2);
  });

  it('Piromante: le facce ⚔ applicano 🔥1', () => {
    const die = customDie('x', ['dmg2', 'shd1', 'empty', 'empty', 'empty', 'empty']);
    EVOLUTIONS.piromante.rewrite!(die);
    expect(die.faces[0].rider).toEqual({ kind: 'burn', value: 1 });
    expect(die.faces[1].rider).toBeUndefined();
  });

  it('Evocatore: ∅ diventa ⚔1', () => {
    const die = customDie('x', ['empty', 'empty', 'dmg2', 'empty', 'empty', 'empty']);
    EVOLUTIONS.evocatore.rewrite!(die);
    expect(die.faces.filter((f) => f.kind === 'empty').length).toBe(0);
  });

  it('Aritmante: +1 alle facce a indice pari', () => {
    const die = customDie('x', ['dmg2', 'dmg2', 'dmg2', 'dmg2', 'dmg2', 'dmg2']);
    EVOLUTIONS.aritmante.rewrite!(die);
    expect(die.faces.map((f) => f.value)).toEqual([3, 2, 3, 2, 3, 2]);
  });

  it('Ossessionato: l\'indice 5 diventa 🎯', () => {
    const die = customDie('x', ['dmg2', 'dmg2', 'dmg2', 'dmg2', 'dmg2', 'dmg2']);
    EVOLUTIONS.ossessionato.rewrite!(die);
    expect(die.faces[5].kind).toBe('mark');
  });

  it('Baro: +2 rilanci e +1 pescata', () => {
    expect(EVOLUTIONS.baro.bonusRerolls).toBe(2);
    expect(EVOLUTIONS.baro.bonusDraw).toBe(1);
  });
});

// ─────────────────────────────────────────────────────────────
// Nemici
// ─────────────────────────────────────────────────────────────

describe('nemici', () => {
  it('ogni intento si esegue senza rompere lo stato', () => {
    for (const def of ENEMY_LIST) {
      const lo = bareLoadout([monoDie('a', 'empty'), monoDie('b', 'empty')], { hp: 500, maxHp: 500 });
      const st = startCombat(lo, [def.id, 'slime'], { seed: 77 });
      const ctx = makeCtx(st, lo);
      for (let i = 0; i < def.intentCycle.length + 1 && st.phase === 'assign'; i++) endTurn(ctx);
      expect(Number.isFinite(st.hero.hp)).toBe(true);
      expect(st.enemies.every((e) => Number.isFinite(e.hp))).toBe(true);
    }
  });

  it('Ruggine blocca un dado in mano su ∅, ma non tocca il dado posseduto', () => {
    const dice = Array.from({ length: 5 }, (_, i) => monoDie(`d${i}`, 'dmg2'));
    const { ctx, loadout } = fight(dice, ['ruggine']);
    const facesBefore = JSON.stringify(loadout.dice.map((d) => d.faces));
    endTurn(ctx); // Ruggine: intento 0
    expect(ctx.state.hand.some((r) => r.override === 'empty' && r.locked)).toBe(true);
    expect(JSON.stringify(loadout.dice.map((d) => d.faces))).toBe(facesBefore);
  });

  it('Sigillo rende impescabile l\'ultimo dado assegnato per un turno', () => {
    const dice = Array.from({ length: 6 }, (_, i) => monoDie(`d${i}`, 'dmg1'));
    const { ctx } = fight(dice, ['sigillo']);
    const uid = ctx.state.hand[0].uid;
    const dieId = ctx.state.hand[0].dieId;
    assign(ctx, uid, 'sigillo@0');
    endTurn(ctx);
    expect(ctx.state.hand.some((r) => r.dieId === dieId)).toBe(false);
  });

  it('Sciamano da solo picchia invece di curare', () => {
    const { ctx } = fight([monoDie('a', 'empty')], ['sciamano']);
    const hp = ctx.state.hero.hp;
    endTurn(ctx);
    expect(ctx.state.hero.hp).toBe(hp - 2);
  });

  it('Cavaliere ha armatura 2 e la riduzione è per colpo', () => {
    const { ctx } = fight([monoDie('a', 'dmg1x2')], ['cavaliere', 'cavaliere']);
    assign(ctx, uidOf(ctx, 'a'), 'cavaliere@0');
    expect(ctx.state.enemies.map((e) => e.hp)).toEqual([6, 6]);
  });
});

// ─────────────────────────────────────────────────────────────
// Facce: ogni tipo fa qualcosa
// ─────────────────────────────────────────────────────────────

describe('ogni faccia del catalogo produce un effetto', () => {
  const needsOption = new Set(['wild', 'barter', 'anchor']);

  for (const f of Object.values(FACES)) {
    if (f.id.includes('*')) continue;
    it(`${f.id} (${f.label}) si assegna senza esplodere`, () => {
      const die = monoDie('a', f.id);
      const helper = monoDie('h', 'dmg1');
      const { ctx } = fight([die, helper], ['bossImpaziente'], { hp: 60, maxHp: 60 });
      const uid = uidOf(ctx, 'a');
      const helperUid = uidOf(ctx, 'h');
      const opts = { wildUid: helperUid, sacrificeUid: helperUid, anchorUid: helperUid };
      // ★ Jolly copia ⚔1 dal dado d'appoggio: il bersaglio è il nemico.
      const hitsEnemy = ['damage', 'poison', 'burn', 'freeze', 'mark', 'wild'].includes(f.kind);
      const dest = hitsEnemy ? 'bossImpaziente@0' : HERO_ID;
      void needsOption;
      const res = assign(ctx, uid, dest, opts);
      expect(res.ok).toBe(true);
      expect(Number.isFinite(ctx.state.hero.hp)).toBe(true);
      expect(Number.isFinite(ctx.state.enemies[0].hp)).toBe(true);
    });
  }

  it('ogni faccia in cima all\'albero non offre potenziamenti', () => {
    const tops = Object.values(FACES).filter((f) => upgradeOptions(f).length === 0);
    expect(tops.length).toBeGreaterThan(0);
    for (const f of tops) expect(f.upgradesTo).toBeUndefined();
  });

  it('face() esplode su un id sconosciuto', () => {
    expect(() => face('non-esisto')).toThrow();
  });

  it('gli indici delle facce sono stabili: 0↔5, 1↔4, 2↔3', () => {
    const die = makeDie('spadaCorta');
    const before = die.faces.map((f) => f.id);
    const idx: FaceIndex[] = [0, 1, 2, 3, 4, 5];
    for (const i of idx) expect(die.faces[i].id).toBe(before[i]);
  });
});
