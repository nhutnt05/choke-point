import '@fontsource/khand/latin-600.css';
import '@fontsource/hind/latin-400.css';
import '@fontsource/hind/latin-600.css';
import './style.css';
import { LEAVE_NOW, ONE_SIDE_AT_A_TIME, STAGGERS, beatPart, challengeHash, fit, fromHash, ownVenue, readChallenge, samePlan, script, toHash, when } from './announcement.ts';
import { Card } from './card.ts';
import { DT } from './crowd.ts';
import { View } from './draw.ts';
import { amount, challengeVerdict, dotChart, median, minutes, people, verdict, worstSpot } from './report.ts';
import { Duel, sidesOf } from './duel.ts';
import { find, peaks } from './finder.ts';
import type { Found } from './finder.ts';
import { Live } from './live.ts';
import { readLive } from './orders.ts';
import { Runner } from './runner.ts';
import { ANNOUNCE_AT, DEFAULTS, GATES, LIMITS, Scene } from './scene.ts';
import type { Order } from './night.ts';
import type { GateId, Options, Plan, Result } from './scene.ts';
import { share } from './share.ts';
import { ambience, onSoundChange, setSound, soundOn, tension, unlock } from './sound.ts';
import { hush, speak } from './voice.ts';
import calibration from './calibration.json';

const CROWDS = 20;
/** Longest the page may spend simulating in one frame. Slow devices run slower, not jerkily. */
const FRAME_BUDGET_MS = 14;
/** The opening shows 45 seconds of crowd in about 11. */
const OPENING_SPEED = 4;

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const form = $<HTMLFormElement>('announcement'), outcome = $('outcome'), caption = $('caption');
const timing = $<HTMLSelectElement>('timing'), queue = $<HTMLSelectElement>('queue'), speed = $<HTMLSelectElement>('speed');
const follow = $<HTMLInputElement>('follow'), habit = $<HTMLInputElement>('habit');
const proof = $('proof'), chart = $('chart'), progress = $('progress'), repeat = $<HTMLButtonElement>('repeat');
const zones = [...document.querySelectorAll<HTMLSelectElement>('[data-zone]')];
for (const z of zones) z.innerHTML = '<option value="">any gate</option><option value="main">the main gate</option><option value="south">the south gate</option><option value="east">the east gate</option>';

let { plan, options } = fromHash(location.hash, LEAVE_NOW, DEFAULTS);
let scene = new Scene(plan, options);
let phase: 'opening' | 'jammed' | 'ready' | 'running' | 'done' = 'ready';
let spoken = 0;
let baseline: Result | null = null;
const view = new View($<HTMLCanvasElement>('yard'));
const baselineRunner = new Runner(), crowdRunner = new Runner(), rivalRunner = new Runner(), findRunner = new Runner();
const card = new Card();
/** The announcement a friend dares the reader to beat, and its result once this browser has worked it out. */
let rival: Plan | null = null, rivalResult: Result | null = null;
/** People packed at once in the opening, if the visitor watched it to the end. */
let seen = 0;

function setRival(next: Plan | null): void {
  rival = next; rivalResult = null;
  rivalRunner.cancel();
  if (!next) return;
  rivalRunner.run([{ plan: next, options }], (_, r) => {
    rivalResult = r;
    if (phase === 'jammed') showJam(); else if (phase === 'ready') showReady(); else if (phase === 'done') showResult();
  }).catch(() => { setRival(null); if (phase === 'done') showResult(); });
}

const live = new Live();
live.onRival = () => { if (phase === 'jammed') showJam(); };
/** Set while the opening plays for somebody who was challenged to a live night. */
let liveDare = readLive(location.hash);

type Mode = 'plan' | 'venue' | 'live';
let mode: Mode = 'plan';

/** Switches between the festival yard, the reader's own venue and a live night. */
function showMode(next: Mode): void {
  mode = next;
  root.classList.toggle('livemode', mode === 'live'); root.classList.toggle('venuemode', mode === 'venue');
  for (const [id, m] of [['modePlan', 'plan'], ['modeVenue', 'venue'], ['modeLive', 'live']] as const) $(id).setAttribute('aria-pressed', String(mode === m));
}

