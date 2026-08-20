import { describe, expect, it } from 'vitest';
import {
  applyEvolution,
  applyReward,
  buy,
  clearNode,
  enterNode,
  evolutionOffer,
  finishCombat,
  hpScaleFor,
  makeLoadout,
  newRun,
  rest,
  rewardChoices,
  runRng,
  stockShop,
  totalFights,
} from '../run';
import { makeRng } from '../rng';
import { startCombat } from '../combat';
import { FIGHTS_PER_FLOOR, FLOORS, HP_PER_LEVEL, XP_PER_LEVEL } from '../constants';
import { HERO_LIST } from '../heroes';
import { BOSS_MODIFIERS } from '../bossModifiers';
import { dieDef } from '../dice';

describe('generazione della mappa', () => {
  it('3 piani × (5 combattimenti + 1 boss)', () => {
    const run = newRun(1234, 'mercenario');
    expect(totalFights()).toBe(FLOORS * (FIGHTS_PER_FLOOR + 1));
    for (let floor = 1; floor <= FLOORS; floor++) {
      const nodes = Object.values(run.nodes).filter((n) => n.floor === floor);
      const depths = new Set(nodes.map((n) => n.depth));
      expect(depths.size).toBe(FIGHTS_PER_FLOOR + 1);
      expect(nodes.filter((n) => n.kind === 'boss').length).toBe(1);
    }
  });

  it('ogni nodo è raggiungibile dall\'ingresso', () => {
    const run = newRun(77, 'ladro');
    const seen = new Set<string>();
    const queue = [...run.available];
    while (queue.length) {
      const id = queue.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push(...run.nodes[id].next);
    }
    expect(seen.size).toBe(Object.keys(run.nodes).length);
  });

  it('i nodi boss hanno un modificatore valido e un solo nemico', () => {
    for (let seed = 0; seed < 40; seed++) {
      const run = newRun(seed, 'mago');
      for (const n of Object.values(run.nodes)) {
        if (n.kind !== 'boss') continue;
        expect(n.enemyDefIds.length).toBe(1);
        expect(BOSS_MODIFIERS[n.bossModifierId!]).toBeDefined();
      }
    }
  });

  it('i nodi di combattimento hanno nemici, negozio e riposo no', () => {
    const run = newRun(5, 'mercenario');
    for (const n of Object.values(run.nodes)) {
      if (n.kind === 'shop' || n.kind === 'rest') expect(n.enemyDefIds.length).toBe(0);
      else expect(n.enemyDefIds.length).toBeGreaterThan(0);
      for (const id of n.enemyDefIds) expect(() => dieDef(id)).toThrow(); // sono nemici, non dadi
    }
  });

  it('la stessa seed genera la stessa mappa', () => {
    const a = newRun(31337, 'mago');
    const b = newRun(31337, 'mago');
    expect(JSON.stringify(a.nodes)).toBe(JSON.stringify(b.nodes));
  });

  it('gli HP scalano di piano, i boss di più', () => {
    const run = newRun(9, 'mercenario');
    const nodes = Object.values(run.nodes);
    const f1 = nodes.find((n) => n.floor === 1 && n.kind === 'combat')!;
    const f3 = nodes.find((n) => n.floor === 3 && n.kind === 'combat')!;
    expect(hpScaleFor(f3)).toBeGreaterThan(hpScaleFor(f1));
    const b1 = nodes.find((n) => n.floor === 1 && n.kind === 'boss')!;
    const b3 = nodes.find((n) => n.floor === 3 && n.kind === 'boss')!;
    expect(hpScaleFor(b3) / hpScaleFor(b1)).toBeGreaterThan(3);
  });
});

describe('loadout iniziale', () => {
  it('ogni eroe parte col suo dado firma e 5 dadi nel sacchetto', () => {
    for (const hero of HERO_LIST) {
      const lo = makeLoadout(hero.id);
      expect(lo.dice.length).toBe(6);
      expect(lo.dice.filter((d) => d.isSignature).length).toBe(1);
      expect(lo.dice[0].defId).toBe(hero.signatureDieId);
      expect(lo.maxHp).toBe(hero.hp);
    }
  });

  it('un eroe sconosciuto esplode', () => {
    expect(() => makeLoadout('paladino')).toThrow();
  });
});

