import { describe, expect, it } from 'vitest';
import { LEAVE_NOW, samePlan } from '../src/announcement.ts';
import { CROWDS_TO_REPORT, find, neighbours } from '../src/finder.ts';
import type { Job } from '../src/finder.ts';
import { DEFAULTS } from '../src/scene.ts';
import type { Options, Plan, Result } from '../src/scene.ts';

const TARGET: Plan = { staggerSeconds: 40, gates: ['south', 'east', 'main'], tellQueue: false };
/** A pretend simulation in which each choice that differs from the target packs ten more people. */
const distance = (p: Plan): number => p.gates.filter((g, i) => g !== TARGET.gates[i]).length + Number(p.staggerSeconds !== 40) + Number(p.tellQueue);
const fake = (score: (j: Job) => number, clear95 = 90) => {
  const jobs: Job[] = [];
  return { jobs, run: async (js: Job[]): Promise<Result[]> => { jobs.push(...js); return js.map((j) => ({ dangerPeak: score(j), dangerSeconds: score(j), peakDensity: 6, clear95 })); } };
};

describe('finder', () => {
  it('gets closer to the best announcement with every round and tries far fewer than all of them', async () => {
    const { jobs, run } = fake((j) => 10 * distance(j.plan));
    const f = await find(DEFAULTS, run);
    expect(distance(f.plan)).toBeLessThanOrEqual(1);
    expect(jobs.length).toBeLessThan(100);
  });

  it('reports the winner on crowds that were not used to choose it', async () => {
    const { jobs, run } = fake((j) => 10 * distance(j.plan));
    const f = await find(DEFAULTS, run);
    const reported = jobs.slice(-2 * CROWDS_TO_REPORT), before = jobs.slice(0, -2 * CROWDS_TO_REPORT);
    const seen = new Set(before.map((j) => j.options.seed));
    expect(reported.some((j) => seen.has(j.options.seed))).toBe(false);
    expect(reported.slice(CROWDS_TO_REPORT).every((j) => samePlan(j.plan, LEAVE_NOW))).toBe(true);
    expect(f.yours).toHaveLength(CROWDS_TO_REPORT); expect(f.theirs).toHaveLength(CROWDS_TO_REPORT);
  });

  it('never names a shut gate or an empty lane', async () => {
    const o: Options = { ...DEFAULTS, queuePeople: 0, widths: { main: 3, east: 0, south: 0 } };
    const { jobs, run } = fake((j) => distance(j.plan));
    await find(o, run);
    for (const { plan } of jobs) { expect(plan.tellQueue).toBe(false); for (const g of plan.gates) expect([null, 'main']).toContain(g); }
    expect(neighbours(LEAVE_NOW, o)).toHaveLength(6);
  });

  it('does not run the same announcement twice on the first crowd', async () => {
    const { jobs, run } = fake((j) => 10 * distance(j.plan));
    await find(DEFAULTS, run);
    const first = jobs.filter((j) => j.options.seed === DEFAULTS.seed).map((j) => JSON.stringify(j.plan));
    expect(new Set(first).size).toBe(first.length);
  });

  it('keeps to the simplest announcement when longer words pack no fewer people', async () => {
    const { run } = fake(() => 0);
    expect((await find(DEFAULTS, run)).plan).toEqual(LEAVE_NOW);
  });

  it('prefers a plan that empties the yard to one that never does', async () => {
    const run = async (js: Job[]): Promise<Result[]> => js.map(({ plan }) =>
      ({ dangerPeak: plan.gates[0] === 'main' ? 9 : 0, dangerSeconds: 0, peakDensity: 6, clear95: plan.gates[0] === 'main' ? 120 : Infinity }));
    expect((await find(DEFAULTS, run)).plan.gates[0]).toBe('main');
  });
});