type Venue = Pick<Options, 'yardPeople' | 'queuePeople' | 'widths'>;
const venueOf = ({ yardPeople, queuePeople, widths }: Options): Venue => ({ yardPeople, queuePeople, widths });
const FESTIVAL = venueOf(DEFAULTS);
/** The reader's own venue, kept while they look at the other modes. */
let own: Venue = FESTIVAL;
const yardPeople = $<HTMLInputElement>('yardPeople'), lanePeople = $<HTMLInputElement>('lanePeople');
const doors = [...document.querySelectorAll<HTMLSelectElement>('[data-gate]')];
for (const d of doors) d.innerHTML = LIMITS.widths[d.dataset['gate'] === 'main' ? 'main' : 'side'].map((w) => `<option value="${w}">${w ? `${w} m wide` : 'shut'}</option>`).join('');

function readVenue(): Venue {
  const width = (g: GateId): number => Number(doors.find((d) => d.dataset['gate'] === g)!.value);
  return { yardPeople: Number(yardPeople.value), queuePeople: Number(lanePeople.value), widths: { main: width('main'), east: width('east'), south: width('south') } };
}

function goLive(night: number, beat: Order[] | null = null): void {
  baselineRunner.cancel(); crowdRunner.cancel(); findRunner.cancel();
  phase = 'ready';
  showMode('live'); live.open(night, beat);
  scrollTo({ top: 0, behavior: 'auto' });
  $('liveGo').focus({ preventScroll: true });
}

/** Opens the festival yard, or the reader's own venue the way they left it. */
function goPlan(next: 'plan' | 'venue'): void {
  live.close(); showMode(next);
  const venue = next === 'venue' ? own : FESTIVAL;
  // The same yard keeps its challenge and its results; another one starts afresh.
  reset(sameVenue(venue, options) ? {} : { options: { ...options, ...venue } });
}

const sameVenue = (a: Venue, b: Venue): boolean =>
  a.yardPeople === b.yardPeople && a.queuePeople === b.queuePeople && GATES.every((g) => a.widths[g] === b.widths[g]);

const duel = new Duel();
/** Replays this crowd twice at once: the announcement to compare with, and the reader's own. */
function openDuel(): void {
  hush(); caption.hidden = true;
  duel.open([rival ?? LEAVE_NOW, plan], [rival ? 'Your friend' : '“Everyone, leave now”', 'Your words'], options);
  $('duelClose').focus({ preventScroll: true });
}

function closeDuel(): void {
  duel.close(); caption.hidden = false;
  view.resize();
  ($('watch') ?? $('go')).focus({ preventScroll: true });
}

const dare = (): string => (rivalResult ? `A friend kept it to ${people(rivalResult.dangerPeak)}. Can you beat that?` : 'A friend dares you to do better.');

/** The first thing a visitor sees: the obvious announcement going wrong. */
const root = document.documentElement, line = $('line'), toll = $('toll'), take = $<HTMLButtonElement>('take');

function playOpening(): void {
  const t = scene.crowd.time;
  if (t >= ANNOUNCE_AT && !line.classList.contains('spoken')) { line.classList.add('spoken'); line.textContent = '“Everyone, leave now.”'; if (soundOn()) void speak('Everyone, leave now.'); }
  if (scene.crowd.dangerNow) toll.innerHTML = `<b>${people(scene.crowd.dangerNow)}</b> dangerously packed`;
  const near = Math.max(0, Math.min(1, (t - 20) / 18));
  view.look(near * near * (3 - 2 * near));
  const { dangerNow, dangerPeak } = scene.crowd;
  if ((t > 40 && dangerNow < 0.75 * dangerPeak) || t > 60 || scene.finished) { phase = 'jammed'; showJam(); take.focus({ preventScroll: true }); }
}

function showJam(): void {
  root.classList.add('jammed'); line.classList.remove('spoken');
  const { dangerPeak } = scene.crowd;
  line.textContent = dangerPeak ? `${people(dangerPeak)} dangerously packed.` : 'Nobody was dangerously packed.';
  toll.textContent = liveDare?.beat ? live.dareText() : rival ? dare() : dangerPeak ? '“Everyone, leave now” sounded like the safe thing to say.' : 'Not every crowd jams. Try your own words.';
  take.textContent = liveDare?.beat ? 'Take the loudspeaker' : 'Now you make the announcement';
}

