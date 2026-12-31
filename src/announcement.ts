/** Turns a plan into the words read over the loudspeaker, and into a link that can be shared. */
import { DEFAULTS, GATES, LIMITS } from './scene.ts';
import type { GateId, Options, Plan, Widths } from './scene.ts';

export const LEAVE_NOW: Plan = { staggerSeconds: 0, gates: [null, null, null], tellQueue: false };
export const ONE_SIDE_AT_A_TIME: Plan = { staggerSeconds: 25, gates: ['main', 'south', 'east'], tellQueue: true };
export const STAGGERS = [0, 15, 25, 40] as const;

const GATE_NAMES: Record<GateId, string> = { main: 'the main gate', east: 'the east gate', south: 'the south gate' };
const SIDES = ['West side', 'Middle', 'East side'] as const;
/** The order the zones are spoken to: east first, west last. */
const ORDER = [2, 1, 0] as const;

export function samePlan(a: Plan, b: Plan): boolean {
  return a.staggerSeconds === b.staggerSeconds && a.tellQueue === b.tellQueue && a.gates.every((g, i) => g === b.gates[i]);
}

/** The same announcement without what the venue does not have: a shut gate, or a queue in the lane. */
export function fit(plan: Plan, o: Options): Plan {
  const gates = plan.gates.map((g) => (g && o.widths[g] ? g : null)) as unknown as Plan['gates'];
  return { ...plan, gates, tellQueue: plan.tellQueue && o.queuePeople > 0 };
}

export interface Line { at: number; text: string }

/** What is said, and how many seconds after the first announcement. */
export function script(plan: Plan): Line[] {
  const queue = plan.tellQueue ? ' Queue in the lane, please turn back.' : '';
  const leave = (z: number): string => {
    const gate = plan.gates[z];
    return `${SIDES[z]}, leave ${gate ? `by ${GATE_NAMES[gate]}` : 'now'}.`;
  };
  if (plan.staggerSeconds > 0) return ORDER.map((z, k) => ({ at: k * plan.staggerSeconds, text: leave(z) + (k === 0 ? queue : '') }));
  const text = plan.gates.every((g) => g === null) ? 'Everyone, leave now.' : ORDER.map(leave).join(' ');
  return [{ at: 0, text: text + queue }];
}

/** Counted from the first message, so that nobody adds the times up. */
export const when = (at: number): string => (at ? `${at} seconds after you start` : 'Straight away');

const GATE_CODES: Record<string, GateId | null> = { a: null, m: 'main', s: 'south', e: 'east' };
const codeOf = (g: GateId | null): string => (g === null ? 'a' : g[0]!);

export function toHash(plan: Plan, o: Options): string {
  return `#gates=${plan.gates.map(codeOf).join('')}&apart=${plan.staggerSeconds}&queue=${plan.tellQueue ? 1 : 0}`
    + `&crowd=${o.seed}&follow=${Math.round(o.compliance * 100)}&habit=${Math.round(o.habit * 100)}${venuePart(o)}`;
}

/** Whether this is somebody's own venue, not the festival yard the page starts with. */
export const ownVenue = (o: Options): boolean =>
  o.yardPeople !== DEFAULTS.yardPeople || o.queuePeople !== DEFAULTS.queuePeople || GATES.some((g) => o.widths[g] !== DEFAULTS.widths[g]);

/** For example "&yard=600&lane=0&doors=30-0-24": people, then the main, east and south gate in tenths of a metre. */
const venuePart = (o: Options): string =>
  (ownVenue(o) ? `&yard=${o.yardPeople}&lane=${o.queuePeople}&doors=${GATES.map((g) => Math.round(o.widths[g] * 10)).join('-')}` : '');

function readWidths(raw: string | null, fallback: Widths): Widths {
  const m = /^(\d{1,2})-(\d{1,2})-(\d{1,2})$/.exec(raw ?? '');
  if (!m) return fallback;
  const [main, east, south] = m.slice(1).map((v) => Number(v) / 10) as [number, number, number];
  const { main: mains, side } = LIMITS.widths as { main: readonly number[]; side: readonly number[] };
  return mains.includes(main) && side.includes(east) && side.includes(south) ? { main, east, south } : fallback;
}

/** A challenge carries the announcement to beat, not its score: the other browser runs it again to get the score. */
export function challengeHash(beat: Plan, o: Options): string {
  return `#${beatPart(beat)}&crowd=${o.seed}&follow=${Math.round(o.compliance * 100)}&habit=${Math.round(o.habit * 100)}${venuePart(o)}`;
}

export const beatPart = (p: Plan): string => `beat=${p.gates.map(codeOf).join('')}-${p.staggerSeconds}-${p.tellQueue ? 1 : 0}`;

/** The announcement to beat, or null if the link is not a challenge. */
export function readChallenge(hash: string): Plan | null {
  const m = /^([amse]{3})-(\d{1,2})-([01])$/.exec(new URLSearchParams(hash.replace(/^#/, '')).get('beat') ?? '');
  if (!m || !(STAGGERS as readonly number[]).includes(Number(m[2]))) return null;
  return { gates: gatesFrom(m[1]!), staggerSeconds: Number(m[2]), tellQueue: m[3] === '1' };
}

const gatesFrom = (codes: string): Plan['gates'] => [...codes].map((c) => GATE_CODES[c]!) as [GateId | null, GateId | null, GateId | null];

/** Reads a shared link. Anything missing or out of range falls back to the given values. */
export function fromHash(hash: string, plan: Plan, o: Options): { plan: Plan; options: Options } {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const whole = (key: string, min: number, max: number, fallback: number): number => {
    const raw = q.get(key);
    const v = raw !== null && /^\d{1,6}$/.test(raw) ? Number(raw) : NaN;
    return v >= min && v <= max ? v : fallback;
  };
  const codes = q.get('gates') ?? '';
  const gates = /^[amse]{3}$/.test(codes) ? gatesFrom(codes) : plan.gates;
  const apart = whole('apart', 0, 40, plan.staggerSeconds);
  const options: Options = {
    seed: whole('crowd', 1, 999999, o.seed),
    compliance: whole('follow', 0, 100, Math.round(o.compliance * 100)) / 100,
    habit: whole('habit', 0, 100, Math.round(o.habit * 100)) / 100,
    yardPeople: whole('yard', ...LIMITS.yard, o.yardPeople),
    queuePeople: whole('lane', ...LIMITS.lane, o.queuePeople),
    widths: readWidths(q.get('doors'), o.widths),
  };
  return {
    plan: fit({
      gates,
      staggerSeconds: (STAGGERS as readonly number[]).includes(apart) ? apart : plan.staggerSeconds,
      tellQueue: whole('queue', 0, 1, plan.tellQueue ? 1 : 0) === 1,
    }, options),
    options,
  };
}
