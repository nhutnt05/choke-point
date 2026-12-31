/** Tries the search for the safest words on several venues: npm run find */
import { script } from '../src/announcement.ts';
import { find } from '../src/finder.ts';
import type { Job } from '../src/finder.ts';
import { DEFAULTS, Scene } from '../src/scene.ts';
import type { Options, Result } from '../src/scene.ts';
import { median } from '../src/report.ts';
import { pool } from './pool.ts';

const VENUES: Record<string, Partial<Options>> = {
  'the festival yard': {},
  'college fest: 600 people, no queue, south gate shut': { yardPeople: 600, queuePeople: 0, widths: { main: 3, east: 2, south: 0 } },
  'crowded, narrow main gate': { yardPeople: 1400, queuePeople: 100, widths: { main: 2, east: 3, south: 3 } },
  'both side gates shut': { yardPeople: 800, queuePeople: 0, widths: { main: 4, east: 0, south: 0 } },
};
const only = process.argv[2];
for (const [name, venue] of Object.entries(VENUES)) {
  if (only !== undefined && name !== Object.keys(VENUES)[Number(only)]) continue;
  const begun = Date.now();
  const run = (jobs: Job[]): Promise<Result[]> => pool(import.meta.url, jobs, ({ plan, options }: Job) => new Scene(plan, options).run(), 7);
  const f = await find({ ...DEFAULTS, ...venue }, run);
  const show = (rs: Result[]): string => `${median(rs.map((r) => r.dangerPeak))} at once (${rs.map((r) => r.dangerPeak).join(' ')}), ${median(rs.map((r) => r.clear95)).toFixed(0)} s`;
  console.log(`\n${name}\n  found:     ${show(f.yours)}\n  leave now: ${show(f.theirs)}\n  ${f.tried} announcements, ${((Date.now() - begun) / 1000).toFixed(0)} s\n  ${script(f.plan).map((l) => `${l.at}s ${l.text}`).join(' | ')}`);
}
