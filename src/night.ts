/**
 * A live night: the reader gives orders over the loudspeaker while the crowd moves.
 * Each night hides its own trouble, which shows only in what the crowd does.
 */
import { STAY, mulberry32 } from './crowd.ts';
import type { Segment } from './crowd.ts';
import { DEFAULTS, GATES, INSIDE, MAX_SECONDS, Scene } from './scene.ts';
import type { GateId } from './scene.ts';

/** West, middle and east of the yard, then the queue in the lane. */
export const SIDES = ['west', 'middle', 'east', 'lane'] as const;
export type Side = (typeof SIDES)[number];
export type Word = GateId | 'wait' | 'back';
/** step is the simulation step at which the loudspeaker starts to say it. */
export interface Order { step: number; side: Side; word: Word }

const STEPS_PER_SECOND = 50;
/** The loudspeaker says one thing at a time, and each order takes this many steps to say. */
export const SPEAK_STEPS = 4 * STEPS_PER_SECOND;
/** Each time people hear a different order from before, this share of the willing still believes it. */
const TRUST = 0.8;

export type SideGate = 'south' | 'east';
export const otherGate = (g: SideGate): SideGate => (g === 'south' ? 'east' : 'south');

export interface Trouble {
  /** A stall falls across this gate first. When it is cleared, the other side gate shuts for good. */
  gate: SideGate; gateAt: number; swapAt: number;
  /** Few people on this side can make out the loudspeaker. */
  deaf: 0 | 1 | 2;
  /** Somebody on this side starts a run for the main gate, whatever people there were told. */
  rumour: 0 | 1 | 2; rumourAt: number;
  /** Share of each side, and of the lane, that follows an order. */
  follow: readonly [number, number, number, number];
}

/** Skips a night that is too cruel to be anybody's first: a search with hindsight found no more than 59 marks on it. */
const FIRST = 1;

export function troubleOf(night: number): Trouble {
  const r = mulberry32((night + FIRST) * 7919 + 13);
  const pick = (): 0 | 1 | 2 => Math.floor(r() * 3) as 0 | 1 | 2;
  const gate = r() < 0.5 ? 'south' : 'east', deaf = pick(), rumour = pick();
  const share = (z: number): number => (z === deaf ? 0.25 + 0.1 * r() : 0.75 + 0.2 * r());
  const gateAt = 12 + 12 * r(), swapAt = gateAt + 14 + 10 * r();
  return { gate, gateAt, swapAt, deaf, rumour, rumourAt: 12 + 30 * r(), follow: [share(0), share(1), share(2), 0.6 + 0.3 * r()] };
}

export const GATE_SPOTS: Record<GateId, readonly [number, number]> = { main: [0, 13], east: [44, 13], south: [25.8, 0] };
export const STALLS: Record<SideGate, Segment> = { east: [44, 11.5, 44, 14.5], south: [24.6, 0, 27, 0] };

export class Night extends Scene {
  readonly night: number;
  readonly trouble: Trouble;
  /** Every order given so far, which is all that is needed to play the night again. */
  readonly orders: Order[] = [];
  /** The gate that is shut at the moment. */
  shut: SideGate | null = null;
  private readonly script: readonly Order[];
  private readonly rand: () => number;
  /** The last order each person heard: 0 none, else 1 + its number in WORDS. */
  private readonly heard: Uint8Array;
  private readonly changes: Uint8Array;
  private count = 0;
  private rumoured = false;

  constructor(night: number, script: readonly Order[] = []) {
    super({ staggerSeconds: 0, gates: [null, null, null], tellQueue: false }, { ...DEFAULTS, seed: 5000 + FIRST + night, habit: 0.8 });
    this.night = night; this.script = script; this.trouble = troubleOf(night);
    this.rand = mulberry32((night + FIRST) * 104729 + 7);
    this.heard = new Uint8Array(this.crowd.n); this.changes = new Uint8Array(this.crowd.n);
    // Nobody waits for ever: left alone, each person gives up and goes their own way.
    for (let i = 0; i < this.options.yardPeople; i++) this.moveAt[i] = 5 + 15 * this.rand();
  }

  get steps(): number { return this.count; }
  /** The order being read out, if any. */
  get speaking(): Order | null {
    const last = this.orders[this.orders.length - 1];
    return last && this.count < last.step + SPEAK_STEPS ? last : null;
  }

  /** Starts reading out an order. Returns false if the loudspeaker is still busy. */
  say(side: Side, word: Word): boolean {
    if (this.speaking || this.finished || (side === 'lane') !== (word === 'back')) return false;
    this.orders.push({ step: this.count, side, word });
    return true;
  }

