/** The festival yard: who is there, what they are told, and where they then go. */
import { Crowd, DANGER_DENSITY, PHYSICS, Route, SAMPLE_SECONDS, STAY, gaussian, mulberry32 } from './crowd.ts';
import type { Point, Segment } from './crowd.ts';

export type GateId = 'main' | 'east' | 'south';

export interface Plan {
  /** Zones are told one after another, this many seconds apart. 0 = everyone at once. */
  staggerSeconds: number;
  /** Gate named for the west, middle and east zones. null = no gate named. */
  gates: readonly [GateId | null, GateId | null, GateId | null];
  /** Whether the queue in the lane is told to turn back. */
  tellQueue: boolean;
}

export interface Options {
  seed: number;
  yardPeople: number;
  queuePeople: number;
  /** Share of people who do what they are told. */
  compliance: number;
  /** Share of people without a named gate who leave the way they came in. */
  habit: number;
}

export const DEFAULTS: Options = { seed: 1, yardPeople: 1100, queuePeople: 230, compliance: 0.8, habit: 0.75 };
/** The announcement is made this long after the rain starts. */
export const ANNOUNCE_AT = 10;
export const MAX_SECONDS = 300;

/** 44 x 26 m yard; a 5 m lane leads to a 3 m main gate. East gate 3 m, south gate 2.4 m, both with railings outside. */
export const FENCES: readonly Segment[] = [
  [0, 0, 0, 11.5], [0, 14.5, 0, 26], [0, 26, 44, 26], [44, 26, 44, 14.5], [44, 11.5, 44, 0],
  [44, 0, 27, 0], [24.6, 0, 0, 0], [-26, 10.5, 0, 10.5], [-26, 15.5, 0, 15.5],
  [24.6, 0, 24.6, -3], [27, 0, 27, -3], [44, 11.5, 47, 11.5], [44, 14.5, 47, 14.5],
];
const PAVILION: readonly Segment[] = [
  [16, 18, 28, 18], [28, 18, 28, 24], [28, 24, 16, 24], [16, 24, 16, 18],
];
export const WALLS: readonly Segment[] = [...FENCES, ...PAVILION];
const TARGETS: readonly Point[] = [[-28, 13], [47.5, 13], [25.8, -4], [10, 13]];
export const GATES: readonly GateId[] = ['main', 'east', 'south'];
/** Area the danger map covers, in metres, one cell per square metre. */
export const MAP = { x0: -26, y0: -3, w: 74, h: 30 };
export const INSIDE = 3;
const SHELTER_X = 6;

let routes: Route[] | undefined;
const getRoutes = (): Route[] => (routes ??= TARGETS.map((t) => new Route(t, WALLS)));

export interface Result {
  /** Person-seconds spent in crowding above the danger density. */
  dangerSeconds: number;
  /** Most people in dangerous crowding at one moment. */
  dangerPeak: number;
  peakDensity: number;
  /** Seconds until 95% of the yard was out; Infinity if it never happened. */
  clear95: number;
}

export class Scene {
  readonly crowd: Crowd;
  readonly options: Options;
  yardLeft = 0;
  clear95 = Infinity;
  /** Person-seconds of dangerous crowding in each square metre. */
  readonly heat = new Float32Array(MAP.w * MAP.h);
  private samples = 0;
  protected readonly nextGoal: Uint8Array;
  protected readonly moveAt: Float64Array;

  constructor(plan: Plan, options: Options) {
    this.options = options;
    const n = options.yardPeople + options.queuePeople;
    this.crowd = new Crowd(n, WALLS, getRoutes(), (x, y) => x < -25 || x > 45.5 || y < -1.5);
    this.nextGoal = new Uint8Array(n).fill(STAY);
    this.moveAt = new Float64Array(n).fill(Infinity);
    const rand = mulberry32(options.seed);
    const placed = mulberry32(options.seed + 1e6);
    for (let i = 0; i < n; i++) {
      this.place(i, placed);
      if (i < options.yardPeople) this.briefYard(i, plan, rand);
      else this.briefQueue(i, plan, rand);
    }
  }

