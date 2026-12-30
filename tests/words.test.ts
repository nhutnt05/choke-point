import { describe, expect, it } from 'vitest';
import { LEAVE_NOW, ONE_SIDE_AT_A_TIME, beatPart, challengeHash, fromHash, readChallenge, samePlan, script, toHash } from '../src/announcement.ts';
import { amount, challengeVerdict, dotChart, median, rank, verdict } from '../src/report.ts';
import { DEFAULTS } from '../src/scene.ts';
import type { Result } from '../src/scene.ts';

const result = (dangerSeconds: number): Result => ({ dangerSeconds, dangerPeak: 1, peakDensity: 6, clear95: 90 });

describe('announcement', () => {
  it('says "Everyone, leave now." when nothing else is chosen', () => {
    expect(script(LEAVE_NOW)).toEqual([{ at: 0, text: 'Everyone, leave now.' }]);
  });
  it('speaks to the east side first and the west side last', () => {
    const lines = script(ONE_SIDE_AT_A_TIME);
    expect(lines.map((l) => l.at)).toEqual([0, 25, 50]);
    expect(lines[0]!.text).toBe('East side, leave by the east gate. Queue in the lane, please turn back.');
    expect(lines[2]!.text).toBe('West side, leave by the main gate.');
  });
  it('survives a round trip through a link', () => {
    const o = { ...DEFAULTS, seed: 42, compliance: 0.35, habit: 0.6 };
    const back = fromHash(toHash(ONE_SIDE_AT_A_TIME, o), LEAVE_NOW, DEFAULTS);
    expect(samePlan(back.plan, ONE_SIDE_AT_A_TIME)).toBe(true);
    expect(back.options).toEqual(o);
  });
  it('ignores nonsense in a link', () => {
    for (const bad of ['#gates=zzz&apart=-5&queue=9&crowd=1e9&follow=abc&habit=101', '#gates=<script>', '#&&&', ''])
      expect(fromHash(bad, LEAVE_NOW, DEFAULTS)).toEqual({ plan: LEAVE_NOW, options: DEFAULTS });
  });
});

describe('report', () => {
  it('admits when the chosen announcement is not safer', () => {
    expect(verdict([result(1), result(9)], [result(5), result(5)])).toBe('Yours was safer in 1 of 2 crowds, and no safer in the other 1.');
    expect(verdict([result(5)], [result(5)])).toBe('Yours was no safer in any of the 1 crowds.');
  });
  it('does not round small amounts down to nothing', () => {
    expect(amount(0.02)).toBe('under 0.1'); expect(amount(0)).toBe('0.0'); expect(amount(41.3)).toBe('41');
  });
  it('finds the middle of odd and even lists', () => {
    expect(median([3, 1, 2])).toBe(2); expect(median([4, 1, 2, 3])).toBe(2.5);
  });
  it('draws one dot per crowd, even with no danger at all', () => {
    const svg = dotChart([result(0), result(0)], [result(0), result(60)]);
    expect(svg.match(/<circle/g)).toHaveLength(4); expect(svg).not.toContain('NaN');
  });
});

describe('challenge link', () => {
  it('carries the announcement to beat and the same crowd, but not the starting announcement', () => {
    const o = { ...DEFAULTS, seed: 42, compliance: 0.35, habit: 0.6 }, hash = challengeHash(ONE_SIDE_AT_A_TIME, o);
    expect(samePlan(readChallenge(hash)!, ONE_SIDE_AT_A_TIME)).toBe(true);
    expect(fromHash(hash, LEAVE_NOW, DEFAULTS)).toEqual({ plan: LEAVE_NOW, options: o });
  });
  it('keeps the challenge while the reader changes their own announcement', () => {
    const hash = `${toHash(LEAVE_NOW, DEFAULTS)}&${beatPart(ONE_SIDE_AT_A_TIME)}`;
    expect(samePlan(readChallenge(hash)!, ONE_SIDE_AT_A_TIME)).toBe(true);
    expect(samePlan(fromHash(hash, ONE_SIDE_AT_A_TIME, DEFAULTS).plan, LEAVE_NOW)).toBe(true);
  });
  it('is not a challenge when the link is damaged', () => {
    for (const bad of ['', '#beat=', '#beat=mse-30-1', '#beat=xyz-25-1', '#beat=mse-25-2', '#beat=<b>-25-1']) expect(readChallenge(bad)).toBeNull();
  });
  it('ranks by people at once, then total crowding, then speed', () => {
    const r = (dangerPeak: number, dangerSeconds: number, clear95: number): Result => ({ dangerPeak, dangerSeconds, clear95, peakDensity: 6 });
    expect(rank(r(2, 90, 200), r(3, 1, 90))).toBeLessThan(0);
    expect(rank(r(2, 9, 90), r(2, 8, 200))).toBeGreaterThan(0);
    expect(rank(r(2, 8, 90), r(2, 8, Infinity))).toBeLessThan(0);
    expect(rank(r(2, 8, Infinity), r(2, 8, Infinity))).toBe(0);
  });
  it('says who won and why', () => {
    const r = (dangerPeak: number, dangerSeconds: number, clear95: number): Result => ({ dangerPeak, dangerSeconds, clear95, peakDensity: 6 });
    expect(challengeVerdict(r(9, 5, 90), r(12, 5, 90))).toBe('You beat them: 9 people packed at once, against their 12.');
    expect(challengeVerdict(r(12, 9, 90), r(12, 5, 90))).toBe('Not beaten yet: 12 people at once for both, but more crowding in total.');
    expect(challengeVerdict(r(1, 5, 80), r(1, 5, 90))).toBe('You beat them: 1 person at once for both, but faster to clear.');
    expect(challengeVerdict(r(1, 5, 90), r(1, 5, 90))).toBe('A draw: exactly the same result, 1 person at once.');
  });
});
