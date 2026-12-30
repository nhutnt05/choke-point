/** The live night: one loudspeaker, a crowd that is already moving, and trouble nobody announces. */
import { DT } from './crowd.ts';
import type { View } from './draw.ts';
import { FULL, Night, SIDES, SPEAK_STEPS, mark } from './night.ts';
import type { Order, Side, Word } from './night.ts';
import { encodeOrders, orderText, troubleText } from './orders.ts';
import { amount } from './report.ts';
import { Runner } from './runner.ts';
import { share } from './share.ts';
import { soundOn } from './sound.ts';
import { hush, prepare, speak } from './voice.ts';

/** Fixed, so that every score was earned at the same pace. */
const SPEED = 2;
const BEST_KEY = 'choke-point-best';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const board = $('board'), panel = $('panel'), caption = $('caption');
const go = $<HTMLButtonElement>('liveGo'), next = $<HTMLButtonElement>('liveNext');

const COLUMNS: readonly [Side, string][] = [['lane', 'Lane'], ['west', 'West'], ['middle', 'Middle'], ['east', 'East']];
const CHOICES: readonly [Word, string][] = [['main', 'Main gate'], ['south', 'South gate'], ['east', 'East gate'], ['wait', 'Wait']];
board.innerHTML = COLUMNS.map(([side, name]) => `<fieldset><legend>${name}</legend>`
  + (side === 'lane' ? [['back', 'Turn back']] as const : CHOICES).map(([word, text]) =>
    `<button type="button" data-side="${side}" data-word="${word}" aria-label="${orderText({ side, word })}">${text}</button>`).join('') + '</fieldset>').join('');
const buttons = [...board.querySelectorAll<HTMLButtonElement>('button')];

function readBest(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, number>; } catch { return {}; }
}

export class Live {
  active = false;
  private number = 1;
  private scene = new Night(1);
  private phase: 'ready' | 'running' | 'done' = 'ready';
  private pending: Pick<Order, 'side' | 'word'> | null = null;
  private said = 0;
  private rival: Order[] | null = null;
  private rivalScore: number | null = null;
  private readonly runner = new Runner();
  /** Called whenever the friend's score becomes known. */
  onRival: () => void = () => {};

