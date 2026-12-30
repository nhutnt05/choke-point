/** Go/no-go check: does the announcement change the outcome, and does that survive weaker assumptions? */
import { DEFAULTS, PRESETS, Scene } from '../src/scene.ts';
import type { Options, Result } from '../src/scene.ts';
import { pool } from './pool.ts';

type Job = { name: string; options: Options };
const run = ({ name, options }: Job): Result => new Scene(PRESETS[name]!, options).run();
const seeds = Number(process.argv[2] ?? 8);
const compliances = (process.argv[3] ?? '0.8').split(',').map(Number);
const habits = (process.argv[4] ?? '0.75').split(',').map(Number);
const names = Object.keys(PRESETS);
const cases = compliances.flatMap((compliance) => habits.map((habit) => ({ compliance, habit })));
const jobs = cases.flatMap((c) => names.flatMap((name) => Array.from({ length: seeds }, (_, s): Job => ({ name, options: { ...DEFAULTS, ...c, seed: s + 1 } }))));
const started = Date.now();
const results = await pool(import.meta.url, jobs, run);
const stats = (v: number[]): string => {
  const s = [...v].sort((a, b) => a - b);
  const f = (q: number): string => s[Math.min(s.length - 1, Math.floor(q * s.length))]!.toFixed(0);
  return `${f(0.5)} [${f(0)}-${f(1)}]`;
};
cases.forEach((c, k) => {
  console.log(`\ncompliance ${c.compliance}, habit ${c.habit}, ${seeds} random crowds: median [min-max]`);
  names.forEach((name, m) => {
    const r = results.slice((k * names.length + m) * seeds, (k * names.length + m + 1) * seeds);
    console.log(name.padEnd(30), `danger person-s ${stats(r.map((x) => x.dangerSeconds))}`.padEnd(40),
      `most at once ${stats(r.map((x) => x.dangerPeak))}`.padEnd(32), `95% out ${stats(r.map((x) => x.clear95))} s`);
  });
});
console.log(`\n${jobs.length} runs in ${((Date.now() - started) / 1000).toFixed(1)} s`);