function endOpening(): void {
  if (phase === 'jammed') seen = scene.crowd.dangerPeak;
  root.classList.remove('opening', 'jammed');
  view.look(0);
  if (liveDare?.beat) { const { night, beat } = liveDare; liveDare = null; goLive(night, beat); return; }
  reset();
  timing.focus({ preventScroll: true });
}

function showPlan(): void {
  timing.value = String(plan.staggerSeconds);
  queue.value = plan.tellQueue ? '1' : '0';
  for (const z of zones) z.value = plan.gates[Number(z.dataset['zone'])] ?? '';
  follow.value = String(Math.round(options.compliance * 100)); habit.value = String(Math.round(options.habit * 100));
  $('followOut').textContent = `${follow.value}%`; $('habitOut').textContent = `${habit.value}%`;
  yardPeople.value = String(options.yardPeople); lanePeople.value = String(options.queuePeople);
  for (const d of doors) d.value = String(options.widths[d.dataset['gate'] as GateId]);
  showPeople();
  // A shut gate cannot be named, and without a queue there is nobody to turn back.
  for (const z of zones) for (const o of z.options) o.hidden = o.disabled = !!o.value && !options.widths[o.value as GateId];
  $('queueLine').hidden = !options.queuePeople;
}

function showPeople(): void {
  $('yardOut').textContent = Number(yardPeople.value).toLocaleString('en'); $('laneOut').textContent = lanePeople.value;
}

function readPlan(): Plan {
  const gates: [GateId | null, GateId | null, GateId | null] = [null, null, null];
  for (const z of zones) gates[Number(z.dataset['zone'])] = (z.value || null) as GateId | null;
  return { staggerSeconds: Number(timing.value), gates, tellQueue: queue.value === '1' };
}

/** Puts the crowd back where it was when the rain started. */
function reset(next: { plan?: Plan; options?: Options } = {}): void {
  // A challenge is about one crowd, so it ends when the crowd changes.
  if (next.options) { baseline = null; seen = 0; setRival(null); }
  options = next.options ?? options; plan = fit(next.plan ?? plan, options);
  if (mode === 'venue') own = venueOf(options);
  scene = new Scene(plan, options);
  phase = 'ready'; spoken = 0;
  baselineRunner.cancel(); crowdRunner.cancel(); findRunner.cancel();
  hush();
  caption.hidden = true; proof.hidden = true; chart.innerHTML = ''; progress.textContent = ''; repeat.disabled = false;
  history.replaceState(null, '', toHash(plan, options) + (rival ? `&${beatPart(rival)}` : ''));
  showPlan(); showReady();
}

function showReady(): void {
  $('go').textContent = 'Announce it';
  outcome.innerHTML = `<p class="big">Heavy rain has just started.</p>
    <p>${options.yardPeople.toLocaleString('en')} people are in the yard. ${options.queuePeople ? `Another ${options.queuePeople} are in the lane, pushing in to find shelter. ` : ''}What do you tell them?</p>
    ${seen && !rival && samePlan(plan, LEAVE_NOW) ? `<p>“Everyone, leave now” packed ${people(seen)} together. Change the words, then announce it.</p>` : ''}
    ${rival ? `<p><b>${dare()}</b></p>` : ''}`;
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
  if (soundOn()) void speak(line.text);
}

function showLive(): void {
  const t = Math.floor(scene.crowd.time), now = $('now');
  $('clock').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  now.textContent = String(scene.crowd.dangerNow);
  now.classList.toggle('hot', scene.crowd.dangerNow > 0);
  $('left').textContent = `${scene.yardLeft.toLocaleString('en')} of ${options.yardPeople.toLocaleString('en')} people have left the yard.`;
}

const seconds = (r: Result): string => (Number.isFinite(r.clear95) ? `${Math.round(r.clear95)} seconds` : 'not within 5 minutes');

