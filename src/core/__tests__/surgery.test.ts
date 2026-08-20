import { describe, expect, it } from 'vitest';
import { makeDie } from '../dice';
import { face } from '../faces';
import { frattura, incisione, innesto, legalSurgery, potenziamento } from '../surgery';
import { customDie } from './helpers';

describe('le quattro operazioni sul dado', () => {
  it('le facce restano sempre sei, qualunque operazione', () => {
    const die = makeDie('spadaCorta');
    potenziamento(die, 0);
    innesto(die, 1, 'bur2');
    incisione(die, 0, 5);
    frattura(die, 2, 3);
    expect(die.faces.length).toBe(6);
    for (const f of die.faces) expect(f.id).toBeTruthy();
  });

  it('Potenziamento sale di un rank lungo l\'albero', () => {
    const die = customDie('x', ['dmg2', 'empty', 'empty', 'empty', 'empty', 'empty']);
    potenziamento(die, 0);
    expect(die.faces[0].id).toBe('dmg3');
    potenziamento(die, 0);
    expect(die.faces[0].id).toBe('dmg3mark');
  });

  it('Potenziamento su ∅ biforca: si sceglie la radice', () => {
    const die = customDie('x', ['empty', 'empty', 'empty', 'empty', 'empty', 'empty']);
    potenziamento(die, 0, 'shd1');
    expect(die.faces[0].id).toBe('shd1');
    expect(() => potenziamento(die, 1, 'dmg9')).toThrow();
  });

  it('Potenziamento esplode in cima all\'albero', () => {
    const die = customDie('x', ['dmg6', 'empty', 'empty', 'empty', 'empty', 'empty']);
    expect(() => potenziamento(die, 0)).toThrow(/cima/);
  });

  it('Innesto sostituisce una faccia con una dal pool', () => {
    const die = customDie('x', ['dmg1', 'empty', 'empty', 'empty', 'empty', 'empty']);
    innesto(die, 0, 'echo1');
    expect(die.faces[0].kind).toBe('echo');
    // ...e non tocca le altre
    expect(die.faces[1].kind).toBe('empty');
  });

  it('Incisione sposta una faccia da un indice a un altro', () => {
    const die = customDie('x', ['dmg5', 'empty', 'empty', 'empty', 'empty', 'shd2']);
    incisione(die, 0, 5);
    expect(die.faces[0].id).toBe('shd2');
    expect(die.faces[5].id).toBe('dmg5');
  });

  it('Incisione su sé stessa è un no-op', () => {
    const die = customDie('x', ['dmg5', 'empty', 'empty', 'empty', 'empty', 'empty']);
    const before = die.faces.map((f) => f.id);
    incisione(die, 2, 2);
    expect(die.faces.map((f) => f.id)).toEqual(before);
  });

  it('Frattura distrugge una faccia e ne fa saltare un\'altra di due rank', () => {
    const die = customDie('x', ['dmg1', 'shd1', 'empty', 'empty', 'empty', 'empty']);
    frattura(die, 1, 0);
    expect(die.faces[1].kind).toBe('empty');
    expect(die.faces[0].id).toBe('dmg3');
  });

  it('Frattura rifiuta un ∅ e rifiuta la stessa faccia', () => {
    const die = customDie('x', ['dmg1', 'empty', 'empty', 'empty', 'empty', 'empty']);
    expect(() => frattura(die, 1, 0)).toThrow(/già rotto/);
    expect(() => frattura(die, 0, 0)).toThrow(/diverse/);
  });

  it('gli indici fuori range esplodono', () => {
    const die = makeDie('spadaCorta');
    expect(() => potenziamento(die, 7)).toThrow();
    expect(() => incisione(die, -1, 2)).toThrow();
  });

  it('la chirurgia è per istanza: non contamina il catalogo', () => {
    const a = makeDie('spadaCorta');
    const b = makeDie('spadaCorta');
    innesto(a, 0, 'dmg6');
    expect(b.faces[0].id).toBe('dmg2');
    expect(face('dmg2').id).toBe('dmg2');
  });

  it('legalSurgery dice cosa si può fare', () => {
    const maxed = customDie('x', Array(6).fill('dmg6'));
    expect(legalSurgery(maxed).potenziamento).toBe(false);
    expect(legalSurgery(maxed).innesto).toBe(true);
    const fresh = makeDie('spadaCorta');
    expect(legalSurgery(fresh).frattura).toBe(true);
  });
});
