import '@fontsource/khand/latin-600.css';
import '@fontsource/hind/latin-400.css';
import '@fontsource/hind/latin-600.css';
import './style.css';
import { LEAVE_NOW, ONE_SIDE_AT_A_TIME, fromHash, samePlan, script, toHash } from './announcement.ts';
import { DT } from './crowd.ts';
import { View } from './draw.ts';
import { amount, dotChart, median, minutes, verdict, worstSpot } from './report.ts';
import { Runner } from './runner.ts';
import { ANNOUNCE_AT, DEFAULTS, Scene } from './scene.ts';
import type { GateId, Options, Plan, Result } from './scene.ts';
import calibration from './calibration.json';

const CROWDS = 20;
/** Longest the page may spend simulating in one frame. Slow devices run slower, not jerkily. */
const FRAME_BUDGET_MS = 14;

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const form = $<HTMLFormElement>('announcement'), outcome = $('outcome'), caption = $('caption');
const timing = $<HTMLSelectElement>('timing'), queue = $<HTMLSelectElement>('queue'), speed = $<HTMLSelectElement>('speed');
const voice = $<HTMLInputElement>('voice'), follow = $<HTMLInputElement>('follow'), habit = $<HTMLInputElement>('habit');
const proof = $('proof'), chart = $('chart'), progress = $('progress'), repeat = $<HTMLButtonElement>('repeat');
const zones = [...document.querySelectorAll<HTMLSelectElement>('[data-zone]')];
for (const z of zones) z.innerHTML = '<option value="">any gate</option><option value="main">the main gate</option><option value="south">the south gate</option><option value="east">the east gate</option>';

let { plan, options } = fromHash(location.hash, LEAVE_NOW, DEFAULTS);
let scene = new Scene(plan, options);
let phase: 'ready' | 'running' | 'done' = 'ready';
let spoken = 0;
let baseline: Result | null = null;
const view = new View($<HTMLCanvasElement>('yard'));
const baselineRunner = new Runner(), crowdRunner = new Runner();

function showPlan(): void {
  timing.value = String(plan.staggerSeconds);
  queue.value = plan.tellQueue ? '1' : '0';
  for (const z of zones) z.value = plan.gates[Number(z.dataset['zone'])] ?? '';
  follow.value = String(Math.round(options.compliance * 100)); habit.value = String(Math.round(options.habit * 100));
  $('followOut').textContent = `${follow.value}%`; $('habitOut').textContent = `${habit.value}%`;
}

function readPlan(): Plan {
  const gates: [GateId | null, GateId | null, GateId | null] = [null, null, null];
  for (const z of zones) gates[Number(z.dataset['zone'])] = (z.value || null) as GateId | null;
  return { staggerSeconds: Number(timing.value), gates, tellQueue: queue.value === '1' };
}

/** Puts the crowd back where it was when the rain started. */
function reset(next: { plan?: Plan; options?: Options } = {}): void {
  if (next.options) baseline = null;
  plan = next.plan ?? plan; options = next.options ?? options;
  scene = new Scene(plan, options);
  phase = 'ready'; spoken = 0;
  baselineRunner.cancel(); crowdRunner.cancel();
  window.speechSynthesis?.cancel();
  caption.hidden = true; proof.hidden = true; chart.innerHTML = ''; progress.textContent = ''; repeat.disabled = false;
  history.replaceState(null, '', toHash(plan, options));
  showPlan(); showReady();
}

function showReady(): void {
  $('go').textContent = 'Announce it';
  outcome.innerHTML = `<p class="big">Heavy rain has just started.</p>
    <p>${options.yardPeople.toLocaleString('en')} people are in the yard. Another ${options.queuePeople} are in the lane, pushing in to find shelter. What do you tell them?</p>`;
}

function start(): void {
  reset({ plan: readPlan() });
  phase = 'running';
  scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  $('go').textContent = 'Start again';
  outcome.innerHTML = `<div class="live"><p><b id="clock">0:00</b> since the rain started</p>
    <p><b id="now">0</b> people dangerously packed</p></div><p id="left"></p>`;
  if (!samePlan(plan, LEAVE_NOW) && !baseline) {
    const forOptions = options;
    baselineRunner.run([{ plan: LEAVE_NOW, options }], (_, r) => {
      if (options !== forOptions) return;
      baseline = r;
      if (phase === 'done') showResult();
    }).catch(() => { /* The comparison column simply stays empty. */ });
  }
}

/** Shows, and optionally speaks, each line of the announcement as its moment comes. */
function announce(): void {
  const lines = script(plan), line = lines[spoken];
  if (!line || scene.crowd.time < ANNOUNCE_AT + line.at) return;
  spoken++;
  caption.textContent = line.text; caption.hidden = false;
  if (voice.checked && window.speechSynthesis) {
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(line.text));
  }
}

function showLive(): void {
  const t = Math.floor(scene.crowd.time), now = $('now');
  $('clock').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  now.textContent = String(scene.crowd.dangerNow);
  now.classList.toggle('hot', scene.crowd.dangerNow > 0);
  $('left').textContent = `${scene.yardLeft.toLocaleString('en')} of ${options.yardPeople.toLocaleString('en')} people have left the yard.`;
}

const seconds = (r: Result): string => (Number.isFinite(r.clear95) ? `${Math.round(r.clear95)} seconds` : 'did not clear');

