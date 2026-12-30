/** Runs jobs across worker threads. The calling script must export `runJob`. */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

export async function pool<J, R>(self: string, jobs: J[], runJob: (job: J) => R, size = 10): Promise<R[]> {
  if (!isMainThread) {
    parentPort!.on('message', (m: { i: number; job: J } | null) => {
      if (!m) return parentPort!.close();
      parentPort!.postMessage({ i: m.i, r: runJob(m.job) });
    });
    void workerData;
    return new Promise(() => {});
  }
  const results: R[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, () => new Promise<void>((resolve, reject) => {
    const w = new Worker(new URL(self));
    const feed = (): void => {
      if (next < jobs.length) { w.postMessage({ i: next, job: jobs[next] }); next++; } else w.postMessage(null);
    };
    w.on('message', (m: { i: number; r: R }) => { results[m.i] = m.r; feed(); });
    w.on('error', reject);
    w.on('exit', () => resolve());
    feed();
  })));
  return results;
}
