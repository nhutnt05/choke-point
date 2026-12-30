import { existsSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { STAGGERS, script } from '../src/announcement.ts';
import { SIDES } from '../src/night.ts';
import type { Word } from '../src/night.ts';
import { orderText } from '../src/orders.ts';
import { GATES } from '../src/scene.ts';
import { clipsFor } from '../src/voice.ts';

const folder = new URL('../public/voice/', import.meta.url);

it('has a recording of every sentence the loudspeaker can say, and no others', () => {
  const needed = new Set<string>(), any = [null, ...GATES];
  for (const staggerSeconds of STAGGERS) for (const a of any) for (const b of any) for (const c of any) for (const tellQueue of [false, true])
    for (const line of script({ staggerSeconds, gates: [a, b, c], tellQueue })) clipsFor(line.text).forEach((n) => needed.add(n));
  for (const side of SIDES) for (const word of (side === 'lane' ? ['back'] : [...GATES, 'wait']) as Word[]) clipsFor(orderText({ side, word })).forEach((n) => needed.add(n));
  for (const name of needed) expect(existsSync(new URL(`${name}.mp3`, folder)), name).toBe(true);
  expect(readdirSync(folder)).toHaveLength(needed.size);
});
