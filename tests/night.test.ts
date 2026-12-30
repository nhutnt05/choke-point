import { describe, expect, it } from 'vitest';
import { FULL, Night, SPEAK_STEPS, mark, otherGate, troubleOf } from '../src/night.ts';
import type { Order } from '../src/night.ts';
import { decodeOrders, encodeOrders, orderText, readLive, troubleText } from '../src/orders.ts';

const advance = (n: Night, seconds: number): void => { const until = n.crowd.time + seconds; while (n.crowd.time < until) n.step(); };

describe('live night', () => {
  it('replays to exactly the same result from its orders alone', () => {
    const live = new Night(3);
    live.say('lane', 'back'); advance(live, 6); live.say('east', 'south'); advance(live, 9); live.say('middle', 'wait'); advance(live, 11); live.say('middle', 'main');
    const played = live.run(), replay = new Night(3, decodeOrders(encodeOrders(live.orders))!);
    expect(replay.run()).toEqual(played);
    expect(replay.orders).toEqual(live.orders);
  });

  it('lets the loudspeaker say one thing at a time', () => {
    const n = new Night(1);
    expect(n.say('east', 'south')).toBe(true); expect(n.say('west', 'main')).toBe(false);
    for (let i = 0; i < SPEAK_STEPS; i++) n.step();
    expect(n.say('west', 'main')).toBe(true);
  });

  it('does not let a tampered link talk faster than the loudspeaker', () => {
    const script: Order[] = [0, 1, 2, 3].map((step) => ({ step, side: 'east', word: 'south' }));
    const n = new Night(1, script);
    advance(n, 3);
    expect(n.orders).toHaveLength(1);
  });

  it('shuts one side gate, then clears it and shuts the other', () => {
    const n = new Night(2, [{ step: 0, side: 'middle', word: 'south' }, { step: 200, side: 'east', word: 'east' }]), { gate, gateAt, swapAt } = n.trouble;
    const through = (g: 'south' | 'east'): number => {
      let k = 0;
      for (let i = 0; i < n.crowd.n; i++) if (g === 'south' ? n.crowd.y[i]! < -0.3 && n.crowd.x[i]! > 0 : n.crowd.x[i]! > 44.3) k++;
      return k;
    };
    expect(n.shut).toBeNull();
    advance(n, gateAt + 1.5); expect(n.shut).toBe(gate);
    const first = through(gate);
    advance(n, swapAt - gateAt - 2); expect(through(gate)).toBe(first);
    advance(n, 2.5); expect(n.shut).toBe(otherGate(gate));
    const second = through(otherGate(gate));
    advance(n, 25);
    expect(through(otherGate(gate))).toBe(second); expect(through(gate)).toBeGreaterThan(first);
  });

  it('hides trouble that differs from night to night but never for the same night', () => {
    expect(troubleOf(5)).toEqual(troubleOf(5));
    const all = Array.from({ length: 60 }, (_, i) => troubleOf(i + 1));
    expect(new Set(all.map((t) => `${t.gate}${t.deaf}${t.rumour}`)).size).toBe(18);
    for (const t of all) expect(t.follow[t.deaf]).toBeLessThan(0.4);
  });
});

describe('marks', () => {
  it('gives 100 for a fast, safe night and 0 for a slow, dangerous one', () => {
    expect(mark(0, 80)).toEqual({ ...FULL, total: 100 });
    expect(mark(5000, Infinity).total).toBe(0);
  });
  it('never rewards more crowding or a slower exit', () => {
    for (let d = 0; d < 1200; d += 50) expect(mark(d, 120).total).toBeGreaterThanOrEqual(mark(d + 50, 120).total);
    for (let t = 60; t < 300; t += 10) expect(mark(100, t).total).toBeGreaterThanOrEqual(mark(100, t + 10).total);
  });
});

describe('links to a night', () => {
  it('keeps every order', () => {
    const orders: Order[] = [{ step: 0, side: 'lane', word: 'back' }, { step: 200, side: 'east', word: 'south' }, { step: 14999, side: 'west', word: 'wait' }];
    expect(encodeOrders(orders)).toBe('lb0.es5k.wwbkn');
    expect(readLive(`#night=12&beat=${encodeOrders(orders)}`)).toEqual({ night: 12, beat: orders });
    expect(readLive('#live=4')).toEqual({ night: 4, beat: null });
    expect(readLive('#night=4&beat=')).toEqual({ night: 4, beat: [] });
  });
  it('rejects damaged ones', () => {
    for (const bad of ['', '#night=0', '#night=-1', '#night=abc', '#night=99999', '#gates=mse']) expect(readLive(bad)).toBeNull();
    for (const bad of ['xx1', 'lm0', 'wb0', 'esZZ', 'es', 'eszzz', 'es1..es2', '<b>']) expect(decodeOrders(bad)).toBeNull();
  });
  it('says orders and trouble in plain words', () => {
    expect(orderText({ side: 'west', word: 'south' })).toBe('West side, use the south gate.');
    expect(orderText({ side: 'lane', word: 'back' })).toBe('Queue in the lane, please turn back.');
    expect(troubleText(troubleOf(1))[0]).toMatch(/^After \d+ seconds a stall fell across the south gate\. After \d+ seconds it was cleared, and the east gate shut instead\.$/);
  });
});
