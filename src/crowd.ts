/**
 * Crowd engine: a social-force model after Helbing, Farkas & Vicsek (2000).
 * Each person steers along the shortest route to a goal, keeps a little
 * distance from others, and is pushed when bodies touch.
 *
 * It knows nothing about announcements. Units: metres, seconds, newtons.
 *
 * Only + - * / and Math.sqrt are used, because browsers must round those
 * identically. Math.exp, log and cos may differ in the last digit, and in a
 * crowd that is enough to change the outcome of the same run.
 */

export type Segment = readonly [number, number, number, number];
export type Point = readonly [number, number];

export interface Physics {
  /** Personal-space force at contact, N. */
  repulsion: number;
  /** Smallest and largest body radius, m. */
  radius: readonly [number, number];
  /** Sliding friction as a share of the contact force. */
  friction: number;
}

/** Chosen by scripts/calibrate.ts against Seyfried et al. (arXiv:physics/0702004), not by hand. */
export const PHYSICS: Physics = { repulsion: 400, radius: [0.21, 0.26], friction: 0.5 };

export const DT = 0.02;
/** Crowding above this many people per square metre is treated as dangerous. */
export const DANGER_DENSITY = 6;
export const STAY = 255;

const MASS = 80;
const TAU = 0.5;
const RANGE = 0.08;
const BODY_K = 40000;
const SLIDE_K = 40000;
const CELL = 0.7;
const X0 = -30, Y0 = -6;
const GW = 120, GH = 56;
const DENSITY_EVERY = 10;
/** Seconds between density measurements. */
export const SAMPLE_SECONDS = DENSITY_EVERY * DT;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A normally distributed number: the sum of 12 uniform ones, centred. */
export function gaussian(rand: () => number): number {
  let sum = -6;
  for (let i = 0; i < 12; i++) sum += rand();
  return sum;
}

/** e^x for -10 < x <= 0, accurate to about one part in a million. */
export function decay(x: number): number {
  const y = x / 256;
  let e = 1 + y * (1 + (y / 2) * (1 + (y / 3) * (1 + y / 4)));
  e *= e; e *= e; e *= e; e *= e; e *= e; e *= e; e *= e; e *= e;
  return e;
}

/** Writes the offset from the nearest point of a wall to (x, y) into out; returns the distance. */
function fromWall(x: number, y: number, w: Segment, out: Float64Array): number {
  const ex = w[2] - w[0], ey = w[3] - w[1];
  let t = ((x - w[0]) * ex + (y - w[1]) * ey) / (ex * ex + ey * ey);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = x - w[0] - t * ex, dy = y - w[1] - t * ey;
  out[0] = dx; out[1] = dy;
  return Math.sqrt(dx * dx + dy * dy);
}

/** For every cell of a fine grid, the walking direction of the shortest route to a goal. */
export class Route {
  private static readonly S = 0.25;
  private static readonly W = 336;
  private static readonly H = 156;
  private readonly dx = new Float32Array(Route.W * Route.H);
  private readonly dy = new Float32Array(Route.W * Route.H);

  constructor(goal: Point, walls: readonly Segment[]) {
    const { S, W, H } = Route;
    const scratch = new Float64Array(2);
    const blocked = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = X0 + (i + 0.5) * S, y = Y0 + (j + 0.5) * S;
      if (walls.some((w) => fromWall(x, y, w, scratch) < 0.22)) blocked[j * W + i] = 1;
    }
    const dist = Route.distances(goal, blocked);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) this.aim(i, j, dist);
  }

  private static distances(goal: Point, blocked: Uint8Array): Float32Array {
    const { S, W, H } = Route;
    const dist = new Float32Array(W * H).fill(1e6);
    const start = Math.floor((goal[1] - Y0) / S) * W + Math.floor((goal[0] - X0) / S);
    dist[start] = 0;
    let frontier = [start];
    while (frontier.length) {
      const next = new Set<number>();
      for (const c of frontier) {
        const ci = c % W, cj = (c - ci) / W;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const i = ci + di, j = cj + dj;
          if ((!di && !dj) || i < 0 || j < 0 || i >= W || j >= H || blocked[j * W + i]) continue;
          if (di && dj && (blocked[cj * W + i] || blocked[j * W + ci])) continue;
          const d = dist[c]! + (di && dj ? Math.SQRT2 : 1) * S;
          if (d < dist[j * W + i]! - 1e-4) { dist[j * W + i] = d; next.add(j * W + i); }
        }
      }
      frontier = [...next];
    }
    return dist;
  }

  /** Points at the best cell within 1 m, which rounds corners more naturally than a raw gradient. */
  private aim(i: number, j: number, dist: Float32Array): void {
    const { W, H } = Route;
    let best = Infinity, bx = 0, by = 0;
    for (let b = Math.max(0, j - 4); b <= Math.min(H - 1, j + 4); b++)
      for (let a = Math.max(0, i - 4); a <= Math.min(W - 1, i + 4); a++) {
        const len = Math.sqrt((a - i) * (a - i) + (b - j) * (b - j));
        if (len < 1) continue;
        const score = dist[b * W + a]! + len * Route.S;
        if (score < best - 1e-5) { best = score; bx = (a - i) / len; by = (b - j) / len; }
      }
    this.dx[j * W + i] = bx; this.dy[j * W + i] = by;
  }

  at(x: number, y: number, out: Float64Array): void {
    const { S, W, H } = Route;
    const i = Math.max(0, Math.min(W - 1, Math.floor((x - X0) / S)));
    const j = Math.max(0, Math.min(H - 1, Math.floor((y - Y0) / S)));
    out[0] = this.dx[j * W + i]!; out[1] = this.dy[j * W + i]!;
  }
}

