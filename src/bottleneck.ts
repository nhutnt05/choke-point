/**
 * The bottleneck experiment of Seyfried et al. (arXiv:physics/0702004), rebuilt in the model:
 * 60 people start at 3.3 per square metre, 3 m from a corridor 2.8 m long, and walk through.
 */
import { Crowd, PHYSICS, Route, gaussian, mulberry32 } from './crowd.ts';
import type { Physics, Segment } from './crowd.ts';

const PEOPLE = 60;
/** Measured people per second per metre of width, for 60 people (their Table 2). */
export const MEASURED: readonly { width: number; flow: number }[] = [
  { width: 0.8, flow: 1.61 }, { width: 0.9, flow: 1.86 }, { width: 1.0, flow: 1.9 }, { width: 1.1, flow: 1.93 }, { width: 1.2, flow: 1.97 },
];

/** Simulated flow per metre of width, or 0 if the crowd jams for good. */
export function specificFlow(width: number, seed: number, physics: Physics = PHYSICS): number {
  const h = width / 2;
  const walls: Segment[] = [
    [0, h, 0, 4], [0, -h, 0, -4], [0, h, 2.8, h], [0, -h, 2.8, -h],
    [0, 4, -12, 4], [0, -4, -12, -4],
  ];
  const crowd = new Crowd(PEOPLE, walls, [new Route([6, 0], walls)], (x) => x > 5, physics);
  const rand = mulberry32(seed);
  const spots = Array.from({ length: 64 }, (_, k) => [(k % 8) * 0.55, Math.floor(k / 8) * 0.55] as const);
  for (let i = spots.length - 1; i > 0; i--) {
    const k = Math.floor(rand() * (i + 1));
    [spots[i], spots[k]] = [spots[k]!, spots[i]!];
  }
  spots.slice(0, PEOPLE).forEach(([a, b], i) => {
    crowd.x[i] = -5.1 + a + 0.08 * (rand() - 0.5); crowd.y[i] = -1.93 + b + 0.08 * (rand() - 0.5);
    crowd.radius[i] = physics.radius[0] + (physics.radius[1] - physics.radius[0]) * rand();
    crowd.speed[i] = Math.max(0.7, 1.34 + 0.26 * gaussian(rand));
    crowd.goal[i] = 0;
  });
  const seen = new Uint8Array(PEOPLE);
  let crossed = 0, first = 0, last = 0;
  while (crowd.time < 120 && crossed < PEOPLE) {
    crowd.step();
    for (let i = 0; i < PEOPLE; i++) if (!seen[i] && crowd.x[i]! > 0.4) {
      seen[i] = 1; last = crowd.time;
      if (crossed++ === 0) first = last;
    }
  }
  return crossed < PEOPLE ? 0 : (PEOPLE - 1) / (last - first) / width;
}
