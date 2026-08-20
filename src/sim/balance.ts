/**
 * Bilanciamento (§13).
 *
 * Esegue N run col bot ed esporta un CSV. La regola di lettura non è
 * "nerfa i picchi": è **gatekeeping**. Un loop che richiede 3 pezzi specifici
 * va benissimo che faccia 10.000 danni — lo vedi una run su quaranta e quel
 * giorno lo racconti a qualcuno. Un loop che parte con 2 pezzi comuni si
 * sposta più in alto nella rarità, non si indebolisce.
 *
 *   npm run sim -- --runs 50000 --out out/balance.csv
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { RunResult, Strategy } from './bot';

/**
 * I worker partono senza gli hook di tsx: li registriamo a mano, poi
 * importiamo il core in modo dinamico. In un build compilato il register
 * fallisce e non serve — per questo è in un try.
 */
async function loadCore() {
  if (!isMainThread) {
    try {
      const tsx = await import('tsx/esm/api');
      tsx.register();
    } catch {
      /* già compilato: nessun hook da registrare */
    }
  }
  const [bot, heroes, relics] = await Promise.all([
    import('./bot'),
    import('../core/heroes'),
    import('../core/relics'),
  ]);
  return { ...bot, HERO_LIST: heroes.HERO_LIST, RELICS: relics.RELICS };
}

type Core = Awaited<ReturnType<typeof loadCore>>;

interface Job {
  from: number;
  to: number;
  heroes: string[];
  strategies: Strategy[];
}

function runJob(core: Core, job: Job): RunResult[] {
  const out: RunResult[] = [];
  for (let seed = job.from; seed < job.to; seed++) {
    const heroId = job.heroes[seed % job.heroes.length];
    const strategy = job.strategies[Math.floor(seed / job.heroes.length) % job.strategies.length];
    out.push(core.playRun({ heroId, seed, strategy }));
  }
  return out;
}

// ─────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────

interface Args {
  runs: number;
  out: string;
  workers: number;
  heroes: string[];
  strategies: Strategy[];
}

function parseArgs(core: Core, argv: string[]): Args {
  const get = (flag: string, fallback: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
  };
  return {
    runs: Number(get('--runs', '50000')),
    out: get('--out', 'out/balance.csv'),
    workers: Number(get('--workers', String(Math.max(1, cpus().length)))),
    heroes: get('--heroes', core.HERO_LIST.map((h) => h.id).join(',')).split(','),
    strategies: get('--strategies', core.STRATEGIES.join(',')).split(',') as Strategy[],
  };
}

async function parallel(core: Core, args: Args): Promise<RunResult[]> {
  if (args.workers <= 1) {
    return runJob(core, { from: 0, to: args.runs, heroes: args.heroes, strategies: args.strategies });
  }
  const chunk = Math.ceil(args.runs / args.workers);
  const jobs: Job[] = [];
  for (let i = 0; i < args.workers; i++) {
    const from = i * chunk;
    const to = Math.min(args.runs, from + chunk);
    if (from < to) jobs.push({ from, to, heroes: args.heroes, strategies: args.strategies });
  }

  const results = await Promise.all(
    jobs.map(
      (job) =>
        new Promise<RunResult[]>((resolve, reject) => {
          const worker = new Worker(new URL(import.meta.url), { workerData: job });
          worker.once('message', (msg: RunResult[]) => { resolve(msg); worker.terminate(); });
          worker.once('error', reject);
        }),
    ),
  );
  return results.flat();
}

// ─────────────────────────────────────────────────────────────
// CSV
// ─────────────────────────────────────────────────────────────

const COLUMNS = [
  'seed', 'hero', 'strategy', 'won', 'fightsWon', 'floorReached', 'turns',
  'totalDamage', 'damagePerTurn', 'biggestHit', 'chainCaps', 'overflow',
  'level', 'maxHp', 'diceCount', 'relics', 'evolutions', 'killedBy',
] as const;

function toCsv(rows: RunResult[]): string {
  const lines = [COLUMNS.join(',')];
  for (const r of rows) {
    lines.push([
      r.seed, r.heroId, r.strategy, r.won ? 1 : 0, r.fightsWon, r.floorReached, r.turns,
      Math.round(r.totalDamage), r.damagePerTurn.toFixed(2), Math.round(r.biggestHit),
      r.chainCaps, r.overflow ? 1 : 0, r.level, r.maxHp, r.diceCount,
      `"${r.relics.join('|')}"`, `"${r.evolutions.join('|')}"`, `"${r.killedBy}"`,
    ].join(','));
  }
  return lines.join('\n');
}

// ─────────────────────────────────────────────────────────────
// Lettura dei dati
// ─────────────────────────────────────────────────────────────

function pct(rows: number[], p: number): number {
  if (rows.length === 0) return 0;
  const sorted = rows.slice().sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
}

function rate(rows: RunResult[]): string {
  if (rows.length === 0) return '—';
  return `${((rows.filter((r) => r.won).length / rows.length) * 100).toFixed(1)}%`;
}