export class Crowd {
  readonly n: number;
  readonly walls: readonly Segment[];
  readonly routes: readonly Route[];
  readonly physics: Physics;
  readonly x: Float64Array; readonly y: Float64Array;
  readonly vx: Float64Array; readonly vy: Float64Array;
  readonly radius: Float64Array;
  /** Preferred walking speed, m/s. */
  readonly speed: Float64Array;
  /** Index into routes, or STAY. */
  readonly goal: Uint8Array;
  readonly out: Uint8Array;
  readonly density: Float64Array;
  /** Person-seconds spent above DANGER_DENSITY. */
  dangerSeconds = 0;
  dangerNow = 0;
  dangerPeak = 0;
  peakDensity = 0;
  /** How many times density has been measured so far. */
  samples = 0;
  time = 0;
  private steps = 0;
  private readonly fx: Float64Array; private readonly fy: Float64Array;
  private readonly head = new Int32Array(GW * GH);
  private readonly next: Int32Array;
  private readonly nearWalls: Segment[][];
  private readonly tmp = new Float64Array(2);
  private readonly isOut: (x: number, y: number) => boolean;

  constructor(n: number, walls: readonly Segment[], routes: readonly Route[],
    isOut: (x: number, y: number) => boolean, physics: Physics = PHYSICS) {
    this.n = n; this.walls = walls; this.routes = routes; this.isOut = isOut; this.physics = physics;
    const f = (): Float64Array => new Float64Array(n);
    this.x = f(); this.y = f(); this.vx = f(); this.vy = f(); this.radius = f(); this.speed = f();
    this.fx = f(); this.fy = f(); this.density = f();
    this.goal = new Uint8Array(n).fill(STAY); this.out = new Uint8Array(n);
    this.next = new Int32Array(n);
    this.nearWalls = Array.from({ length: GW * GH }, (_, c) => {
      const cx = X0 + ((c % GW) + 0.5) * CELL, cy = Y0 + (Math.floor(c / GW) + 0.5) * CELL;
      return walls.filter((w) => fromWall(cx, cy, w, this.tmp) < CELL * 2);
    });
  }

  /** Puts up a wall during the run. Routes do not change: people do not know about it until they get there. */
  addWall(wall: Segment): void {
    this.nearWalls.forEach((near, c) => {
      const cx = X0 + ((c % GW) + 0.5) * CELL, cy = Y0 + (Math.floor(c / GW) + 0.5) * CELL;
      if (fromWall(cx, cy, wall, this.tmp) < CELL * 2) near.push(wall);
    });
  }

  removeWall(wall: Segment): void {
    for (const near of this.nearWalls) { const at = near.indexOf(wall); if (at >= 0) near.splice(at, 1); }
  }

  private cell(i: number): number {
    const a = Math.floor((this.x[i]! - X0) / CELL), b = Math.floor((this.y[i]! - Y0) / CELL);
    return Math.max(0, Math.min(GH - 1, b)) * GW + Math.max(0, Math.min(GW - 1, a));
  }

