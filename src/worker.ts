/** Runs whole simulations off the main thread. */
import { Night } from './night.ts';
import { Scene } from './scene.ts';
import type { Job } from './runner.ts';
import type { Result } from './scene.ts';

export interface Request { id: number; job: Job }
export interface Reply { id: number; result: Result }

self.onmessage = (e: MessageEvent<Request>): void => {
  const { id, job } = e.data;
  const scene = 'night' in job ? new Night(job.night, job.orders) : new Scene(job.plan, job.options);
  self.postMessage({ id, result: scene.run() } satisfies Reply);
};