function report(core: Core, rows: RunResult[], args: Args): string {
  const out: string[] = [];
  const line = (s = '') => out.push(s);

  line('═'.repeat(72));
  line(`  DICE & DUNGEON — bilanciamento su ${rows.length} run`);
  line('═'.repeat(72));
  line();

  line('── Win rate per eroe ───────────────────────────────────────');
  for (const h of args.heroes) {
    const sub = rows.filter((r) => r.heroId === h);
    const avgFights = sub.reduce((s, r) => s + r.fightsWon, 0) / Math.max(1, sub.length);
    line(`  ${h.padEnd(12)} ${rate(sub).padStart(7)}   fight vinti medi ${avgFights.toFixed(1)}/18   (${sub.length} run)`);
  }
  line();

  line('── Win rate per strategia ──────────────────────────────────');
  for (const s of args.strategies) {
    const sub = rows.filter((r) => r.strategy === s);
    line(`  ${s.padEnd(12)} ${rate(sub).padStart(7)}   (${sub.length} run)`);
  }
  line();

  line('── Durata ──────────────────────────────────────────────────');
  const turns = rows.map((r) => r.turns);
  const perFight = rows.filter((r) => r.fightsWon > 0).map((r) => r.turns / r.fightsWon);
  line(`  turni per run       mediana ${pct(turns, 0.5)}   p90 ${pct(turns, 0.9)}`);
  line(`  turni per fight     mediana ${pct(perFight, 0.5).toFixed(1)}   p90 ${pct(perFight, 0.9).toFixed(1)}`);
  line();

  line('── Danno per turno ─────────────────────────────────────────');
  const dpt = rows.map((r) => r.damagePerTurn);
  for (const p of [0.1, 0.5, 0.9, 0.99, 1]) {
    line(`  p${String(Math.round(p * 100)).padStart(3)}  ${pct(dpt, p).toFixed(1)}`);
  }
  const hits = rows.map((r) => r.biggestHit);
  line(`  colpo più grosso    mediana ${pct(hits, 0.5)}   p99 ${pct(hits, 0.99)}   max ${Math.max(0, ...hits)}`);
  line();

  line('── Gatekeeping: dove esce la roba grossa ───────────────────');
  const capped = rows.filter((r) => r.chainCaps > 0);
  line(`  run che toccano MAX_CHAIN: ${capped.length} (${((capped.length / rows.length) * 100).toFixed(2)}%)`);
  if (capped.length > 0) {
    const combos = new Map<string, number>();
    for (const r of capped) {
      const key = r.relics.slice().sort().join('+') || '(nessuna reliquia)';
      combos.set(key, (combos.get(key) ?? 0) + 1);
    }
    [...combos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
      .forEach(([k, v]) => line(`    ${String(v).padStart(5)} × ${k}`));
  }
  const overflowed = rows.filter((r) => r.overflow);
  line(`  run che sfondano MAX_SAFE_INTEGER: ${overflowed.length}`);
  line();

  line('── Reliquie: lift sul win rate ─────────────────────────────');
  line('   (positivo = compare più spesso nelle run vinte che nel totale)');
  const baseline = rows.filter((r) => r.won).length / Math.max(1, rows.length);
  const relicRows: { id: string; seen: number; win: number }[] = [];
  for (const id of Object.keys(core.RELICS)) {
    const sub = rows.filter((r) => r.relics.includes(id));
    if (sub.length < 20) continue;
    relicRows.push({ id, seen: sub.length, win: sub.filter((r) => r.won).length / sub.length });
  }
  relicRows.sort((a, b) => b.win - a.win);
  for (const r of relicRows) {
    const lift = (r.win - baseline) * 100;
    const bar = lift >= 0 ? '▲'.repeat(Math.min(12, Math.round(lift / 2))) : '▼'.repeat(Math.min(12, Math.round(-lift / 2)));
    line(`  ${(core.RELICS[r.id]?.name ?? r.id).padEnd(22)} ${(r.win * 100).toFixed(1).padStart(5)}%  ${lift >= 0 ? '+' : ''}${lift.toFixed(1).padStart(5)}  n=${String(r.seen).padStart(5)} ${bar}`);
  }
  line();

  line('── Dove si muore ───────────────────────────────────────────');
  const deaths = new Map<string, number>();
  for (const r of rows) {
    if (r.won || !r.killedBy) continue;
    deaths.set(r.killedBy, (deaths.get(r.killedBy) ?? 0) + 1);
  }
  [...deaths.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
    .forEach(([k, v]) => line(`  ${String(v).padStart(6)} × ${k}`));
  line();

  return out.join('\n');
}

async function main(): Promise<void> {
  const core = await loadCore();
  const args = parseArgs(core, process.argv.slice(2));
  const t0 = Date.now();
  const rows = await parallel(core, args);
  const elapsed = (Date.now() - t0) / 1000;

  mkdirSync(dirname(args.out), { recursive: true });
  writeFileSync(args.out, toCsv(rows), 'utf8');

  console.log(report(core, rows, args));
  console.log(`${rows.length} run in ${elapsed.toFixed(1)}s su ${args.workers} thread → ${args.out}`);
}

async function worker(): Promise<void> {
  const core = await loadCore();
  parentPort!.postMessage(runJob(core, workerData as Job));
}

if (isMainThread) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else {
  worker().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
