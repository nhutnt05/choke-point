/** Live orders as words for the loudspeaker, and as part of a link. */
import { MAX_SECONDS } from './scene.ts';
import { otherGate } from './night.ts';
import type { Order, Side, Trouble, Word } from './night.ts';

const SIDE_NAMES: Record<Side, string> = { west: 'West side', middle: 'Middle', east: 'East side', lane: 'Queue in the lane' };
const WORD_TEXT: Record<Word, string> = {
  main: 'use the main gate', south: 'use the south gate', east: 'use the east gate', wait: 'please wait where you are', back: 'please turn back',
};
export const orderText = ({ side, word }: Pick<Order, 'side' | 'word'>): string => `${SIDE_NAMES[side]}, ${WORD_TEXT[word]}.`;

const SIDE_CODES: Record<string, Side> = { l: 'lane', w: 'west', m: 'middle', e: 'east' };
const WORD_CODES: Record<string, Word> = { m: 'main', s: 'south', e: 'east', w: 'wait', b: 'back' };

/** For example "lb0.es5k": lane turn back at step 0, east side to the south gate at step 200. */
export const encodeOrders = (orders: readonly Order[]): string => orders.map((o) => o.side[0]! + o.word[0]! + o.step.toString(36)).join('.');

/** Null if any part is damaged. A night with no orders at all is the empty text. */
export function decodeOrders(text: string): Order[] | null {
  if (text === '') return [];
  const orders: Order[] = [];
  for (const part of text.split('.')) {
    const m = /^([lwme])([msewb])([0-9a-z]{1,3})$/.exec(part);
    if (!m) return null;
    const step = parseInt(m[3]!, 36);
    if (step > MAX_SECONDS * 50 || (m[1] === 'l') !== (m[2] === 'b')) return null;
    orders.push({ side: SIDE_CODES[m[1]!]!, word: WORD_CODES[m[2]!]!, step });
  }
  return orders;
}

export interface LiveLink { night: number; beat: Order[] | null }

/** Reads "#night=3&beat=…" (a challenge) or "#live=3" (a night already being played). */
export function readLive(hash: string): LiveLink | null {
  const q = new URLSearchParams(hash.replace(/^#/, '')), raw = q.get('night') ?? q.get('live') ?? '';
  if (!/^[1-9]\d{0,3}$/.test(raw)) return null;
  const beat = q.get('beat');
  return { night: Number(raw), beat: beat === null ? null : decodeOrders(beat) };
}

const SIDE_IN_TEXT = ['west side', 'middle', 'east side'] as const;

/** What was hidden, told once the night is over. */
export function troubleText(t: Trouble): string[] {
  return [
    `After ${Math.ceil(t.gateAt)} seconds a stall fell across the ${t.gate} gate. After ${Math.ceil(t.swapAt)} seconds it was cleared, and the ${otherGate(t.gate)} gate shut instead.`,
    `The ${SIDE_IN_TEXT[t.deaf]} could hardly hear you: about ${Math.round(t.follow[t.deaf] * 10)} in 10 followed an order.`,
    `After ${Math.ceil(t.rumourAt)} seconds a rumour sent the ${SIDE_IN_TEXT[t.rumour]} running for the main gate.`,
  ];
}
