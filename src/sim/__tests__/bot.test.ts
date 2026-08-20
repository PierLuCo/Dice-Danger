import { describe, expect, it } from 'vitest';
import { playRun, STRATEGIES } from '../bot';
import { HERO_LIST } from '../../core/heroes';
import { totalFights } from '../../core/run';

describe('bot di simulazione', () => {
  it('gioca una run intera senza incastrarsi', () => {
    for (const hero of HERO_LIST) {
      const r = playRun({ heroId: hero.id, seed: 7 });
      expect(r.fightsWon).toBeGreaterThan(0);
      expect(r.turns).toBeGreaterThan(0);
      expect(r.fightsWon).toBeLessThanOrEqual(totalFights());
      expect(Number.isFinite(r.damagePerTurn)).toBe(true);
    }
  });

  it('è deterministico: stesso seed ⇒ stessa run', () => {
    for (const strategy of STRATEGIES) {
      const a = playRun({ heroId: 'mercenario', seed: 999, strategy });
      const b = playRun({ heroId: 'mercenario', seed: 999, strategy });
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    }
  });

  it('seed diversi danno run diverse', () => {
    const a = playRun({ heroId: 'ladro', seed: 1 });
    const b = playRun({ heroId: 'ladro', seed: 2 });
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });

  it('vince almeno qualche run su ogni eroe', () => {
    for (const hero of HERO_LIST) {
      let wins = 0;
      for (let seed = 0; seed < 60; seed++) {
        if (playRun({ heroId: hero.id, seed, strategy: 'combo' }).won) wins += 1;
      }
      expect(wins).toBeGreaterThan(0);
    }
  });

  it('nessuna run supera MAX_CHAIN senza le reliquie che lo permettono', () => {
    for (let seed = 0; seed < 120; seed++) {
      const r = playRun({ heroId: 'mago', seed, strategy: 'combo' });
      if (r.chainCaps === 0) continue;
      // se ci arriva, deve avere almeno una reliquia che incatena
      const chainers = ['dadoPesato', 'specchioIncrinato', 'legaccio'];
      expect(r.relics.some((x) => chainers.includes(x))).toBe(true);
    }
  });

  it('le run finiscono in un numero ragionevole di turni', () => {
    const turns = Array.from({ length: 80 }, (_, i) => playRun({ heroId: 'mercenario', seed: i }).turns);
    const median = turns.sort((a, b) => a - b)[Math.floor(turns.length / 2)];
    expect(median).toBeGreaterThan(5);
    expect(median).toBeLessThan(200);
  });
});