  constructor() {
    board.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b) this.order(b.dataset['side'] as Side, b.dataset['word'] as Word);
    });
    go.addEventListener('click', () => { if (this.phase === 'ready') this.start(); else this.open(this.number, this.rival); });
    next.addEventListener('click', () => this.open(this.number + 1));
    panel.addEventListener('click', (e) => { if ((e.target as HTMLElement).id === 'liveShare') this.share(); });
  }

  /** Works out the friend's score ahead of time, so it can be shown during the opening. */
  dare(night: number, rival: Order[] | null): void {
    if (this.number === night && rival && rival === this.rival) return;
    this.runner.cancel();
    this.number = night; this.rival = rival; this.rivalScore = null;
    if (!rival) return;
    this.runner.run([{ night, orders: rival }], (_, r) => {
      this.rivalScore = mark(r.dangerSeconds, r.clear95).total;
      this.onRival();
      if (this.active && this.phase === 'ready') this.showReady(); else if (this.active && this.phase === 'done') this.showResult();
    }).catch(() => { this.rival = null; });
  }

  /** The night to listen to, while it is being played. */
  get playing(): Night | null { return this.phase === 'running' ? this.scene : null; }

  dareText(): string {
    return this.rivalScore === null ? 'A friend dares you to do better.' : `A friend scored ${this.rivalScore} out of 100 on this night. Can you beat that?`;
  }

  open(night: number, rival: Order[] | null = null): void {
    this.dare(night, rival);
    this.active = true; this.phase = 'ready'; this.pending = null; this.said = 0;
    this.scene = new Night(night);
    hush();
    caption.hidden = true;
    history.replaceState(null, '', `#live=${night}${rival ? `&beat=${encodeOrders(rival)}` : ''}`);
    $('nightName').textContent = `Night ${night}`;
    this.showBoard(); this.showReady();
    prepare(buttons.map((b) => b.getAttribute('aria-label')!));
  }

  close(): void {
    this.active = false; this.phase = 'ready';
    this.runner.cancel(); this.rival = null;
    caption.hidden = true;
    hush();
  }

  private showReady(): void {
    const best = readBest()[this.number];
    go.textContent = 'Start the night'; go.hidden = false; next.hidden = true;
    panel.innerHTML = `<p class="big">You have the loudspeaker. The rain is about to start.</p>
      <p>Give orders while people move. The loudspeaker says one thing at a time, and people trust you less each time you change your mind.</p>
      <p>Things will go wrong tonight and nobody will tell you. Watch the crowd.</p>
      ${this.rival ? `<p><b>${this.dareText()}</b></p>` : best === undefined ? '' : `<p>Your best on this night: <b>${best}</b> out of 100.</p>`}`;
  }

  private start(): void {
    this.phase = 'running';
    go.hidden = true; next.hidden = true;
    scrollTo({ top: 0, behavior: 'auto' });
    panel.innerHTML = `<div class="live"><p><b id="liveClock">0:00</b> since the rain started</p><p><b id="liveNow">0</b> people dangerously packed</p></div><p id="liveLeft"></p>`;
    this.showBoard();
    buttons[0]!.focus({ preventScroll: true });
  }

  private order(side: Side, word: Word): void {
    if (this.phase !== 'running') return;
    // While the loudspeaker is busy, the newest press waits its turn.
    this.pending = { side, word };
    this.flush();
  }

  private flush(): void {
    if (this.pending && this.scene.say(this.pending.side, this.pending.word)) this.pending = null;
    const { orders } = this.scene;
    if (orders.length > this.said) {
      this.said = orders.length;
      caption.textContent = orderText(orders[this.said - 1]!); caption.hidden = false;
      if (soundOn()) void speak(caption.textContent);
    }
    this.showBoard();
  }

  private showBoard(): void {
    const { speaking, orders } = this.scene, running = this.phase === 'running';
    for (const b of buttons) {
      const side = b.dataset['side'], word = b.dataset['word'];
      const is = (o: Pick<Order, 'side' | 'word'> | null | undefined): boolean => !!o && o.side === side && o.word === word;
      b.setAttribute('aria-disabled', String(!running));
      b.setAttribute('aria-pressed', String(is(orders.findLast((o) => o.side === side))));
      b.classList.toggle('speaking', running && is(speaking));
      b.classList.toggle('waiting', running && is(this.pending));
    }
    board.style.setProperty('--said', speaking ? `${Math.min(100, ((this.scene.steps - speaking.step) / SPEAK_STEPS) * 100)}%` : '0%');
  }

  private showResult(): void {
    const r = this.scene.result(), m = mark(r.dangerSeconds, r.clear95), best = readBest(), old = best[this.number];
    if (old === undefined || m.total > old) { best[this.number] = m.total; try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch { /* Private windows may refuse. */ } }
    const top = Math.max(old ?? 0, m.total), them = this.rival ? this.rivalScore : null;
    const line = them === null ? '' : m.total > them ? ` You beat your friend’s ${them}.` : m.total === them ? ` Level with your friend’s ${them}.` : ` Your friend’s ${them} still stands.`;
    go.textContent = `Play night ${this.number} again`; go.hidden = false; next.hidden = false; next.textContent = `Go to night ${this.number + 1}`;
    panel.innerHTML = `<p class="score" role="status"><b>${m.total}</b> out of 100.${line}</p>
      <table><thead><tr><th scope="col">Marks</th><th scope="col">Yours</th><th scope="col">What happened</th></tr></thead><tbody>
      <tr><th scope="row">Safety</th><td>${m.safety} of ${FULL.safety}</td><td>${amount(r.dangerSeconds / 60)} minutes of dangerous crowding, ${r.dangerPeak} people at worst</td></tr>
      <tr><th scope="row">Speed</th><td>${m.speed} of ${FULL.speed}</td><td>${Number.isFinite(r.clear95) ? `95% of the yard out in ${Math.round(r.clear95)} seconds` : 'The yard did not clear'}</td></tr></tbody></table>
      <div class="reveal"><p><b>What went wrong tonight</b></p>${troubleText(this.scene.trouble).map((t) => `<p>${t}</p>`).join('')}</div>
      ${top > m.total ? `<p>Your best on this night is ${top}.</p>` : ''}
      <div class="share"><button type="button" id="liveShare">Challenge a friend</button><span id="liveShared" role="status"></span></div>`;
  }

  private share(): void {
    const r = this.scene.result(), { total } = mark(r.dangerSeconds, r.clear95);
    void share(`Rain hits a packed festival and I had the loudspeaker. I scored ${total} out of 100 on night ${this.number}. Can you beat me?`,
      `${location.href.split('#')[0]}#night=${this.number}&beat=${encodeOrders(this.scene.orders)}`, $('liveShared'));
  }

  /** Advances by the time since the last frame, and draws. */
  frame(elapsed: number, budget: number, view: View): void {
    const { scene } = this;
    if (this.phase === 'running') {
      const until = scene.crowd.time + elapsed * SPEED, begun = performance.now();
      while (scene.crowd.time < until - DT / 2 && !scene.finished && performance.now() - begun < budget) { scene.step(); if (this.pending) this.flush(); }
      this.showBoard();
      const t = Math.floor(scene.crowd.time), now = $('liveNow');
      $('liveClock').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      now.textContent = String(scene.crowd.dangerNow); now.classList.toggle('hot', scene.crowd.dangerNow > 0);
      $('liveLeft').textContent = `${scene.yardLeft.toLocaleString('en')} of ${scene.options.yardPeople.toLocaleString('en')} people have left the yard.`;
      if (scene.finished) { this.phase = 'done'; this.showBoard(); this.showResult(); }
    }
    const since = SIDES.slice(0, 3).map((s) => { const o = scene.orders.findLast((x) => x.side === s); return o ? scene.crowd.time - o.step * DT : -1; });
    view.draw(scene, { split: true, since }, true, this.phase === 'done', scene.shut);
  }
}