  step(): void {
    const { n, x, y, vx, vy, fx, fy, out, goal, speed, tmp } = this;
    this.head.fill(-1);
    for (let i = 0; i < n; i++) {
      if (out[i]) continue;
      const c = this.cell(i);
      this.next[i] = this.head[c]!; this.head[c] = i;
      const g = goal[i]!;
      if (g === STAY) { tmp[0] = 0; tmp[1] = 0; } else this.routes[g]!.at(x[i]!, y[i]!, tmp);
      fx[i] = (MASS * (speed[i]! * tmp[0]! - vx[i]!)) / TAU;
      fy[i] = (MASS * (speed[i]! * tmp[1]! - vy[i]!)) / TAU;
    }
    this.pairs();
    for (let i = 0; i < n; i++) if (!out[i]) this.move(i);
    this.time += DT;
    if (++this.steps % DENSITY_EVERY === 0) this.measure();
  }

  private pairs(): void {
    const { head, next } = this;
    for (let b = 0; b < GH; b++) for (let a = 0; a < GW; a++) {
      const c = b * GW + a;
      for (let i = head[c]!; i >= 0; i = next[i]!) {
        for (let j = next[i]!; j >= 0; j = next[j]!) this.pair(i, j);
        // Half the neighbourhood, so each pair is visited once.
        if (a < GW - 1) for (let j = head[c + 1]!; j >= 0; j = next[j]!) this.pair(i, j);
        if (b < GH - 1) for (let k = a ? -1 : 0; k <= (a < GW - 1 ? 1 : 0); k++)
          for (let j = head[c + GW + k]!; j >= 0; j = next[j]!) this.pair(i, j);
      }
    }
  }

  private pair(i: number, j: number): void {
    const { x, y, vx, vy, fx, fy, physics } = this;
    const dx = x[i]! - x[j]!, dy = y[i]! - y[j]!;
    const d2 = dx * dx + dy * dy;
    if (d2 > CELL * CELL) return;
    const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d;
    const overlap = this.radius[i]! + this.radius[j]! - d;
    let f = physics.repulsion * (overlap > 0 ? 1 : decay(overlap / RANGE));
    if (overlap > 0) {
      const push = BODY_K * overlap;
      f += push;
      const slip = (vx[i]! - vx[j]!) * ny - (vy[i]! - vy[j]!) * nx;
      const cap = physics.friction * push;
      const drag = Math.max(-cap, Math.min(cap, SLIDE_K * overlap * slip));
      fx[i]! -= drag * ny; fy[i]! += drag * nx;
      fx[j]! += drag * ny; fy[j]! -= drag * nx;
    }
    fx[i]! += f * nx; fy[i]! += f * ny;
    fx[j]! -= f * nx; fy[j]! -= f * ny;
  }

  private move(i: number): void {
    const { x, y, vx, vy, fx, fy, tmp } = this;
    for (const w of this.nearWalls[this.cell(i)]!) {
      const d = fromWall(x[i]!, y[i]!, w, tmp) || 1e-6;
      const overlap = this.radius[i]! - d;
      const f = this.physics.repulsion * (overlap > 0 ? 1 : decay(overlap / RANGE)) + (overlap > 0 ? BODY_K * overlap : 0);
      fx[i]! += (f * tmp[0]!) / d; fy[i]! += (f * tmp[1]!) / d;
    }
    let u = vx[i]! + (fx[i]! / MASS) * DT, v = vy[i]! + (fy[i]! / MASS) * DT;
    const s = Math.sqrt(u * u + v * v);
    if (s > 3) { u *= 3 / s; v *= 3 / s; }
    vx[i] = u; vy[i] = v;
    x[i]! += u * DT; y[i]! += v * DT;
    if (this.isOut(x[i]!, y[i]!)) this.out[i] = 1;
  }

  /** Density around each person: everyone within 1 m, divided by that circle's area. */
  private measure(): void {
    const { x, y, head, next } = this;
    let danger = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.out[i]) continue;
      const c = this.cell(i), a = c % GW, b = (c - a) / GW;
      let count = 0;
      for (let q = Math.max(0, b - 2); q <= Math.min(GH - 1, b + 2); q++)
        for (let p = Math.max(0, a - 2); p <= Math.min(GW - 1, a + 2); p++)
          for (let j = head[q * GW + p]!; j >= 0; j = next[j]!) {
            const dx = x[j]! - x[i]!, dy = y[j]! - y[i]!;
            if (!this.out[j] && dx * dx + dy * dy < 1) count++;
          }
      const d = count / Math.PI;
      this.density[i] = d;
      if (d > this.peakDensity) this.peakDensity = d;
      if (d >= DANGER_DENSITY) danger++;
    }
    this.samples++;
    this.dangerNow = danger;
    this.dangerPeak = Math.max(this.dangerPeak, danger);
    this.dangerSeconds += danger * SAMPLE_SECONDS;
  }
}
