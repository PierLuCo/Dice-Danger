/**
 * Il criterio di accettazione della Fase 7:
 * «200 lanci consecutivi atterrano tutti sulla faccia corretta e il tempo
 *  medio sta sotto 0.6s».
 *
 * Qui la libreria viene rigiocata per intero, per tutte e sei le facce
 * bersaglio: 210 × 6 = 1260 lanci. Se anche uno solo sbaglia faccia, il test
 * cade — e con lui la promessa che la fisica reciti un risultato già estratto.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Quaternion } from 'three';
import type { World } from '@dimforge/rapier3d-compat';
import { FACE_INDICES } from '../../core/types';
import { makeRng } from '../../core/rng';
import { PHYSICS } from '../physicsConfig';
import { DIE_SIZE } from '../scene/layout';
import { THROWS, libraryStats, prepareThrow } from '../throwLibrary';
import { buildWorld, initPhysics, simulateThrow } from '../throwSim';

let world: World;

beforeAll(async () => {
  await initPhysics();
  world = buildWorld();
}, 30000);

describe('libreria di lanci', () => {
  it('contiene almeno 200 lanci, distribuiti su tutte le corsie', () => {
    const stats = libraryStats();
    expect(stats.count).toBeGreaterThanOrEqual(200);
    expect(stats.lanes.length).toBe(PHYSICS.lanes);
    for (const n of stats.lanes) expect(n).toBeGreaterThan(0);
  });

  it('il tempo medio sta sotto il budget di 0,6 s', () => {
    const stats = libraryStats();
    expect(stats.avgMs).toBeLessThan(PHYSICS.maxSettleSeconds * 1000);
    expect(stats.worstMs).toBeLessThanOrEqual(PHYSICS.maxSettleSeconds * 1000);
  });

  it('ogni lancio registrato, rigiocato tale e quale, dà la faccia registrata', () => {
    for (const rec of THROWS) {
      const res = simulateThrow(world, { p: rec.p, q: rec.q, lv: rec.lv, av: rec.av });
      expect(res.up).toBe(rec.up);
      expect(res.flat).toBe(true);
      expect(res.inside).toBe(true);
    }
  }, 60000);

  it('ogni lancio × ogni faccia bersaglio atterra sulla faccia voluta', () => {
    let checked = 0;
    let worstMs = 0;
    let totalMs = 0;

    for (let i = 0; i < THROWS.length; i++) {
      for (const face of FACE_INDICES) {
        const t = prepareThrow(i / THROWS.length, THROWS[i].lane, face);
        const res = simulateThrow(world, {
          p: t.position, q: t.rotation, lv: t.linvel, av: t.angvel,
        });
        expect(res.up).toBe(face);
        expect(res.flat).toBe(true);
        expect(res.inside).toBe(true);
        checked += 1;
        totalMs += res.ms;
        worstMs = Math.max(worstMs, res.ms);
      }
    }

    expect(checked).toBeGreaterThanOrEqual(200 * 6);
    expect(totalMs / checked).toBeLessThan(PHYSICS.maxSettleSeconds * 1000);
    expect(worstMs).toBeLessThanOrEqual(PHYSICS.maxSettleSeconds * 1000);
  }, 120000);

  /*
   * La rotazione di simmetria è esatta in aritmetica reale: ruotare un cubo di
   * un multiplo di 90° lascia il solido esattamente dov'era. In virgola mobile
   * i contatti si generano in ordine leggermente diverso, e su un dado che si
   * ferma in bilico quella differenza si amplifica. Misurata su tutta la
   * libreria: mediana ~0, un lancio su cento arriva a un quindicesimo di dado.
   *
   * Quello che non diverge mai è **quale faccia** arriva in alto — lo garantisce
   * il gruppo di simmetria e lo verifica il test qui sopra su 1260 lanci.
   */
  it('la rotazione di simmetria lascia il dado dove sarebbe caduto comunque', () => {
    const drifts: number[] = [];

    for (let i = 0; i < THROWS.length; i++) {
      const rec = THROWS[i];
      const base = simulateThrow(world, { p: rec.p, q: rec.q, lv: rec.lv, av: rec.av });
      for (const face of FACE_INDICES) {
        const t = prepareThrow(i / THROWS.length, rec.lane, face);
        const res = simulateThrow(world, { p: t.position, q: t.rotation, lv: t.linvel, av: t.angvel });
        drifts.push(Math.hypot(res.land[0] - base.land[0], res.land[2] - base.land[2]));
      }
    }

    drifts.sort((a, b) => a - b);
    const median = drifts[drifts.length >> 1];
    const worst = drifts[drifts.length - 1];

    // Nel caso tipico la traiettoria è la stessa fino all'ultima cifra.
    expect(median).toBeLessThan(DIE_SIZE * 0.01);
    // E anche nel caso peggiore lo scarto resta dentro un sesto di dado.
    expect(worst).toBeLessThan(DIE_SIZE * 0.17);
  }, 120000);

  it('l\'orientazione a riposo promessa è quella a cui arriva davvero la fisica', () => {
    for (let i = 0; i < 40; i++) {
      const rec = THROWS[i];
      for (const face of FACE_INDICES) {
        const t = prepareThrow(i / THROWS.length, rec.lane, face);
        const res = simulateThrow(world, { p: t.position, q: t.rotation, lv: t.linvel, av: t.angvel });
        const promised = new Quaternion(...t.restRotation);
        const actual = new Quaternion(...res.rest);
        // stesso orientamento a meno del segno del quaternione
        expect(Math.abs(promised.dot(actual))).toBeGreaterThan(0.995);
      }
    }
  }, 60000);

  it('prepareThrow è stabile: stesso valore ⇒ stesso lancio', () => {
    const rng = makeRng(4242);
    for (let i = 0; i < 40; i++) {
      const v = rng();
      const lane = rng.int(PHYSICS.lanes);
      const a = prepareThrow(v, lane, 3);
      const b = prepareThrow(v, lane, 3);
      expect(a).toEqual(b);
    }
  });

  it('i lanci restano nella loro corsia: i dadi non si accavallano', () => {
    for (const rec of THROWS) {
      const expected = rec.lane;
      // il punto di atterraggio deve restare vicino al centro della corsia
      const laneWidth = (8.6 - 0.9) / PHYSICS.lanes;
      const center = -(8.6 - 0.9) / 2 + laneWidth * (expected + 0.5);
      expect(Math.abs(rec.land[0] - center)).toBeLessThan(laneWidth);
    }
  });
});
