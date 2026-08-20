/**
 * Generatore offline della libreria di lanci (§11).
 *
 * Simula ~200 lanci con Rapier headless. Per ognuno registra le condizioni
 * iniziali e **quale faccia** è finita in alto. A runtime si pesca un lancio e
 * si applica al dado una rotazione presa dal gruppo di simmetria del cubo:
 * la traiettoria resta identica, cambia solo quale faccia arriva su. La fisica
 * gira poi libera — nessuno snap finale, nessun ritocco a metà volo.
 *
 * Ogni candidato viene validato contro tutte e sei le facce: se anche una sola
 * non atterra dove deve, il lancio viene buttato. La libreria che esce è
 * corretta per costruzione.
 *
 *   npm run gen:throws -- --count 200
 */
import { writeFileSync } from 'node:fs';
import { Quaternion } from 'three';
import type { FaceIndex } from '../src/core/types';
import { FACE_INDICES } from '../src/core/types';
import { makeRng } from '../src/core/rng';
import { symmetryMapping } from '../src/render/dieGeometry';
import { PHYSICS, TRAY_FLOOR_Y, laneCenterX } from '../src/render/physicsConfig';
import { TRAY } from '../src/render/scene/layout';
import { buildWorld, initPhysics, simulateThrow, type SimInput } from '../src/render/throwSim';

export interface ThrowRecord {
  lane: number;
  /** posizione iniziale */
  p: [number, number, number];
  /** orientazione iniziale (x, y, z, w) */
  q: [number, number, number, number];
  /** velocità lineare */
  lv: [number, number, number];
  /** velocità angolare */
  av: [number, number, number];
  /** faccia che finisce in alto rigiocando esattamente questo lancio */
  up: FaceIndex;
  /** millisecondi impiegati a posarsi, nel caso peggiore fra le sei facce */
  ms: number;
  /** dove si posa: serve allo snap immediato su click, senza rigiocare il volo */
  land: [number, number, number];
  /**
   * Orientazione a riposo del lancio base. Per una faccia diversa vale
   * `rq · Q`, con la stessa Q applicata all'orientazione iniziale: la
   * traiettoria è la stessa, quindi lo è anche il modo in cui si posa.
   */
  rq: [number, number, number, number];
}

export interface ThrowLibrary {
  version: number;
  generatedWith: typeof PHYSICS;
  throws: ThrowRecord[];
}

function randomQuaternion(rng: () => number): [number, number, number, number] {
  // Shoemake: distribuzione uniforme sulle rotazioni
  const u1 = rng();
  const u2 = rng();
  const u3 = rng();
  const s1 = Math.sqrt(1 - u1);
  const s2 = Math.sqrt(u1);
  return [
    s1 * Math.sin(2 * Math.PI * u2),
    s1 * Math.cos(2 * Math.PI * u2),
    s2 * Math.sin(2 * Math.PI * u3),
    s2 * Math.cos(2 * Math.PI * u3),
  ];
}

function candidate(rng: () => number, lane: number): SimInput {
  const x = laneCenterX(lane) + (rng() - 0.5) * 0.18;
  const z = TRAY.z - TRAY.d * 0.18 + (rng() - 0.5) * 0.5;
  return {
    p: [x, TRAY_FLOOR_Y + PHYSICS.spawnHeight, z],
    q: randomQuaternion(rng),
    lv: [(rng() - 0.5) * 0.6, -3.6 - rng() * 2.0, 1.0 + rng() * 1.3],
    av: [(rng() - 0.5) * 17, (rng() - 0.5) * 17, (rng() - 0.5) * 17],
  };
}

function rotateBySymmetry(
  q: [number, number, number, number],
  wanted: FaceIndex,
  landed: FaceIndex,
): [number, number, number, number] {
  const base = new Quaternion(q[0], q[1], q[2], q[3]);
  const sym = symmetryMapping(wanted, landed);
  const out = base.clone().multiply(sym);
  return [out.x, out.y, out.z, out.w];
}

async function main(): Promise<void> {
  await initPhysics();

  const argv = process.argv.slice(2);
  const flag = (name: string, fallback: number) => {
    const i = argv.indexOf(name);
    return i >= 0 && argv[i + 1] ? Number(argv[i + 1]) : fallback;
  };
  const wanted = flag('--count', 204);
  const seed = flag('--seed', 20260820);
  const out = 'src/render/throwLibrary.json';

  const rng = makeRng(seed);
  const world = buildWorld();
  const throws: ThrowRecord[] = [];

  let attempts = 0;
  let rejectedSlow = 0;
  let rejectedOut = 0;
  let rejectedSymmetry = 0;
  const maxMs = PHYSICS.maxSettleSeconds * 1000;

  while (throws.length < wanted && attempts < wanted * 200) {
    attempts += 1;
    const lane = throws.length % PHYSICS.lanes;
    const input = candidate(rng, lane);
    const res = simulateThrow(world, input);
    const ms = res.ms;

    if (!res.flat || ms > maxMs) { rejectedSlow += 1; continue; }
    if (!res.inside) { rejectedOut += 1; continue; }

    /*
     * Validazione: tutte e sei le facce devono atterrare dove promesso, dentro
     * il vassoio, e **dentro il budget di tempo**. La rotazione di simmetria è
     * esatta sulla carta ma in virgola mobile le traiettorie divergono di
     * pochissimo: un lancio che ci mette 590 ms da solo può metterci 620 ms
     * ruotato. Un lancio buono deve esserlo per tutte e sei le facce, altrimenti
     * il budget di pazienza è una promessa che vale solo per un sesto dei tiri.
     */
    let ok = true;
    let variantWorstMs = ms;
    for (const target of FACE_INDICES) {
      const rotated = rotateBySymmetry(input.q, target, res.up);
      const check = simulateThrow(world, { ...input, q: rotated });
      if (check.up !== target || !check.flat || !check.inside || check.ms > maxMs) { ok = false; break; }
      variantWorstMs = Math.max(variantWorstMs, check.ms);
    }
    if (!ok) { rejectedSymmetry += 1; continue; }

    throws.push({
      lane, p: input.p, q: input.q, lv: input.lv, av: input.av,
      up: res.up, ms: Math.round(variantWorstMs), land: res.land, rq: res.rest,
    });
  }

  const library: ThrowLibrary = { version: 1, generatedWith: PHYSICS, throws };
  writeFileSync(out, `${JSON.stringify(library, null, 1)}\n`, 'utf8');

  const avg = throws.reduce((s, t) => s + t.ms, 0) / Math.max(1, throws.length);
  const worst = Math.max(0, ...throws.map((t) => t.ms));
  const perLane = Array.from({ length: PHYSICS.lanes }, (_, l) => throws.filter((t) => t.lane === l).length);

  console.log(`Libreria di lanci → ${out}`);
  console.log(`  ${throws.length} lanci validi su ${attempts} tentativi`);
  console.log(`  scartati: ${rejectedSlow} lenti/in bilico, ${rejectedOut} fuori vassoio, ${rejectedSymmetry} fuori budget su una delle sei facce`);
  console.log(`  tempo medio ${avg.toFixed(0)} ms, peggiore ${worst} ms (budget ${maxMs} ms)`);
  console.log(`  per corsia: ${perLane.join(', ')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
