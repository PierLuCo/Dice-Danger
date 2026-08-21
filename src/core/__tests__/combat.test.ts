import { describe, expect, it } from 'vitest';
import {
  assign,
  assignVeto,
  endTurn,
  legalTargets,
  makeCtx,
  pendingDice,
  reportRoll,
  reroll,
  rerollVeto,
  simulate,
  startCombat,
  type CombatAction,
} from '../combat';
import { HERO_ID } from '../types';
import { getStatus } from '../resolve';
import { bareLoadout, customDie, fight, handUids, monoDie, setRoll } from './helpers';

describe('macchina a stati del combattimento', () => {
  it('parte in fase di assegnazione con la mano tirata', () => {
    const { ctx } = fight([monoDie('a', 'dmg2'), monoDie('b', 'dmg2')]);
    expect(ctx.state.phase).toBe('assign');
    expect(ctx.state.turn).toBe(1);
    expect(ctx.state.hand.length).toBe(2);
    expect(ctx.state.rerolls).toBe(3);
  });

  it('il dado firma è sempre in mano e non entra mai negli scarti', () => {
    const sig = monoDie('firma', 'dmg1', { signature: true });
    const { ctx } = fight([sig, monoDie('b', 'dmg1'), monoDie('c', 'dmg1')]);
    expect(ctx.state.hand.length).toBe(3); // firma + i due pescati
    const uid = ctx.state.hand.find((r) => r.dieId === 'firma')!.uid;
    assign(ctx, uid, ctx.state.enemies[0].id);
    expect(ctx.state.discard).not.toContain('firma');
    endTurn(ctx);
    expect(ctx.state.hand.some((r) => r.dieId === 'firma')).toBe(true);
  });

  it('assegna uno alla volta e i dadi finiscono negli scarti', () => {
    const { ctx } = fight([monoDie('a', 'dmg2'), monoDie('b', 'dmg2')], ['bruto']);
    const [u1] = handUids(ctx);
    assign(ctx, u1, ctx.state.enemies[0].id);
    expect(ctx.state.hand.find((r) => r.uid === u1)!.assigned).toBe(true);
    expect(assignVeto(ctx, u1, ctx.state.enemies[0].id)).toBe('Dado già assegnato.');
  });

  it('il reroll rilancia tutti i dadi non assegnati, mai un sottoinsieme', () => {
    const { ctx } = fight([customDie('a', ['dmg1', 'dmg2', 'dmg3', 'shd1', 'shd2', 'empty'])], ['bruto']);
    const before = ctx.state.hand.map((r) => r.faceIndex);
    let changed = false;
    for (let i = 0; i < 3 && !changed; i++) {
      reroll(ctx);
      changed = ctx.state.hand.some((r, idx) => r.faceIndex !== before[idx]);
    }
    expect(ctx.state.rerolls).toBeLessThan(3);
  });

  it('il reroll si esaurisce', () => {
    const { ctx } = fight([monoDie('a', 'dmg1')], ['bruto']);
    expect(reroll(ctx)).toBe(true);
    expect(reroll(ctx)).toBe(true);
    expect(reroll(ctx)).toBe(true);
    expect(reroll(ctx)).toBe(false);
    expect(ctx.state.rerolls).toBe(0);
  });

  it('il rilancio si chiude appena assegni il primo dado', () => {
    const { ctx } = fight([monoDie('a', 'dmg1'), monoDie('b', 'dmg1')], ['bossImpaziente']);
    expect(rerollVeto(ctx)).toBeNull();

    assign(ctx, handUids(ctx)[0], 'bossImpaziente@0');

    expect(rerollVeto(ctx)).toMatch(/mano di partenza/);
    expect(reroll(ctx)).toBe(false);
    expect(ctx.state.rerolls).toBe(3);
  });

  it('il rilancio torna disponibile al turno dopo', () => {
    const { ctx } = fight([monoDie('a', 'dmg1'), monoDie('b', 'dmg1')], ['bossImpaziente']);
    assign(ctx, handUids(ctx)[0], 'bossImpaziente@0');
    expect(reroll(ctx)).toBe(false);
    endTurn(ctx);
    expect(rerollVeto(ctx)).toBeNull();
    expect(reroll(ctx)).toBe(true);
  });

  it('lo scudo svanisce a fine turno (ma non per il Mercenario)', () => {
    const { ctx } = fight([monoDie('s', 'shd3')], ['bruto'], { heroId: 'ladro' });
    assign(ctx, handUids(ctx)[0], HERO_ID);
    expect(ctx.state.hero.shield).toBe(3);
    endTurn(ctx);
    expect(ctx.state.hero.shield).toBe(0);

    const merc = fight([monoDie('s', 'shd3')], ['bruto'], { heroId: 'mercenario' });
    assign(merc.ctx, handUids(merc.ctx)[0], HERO_ID);
    endTurn(merc.ctx);
    expect(merc.ctx.state.hero.shield).toBeGreaterThan(0);
  });

  it('i nemici eseguono l\'intento e il Bruto carica prima di colpire', () => {
    const { ctx } = fight([monoDie('a', 'empty')], ['bruto']);
    const hp0 = ctx.state.hero.hp;
    endTurn(ctx); // T1: carica
    expect(ctx.state.hero.hp).toBe(hp0);
    endTurn(ctx); // T2: 6 danni
    expect(ctx.state.hero.hp).toBe(hp0 - 6);
  });

  it('vince quando tutti i nemici sono morti', () => {
    const { ctx } = fight([monoDie('a', 'dmg5')], ['slime']);
    assign(ctx, handUids(ctx)[0], ctx.state.enemies[0].id);
    expect(ctx.state.phase).toBe('won');
    expect(ctx.state.log.some((l) => l.t === 'win')).toBe(true);
  });

  it('perde quando gli HP arrivano a zero', () => {
    const { ctx } = fight([monoDie('a', 'empty')], ['arciere'], { hp: 3, maxHp: 3 });
    endTurn(ctx);
    expect(ctx.state.phase).toBe('lost');
  });

  it('il sacchetto si rimescola dagli scarti quando è vuoto', () => {
    const dice = [monoDie('a', 'empty'), monoDie('b', 'empty')];
    const { ctx } = fight(dice, ['bruto']);
    expect(ctx.state.bag.length).toBe(0);
    endTurn(ctx);
    // Turno 2: il sacchetto era vuoto, gli scarti sono rientrati.
    expect(ctx.state.hand.length).toBe(2);
  });

  it('il gelo fa saltare il turno al nemico', () => {
    const { ctx } = fight([monoDie('f', 'frz1'), monoDie('x', 'empty')], ['arciere']);
    const hp0 = ctx.state.hero.hp;
    const uid = ctx.state.hand.find((r) => r.dieId === 'f')!.uid;
    assign(ctx, uid, ctx.state.enemies[0].id);
    expect(getStatus(ctx.state.enemies[0], 'freeze')).toBe(1);
    endTurn(ctx);
    expect(ctx.state.hero.hp).toBe(hp0);
  });

  it('legalTargets elenca solo i nemici vivi per le facce offensive', () => {
    const { ctx } = fight([monoDie('a', 'dmg1'), monoDie('s', 'shd1')], ['slime', 'sciame']);
    const atkUid = ctx.state.hand.find((r) => r.dieId === 'a')!.uid;
    const shdUid = ctx.state.hand.find((r) => r.dieId === 's')!.uid;
    expect(legalTargets(ctx, atkUid).length).toBe(2);
    expect(legalTargets(ctx, shdUid)).toEqual([HERO_ID]);
  });
});

