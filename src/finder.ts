/**
 * Looks for the safest announcement for a venue. There are up to 512, too many to try, so it starts
 * from a few sensible ones, keeps changing one word at a time, and checks the best on fresh crowds.
 */
import { LEAVE_NOW, STAGGERS, fit, samePlan } from './announcement.ts';
import { median, rank } from './report.ts';
import { GATES } from './scene.ts';
import type { GateId, Options, Plan, Result } from './scene.ts';

export interface Job { plan: Plan; options: Options }
/** Runs every job and gives the results in the same order. */
export type RunAll = (jobs: Job[]) => Promise<Result[]>;

export interface Found {
  plan: Plan;
  /** The announcement found and "Everyone, leave now", each over the same crowds. */
  yours: Result[]; theirs: Result[];
  /** How many different announcements were tried. */
  tried: number;
}

const ROUNDS = 3;
const FINALISTS = 4;
/** Crowds used to choose between the finalists, counting the one they were found on. */
export const CROWDS_TO_CHOOSE = 5;
/** Crowds nobody has seen yet, for the result that is reported. */
export const CROWDS_TO_REPORT = 5;

const SIDES = [0, 1, 2] as const;
const key = (p: Plan): string => `${p.gates.join()}|${p.staggerSeconds}|${p.tellQueue}`;

/** A plan that never gets people out is worse than any that does. After that, the usual order. */
const better = (a: Result, b: Result): number =>
  (Number.isFinite(b.clear95) ? 1 : 0) - (Number.isFinite(a.clear95) ? 1 : 0) || rank(a, b);

const middle = (rs: readonly Result[]): Result => ({
  dangerPeak: median(rs.map((r) => r.dangerPeak)), dangerSeconds: median(rs.map((r) => r.dangerSeconds)),
  peakDensity: median(rs.map((r) => r.peakDensity)), clear95: median(rs.map((r) => r.clear95)),
});

/** People packed at once in the middle crowd. */
export const peaks = (rs: readonly Result[]): number => median(rs.map((r) => r.dangerPeak));

const openGates = (o: Options): GateId[] => GATES.filter((g) => o.widths[g] > 0);

/** Every announcement that differs from this one in a single choice. */
export function neighbours(plan: Plan, o: Options): Plan[] {
  const words: (GateId | null)[] = [null, ...openGates(o)];
  return [
    ...SIDES.flatMap((z) => words.filter((g) => g !== plan.gates[z]).map((g) => ({ ...plan, gates: plan.gates.map((old, i) => (i === z ? g : old)) as unknown as Plan['gates'] }))),
    ...STAGGERS.filter((s) => s !== plan.staggerSeconds).map((staggerSeconds) => ({ ...plan, staggerSeconds })),
    ...(o.queuePeople ? [{ ...plan, tellQueue: !plan.tellQueue }] : []),
  ];
}

/** West, middle and east sent to gates in a few obvious ways. */
function starts(): Plan[] {
  const shares: Plan['gates'][] = [['main', 'south', 'east'], ['main', 'east', 'east'], ['main', 'south', 'south'], ['south', 'south', 'east'], ['main', 'main', 'east']];
  return [LEAVE_NOW, ...shares.flatMap((gates) => [0, 25].map((staggerSeconds) => ({ gates, staggerSeconds, tellQueue: true })))];
}

export async function find(o: Options, run: RunAll, onProgress: (done: number, planned: number) => void = () => {}): Promise<Found> {
  const tried = new Map<string, { plan: Plan; first: Result }>();
  let done = 0;
  const finals = FINALISTS * (CROWDS_TO_CHOOSE - 1) + 2 * CROWDS_TO_REPORT;
  const attempt = async (plans: Plan[]): Promise<void> => {
    const fresh = new Map(plans.map((p) => fit(p, o)).filter((p) => !tried.has(key(p))).map((p) => [key(p), p]));
    const list = [...fresh.values()];
    const results = await run(list.map((plan) => ({ plan, options: o })));
    list.forEach((plan, i) => tried.set(key(plan), { plan, first: results[i]! }));
    done += list.length;
  };
  const sorted = (): { plan: Plan; first: Result }[] => [...tried.values()].sort((a, b) => better(a.first, b.first));

  onProgress(0, 60);
  await attempt(starts());
  for (let round = 0; round < ROUNDS; round++) {
    onProgress(done, done + (ROUNDS - round) * 11 + finals);
    const best = sorted()[0]!;
    await attempt(neighbours(best.plan, o));
    if (sorted()[0] === best) break;
  }

  const finalists = sorted().slice(0, FINALISTS);
  onProgress(done, done + finals);
  const more = Array.from({ length: CROWDS_TO_CHOOSE - 1 }, (_, i) => ({ ...o, seed: o.seed + 1 + i }));
  const again = await run(finalists.flatMap(({ plan }) => more.map((options) => ({ plan, options }))));
  done += again.length;
  onProgress(done, done + 2 * CROWDS_TO_REPORT);
  const best = finalists
    .map(({ plan, first }, i) => ({ plan, all: middle([first, ...again.slice(i * more.length, (i + 1) * more.length)]) }))
    .sort((a, b) => better(a.all, b.all))[0]!.plan;

  // The winner was picked because it did well on those crowds, so it is reported on others.
  const unseen = Array.from({ length: CROWDS_TO_REPORT }, (_, i) => ({ ...o, seed: o.seed + 1000 + i }));
  const same = samePlan(best, fit(LEAVE_NOW, o));
  const check = await run((same ? [best] : [best, LEAVE_NOW]).flatMap((plan) => unseen.map((options) => ({ plan, options }))));
  done += check.length;
  onProgress(done, done);
  const yours = check.slice(0, unseen.length), theirs = same ? yours : check.slice(unseen.length);
  // Longer words have to earn their place: if they pack no fewer people, the simplest announcement wins.
  const clears = (rs: readonly Result[]): boolean => Number.isFinite(middle(rs).clear95);
  if (peaks(yours) >= peaks(theirs) && (clears(theirs) || !clears(yours))) return { plan: LEAVE_NOW, yours: theirs, theirs, tried: tried.size };
  return { plan: best, yours, theirs, tried: tried.size };
}
