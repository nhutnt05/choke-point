import { describe, expect, it } from 'vitest';
import { LEAVE_NOW, ONE_SIDE_AT_A_TIME } from '../src/announcement.ts';
import { DEFAULTS, Scene } from '../src/scene.ts';

const inPavilion = (x: number, y: number): boolean => x > 16 && x < 28 && y > 18 && y < 24;

describe('festival yard', () => {
  it('gives the same result for the same crowd and announcement', () => {
    const o = { ...DEFAULTS, yardPeople: 300, queuePeople: 60 };
    expect(new Scene(LEAVE_NOW, o).run()).toEqual(new Scene(LEAVE_NOW, o).run());
  });

  it('starts both announcements from exactly the same crowd', () => {
    const a = new Scene(LEAVE_NOW, DEFAULTS).crowd, b = new Scene(ONE_SIDE_AT_A_TIME, DEFAULTS).crowd;
    expect(a.x).toEqual(b.x); expect(a.y).toEqual(b.y); expect(a.speed).toEqual(b.speed);
  });

  it('starts nobody in danger, and nobody inside a wall or the pavilion', () => {
    const c = new Scene(LEAVE_NOW, DEFAULTS).crowd;
    for (let i = 0; i < c.n; i++) expect(inPavilion(c.x[i]!, c.y[i]!)).toBe(false);
    for (let k = 0; k < 10; k++) c.step();
    expect(c.dangerNow).toBe(0);
  });

  it('never squeezes anyone through a wall, even in the worst crush', () => {
    const s = new Scene(LEAVE_NOW, DEFAULTS);
    let escaped = 0;
    while (!s.finished) {
      s.step();
      for (let i = 0; i < s.crowd.n; i++) {
        if (s.crowd.out[i]) continue;
        const x = s.crowd.x[i]!, y = s.crowd.y[i]!;
        const inYard = x >= 0 && x <= 44 && y >= 0 && y <= 26 && !inPavilion(x, y);
        const inLane = x < 0 && y > 10.5 && y < 15.5;
        const outsideGate = (x > 44 && Math.abs(y - 13) < 1.5) || (y < 0 && Math.abs(x - 25.8) < 1.2);
        if (!inYard && !inLane && !outsideGate) escaped++;
      }
    }
    expect(escaped).toBe(0);
  });

  it('puts the danger map and the danger total in agreement', () => {
    const s = new Scene(LEAVE_NOW, DEFAULTS);
    const { dangerSeconds } = s.run();
    expect(s.heat.reduce((a, b) => a + b, 0)).toBeCloseTo(dangerSeconds, 0);
  });

});