  override step(): void {
    const now = this.count;
    for (const o of this.script) if (o.step === now) this.say(o.side, o.word);
    const last = this.orders[this.orders.length - 1];
    if (last && now === last.step + SPEAK_STEPS - 1) this.hear(last);
    if (now % STEPS_PER_SECOND === 0) this.everySecond(now / STEPS_PER_SECOND);
    super.step();
    this.count++;
  }

  private sideOf(i: number): Side | null {
    const x = this.crowd.x[i]!, y = this.crowd.y[i]!;
    if (this.crowd.out[i] || x > 44 || y < 0) return null;
    return x < 0 ? 'lane' : SIDES[Math.min(2, Math.floor(x / (44 / 3)))]!;
  }

  private hear({ side, word }: Order): void {
    const { crowd, rand, heard, changes, trouble } = this;
    const code = 1 + WORDS.indexOf(word), share = trouble.follow[SIDES.indexOf(side)]!;
    for (let i = 0; i < crowd.n; i++) {
      if (this.sideOf(i) !== side) continue;
      // In the lane, only people still pushing in need to turn back.
      if (side === 'lane' && crowd.goal[i] !== INSIDE) continue;
      const luck = rand(), reaction = 1 + 3 * rand();
      if (heard[i] && heard[i] !== code) changes[i]!++;
      heard[i] = code;
      let trust = share;
      for (let k = 0; k < changes[i]!; k++) trust *= TRUST;
      if (luck >= trust) continue;
      if (word === 'wait') {
        crowd.goal[i] = STAY; this.nextGoal[i] = this.ownWay(i); this.moveAt[i] = crowd.time + 25 + 25 * rand();
      } else {
        this.nextGoal[i] = word === 'back' ? 0 : GATES.indexOf(word); this.moveAt[i] = crowd.time + reaction;
      }
    }
  }

  /** The way someone goes when nobody has told them: usually back where they came in. */
  private ownWay(i: number): number {
    if (this.rand() < this.options.habit) return 0;
    const x = this.crowd.x[i]!, y = this.crowd.y[i]!;
    const far = GATES.map((g) => (g === this.shut ? Infinity : (x - GATE_SPOTS[g][0]) * (x - GATE_SPOTS[g][0]) + (y - GATE_SPOTS[g][1]) * (y - GATE_SPOTS[g][1])));
    return far.indexOf(Math.min(...far));
  }

  private everySecond(t: number): void {
    const { crowd, rand, trouble } = this;
    const shutNow = t < trouble.gateAt ? null : t < trouble.swapAt ? trouble.gate : otherGate(trouble.gate);
    if (shutNow !== this.shut) {
      if (this.shut) crowd.removeWall(STALLS[this.shut]);
      if (shutNow) crowd.addWall(STALLS[shutNow]);
      this.shut = shutNow;
    }
    if (!this.rumoured && t >= trouble.rumourAt) {
      this.rumoured = true;
      for (let i = 0; i < crowd.n; i++)
        if (crowd.goal[i] !== INSIDE && this.sideOf(i) === SIDES[trouble.rumour] && rand() < 0.8) { this.nextGoal[i] = 0; this.moveAt[i] = crowd.time + 4 * rand(); }
    }
    if (!this.shut) return;
    // People stuck at the shut gate find out slowly, and only those right in front of it.
    const [gx, gy] = GATE_SPOTS[this.shut], shut = GATES.indexOf(this.shut);
    for (let i = 0; i < crowd.n; i++) {
      if (crowd.out[i] || crowd.goal[i] !== shut || this.sideOf(i) === null) continue;
      const dx = crowd.x[i]! - gx, dy = crowd.y[i]! - gy;
      if (dx * dx + dy * dy < 9 && rand() < 0.03) crowd.goal[i] = this.ownWay(i);
    }
  }
}

const WORDS: readonly Word[] = ['main', 'south', 'east', 'wait', 'back'];

export interface Marks { safety: number; speed: number; total: number }
export const FULL = { safety: 70, speed: 30 };

/** 100 marks: 70 for keeping people from being packed, 30 for getting them out of the rain. */
export function mark(dangerSeconds: number, clear95: number): Marks {
  const safety = Math.round(FULL.safety * Math.max(0, 1 - Math.sqrt(dangerSeconds / 600)));
  const time = Math.min(clear95, MAX_SECONDS);
  const speed = Math.round(FULL.speed * Math.max(0, Math.min(1, (155 - time) / 70)));
  return { safety, speed, total: safety + speed };
}
