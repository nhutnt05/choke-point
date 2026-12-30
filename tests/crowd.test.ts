import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MEASURED, specificFlow } from '../src/bottleneck.ts';
import { Crowd, Route, decay, gaussian, mulberry32 } from '../src/crowd.ts';
import type { Segment } from '../src/crowd.ts';

const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;

describe('arithmetic that is the same in every browser', () => {
  it('uses no function whose rounding is left to the browser', () => {
    for (const file of ['crowd', 'scene', 'night', 'bottleneck']) {
      const code = readFileSync(new URL(`../src/${file}.ts`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
      expect(code.match(/Math\.(exp|log|cos|sin|tan|atan2?|pow|hypot)\b|\*\*/g), file).toBeNull();
    }
  });
  it('approximates e^x closely', () => {
    for (let x = -9; x <= 0; x += 0.25) expect(decay(x) / Math.exp(x)).toBeCloseTo(1, 5);
  });
  it('draws numbers with mean 0 and spread 1', () => {
    const rand = mulberry32(7), v = Array.from({ length: 20000 }, () => gaussian(rand));
    expect(mean(v)).toBeCloseTo(0, 1);
    expect(Math.sqrt(mean(v.map((a) => a * a)))).toBeCloseTo(1, 1);
  });
});

describe('crowd physics', () => {
  it('matches the measured flow through gaps to within 15%', () => {
    for (const { width, flow } of MEASURED) {
      const simulated = mean([1, 2, 3, 4, 5, 6].map((seed) => specificFlow(width, seed)));
      expect(Math.abs(simulated / flow - 1), `gap of ${width} m`).toBeLessThan(0.15);
    }
  });

  it('lets a lone walker reach their preferred speed', () => {
    const c = new Crowd(1, [], [new Route([40, 10], [])], () => false);
    c.x[0] = 0; c.y[0] = 10; c.radius[0] = 0.23; c.speed[0] = 1.3; c.goal[0] = 0;
    while (c.time < 5) c.step();
    expect(Math.hypot(c.vx[0]!, c.vy[0]!)).toBeCloseTo(1.3, 1);
  });

  it('routes people round a wall and never through it', () => {
    const wall: Segment = [10, 0, 10, 14];
    const c = new Crowd(1, [wall], [new Route([20, 5], [wall])], (x) => x > 19);
    c.x[0] = 5; c.y[0] = 5; c.radius[0] = 0.23; c.speed[0] = 1.3; c.goal[0] = 0;
    while (c.time < 60 && !c.out[0]) {
      const before = c.x[0]! - 10;
      c.step();
      if (before < 0 && c.x[0]! >= 10) expect(c.y[0]! < 0 || c.y[0]! > 14).toBe(true);
    }
    expect(c.out[0]).toBe(1);
  });

  it('counts everyone within one metre as density', () => {
    const c = new Crowd(7, [], [], () => false);
    for (let i = 0; i < 7; i++) { c.radius[i] = 0.01; c.x[i] = i ? 0.8 * Math.cos(i) : 0; c.y[i] = i ? 0.8 * Math.sin(i) : 0; }
    c.x[6] = 5;
    for (let k = 0; k < 10; k++) c.step();
    expect(c.density[0]).toBeCloseTo(6 / Math.PI, 5);
  });
});