function headline(r: Result, other: Result | null): string {
  const spot = worstSpot(scene);
  const change = !other || other.dangerPeak === r.dangerPeak ? '' : `, ${r.dangerPeak < other.dangerPeak ? 'down' : 'up'} from ${other.dangerPeak}`;
  if (!spot) return `Nobody was dangerously packed${change}.`;
  const people = r.dangerPeak === 1 ? '1 person was' : `${r.dangerPeak} people were`;
  return `${people} dangerously packed at once${change}. The worst spot was ${spot}.`;
}

function showResult(): void {
  const mine = scene.result(), first = samePlan(plan, LEAVE_NOW);
  if (first) baseline = mine;
  const other = first ? null : baseline;
  const row = (name: string, f: (r: Result) => string): string =>
    `<tr><th scope="row">${name}</th><td>${f(mine)}</td>${first ? '' : `<td>${other ? f(other) : 'working…'}</td>`}</tr>`;
  outcome.innerHTML = `<p class="big">${headline(mine, other)}</p>
    ${first ? '<p>Can you do better? Change the announcement, or <button type="button" id="suggest">Try “one side at a time”</button></p>' : ''}
    <table><thead><tr><th scope="col">Same crowd, same rain</th><th scope="col">${first ? 'Result' : 'Yours'}</th>${first ? '' : '<th scope="col">“Everyone, leave now”</th>'}</tr></thead><tbody>
    ${row('Most people dangerously packed at once', (r) => String(r.dangerPeak))}
    ${row('Dangerous crowding, added up over everyone', (r) => `${amount(minutes(r))} minutes`)}
    ${row('95% of the yard had left after', seconds)}</tbody></table>`;
  $('go').textContent = 'Announce it again';
  proof.hidden = first;
}

async function testCrowds(): Promise<void> {
  repeat.disabled = true; chart.innerHTML = '';
  const seeds = Array.from({ length: CROWDS }, (_, i) => options.seed + i);
  const jobs = [plan, LEAVE_NOW].flatMap((p) => seeds.map((seed) => ({ plan: p, options: { ...options, seed } })));
  const results: Result[] = new Array(jobs.length);
  let done = 0;
  progress.textContent = `0 of ${jobs.length} runs finished`;
  try {
    await crowdRunner.run(jobs, (i, r) => { results[i] = r; progress.textContent = `${++done} of ${jobs.length} runs finished`; });
  } catch {
    progress.textContent = 'The test stopped before it finished. Press the button to run it again.';
    repeat.disabled = false;
    return;
  }
  const yours = results.slice(0, CROWDS), theirs = results.slice(CROWDS);
  const slower = median(yours.map((r) => r.clear95)) - median(theirs.map((r) => r.clear95));
  const pace = !Number.isFinite(slower) ? '' : Math.abs(slower) < 1 ? ' Both cleared the yard equally fast.'
    : ` It cleared the yard ${Math.abs(slower).toFixed(0)} seconds ${slower > 0 ? 'later' : 'sooner'}.`;
  progress.textContent = verdict(yours, theirs) + pace;
  chart.innerHTML = `<p>Minutes of dangerous crowding. Each dot is one crowd and the line marks the middle one.</p>${dotChart(yours, theirs)}`;
  repeat.disabled = false;
}

let last = performance.now();
function frame(now: number): void {
  const elapsed = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (phase === 'running') {
    const until = scene.crowd.time + elapsed * Number(speed.value), begun = performance.now();
    while (scene.crowd.time < until - DT / 2 && !scene.finished && performance.now() - begun < FRAME_BUDGET_MS) { scene.step(); announce(); }
    showLive();
    if (scene.finished) { phase = 'done'; showResult(); }
  }
  view.draw(scene, plan, true, phase === 'done');
  requestAnimationFrame(frame);
}

form.addEventListener('submit', (e) => { e.preventDefault(); start(); });
form.addEventListener('change', (e) => { if (e.target !== speed && e.target !== voice) reset({ plan: readPlan() }); });
voice.addEventListener('change', () => { if (!voice.checked) window.speechSynthesis?.cancel(); });
outcome.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).id === 'suggest') { reset({ plan: ONE_SIDE_AT_A_TIME }); $('go').focus({ preventScroll: true }); }
});
for (const [input, key] of [[follow, 'compliance'], [habit, 'habit']] as const) {
  input.addEventListener('input', () => { $(`${input.id}Out`).textContent = `${input.value}%`; });
  input.addEventListener('change', () => reset({ options: { ...options, [key]: Number(input.value) / 100 } }));
}
$('shuffle').addEventListener('click', () => reset({ options: { ...options, seed: 1 + Math.floor(Math.random() * 999000) } }));
repeat.addEventListener('click', () => { void testCrowds(); });
addEventListener('hashchange', () => reset(fromHash(location.hash, plan, options)));
new ResizeObserver(() => view.resize()).observe($('yard'));
void document.fonts.ready.then(() => view.resize());

$('calibration').innerHTML = calibration.map((c) => `<tr><th scope="row">${c.width.toFixed(1)} m</th><td>${c.measured.toFixed(2)}</td><td>${c.simulated.toFixed(2)}</td></tr>`).join('');
reset();
requestAnimationFrame(frame);
