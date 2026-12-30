import { expect, it } from 'vitest';
import { Night, mark } from '../src/night.ts';
import type { Order } from '../src/night.ts';

/** The suggested plan from the planning mode, said once and never corrected. */
const FIXED: Order[] = [{ step: 0, side: 'lane', word: 'back' }, { step: 200, side: 'east', word: 'east' }, { step: 1250, side: 'middle', word: 'south' }, { step: 2500, side: 'west', word: 'main' }];

it('gives a typical score under 50 to one fixed plan that ignores what the crowd does', () => {
  const s = [1, 2, 3, 4, 5, 6].map((night) => { const r = new Night(night, FIXED).run(); return mark(r.dangerSeconds, r.clear95).total; }).sort((a, b) => a - b);
  expect((s[2]! + s[3]!) / 2).toBeLessThan(50);
});
