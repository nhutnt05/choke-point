/** Rain, and a crowd that gets louder as it is packed tighter. Browsers allow sound only after a click. */
import { CROWDED_DENSITY } from './draw.ts';
import type { Scene } from './scene.ts';

/** The recording repeats every 12 seconds. Its ends hold a little silence, so the loop stays inside them. */
const LOOP = { start: 0.2, end: 12.2 };
const RAIN = 0.11, QUIET = 0.05, LOUD = 0.75;

let wanted = true;
let ctx: AudioContext | null = null;
let rain: GainNode, crowd: GainNode, tone: BiquadFilterNode, all: GainNode;
let listener: () => void = () => {};

/** Whether the visitor can hear anything at the moment. */
export const soundOn = (): boolean => wanted && ctx !== null;
export function onSoundChange(f: () => void): void { listener = f; }

/** Must be called from a click. Does nothing if the visitor turned the sound off. */
export function unlock(): void {
  if (!wanted || ctx || !window.AudioContext) return;
  const c = ctx = new AudioContext();
  const node = (value: number): GainNode => { const g = c.createGain(); g.gain.value = value; return g; };
  all = node(1); all.connect(c.destination);
  rain = node(0); crowd = node(0);
  tone = c.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 900;
  rain.connect(all); crowd.connect(tone).connect(all);

  const noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const drops = c.createBufferSource(), band = c.createBiquadFilter();
  drops.buffer = noise; drops.loop = true;
  band.type = 'bandpass'; band.frequency.value = 2600; band.Q.value = 0.4;
  drops.connect(band).connect(rain); drops.start();

  void fetch(new URL('crowd.mp3', document.baseURI)).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((buffer) => {
    const people = c.createBufferSource();
    people.buffer = buffer; people.loop = true; people.loopStart = LOOP.start; people.loopEnd = LOOP.end;
    people.connect(crowd); people.start(0, LOOP.start);
  }).catch(() => { /* The rain alone will do. */ });
  // Nothing is worse than a crowd shouting from a tab nobody can find.
  document.addEventListener('visibilitychange', () => { if (document.hidden) void c.suspend(); else if (wanted) void c.resume(); });
  listener();
}

export function setSound(on: boolean): void {
  wanted = on;
  if (on) { if (ctx) void ctx.resume(); else unlock(); } else void ctx?.suspend();
  listener();
}

/** How tense a crowd is, from 0 to 1: people who are crowded count a little, people in danger a lot. */
export function tension(scene: Scene): number {
  const { n, out, density, dangerNow } = scene.crowd;
  let crowded = 0;
  for (let i = 0; i < n; i++) if (!out[i] && density[i]! >= CROWDED_DENSITY) crowded++;
  return Math.min(1, crowded / 700 + dangerNow / 150);
}

/** Follows the crowd on screen. null fades everything out. */
export function ambience(level: number | null): void {
  if (!ctx) return;
  const t = ctx.currentTime;
  rain.gain.setTargetAtTime(level === null ? 0 : RAIN, t, 0.4);
  crowd.gain.setTargetAtTime(level === null ? 0 : QUIET + (LOUD - QUIET) * level, t, 0.35);
  // A packed crowd also sounds closer and sharper.
  tone.frequency.setTargetAtTime(900 + 4500 * (level ?? 0), t, 0.35);
}

/** Lowers the surroundings while the loudspeaker is talking. */
export function duck(on: boolean): void {
  if (ctx) all.gain.setTargetAtTime(on ? 0.45 : 1, ctx.currentTime, 0.12);
}
