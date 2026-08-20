import { describe, expect, it } from 'vitest';
import { makeRng, seedFromString, seedToString } from '../rng';

describe('rng', () => {
  it('è riproducibile a parità di seed', () => {
    const a = makeRng(42);
    const b = makeRng(42);
    const seqA = Array.from({ length: 100 }, () => a());
    const seqB = Array.from({ length: 100 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it('produce sequenze diverse con seed diversi', () => {
    const a = Array.from({ length: 20 }, makeRng(1));
    const b = Array.from({ length: 20 }, makeRng(2));
    expect(a).not.toEqual(b);
  });

  it('resta in [0,1)', () => {
    const rng = makeRng(7);
    for (let i = 0; i < 5000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('int copre tutto il dominio e non lo sfora', () => {
    const rng = makeRng(9);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) seen.add(rng.int(6));
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('shuffle è una permutazione', () => {
    const rng = makeRng(3);
    const src = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = rng.shuffle(src.slice());
    expect(out.slice().sort((x, y) => x - y)).toEqual(src);
  });

  it('lo stato salvato riprende la stessa sequenza', () => {
    const a = makeRng(1234);
    a(); a(); a();
    const resumed = makeRng(a.state);
    const next = [a(), a(), a()];
    expect([resumed(), resumed(), resumed()]).toEqual(next);
  });

  it('i seed testuali fanno andata e ritorno', () => {
    const seed = seedFromString('DICE-DUNGEON');
    expect(seedToString(seed)).toMatch(/^[0-9A-Z]+$/);
    expect(seedFromString('DICE-DUNGEON')).toBe(seed);
  });
});
