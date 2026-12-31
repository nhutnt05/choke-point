import { describe, expect, it } from 'vitest';
import { LEAVE_NOW, ONE_SIDE_AT_A_TIME, challengeHash, fit, fromHash, ownVenue, readChallenge, toHash } from '../src/announcement.ts';
import { cardText } from '../src/card.ts';
import { DEFAULTS, LIMITS, Scene, fences } from '../src/scene.ts';
import type { Options } from '../src/scene.ts';

const small: Options = { ...DEFAULTS, yardPeople: 300, queuePeople: 0, widths: { main: 1.5, east: 0, south: 4 } };

describe('own venue', () => {
  it('leaves the festival yard exactly as it was', () => {
    expect(fences(DEFAULTS.widths)).toEqual([
      [0, 0, 0, 11.5], [0, 14.5, 0, 26], [0, 26, 44, 26], [44, 26, 44, 14.5], [44, 11.5, 44, 0],
      [44, 0, 27, 0], [24.6, 0, 0, 0], [-26, 10.5, 0, 10.5], [-26, 15.5, 0, 15.5],
      [24.6, 0, 24.6, -3], [27, 0, 27, -3], [44, 11.5, 47, 11.5], [44, 14.5, 47, 14.5],
    ]);
    expect(new Scene(LEAVE_NOW, DEFAULTS).run()).toMatchObject({ dangerPeak: 157, dangerSeconds: expect.closeTo(2337.2, 5) as number });
  });

  it('lets nobody through a shut gate, and everybody out by the others', () => {
    const s = new Scene({ staggerSeconds: 0, gates: ['east', 'east', 'east'], tellQueue: false }, small);
    let through = 0;
    while (!s.finished) { s.step(); for (let i = 0; i < s.crowd.n; i++) if (s.crowd.x[i]! > 44) through++; }
    expect(through).toBe(0);
    expect(s.clear95).toBeLessThan(Infinity);
  });

  it('ignores a shut gate and an empty lane in an announcement', () => {
    expect(fit(ONE_SIDE_AT_A_TIME, small)).toEqual({ staggerSeconds: 25, gates: ['main', 'south', null], tellQueue: false });
    expect(fit(ONE_SIDE_AT_A_TIME, DEFAULTS)).toEqual(ONE_SIDE_AT_A_TIME);
  });

  it('fits the largest crowd without anybody starting in danger', () => {
    const s = new Scene(LEAVE_NOW, { ...DEFAULTS, yardPeople: LIMITS.yard[1], queuePeople: LIMITS.lane[1] });
    for (let k = 0; k < 10; k++) s.crowd.step();
    expect(s.crowd.dangerNow).toBe(0);
  });

  it('travels in links, and only when it is not the festival yard', () => {
    expect(ownVenue(DEFAULTS)).toBe(false); expect(toHash(LEAVE_NOW, DEFAULTS)).not.toContain('doors');
    expect(ownVenue(small)).toBe(true);
    expect(fromHash(toHash(LEAVE_NOW, small), LEAVE_NOW, DEFAULTS).options).toEqual(small);
    const dare = challengeHash(LEAVE_NOW, small);
    expect(fromHash(dare, LEAVE_NOW, DEFAULTS).options).toEqual(small); expect(readChallenge(dare)).toEqual(LEAVE_NOW);
  });

  it('refuses a venue that is out of range', () => {
    for (const bad of ['#yard=99999&lane=900&doors=0-30-24', '#yard=5&doors=30-31-24', '#doors=<b>', '#doors=30-30'])
      expect(fromHash(bad, LEAVE_NOW, DEFAULTS).options).toEqual(DEFAULTS);
  });
});

describe('announcement card', () => {
  it('says who hears what, when, and which gates must be open', () => {
    const text = cardText({ plan: fit(ONE_SIDE_AT_A_TIME, small), options: small, evidence: 'Evidence.' }, 'Spring fest');
    expect(text.split('\n')).toEqual([
      'Spring fest: if heavy rain starts, read this out.',
      'Straight away: “East side, leave now.”',
      '25 seconds after you start: “Middle, leave by the south gate.”',
      '50 seconds after you start: “West side, leave by the main gate.”',
      'First check that these gates are open: main gate (1.5\u00a0m), south gate (4\u00a0m).',
      'Planned for 300 people in the yard. Evidence.',
      'A simulation of a made-up yard, not a safety certificate. Check the plan with whoever is responsible for safety.',
    ]);
  });
});
