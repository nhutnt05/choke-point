/** A small pool of simulation workers. Starting a new batch cancels the previous one. */
import type { Options, Plan, Result } from './scene.ts';
import type { Order } from './night.ts';
import type { Reply, Request } from './worker.ts';

export type Job = { plan: Plan; options: Options } | { night: number; orders: readonly Order[] };

export class Runner {
  private workers: Worker[] = [];

  cancel(): void {
    for (const w of this.workers) w.terminate();
    this.workers = [];
  }

  /** Runs every job, calling onResult as each one finishes. Never resolves if cancelled. */
  run(jobs: readonly Job[], onResult: (index: number, result: Result) => void): Promise<void> {
    this.cancel();
    const size = Math.max(1, Math.min(8, jobs.length, (navigator.hardwareConcurrency || 2) - 1));
    let next = 0, done = 0;
    return new Promise((resolve, reject) => {
      const feed = (w: Worker): void => {
        if (next >= jobs.length) return;
        w.postMessage({ id: next, job: jobs[next]! } satisfies Request);
        next++;
      };
      this.workers = Array.from({ length: size }, () => {
        const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
        w.onmessage = (e: MessageEvent<Reply>): void => {
          onResult(e.data.id, e.data.result);
          if (++done === jobs.length) { this.cancel(); resolve(); } else feed(w);
        };
        w.onerror = (e): void => { this.cancel(); reject(new Error(e.message)); };
        feed(w);
        return w;
      });
    });
  }
}
