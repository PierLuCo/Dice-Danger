/**
 * Se è la fisica a decidere il risultato, la fisica deve essere una dea bendata
 * e non una truccata. Questo test la interroga: qualche migliaio di lanci veri,
 * e si conta cosa esce.
 *
 * Non c'è più niente di deterministico da verificare nel tiro — il seed serve
 * solo a rendere ripetibile *questo test*, non il gioco.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { World } from '@dimforge/rapier3d-compat';
import { FACE_INDICES } from '../../core/types';
import { makeRng } from '../../core/rng';
import { PHYSICS } from '../physicsConfig';
import { rollThrow } from '../freeThrow';
import { buildWorld, initPhysics, insideTray, simulateThrows } from '../throwSim';
import { TRAY } from '../scene/layout';

const THROWS = 600;
const PER_THROW = 5;
const DICE = THROWS * PER_THROW;

interface Measured {
  counts: number[];
  chi2: number;
  times: number[];
  nudges: number;
  rethrows: number;
  timeouts: number;
}

let world: World;
let measured: Measured;

beforeAll(async () => {
  await initPhysics();
  world = buildWorld();

  const rng = makeRng(20260821);
  const counts = [0, 0, 0, 0, 0, 0];
  const times: number[] = [];
  let nudges = 0;
  let rethrows = 0;
  let timeouts = 0;

  for (let i = 0; i < THROWS; i++) {
    const specs = Array.from({ length: PER_THROW }, (_, k) => rollThrow(rng, k, PER_THROW));
    const out = simulateThrows(world, specs, rng);
    for (const f of out.faces) counts[f] += 1;
    times.push(out.seconds);
    nudges += out.nudges;
    rethrows += out.rethrows;
    timeouts += out.timeouts;
  }

  const expected = DICE / 6;
  const chi2 = counts.reduce((s, c) => s + (c - expected) ** 2 / expected, 0);
  times.sort((a, b) => a - b);
  measured = { counts, chi2, times, nudges, rethrows, timeouts };
}, 180000);

describe('il tiro libero', () => {
  it('esce ogni faccia, e nessuna sparisce', () => {
    expect(measured.counts.length).toBe(6);
    for (const i of FACE_INDICES) expect(measured.counts[i]).toBeGreaterThan(0);
    expect(measured.counts.reduce((a, b) => a + b, 0)).toBe(DICE);
  });

  /*
   * Chi quadro con 5 gradi di libertà: 11,07 è la soglia al 5%, 15,09 quella
   * all'1%. Su 45.000 dadi la misura completa dà 1,60 — il dado è equo con
   * larghissimo margine. Qui il campione è più piccolo per non allungare la
   * suite, quindi il limite è quello all'1%: se lo sfonda, la fisica si è
   * storta davvero e non è rumore.
   */
  it('non favorisce nessuna faccia (chi quadro sotto la soglia all\'1%)', () => {
    expect(measured.chi2).toBeLessThan(15.09);
  });

  /*
   * Il limite è statistico, non un numero scelto a occhio: l'errore standard
   * di una proporzione 1/6 su n dadi è √(p(1−p)/n), qui circa 0,68%. Quattro
   * errori standard è il confine oltre il quale non è più rumore di
   * campionamento. Sulla misura completa (45.000 dadi) lo scarto massimo
   * osservato è dello 0,18%.
   */
  it('nessuna faccia si scosta dal sesto più di quanto spieghi il caso', () => {
    const se = Math.sqrt((1 / 6) * (5 / 6) / DICE);
    for (const i of FACE_INDICES) {
      const share = measured.counts[i] / DICE;
      expect(Math.abs(share - 1 / 6)).toBeLessThan(4 * se);
    }
  });

  it('i dadi si posano in un tempo che si può guardare', () => {
    const median = measured.times[Math.floor(measured.times.length / 2)];
    const p90 = measured.times[Math.floor(measured.times.length * 0.9)];
    expect(median).toBeLessThan(3);
    expect(p90).toBeLessThan(4);
  });

  it('nessun dado resta per aria per sempre', () => {
    expect(measured.timeouts).toBe(0);
  });

  /*
   * Le sponde non sono un recinto perfetto e non devono esserlo: ogni tanto un
   * dado scavalca, e allora non ha tirato e si ributta — esattamente come al
   * tavolo. Quello che conta è che sia raro (qui sotto l'uno per cento) e che
   * nessun dado si perda per strada: il ributtato è un tiro nuovo e altrettanto
   * equo, quindi non sporca la distribuzione.
   */
  it('le sponde tengono quasi sempre, e chi esce viene ributtato', () => {
    expect(measured.rethrows / DICE).toBeLessThan(0.01);
  });

  it('i dadi in bilico sono pochi, e vengono raddrizzati', () => {
    // qualcuno che si appoggia storto ci deve essere: è un tavolo, non una griglia
    expect(measured.nudges).toBeGreaterThan(0);
    expect(measured.nudges / DICE).toBeLessThan(0.25);
  });

  it('le sponde sono abbastanza alte da contenere un lancio da quell\'altezza', () => {
    expect(TRAY.wall).toBeGreaterThan(PHYSICS.die.half * 2);
    expect(insideTray(0, TRAY.thickness / 2, TRAY.z)).toBe(true);
    expect(insideTray(TRAY.w, TRAY.thickness / 2, TRAY.z)).toBe(false);
  });
});