function headline(r: Result, other: Result | null): string {
  const spot = worstSpot(scene);
  const change = !other || other.dangerPeak === r.dangerPeak ? '' : `, ${r.dangerPeak < other.dangerPeak ? 'down' : 'up'} from ${other.dangerPeak}`;
  if (!spot) return `Nobody was dangerously packed${change}.`;
  return `${people(r.dangerPeak)} ${r.dangerPeak === 1 ? 'was' : 'were'} dangerously packed at once${change}. The worst spot was ${spot}.`;
}

function showResult(): void {
  const mine = scene.result(), first = samePlan(plan, LEAVE_NOW);
  if (first) baseline = mine;
  // In a challenge the friend's result takes the place of "Everyone, leave now".
  const other = rival ? rivalResult : first ? null : baseline, alone = first && !rival;
  const row = (name: string, f: (r: Result) => string): string =>
    `<tr><th scope="row">${name}</th><td>${f(mine)}</td>${alone ? '' : `<td>${other ? f(other) : 'working…'}</td>`}</tr>`;
  outcome.innerHTML = `<p class="big">${rival && rivalResult ? challengeVerdict(mine, rivalResult) : headline(mine, rival ? null : other)}</p>
    ${alone ? '<p>Can you do better? Change the announcement, or <button type="button" id="suggest">Try “one side at a time”</button></p>' : ''}
    <table><thead><tr><th scope="col">Same crowd, same rain</th><th scope="col">${alone ? 'Result' : 'Yours'}</th>${alone ? '' : `<th scope="col">${rival ? 'Your friend’s' : '“Everyone, leave now”'}</th>`}</tr></thead><tbody>
    ${row('Most people dangerously packed at once', (r) => String(r.dangerPeak))}
    ${row('Dangerous crowding, added up over everyone', (r) => `${amount(minutes(r))} minutes`)}
    ${row('95% of the yard had left after', seconds)}</tbody></table>
    ${alone ? '' : '<button type="button" id="watch">Watch both side by side</button>'}
    ${rival ? `<details><summary>Show what your friend announced</summary>${script(rival).map((l) => `<p>${when(l.at)}: “${l.text}”</p>`).join('')}</details>` : ''}
    ${first ? '' : '<div class="share"><button type="button" id="challenge">Challenge a friend</button><button type="button" id="makeCard">Make the announcement card</button><span id="shared" role="status"></span></div><p>That was a plan. Now try it <button type="button" id="tryLive">live, when things go wrong</button></p>'}`;
  $('go').textContent = 'Announce it again';
  proof.hidden = first;
}

/** Shares a link that asks someone else to beat this announcement with the same crowd. */
async function challenge(): Promise<void> {
  const url = location.href.split('#')[0] + challengeHash(plan, options);
  const text = `Rain hits a packed festival. My announcement kept it to ${people(scene.crowd.dangerPeak)} dangerously packed at once. Can you beat me?`;
  await share(text, url, $('shared'));
}

/** The card for the announcement that has just been watched. */
function openCard(): void {
  const mine = scene.crowd.dangerPeak;
  card.open({ plan, options, evidence: `In one simulated crowd it packed ${mine ? people(mine) : 'nobody'} dangerously close${mine ? ' at the worst moment' : ''}${baseline ? `, against ${baseline.dangerPeak} after “Everyone, leave now”` : ''}.` });
}

/** How many different announcements this venue allows. */
const possible = (o: Options): number => STAGGERS.length * (1 + GATES.filter((g) => o.widths[g]).length) ** 3 * (o.queuePeople ? 2 : 1);
let found: Found | null = null;

