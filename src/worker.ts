/** Runs whole simulations off the main thread. */
import { Scene } from './scene.ts';
import type { Options, Plan, Result } from './scene.ts';

export interface Request { id: number; plan: Plan; options: Options }
export interface Reply { id: number; result: Result }

self.onmessage = (e: MessageEvent<Request>): void => {
  const { id, plan, options } = e.data;
  self.postMessage({ id, result: new Scene(plan, options).run() } satisfies Reply);
};
