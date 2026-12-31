/** Draws the yard from above. */
import { DANGER_DENSITY } from './crowd.ts';
import { DEFAULTS, MAP, fences } from './scene.ts';
import type { GateId, Scene, Widths } from './scene.ts';

export const COLOURS = {
  ground: '#d3dcdc', yard: '#e3e9e7', lane: '#dbe3e2', ink: '#12363b', person: '#2b5a62',
  crowded: '#e39a00', danger: '#c4122f', tarp: '#2467a8', tarpDark: '#1b5188', marigold: '#f2a900',
};
/** Above this many people per square metre, dots turn from ink to marigold. */
export const CROWDED_DENSITY = 4;
const FONT = '"Khand", sans-serif';
/** The view reaches a little above the yard, to leave room for the names of its sides. */
const TOP = MAP.y0 + MAP.h + 1.8;
const HEIGHT = TOP - MAP.y0;

/** How the three sides of the yard are shown. */
export interface Sides {
  /** Whether the sides have names and lines between them. */
  split: boolean;
  /** Seconds since west, middle and east were last spoken to; below 0 if not yet. */
  since: readonly number[];
}

export class View {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly ground = document.createElement('canvas');
  private readonly rain: { x: number; y: number }[];
  private scale = 10; private ox = 0; private oy = 0; private ratio = 1; private zoom = 0;
  private widths: Widths = DEFAULTS.widths;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.rain = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random() }));
    this.resize();
  }

  /** 0 shows the whole yard, 1 is close to the main gate. */
  look(zoom: number): void {
    if (zoom !== this.zoom) { this.zoom = zoom; this.aim(); }
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.ratio = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = this.ground.width = Math.round(w * this.ratio);
    this.canvas.height = this.ground.height = Math.round(h * this.ratio);
    this.aim();
  }

  private aim(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    // On narrow screens the far end of the lane is cropped so that people stay visible.
    const [x0, x1] = w < 700 ? [-11, 53] : [MAP.x0, MAP.x0 + MAP.w];
    const width = x1 - x0;
    const far = Math.min(w / width, h / HEIGHT), near = Math.max(far, Math.min(w / 28, h / 15));
    const mix = (a: number, b: number): number => a + (b - a) * this.zoom;
    this.scale = mix(far, near) * this.ratio;
    this.ox = this.canvas.width / 2 - mix((x0 + x1) / 2, 6.5) * this.scale;
    this.oy = this.canvas.height / 2 + mix(TOP - HEIGHT / 2, 13) * this.scale;
    this.paintGround();
  }

  private px(x: number): number { return this.ox + x * this.scale; }
  private py(y: number): number { return this.oy - y * this.scale; }

  private rect(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
    c.fillRect(this.px(x0), this.py(y1), (x1 - x0) * this.scale, (y1 - y0) * this.scale);
  }

  private paintGround(): void {
    const c = this.ground.getContext('2d')!, s = this.scale;
    c.fillStyle = COLOURS.ground; c.fillRect(0, 0, this.ground.width, this.ground.height);
    c.fillStyle = COLOURS.lane; this.rect(c, -60, 10.5, 0, 15.5);
    c.fillStyle = COLOURS.yard; this.rect(c, 0, 0, 44, 26);
    // Puddles.
    c.fillStyle = 'rgba(120,150,156,0.16)';
    for (const [x, y, a, b] of [[8, 5, 3.4, 1.1], [35, 21, 4, 1.4], [33, 5, 2.4, 0.8], [7, 21.5, 2.6, 1], [20, 9, 3, 0.9], [-12, 12, 3, 0.7]] as const) {
      c.beginPath(); c.ellipse(this.px(x), this.py(y), a * s, b * s, 0.1, 0, 7); c.fill();
    }
    this.paintPavilion(c);
    c.strokeStyle = COLOURS.ink; c.lineCap = 'round'; c.lineWidth = Math.max(2, 0.28 * s);
    for (const [x0, y0, x1, y1] of fences(this.widths)) {
      c.beginPath(); c.moveTo(this.px(x0 < -20 ? -60 : x0), this.py(y0)); c.lineTo(this.px(x1), this.py(y1)); c.stroke();
    }
    c.fillStyle = COLOURS.ink; c.textBaseline = 'middle';
    const size = Math.max(12 * this.ratio, 1.25 * s);
    c.font = `600 ${size}px ${FONT}`;
    const { east, south } = this.widths;
    c.textAlign = 'left';
    c.fillText('East gate', this.px(44.5), this.py(16.4));
    if (!east) c.fillText('shut', this.px(44.5), this.py(16.4) + size);
    c.fillText(south ? 'South gate' : 'South gate shut', this.px(south ? 26.4 + south / 2 : 22), this.py(-1.5));
    c.textAlign = 'right'; c.fillText('Main gate', this.px(-0.6), this.py(17));
    c.fillText('Lane', this.px(-0.6), this.py(9));
  }

  /** A blue tarpaulin roof edged with marigold garlands. */
  private paintPavilion(c: CanvasRenderingContext2D): void {
    const s = this.scale;
    c.fillStyle = COLOURS.tarp; this.rect(c, 16, 18, 28, 24);
    c.fillStyle = COLOURS.tarpDark; this.rect(c, 16, 18, 28, 21);
    c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = Math.max(1, 0.06 * s);
    for (let x = 17.5; x < 28; x += 1.5) { c.beginPath(); c.moveTo(this.px(x), this.py(24)); c.lineTo(this.px(x), this.py(18)); c.stroke(); }
    c.fillStyle = COLOURS.marigold;
    const bead = (x: number, y: number): void => { c.beginPath(); c.arc(this.px(x), this.py(y), 0.2 * s, 0, 7); c.fill(); };
    for (let x = 16; x <= 28.01; x += 0.5) { bead(x, 18); bead(x, 24); }
    for (let y = 18.5; y < 24; y += 0.5) { bead(16, y); bead(28, y); }
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `600 ${Math.max(12 * this.ratio, 1.7 * s)}px ${FONT}`;
    c.fillText('Pavilion', this.px(22), this.py(21));
  }

  draw(scene: Scene, sides: Sides, raining: boolean, done: boolean, shut: GateId | null = null): void {
    const { ctx } = this;
    if (scene.options.widths !== this.widths) { this.widths = scene.options.widths; this.paintGround(); }
    ctx.drawImage(this.ground, 0, 0);
    this.drawZones(sides);
    this.drawHeat(scene, done);
    this.drawPeople(scene);
    if (shut) this.drawStall(shut);
    if (raining && !this.calm.matches) this.drawRain();
  }

  /** Names the sides, and lights each one up for a moment as it is spoken to. */
  private drawZones({ split, since: spoken }: Sides): void {
    const { ctx, scale: s } = this;
    for (let z = 0; z < 3; z++) {
      const x0 = (44 / 3) * z, since = spoken[z]!;
      if (since >= 0 && since < 6) {
        ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - since / 6)})`;
        this.rect(ctx, x0, 0, x0 + 44 / 3, 26);
      }
      if (!split) continue;
      ctx.fillStyle = COLOURS.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `600 ${Math.max(12 * this.ratio, 1.25 * s)}px ${FONT}`;
      ctx.fillText(['West side', 'Middle', 'East side'][z]!, this.px(x0 + 22 / 3), this.py(27.1));
      if (z) {
        ctx.strokeStyle = 'rgba(18,54,59,0.3)'; ctx.lineWidth = this.ratio; ctx.setLineDash([4 * this.ratio, 5 * this.ratio]);
        ctx.beginPath(); ctx.moveTo(this.px(x0), this.py(0.4)); ctx.lineTo(this.px(x0), this.py(25.6)); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  /** A fallen stall across a gate. It has no label: noticing it is part of the job. */
  private drawStall(gate: GateId): void {
    const { ctx, scale: s } = this;
    const [x0, y0, x1, y1] = gate === 'south' ? [24.4, -1.1, 27.2, 0.3] : gate === 'east' ? [43.7, 11.3, 45.1, 14.7] : [-1.1, 11.3, 0.3, 14.7];
    ctx.fillStyle = COLOURS.tarpDark; this.rect(ctx, x0, y0, x1, y1);
    ctx.strokeStyle = COLOURS.marigold; ctx.lineWidth = Math.max(2, 0.25 * s);
    ctx.strokeRect(this.px(x0), this.py(y1), (x1 - x0) * s, (y1 - y0) * s);
    ctx.beginPath(); ctx.moveTo(this.px(x0), this.py(y0)); ctx.lineTo(this.px(x1), this.py(y1)); ctx.moveTo(this.px(x0), this.py(y1)); ctx.lineTo(this.px(x1), this.py(y0)); ctx.stroke();
  }

  private drawHeat(scene: Scene, done: boolean): void {
    const { ctx } = this;
    for (let b = 0; b < MAP.h; b++) for (let a = 0; a < MAP.w; a++) {
      const v = scene.heat[b * MAP.w + a]!;
      if (v < 0.5) continue;
      ctx.fillStyle = `rgba(196,18,47,${Math.min(done ? 0.7 : 0.4, 0.06 + v / 90)})`;
      this.rect(ctx, MAP.x0 + a, MAP.y0 + b, MAP.x0 + a + 1, MAP.y0 + b + 1);
    }
  }

  private drawPeople(scene: Scene): void {
    const { ctx, scale: s } = this;
    const { n, x, y, radius, density, out } = scene.crowd;
    // Three passes, so that people in danger are drawn on top.
    for (const [low, high, colour, grow] of [
      [-1, CROWDED_DENSITY, COLOURS.person, 1], [CROWDED_DENSITY, DANGER_DENSITY, COLOURS.crowded, 1.05], [DANGER_DENSITY, Infinity, COLOURS.danger, 1.25],
    ] as const) {
      ctx.fillStyle = colour; ctx.beginPath();
      for (let i = 0; i < n; i++) {
        if (out[i] || density[i]! < low || density[i]! >= high) continue;
        const r = Math.max(1.5 * this.ratio, radius[i]! * s) * grow;
        const px = this.px(x[i]!), py = this.py(y[i]!);
        ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, 6.2832);
      }
      ctx.fill();
    }
  }

  private drawRain(): void {
    const { ctx, canvas, ratio } = this;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = ratio; ctx.beginPath();
    for (const d of this.rain) {
      d.y += 0.03; d.x -= 0.004;
      if (d.y > 1) { d.y = -0.05; d.x = Math.random() * 1.05; }
      const x = d.x * canvas.width, y = d.y * canvas.height;
      ctx.moveTo(x, y); ctx.lineTo(x - 2 * ratio, y + 13 * ratio);
    }
    ctx.stroke();
  }
}