/** Searches for the best announcement for this venue and puts it into the form. */
async function findWords(): Promise<void> {
  reset();
  found = null;
  const forOptions = options;
  outcome.innerHTML = `<p class="big">Trying announcements on your crowd…</p><p id="tries">0 runs finished</p><progress id="bar" max="1" value="0"></progress>
    <p>This can take a minute or two. Changing anything stops it.</p>`;
  // On a phone the result is below the controls.
  if (outcome.getBoundingClientRect().top > innerHeight - 120) outcome.scrollIntoView({ block: 'center' });
  let before = 0, inBatch = 0, planned = 1;
  const show = (): void => { const n = before + inBatch, bar = $<HTMLProgressElement>('bar'); if (!bar) return; bar.value = Math.max(bar.value, Math.min(0.98, n / planned)); $('tries').textContent = `${n} runs finished`; };
  try {
    const result = await find(forOptions, async (jobs) => {
      const results: Result[] = new Array(jobs.length);
      if (jobs.length) await findRunner.run(jobs, (i, r) => { results[i] = r; inBatch++; show(); });
      return results;
    }, (done, total) => { before = done; inBatch = 0; planned = total; show(); });
    if (options !== forOptions) return;
    found = result;
    reset({ plan: result.plan });
    showFound(result);
  } catch {
    outcome.innerHTML = '<p class="big">The search stopped before it finished.</p><p>Press “Find the safest words” to try again.</p>';
  }
}

function showFound(f: Found): void {
  const [mine, theirs] = [peaks(f.yours), peaks(f.theirs)];
  const slower = Math.round(median(f.yours.map((r) => r.clear95)) - median(f.theirs.map((r) => r.clear95)));
  const pace = !Number.isFinite(slower) ? '' : Math.abs(slower) < 1 ? 'Both clear the yard equally fast.' : `They clear the yard ${Math.abs(slower)} second${Math.abs(slower) === 1 ? '' : 's'} ${slower > 0 ? 'later' : 'sooner'} than “Everyone, leave now”.`;
  // With so few people packed either way, the words are not what this venue needs.
  const easy = theirs <= 5, simple = samePlan(f.plan, LEAVE_NOW);
  outcome.innerHTML = `<p class="big">${easy ? `Your gates can cope: “Everyone, leave now” packed ${theirs ? `only ${people(theirs)}` : 'nobody'} dangerously close.` : mine < theirs ? `Safer words found: ${people(mine)} dangerously packed at once, not ${theirs}.` : 'The search found nothing safer than “Everyone, leave now”. Try wider gates or fewer people.'}</p>
    ${easy ? `<p>${simple ? 'Simple words are enough here.' : `The best words the search found packed ${mine ? people(mine) : 'nobody'}.`}</p>` : ''}
    ${script(f.plan).map((l) => `<p>${when(l.at)}: <b>“${l.text}”</b></p>`).join('')}
    ${simple ? '' : `<p>${pace}</p>`}
    <div class="share"><button type="button" id="watchFound">Watch it</button><button type="button" id="cardFound">Make the announcement card</button></div>
    <p class="small">Middle result of ${f.yours.length} random crowds that the search had not seen. It tried ${f.tried} of the ${possible(options)} announcements you can make here, so a better one may exist.</p>`;
}

function openFoundCard(): void {
  if (!found) return;
  const mine = peaks(found.yours), other = samePlan(found.plan, LEAVE_NOW) ? '' : `, against ${peaks(found.theirs)} after “Everyone, leave now”`;
  card.open({ plan: found.plan, options, evidence: `In the middle one of ${found.yours.length} simulated crowds it packed ${mine ? people(mine) : 'nobody'} dangerously close${mine ? ' at the worst moment' : ''}${other}.` });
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
  if (phase === 'running' || phase === 'opening') {
    const pace = phase === 'opening' ? OPENING_SPEED : Number(speed.value);
    const until = scene.crowd.time + elapsed * pace, begun = performance.now();
    while (scene.crowd.time < until - DT / 2 && !scene.finished && performance.now() - begun < FRAME_BUDGET_MS) { scene.step(); if (phase === 'running') announce(); }
  }
  if (phase === 'opening') playOpening();
  else if (phase === 'running') {
    showLive();
    if (scene.finished) { phase = 'done'; showResult(); }
  }
  if (duel.active) duel.frame(elapsed, FRAME_BUDGET_MS);
  else if (live.active) live.frame(elapsed, FRAME_BUDGET_MS, view);
  else view.draw(scene, sidesOf(scene, plan), true, phase === 'done' || phase === 'jammed');
  const heard = live.active ? live.playing : phase === 'running' || phase === 'opening' ? scene : null;
  ambience(duel.active ? duel.level : heard && tension(heard));
  requestAnimationFrame(frame);
}

