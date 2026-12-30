/** Turns a plan into the words read over the loudspeaker, and into a link that can be shared. */
import type { GateId, Options, Plan } from './scene.ts';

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

const GATE_CODES: Record<string, GateId | null> = { a: null, m: 'main', s: 'south', e: 'east' };
const codeOf = (g: GateId | null): string => (g === null ? 'a' : g[0]!);

export function toHash(plan: Plan, o: Options): string {
  return `#gates=${plan.gates.map(codeOf).join('')}&apart=${plan.staggerSeconds}&queue=${plan.tellQueue ? 1 : 0}`
    + `&crowd=${o.seed}&follow=${Math.round(o.compliance * 100)}&habit=${Math.round(o.habit * 100)}`;
}

/** A challenge carries the announcement to beat, not its score: the other browser runs it again to get the score. */
export function challengeHash(beat: Plan, o: Options): string {
  return `#${beatPart(beat)}&crowd=${o.seed}&follow=${Math.round(o.compliance * 100)}&habit=${Math.round(o.habit * 100)}`;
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
  return {
    plan: {
      gates,
      staggerSeconds: (STAGGERS as readonly number[]).includes(apart) ? apart : plan.staggerSeconds,
      tellQueue: whole('queue', 0, 1, plan.tellQueue ? 1 : 0) === 1,
    },
    options: {
      ...o,
      seed: whole('crowd', 1, 999999, o.seed),
      compliance: whole('follow', 0, 100, Math.round(o.compliance * 100)) / 100,
      habit: whole('habit', 0, 100, Math.round(o.habit * 100)) / 100,
    },
  };
}