  private place(i: number, rand: () => number): void {
    const { crowd, options } = this;
    const [r0, r1] = PHYSICS.radius;
    crowd.radius[i] = r0 + (r1 - r0) * rand();
    // Weidmann's walking speeds, 1.34 +/- 0.26 m/s, raised by a quarter because people hurry in rain.
    crowd.speed[i] = 1.25 * Math.max(0.6, Math.min(1.9, 1.34 + 0.26 * gaussian(rand)));
    for (let tries = 0; tries < 500; tries++) {
      const queue = i >= options.yardPeople;
      const x = queue ? -21 + 20.4 * rand() : 0.8 + 42.4 * rand();
      const y = queue ? 10.9 + 4.2 * rand() : 0.8 + 24.4 * rand();
      crowd.x[i] = x; crowd.y[i] = y;
      if (!queue && x > 15.5 && x < 28.5 && y > 17.5 && y < 24.5) continue;
      const gap = tries < 350 ? 0.5 : 0.42;
      let clear = true;
      for (let j = 0; j < i && clear; j++) {
        const dx = crowd.x[j]! - x, dy = crowd.y[j]! - y;
        clear = dx * dx + dy * dy > gap * gap;
      }
      if (clear) return;
    }
  }

  private briefYard(i: number, plan: Plan, rand: () => number): void {
    const [listens, habit, reaction] = [rand(), rand(), 2 + 6 * rand()];
    const x = this.crowd.x[i]!, y = this.crowd.y[i]!;
    const zone = Math.min(2, Math.floor(x / (44 / 3)));
    const named = plan.gates[zone]!;
    const nearest = [[0, 13], [44, 13], [25.8, 0]].map(([a, b]) => (x - a!) * (x - a!) + (y - b!) * (y - b!));
    const own = habit < this.options.habit ? 0 : nearest.indexOf(Math.min(...nearest));
    this.nextGoal[i] = named !== null && listens < this.options.compliance ? GATES.indexOf(named) : own;
    // East first, west last: the zone beside the busiest gate waits for it to clear.
    this.moveAt[i] = ANNOUNCE_AT + (2 - zone) * plan.staggerSeconds + reaction;
  }

  /** The queue surges in for shelter as the rain starts, unless told to turn back. */
  private briefQueue(i: number, plan: Plan, rand: () => number): void {
    const [listens, reaction] = [rand(), 2 + 6 * rand()];
    this.crowd.goal[i] = INSIDE;
    if (plan.tellQueue && listens < this.options.compliance) { this.nextGoal[i] = 0; this.moveAt[i] = ANNOUNCE_AT + reaction; }
  }

  step(): void {
    const { crowd, options } = this;
    for (let i = 0; i < crowd.n; i++) {
      if (crowd.out[i]) continue;
      if (crowd.time >= this.moveAt[i]!) { crowd.goal[i] = this.nextGoal[i]!; this.moveAt[i] = Infinity; }
      else if (crowd.goal[i] === INSIDE && crowd.x[i]! > SHELTER_X + (i % 7)) crowd.goal[i] = STAY;
    }
    crowd.step();
    if (crowd.samples !== this.samples) { this.samples = crowd.samples; this.addHeat(); }
    let left = 0;
    for (let i = 0; i < options.yardPeople; i++) left += crowd.out[i]!;
    this.yardLeft = left;
    if (this.clear95 === Infinity && left >= 0.95 * options.yardPeople) this.clear95 = crowd.time;
  }

  private addHeat(): void {
    const { crowd, heat } = this;
    for (let i = 0; i < crowd.n; i++) {
      if (crowd.out[i] || crowd.density[i]! < DANGER_DENSITY) continue;
      const a = Math.floor(crowd.x[i]! - MAP.x0), b = Math.floor(crowd.y[i]! - MAP.y0);
      if (a >= 0 && b >= 0 && a < MAP.w && b < MAP.h) heat[b * MAP.w + a]! += SAMPLE_SECONDS;
    }
  }

  get finished(): boolean {
    return this.clear95 !== Infinity || this.crowd.time >= MAX_SECONDS;
  }

  run(): Result {
    while (!this.finished) this.step();
    return this.result();
  }

  result(): Result {
    const { dangerSeconds, dangerPeak, peakDensity } = this.crowd;
    return { dangerSeconds, dangerPeak, peakDensity, clear95: this.clear95 };
  }
}

export const PRESETS: Record<string, Plan> = {
  'Everyone leave now': { staggerSeconds: 0, gates: [null, null, null], tellQueue: false },
  'Leave now, queue turned back': { staggerSeconds: 0, gates: [null, null, null], tellQueue: true },
  'Named gates, all at once': { staggerSeconds: 0, gates: ['main', 'south', 'east'], tellQueue: true },
  'Named gates, zone by zone': { staggerSeconds: 25, gates: ['main', 'south', 'east'], tellQueue: true },
  'Zone by zone, queue not told': { staggerSeconds: 25, gates: ['main', 'south', 'east'], tellQueue: false },
};