describe('il tiro deciso dal vassoio', () => {
  const build = () => {
    const loadout = bareLoadout([
      customDie('a', ['dmg1', 'dmg2', 'dmg3', 'shd1', 'shd2', 'empty']),
      customDie('b', ['dmg2', 'empty', 'dmg1', 'shd1', 'empty', 'heal1']),
    ]);
    const state = startCombat(loadout, ['bossImpaziente'], { seed: 5, rollSource: 'physics' });
    return { ctx: makeCtx(state, loadout), loadout };
  };

  it('i dadi restano per aria finché il vassoio non riporta dove si sono posati', () => {
    const { ctx } = build();
    expect(ctx.state.phase).toBe('rolling');
    expect(pendingDice(ctx.state).length).toBe(2);
    // finché sono in volo non si assegna e non si rilancia
    expect(rerollVeto(ctx)).toMatch(/per aria/);
    const first = ctx.state.hand[0];
    expect(assignVeto(ctx, first.uid, 'bossImpaziente@0')).toBeTruthy();
  });

  it('quando tutti si posano il turno si apre, con la faccia che ha deciso la fisica', () => {
    const { ctx } = build();
    const [d1, d2] = ctx.state.hand;
    expect(reportRoll(ctx, d1.uid, 4)).toBe(true);
    expect(ctx.state.phase).toBe('rolling');
    expect(reportRoll(ctx, d2.uid, 2)).toBe(true);

    expect(ctx.state.phase).toBe('assign');
    expect(d1.faceIndex).toBe(4);
    expect(d2.faceIndex).toBe(2);
    expect(pendingDice(ctx.state).length).toBe(0);
  });

  it('i moltiplicatori di layout si leggono dalle facce riportate', () => {
    const { ctx } = build();
    const [d1, d2] = ctx.state.hand;
    reportRoll(ctx, d1.uid, 3);
    reportRoll(ctx, d2.uid, 3);
    expect(ctx.state.turnMods.pairUids.length).toBe(2);
  });

  it('un dado già posato non si riporta due volte', () => {
    const { ctx } = build();
    const [d1, d2] = ctx.state.hand;
    reportRoll(ctx, d1.uid, 1);
    expect(reportRoll(ctx, d1.uid, 5)).toBe(false);
    expect(d1.faceIndex).toBe(1);
    reportRoll(ctx, d2.uid, 0);
    expect(reportRoll(ctx, d2.uid, 5)).toBe(false);
  });

  it('il rilancio rimanda tutto per aria', () => {
    const { ctx } = build();
    const [d1, d2] = ctx.state.hand;
    reportRoll(ctx, d1.uid, 1);
    reportRoll(ctx, d2.uid, 0);
    expect(ctx.state.phase).toBe('assign');

    expect(reroll(ctx)).toBe(true);
    expect(ctx.state.phase).toBe('rolling');
    expect(pendingDice(ctx.state).length).toBe(2);
    expect(ctx.state.rerolls).toBe(2);
  });

  it('in modalità headless il tiro esce subito: bot e test non aspettano nessuno', () => {
    const { ctx } = fight([monoDie('a', 'dmg1')], ['bossImpaziente']);
    expect(ctx.state.rollSource).toBe('rng');
    expect(ctx.state.phase).toBe('assign');
    expect(pendingDice(ctx.state).length).toBe(0);
  });
});

