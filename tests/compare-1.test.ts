import { expect, it } from 'vitest';
import { LEAVE_NOW, ONE_SIDE_AT_A_TIME } from '../src/announcement.ts';
import { DEFAULTS, Scene } from '../src/scene.ts';

// One crowd per file, so the slow simulations run side by side.
it('makes far less dangerous crowding one side at a time than all at once (crowd 1)', () => {
  const o = { ...DEFAULTS, seed: 1 };
  expect(new Scene(ONE_SIDE_AT_A_TIME, o).run().dangerSeconds).toBeLessThan(new Scene(LEAVE_NOW, o).run().dangerSeconds / 5);
});
