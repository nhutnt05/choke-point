/** The loudspeaker's voice: recorded sentences, the same for everyone. See scripts/voice.py. */

import { duck } from './sound.ts';

/** One recording for each sentence of an announcement. */
export const clipsFor = (text: string): string[] =>
  text.split(/(?<=\.)\s+/).filter(Boolean).map((s) => s.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''));

const loaded = new Map<string, HTMLAudioElement>();
let playing: HTMLAudioElement | null = null;
/** Goes up with every new announcement, so that an older one stops after its current sentence. */
let turn = 0;
let release = (): void => {};

function clip(name: string): HTMLAudioElement {
  let a = loaded.get(name);
  if (!a) { a = new Audio(new URL(`voice/${name}.mp3`, document.baseURI).href); a.preload = 'auto'; loaded.set(name, a); }
  return a;
}

/** Fetches recordings ahead of time, so that the first order is not late. */
export function prepare(texts: readonly string[]): void {
  for (const t of texts) for (const name of clipsFor(t)) clip(name).load();
}

export function hush(): void {
  turn++;
  playing?.pause();
  playing = null;
  release();
  duck(false);
  window.speechSynthesis?.cancel();
}

export async function speak(text: string): Promise<void> {
  hush();
  const mine = turn;
  duck(true);
  try {
    for (const name of clipsFor(text)) {
      const a = playing = clip(name);
      a.currentTime = 0;
      const ended = new Promise<void>((resolve) => { release = resolve; a.onended = () => resolve(); });
      await a.play();
      await ended;
      if (mine !== turn) return;
    }
    duck(false);
  } catch {
    if (mine === turn) duck(false);
    // Without the recordings, for example offline, the browser's own voice is better than silence.
    if (mine === turn && window.speechSynthesis) window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }
}