describe('progressione', () => {
  it('vincere dà oro e XP, e il livello dà +3 HP massimi e cura completa', () => {
    const run = newRun(2, 'mercenario');
    enterNode(run, run.available[0]);
    run.loadout.hp = 5;
    const maxBefore = run.loadout.maxHp;

    for (let i = 0; i < XP_PER_LEVEL; i++) {
      const state = startCombat(run.loadout, ['slime'], { seed: i });
      state.enemies.forEach((e) => { e.alive = false; e.hp = 0; });
      state.phase = 'won';
      state.hero.hp = 5;
      state.hero.maxHp = run.loadout.maxHp;
      finishCombat(run, state);
    }

    expect(run.loadout.level).toBe(2);
    expect(run.loadout.maxHp).toBe(maxBefore + HP_PER_LEVEL);
    expect(run.loadout.hp).toBe(run.loadout.maxHp);
    expect(run.loadout.gold).toBeGreaterThan(0);
  });

  it('il ♥ Vigore guadagnato in combattimento resta nella run', () => {
    const run = newRun(3, 'mago');
    enterNode(run, run.available[0]);
    const state = startCombat(run.loadout, ['slime'], { seed: 1 });
    state.hero.maxHp += 4;
    state.hero.hp += 4;
    state.enemies.forEach((e) => { e.alive = false; });
    state.phase = 'won';
    finishCombat(run, state);
    expect(run.loadout.maxHp).toBeGreaterThanOrEqual(12);
  });

  it('perdere chiude la run', () => {
    const run = newRun(4, 'ladro');
    enterNode(run, run.available[0]);
    const state = startCombat(run.loadout, ['slime'], { seed: 1 });
    state.phase = 'lost';
    state.hero.hp = 0;
    const out = finishCombat(run, state);
    expect(out.won).toBe(false);
    expect(run.status).toBe('dead');
  });

  it('Clessidra di Ferro porta i rilanci al combattimento dopo', () => {
    const run = newRun(5, 'mercenario');
    run.loadout.relics.push('clessidraFerro');
    enterNode(run, run.available[0]);
    const state = startCombat(run.loadout, ['slime'], { seed: 1 });
    state.rerolls = 5;
    state.enemies.forEach((e) => { e.alive = false; });
    state.phase = 'won';
    finishCombat(run, state);
    expect(run.loadout.bankedRerolls).toBe(3); // tetto a 6 totali
    const next = startCombat(run.loadout, ['slime'], { seed: 2 });
    expect(next.rerolls).toBe(6);
  });

  it('senza Clessidra i rilanci si azzerano', () => {
    const run = newRun(6, 'mercenario');
    enterNode(run, run.available[0]);
    const state = startCombat(run.loadout, ['slime'], { seed: 1 });
    state.rerolls = 5;
    state.enemies.forEach((e) => { e.alive = false; });
    state.phase = 'won';
    finishCombat(run, state);
    expect(run.loadout.bankedRerolls).toBe(0);
  });
});

describe('ricompense', () => {
  it('offre sempre tre scelte: potenziamento, dado, accessorio o reliquia', () => {
    const run = newRun(11, 'mercenario');
    const rng = runRng(run);
    const choices = rewardChoices(run, rng);
    expect(choices.length).toBe(3);
    expect(choices[1].kind).toBe('newDie');
    expect(['relic', 'accessory']).toContain(choices[2].kind);
  });

  it('un potenziamento cambia davvero la faccia', () => {
    const run = newRun(12, 'mercenario');
    const rng = makeRng(1);
    const choices = rewardChoices(run, rng);
    const up = choices[0];
    if (up.kind !== 'upgradeFace') throw new Error('atteso un potenziamento');
    const die = run.loadout.dice.find((d) => d.id === up.dieId)!;
    const before = die.faces[up.faceIndex].id;
    applyReward(run, up);
    expect(die.faces[up.faceIndex].id).not.toBe(before);
    expect(die.faces[up.faceIndex].id).toBe(up.toFaceId);
    expect(die.faces.length).toBe(6);
  });

  it('un dado nuovo entra nel sacchetto', () => {
    const run = newRun(13, 'ladro');
    const n = run.loadout.dice.length;
    applyReward(run, { kind: 'newDie', defId: 'asciaPesante', label: '', desc: '' });
    expect(run.loadout.dice.length).toBe(n + 1);
  });

  it('una reliquia non si prende due volte e applica il suo onAcquire', () => {
    const run = newRun(14, 'mago');
    const before = run.loadout.maxHp;
    applyReward(run, { kind: 'relic', relicId: 'cuorePietra', label: '', desc: '' });
    applyReward(run, { kind: 'relic', relicId: 'cuorePietra', label: '', desc: '' });
    expect(run.loadout.relics.filter((r) => r === 'cuorePietra').length).toBe(1);
    expect(run.loadout.maxHp).toBe(before + 4);
  });

  it('un accessorio si monta sul dado indicato', () => {
    const run = newRun(15, 'mercenario');
    const target = run.loadout.dice[2];
    applyReward(run, { kind: 'accessory', accessoryId: 'runa', label: '', desc: '' }, { dieId: target.id });
    expect(target.accessory).toBe('runa');
  });
});

