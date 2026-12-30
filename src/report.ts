/** Turns results into words and into the small dot chart. */
import type { Result, Scene } from './scene.ts';
import { MAP } from './scene.ts';

export const minutes = (r: Result): number => r.dangerSeconds / 60;

const LANDMARKS = [
  ['the main gate', 0, 13], ['the east gate', 44, 13], ['the south gate', 25.8, 0],
  ['the lane', -12, 13], ['the front of the pavilion', 22, 17], ['the middle of the yard', 22, 9],
] as const;

/** The landmark nearest the square metre with the most dangerous crowding, or null if there was none. */
export function worstSpot(scene: Pick<Scene, 'heat'>): string | null {
  let best = 0, at = -1;
  scene.heat.forEach((v, i) => { if (v > best) { best = v; at = i; } });
  if (at < 0) return null;
  const x = MAP.x0 + (at % MAP.w) + 0.5, y = MAP.y0 + Math.floor(at / MAP.w) + 0.5;
  return [...LANDMARKS].sort((a, b) => Math.hypot(a[1] - x, a[2] - y) - Math.hypot(b[1] - x, b[2] - y))[0]![0];
}

export const median = (v: readonly number[]): number => {
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

export const amount = (min: number): string => (min > 0 && min < 0.1 ? 'under 0.1' : min < 10 ? min.toFixed(1) : min.toFixed(0));

export const people = (n: number): string => (n === 1 ? '1 person' : `${n} people`);

/** Below 0 if a is the better result: fewest people packed at once, then least crowding in total, then fastest. */
export function rank(a: Result, b: Result): number {
  if (a.dangerPeak !== b.dangerPeak) return a.dangerPeak - b.dangerPeak;
  if (Math.abs(a.dangerSeconds - b.dangerSeconds) > 1e-6) return a.dangerSeconds - b.dangerSeconds;
  return a.clear95 === b.clear95 ? 0 : a.clear95 - b.clear95;
}

/** One line on who won a challenge, and by what. */
export function challengeVerdict(mine: Result, theirs: Result): string {
  const r = rank(mine, theirs);
  if (r === 0) return `A draw: exactly the same result, ${people(mine.dangerPeak)} at once.`;
  const by = mine.dangerPeak !== theirs.dangerPeak ? `${people(mine.dangerPeak)} packed at once, against their ${theirs.dangerPeak}`
    : `${people(mine.dangerPeak)} at once for both, but ${mine.dangerSeconds !== theirs.dangerSeconds ? `${r < 0 ? 'less' : 'more'} crowding in total` : `${r < 0 ? 'faster' : 'slower'} to clear`}`;
  return `${r < 0 ? 'You beat them' : 'Not beaten yet'}: ${by}.`;
}

/** One sentence on how the two announcements compare over the same random crowds. */
export function verdict(yours: readonly Result[], theirs: readonly Result[]): string {
  const n = yours.length;
  const safer = yours.filter((r, i) => r.dangerSeconds < theirs[i]!.dangerSeconds).length;
  if (safer === n) return `Yours was safer in all ${n} crowds.`;
  if (safer === 0) return `Yours was no safer in any of the ${n} crowds.`;
  return `Yours was safer in ${safer} of ${n} crowds, and no safer in the other ${n - safer}.`;
}

/** Two rows of dots on one axis: each dot is one random crowd. */
export function dotChart(yours: readonly Result[], theirs: readonly Result[]): string {
  const W = 520, H = 132, L = 8, R = 12;
  const max = Math.max(1, ...yours.map(minutes), ...theirs.map(minutes));
  const step = [1, 2, 5, 10, 20, 50, 100, 200].find((s) => max / s <= 5) ?? 500;
  const top = Math.ceil(max / step) * step;
  const x = (v: number): number => L + (v / top) * (W - L - R);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const row = (rs: readonly Result[], y: number, cls: string, name: string): string =>
    `<text x="${L}" y="${y - 15}" class="row">${name}</text>`
    + rs.map((r, i) => `<circle class="${cls}" cx="${x(minutes(r)).toFixed(1)}" cy="${y + ((i * 7) % 5 - 2) * 2.2}" r="4.5">`
      + `<title>Crowd ${i + 1}: ${amount(minutes(r))} minutes, ${r.dangerPeak} people at once</title></circle>`).join('')
    + `<line class="mid ${cls}" x1="${x(median(rs.map(minutes)))}" x2="${x(median(rs.map(minutes)))}" y1="${y - 10}" y2="${y + 10}"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Minutes of dangerous crowding in each random crowd. Median: yours ${amount(median(yours.map(minutes)))}, Everyone leave now ${amount(median(theirs.map(minutes)))}.">`
    + ticks.map((t) => `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="20" y2="108"/><text class="tick" x="${x(t)}" y="124" text-anchor="${t === 0 ? 'start' : t === top ? 'end' : 'middle'}">${t}${t === top ? ' min' : ''}</text>`).join('')
    + row(yours, 36, 'yours', 'Yours') + row(theirs, 90, 'theirs', '“Everyone, leave now”') + '</svg>';
}
