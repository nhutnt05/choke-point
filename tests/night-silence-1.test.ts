import { expect, it } from 'vitest';
import { Night, mark } from '../src/night.ts';

// Split over files, so the slow simulations run side by side.
it.each([1, 2, 3])('gives few marks for saying nothing on night %i', (night) => {
  const r = new Night(night).run();
  expect(mark(r.dangerSeconds, r.clear95).total).toBeLessThan(35);
});