describe('negozio e riposo', () => {
  it('il negozio ha dadi, reliquie, accessori e operazioni', () => {
    const run = newRun(21, 'mercenario');
    const shop = stockShop(run, makeRng(1));
    expect(shop.some((i) => i.kind === 'die')).toBe(true);
    expect(shop.some((i) => i.kind === 'relic')).toBe(true);
    expect(shop.some((i) => i.kind === 'accessory')).toBe(true);
    expect(shop.filter((i) => i.kind === 'surgery').length).toBe(3);
  });

  it('non compri senza oro, e comprando l\'oro scende', () => {
    const run = newRun(22, 'mercenario');
    const shop = stockShop(run, makeRng(2));
    const die = shop.find((i) => i.kind === 'die')!;
    expect(buy(run, die)).toBe(false);
    run.loadout.gold = 500;
    expect(buy(run, die)).toBe(true);
    expect(run.loadout.gold).toBe(500 - die.price);
  });

  it('un\'operazione comprata modifica il dado', () => {
    const run = newRun(23, 'mercenario');
    run.loadout.gold = 500;
    const shop = stockShop(run, makeRng(3));
    const op = shop.find((i) => i.kind === 'surgery' && i.op === 'incisione')!;
    const die = run.loadout.dice[1];
    const before = die.faces.map((f) => f.id);
    expect(buy(run, op, { dieId: die.id, faceIndex: 0, otherIndex: 5 })).toBe(true);
    expect(die.faces[0].id).toBe(before[5]);
    expect(die.faces[5].id).toBe(before[0]);
  });

  it('il riposo cura, potenzia o toglie un dado — ma mai il firma', () => {
    const run = newRun(24, 'mercenario');
    run.loadout.hp = 1;
    rest(run, 'heal');
    expect(run.loadout.hp).toBeGreaterThan(1);

    const n = run.loadout.dice.length;
    rest(run, 'remove', { dieId: run.loadout.dice[0].id }); // il firma
    expect(run.loadout.dice.length).toBe(n);
    rest(run, 'remove', { dieId: run.loadout.dice[1].id });
    expect(run.loadout.dice.length).toBe(n - 1);
  });
});

describe('evoluzione di classe', () => {
  it('offre due opzioni e riscrive tutti i dadi', () => {
    const run = newRun(31, 'mago');
    const offer = evolutionOffer(run, makeRng(1));
    expect(offer.length).toBe(2);
    applyEvolution(run, 'piromante');
    expect(run.loadout.evolutions).toContain('piromante');
    const damaging = run.loadout.dice.flatMap((d) => d.faces).filter((f) => f.kind === 'damage');
    expect(damaging.every((f) => f.rider !== undefined)).toBe(true);
    for (const d of run.loadout.dice) expect(d.faces.length).toBe(6);
  });

  it('non si prende due volte, e i bonus si sommano una sola volta', () => {
    const run = newRun(32, 'ladro');
    applyEvolution(run, 'baro');
    applyEvolution(run, 'baro');
    expect(run.loadout.bonusRerolls).toBe(2);
    expect(run.loadout.bonusDraw).toBe(1);
  });
});

describe('movimento sulla mappa', () => {
  it('si entra solo nei nodi disponibili', () => {
    const run = newRun(41, 'mercenario');
    expect(() => enterNode(run, 'f3boss')).toThrow();
    const first = run.available[0];
    enterNode(run, first);
    expect(run.currentNodeId).toBe(first);
    clearNode(run);
    expect(run.nodes[first].cleared).toBe(true);
    expect(run.available).toEqual(run.nodes[first].next);
  });

  it('si arriva in fondo camminando: 18 nodi visitati', () => {
    const run = newRun(42, 'mercenario');
    let guard = 0;
    while (run.status === 'inProgress' && guard++ < 40) {
      enterNode(run, run.available[0]);
      clearNode(run);
    }
    expect(run.status).toBe('won');
    expect(run.history.length).toBe(totalFights());
    expect(run.history[run.history.length - 1]).toBe('f3boss');
  });
});