describe('riproducibilità', () => {
  const dice = () => [
    customDie('a', ['dmg2', 'dmg1', 'shd1', 'empty', 'dmg3', 'empty']),
    customDie('b', ['shd2', 'dmg1', 'empty', 'dmg2', 'empty', 'heal1']),
    customDie('c', ['dmg1', 'empty', 'dmg2', 'dmg1', 'shd1', 'empty']),
  ];

  it('stesso seed ⇒ stessa mano', () => {
    const l1 = bareLoadout(dice());
    const l2 = bareLoadout(dice());
    const s1 = startCombat(l1, ['bruto', 'slime'], { seed: 999 });
    const s2 = startCombat(l2, ['bruto', 'slime'], { seed: 999 });
    expect(s1.hand.map((r) => [r.dieId, r.faceIndex])).toEqual(s2.hand.map((r) => [r.dieId, r.faceIndex]));
  });

  it('simulate(seed, azioni) dà lo stesso risultato due volte', () => {
    const actions: CombatAction[] = [
      { type: 'reroll' },
      { type: 'assign', uid: 'd1', targetId: 'bruto@0' },
      { type: 'assign', uid: 'd2', targetId: 'bruto@0' },
      { type: 'endTurn' },
      { type: 'assign', uid: 'd4', targetId: 'bruto@0' },
      { type: 'endTurn' },
      { type: 'reroll' },
      { type: 'endTurn' },
    ];
    const a = simulate(bareLoadout(dice()), ['bruto', 'slime'], { seed: 4242 }, actions);
    const b = simulate(bareLoadout(dice()), ['bruto', 'slime'], { seed: 4242 }, actions);

    expect(a.hero.hp).toBe(b.hero.hp);
    expect(a.enemies.map((e) => e.hp)).toEqual(b.enemies.map((e) => e.hp));
    expect(a.turn).toBe(b.turn);
    expect(a.totalDamage).toBe(b.totalDamage);
    expect(JSON.stringify(a.log)).toBe(JSON.stringify(b.log));
  });

  it('seed diversi divergono', () => {
    const actions: CombatAction[] = [{ type: 'endTurn' }, { type: 'endTurn' }, { type: 'endTurn' }];
    const a = simulate(bareLoadout(dice()), ['bruto'], { seed: 1 }, actions);
    const b = simulate(bareLoadout(dice()), ['bruto'], { seed: 2 }, actions);
    expect(JSON.stringify(a.log)).not.toBe(JSON.stringify(b.log));
  });
});

describe('un combattimento completo dall\'inizio alla fine', () => {
  it('si chiude in vittoria giocando in modo ingenuo', () => {
    const { ctx } = fight(
      [
        monoDie('a', 'dmg3'),
        monoDie('b', 'dmg3'),
        monoDie('c', 'dmg2'),
        monoDie('d', 'shd2'),
      ],
      ['slime', 'arciere'],
      { hp: 20, maxHp: 20 },
    );

    let guard = 0;
    while (ctx.state.phase === 'assign' && guard++ < 50) {
      const target = ctx.state.enemies.find((e) => e.alive);
      let acted = false;
      for (const r of ctx.state.hand.filter((x) => !x.assigned)) {
        const targets = legalTargets(ctx, r.uid);
        if (targets.length === 0) continue;
        const pick = targets.includes(HERO_ID) ? HERO_ID : target!.id;
        if (assign(ctx, r.uid, pick).ok) acted = true;
        if (ctx.state.phase !== 'assign') break;
      }
      if (ctx.state.phase !== 'assign') break;
      if (!acted) setRoll(ctx, [0, 0, 0, 0]);
      endTurn(ctx);
    }

    expect(ctx.state.phase).toBe('won');
    expect(ctx.state.enemies.every((e) => !e.alive)).toBe(true);
  });
});
