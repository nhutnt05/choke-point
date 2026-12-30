/** The same crowd twice, side by side: only the words differ. */
import { script } from './announcement.ts';
import { DT } from './crowd.ts';
import { View } from './draw.ts';
import { people } from './report.ts';
import { ANNOUNCE_AT, Scene } from './scene.ts';
import type { Options, Plan } from './scene.ts';
import { tension } from './sound.ts';

const SPEED = 6;
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

interface Half { root: HTMLElement; view: View; plan: Plan; scene: Scene }

export const sidesOf = (scene: Scene, plan: Plan): { split: boolean; since: number[] } => ({
  split: plan.staggerSeconds > 0 || plan.gates.some((g) => g !== null),
  since: [2, 1, 0].map((order) => scene.crowd.time - ANNOUNCE_AT - order * plan.staggerSeconds),
});

export class Duel {
  active = false;
  private halves: Half[] = [];
  private views: View[] = [];
  private done = false;

  /** The first plan is the one to compare with, the second the reader's own. */
  open(plans: readonly [Plan, Plan], names: readonly [string, string], options: Options): void {
    this.active = true; this.done = false;
    document.documentElement.classList.add('duelling');
    const roots = [...$('duel').querySelectorAll<HTMLElement>('.half')];
    if (!this.views.length) {
      this.views = roots.map((r) => new View(r.querySelector('canvas')!));
      roots.forEach((r, i) => new ResizeObserver(() => this.views[i]!.resize()).observe(r.querySelector('canvas')!));
    }
    this.halves = roots.map((root, i) => {
      root.querySelector('h2')!.textContent = names[i]!;
      root.querySelector('.words')!.textContent = '';
      this.views[i]!.resize();
      return { root, view: this.views[i]!, plan: plans[i]!, scene: new Scene(plans[i]!, options) };
    });
    $('duelLine').textContent = 'Same crowd. Same rain. Different words.';
    $('duelAgain').style.visibility = 'hidden';
    scrollTo({ top: 0, behavior: 'auto' });
    this.show();
  }

  close(): void {
    this.active = false; this.halves = [];
    document.documentElement.classList.remove('duelling');
  }

  /** How loud the crowds are together, or null once it is over. */
  get level(): number | null {
    return this.done ? null : Math.max(...this.halves.map((h) => (h.scene.finished ? 0 : tension(h.scene))));
  }

  private show(): void {
    for (const { root, plan, scene } of this.halves) {
      const { dangerPeak, time } = scene.crowd;
      const count = root.querySelector('.count')!;
      count.textContent = String(dangerPeak); count.classList.toggle('hot', dangerPeak > 0);
      const said = script(plan).filter((l) => time >= ANNOUNCE_AT + l.at).pop();
      root.querySelector('.words')!.textContent = said ? `“${said.text}”` : '';
    }
  }

  frame(elapsed: number, budget: number): void {
    const begun = performance.now(), now = Math.min(...this.halves.filter((h) => !h.scene.finished).map((h) => h.scene.crowd.time));
    if (!this.done) {
      // Both crowds advance together, so that the same moment is always on both sides.
      for (let t = now; t < now + elapsed * SPEED - DT / 2 && performance.now() - begun < budget; t += DT)
        for (const { scene } of this.halves) if (!scene.finished) scene.step();
      this.show();
      if (this.halves.every((h) => h.scene.finished)) {
        this.done = true;
        const [left, right] = this.halves.map((h) => h.scene.crowd.dangerPeak) as [number, number];
        $('duelLine').textContent = left === right ? `${people(left)} packed at once, both times.` : `${left} packed at once, or ${right}. Only the words were different.`;
        $('duelAgain').style.visibility = 'visible';
      }
    }
    for (const { view, scene, plan } of this.halves) view.draw(scene, sidesOf(scene, plan), true, this.done);
  }
}