form.addEventListener('submit', (e) => { e.preventDefault(); start(); });
form.addEventListener('change', (e) => { if (e.target !== speed) reset({ plan: readPlan() }); });
const soundButton = $('sound');
onSoundChange(() => { soundButton.textContent = soundOn() ? 'Sound is on' : 'Sound is off'; soundButton.setAttribute('aria-pressed', String(soundOn())); });
soundButton.addEventListener('click', () => { setSound(!soundOn()); if (!soundOn()) hush(); });
// Any other first click also switches the sound on, unless the visitor has turned it off.
document.addEventListener('click', (e) => { if (e.target !== soundButton) unlock(); }, true);
outcome.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).id === 'challenge') void challenge();
  if ((e.target as HTMLElement).id === 'tryLive') goLive(1);
  if ((e.target as HTMLElement).id === 'watch') openDuel();
  if ((e.target as HTMLElement).id === 'makeCard') openCard();
  if ((e.target as HTMLElement).id === 'watchFound') start();
  if ((e.target as HTMLElement).id === 'cardFound') openFoundCard();
  if ((e.target as HTMLElement).id === 'suggest') { reset({ plan: ONE_SIDE_AT_A_TIME }); $('go').focus({ preventScroll: true }); }
});
for (const [input, key] of [[follow, 'compliance'], [habit, 'habit']] as const) {
  input.addEventListener('input', () => { $(`${input.id}Out`).textContent = `${input.value}%`; });
  input.addEventListener('change', () => reset({ options: { ...options, [key]: Number(input.value) / 100 } }));
}
$('shuffle').addEventListener('click', () => reset({ options: { ...options, seed: 1 + Math.floor(Math.random() * 999000) } }));
repeat.addEventListener('click', () => { void testCrowds(); });
take.addEventListener('click', endOpening);
$('duelClose').addEventListener('click', closeDuel);
$('duelAgain').addEventListener('click', openDuel);
$('modePlan').addEventListener('click', () => { if (mode !== 'plan') goPlan('plan'); });
$('modeVenue').addEventListener('click', () => { if (mode !== 'venue') goPlan('venue'); });
const venue = $<HTMLFormElement>('venue');
venue.addEventListener('submit', (e) => e.preventDefault());
venue.addEventListener('input', showPeople);
venue.addEventListener('change', () => reset({ options: { ...options, ...readVenue() } }));
$('find').addEventListener('click', () => { void findWords(); });
$('modeLive').addEventListener('click', () => { if (!live.active) goLive(1); });
addEventListener('hashchange', () => {
  // A link without an announcement of its own, such as a challenge, starts from the beginning.
  if (!/(gates|live)=/.test(location.hash)) { location.reload(); return; }
  if (duel.active) duel.close();
  const night = readLive(location.hash);
  if (night) { goLive(night.night, night.beat); return; }
  if (live.active) live.close();
  const beat = readChallenge(location.hash);
  const next = fromHash(location.hash, plan, { ...options, ...FESTIVAL });
  showMode(ownVenue(next.options) ? 'venue' : 'plan');
  reset(next);
  if (beat) { setRival(beat); reset(); }
});
new ResizeObserver(() => view.resize()).observe($('yard'));
void document.fonts.ready.then(() => view.resize());

$('calibration').innerHTML = calibration.map((c) => `<tr><th scope="row">${c.width.toFixed(1)} m</th><td>${c.measured.toFixed(2)}</td><td>${c.simulated.toFixed(2)}</td></tr>`).join('');
setRival(readChallenge(location.hash));
if (ownVenue(options)) { own = venueOf(options); showMode('venue'); }
if (root.classList.contains('opening')) {
  phase = 'opening';
  if (liveDare?.beat) live.dare(liveDare.night, liveDare.beat);
  // A night's link without a score to beat needs no explaining: the opening leads to the plan as usual.
} else if (liveDare) goLive(liveDare.night, liveDare.beat);
else reset();
requestAnimationFrame(frame);
