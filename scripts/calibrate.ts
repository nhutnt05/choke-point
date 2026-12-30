/**
 * Compares the model with the bottleneck experiment and writes src/calibration.json.
 * Add --search to try 40 other physics settings and list the closest.
 */
import { writeFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { MEASURED, specificFlow } from '../src/bottleneck.ts';
import { PHYSICS } from '../src/crowd.ts';
import type { Physics } from '../src/crowd.ts';
import { pool } from './pool.ts';

type Job = { width: number; seed: number; physics: Physics };
const search = process.argv.includes('--search');
const SEEDS = search ? 4 : 20;
const candidates: Physics[] = [PHYSICS];
if (search) for (const repulsion of [100, 200, 400, 1000, 2000]) for (const r of [0.17, 0.19, 0.21, 0.23]) for (const friction of [0.2, 0.5])
  candidates.push({ repulsion, radius: [r, +(r + 0.05).toFixed(2)], friction });

const jobs = candidates.flatMap((physics) => MEASURED.flatMap(({ width }) =>
  Array.from({ length: SEEDS }, (_, s): Job => ({ width, seed: s + 1, physics }))));
const flows = await pool(import.meta.url, jobs, (j: Job) => specificFlow(j.width, j.seed, j.physics));
const rows = candidates.map((physics, c) => {
  const mean = MEASURED.map((_, w) => {
    const from = (c * MEASURED.length + w) * SEEDS;
    return flows.slice(from, from + SEEDS).reduce((a, b) => a + b, 0) / SEEDS;
  });
  return { physics, mean, rms: Math.sqrt(mean.reduce((s, m, w) => s + (m - MEASURED[w]!.flow) ** 2, 0) / mean.length) };
});

if (isMainThread) {
  console.log(`measured            ${MEASURED.map((m) => m.flow.toFixed(2)).join('  ')}`);
  for (const r of [rows[0]!, ...rows.slice(1).sort((a, b) => a.rms - b.rms).slice(0, 10)])
    console.log(`error ${r.rms.toFixed(2)}          ${r.mean.map((m) => m.toFixed(2)).join('  ')}  ${JSON.stringify(r.physics)}`);
  const table = MEASURED.map((m, w) => ({ width: m.width, measured: m.flow, simulated: +rows[0]!.mean[w]!.toFixed(2) }));
  if (!search) writeFileSync(new URL('../src/calibration.json', import.meta.url), JSON.stringify(table, null, 2) + '\n');
}
