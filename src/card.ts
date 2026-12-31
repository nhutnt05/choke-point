/** The announcement as one A4 page: who reads what, when, and which gates it needs. */
import { script, when } from './announcement.ts';
import { COLOURS } from './draw.ts';
import { GATES, fences } from './scene.ts';
import type { GateId, Options, Plan } from './scene.ts';

export interface CardData {
  plan: Plan; options: Options;
  /** One sentence on what the simulation showed. */
  evidence: string;
}

const WARNING = 'A simulation of a made-up yard, not a safety certificate. Check the plan with whoever is responsible for safety.';
const NAMES: Record<GateId, string> = { main: 'Main gate', east: 'East gate', south: 'South gate' };
/** Middle of each side of the yard, and of each gate, in metres. */
const SIDE_SPOTS = [[7.3, 13], [22, 13], [36.7, 13]] as const;
const GATE_SPOTS: Record<GateId, readonly [number, number]> = { main: [0, 13], east: [44, 13], south: [25.8, 0] };

const gateList = (o: Options): string => GATES.filter((g) => o.widths[g]).map((g) => `${NAMES[g].toLowerCase()} (${o.widths[g]}\u00a0m)`).join(', ');
export const venueText = (o: Options): string => `${o.yardPeople.toLocaleString('en')} people in the yard${o.queuePeople ? `, ${o.queuePeople} in the lane` : ''}`;

/** The same card as plain text, for a message. */
export function cardText({ plan, options, evidence }: CardData, event: string): string {
  return [`${event ? `${event}: if` : 'If'} heavy rain starts, read this out.`,
    ...script(plan).map((l) => `${when(l.at)}: “${l.text}”`),
    `First check that these gates are open: ${gateList(options)}.`,
    `Planned for ${venueText(options)}. ${evidence}`, WARNING].join('\n');
}

const W = 1240, H = 1754, M = 90;
const display = (size: number): string => `600 ${size}px "Khand", sans-serif`;
const body = (size: number, weight = 400): string => `${weight} ${size}px "Hind", sans-serif`;

/** Writes text in lines no wider than width. Returns the y of the line after it. */
function write(c: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, leading: number): number {
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (line && c.measureText(longer).width > width) { c.fillText(line, x, y); y += leading; line = word; } else line = longer;
  }
  c.fillText(line, x, y);
  return y + leading;
}

export function drawCard(canvas: HTMLCanvasElement, data: CardData, event: string): void {
  const { plan, options, evidence } = data, lines = script(plan);
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d')!;
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.fillStyle = COLOURS.marigold; c.fillRect(0, 0, W, event ? 270 : 210);
  c.fillStyle = COLOURS.ink;
  let y = 105;
  if (event) { c.font = body(38, 600); c.fillText(event, M, y, W - 2 * M); y += 80; }
  c.font = display(88); c.fillText('If heavy rain starts, read this out', M, event ? y + 25 : y + 40, W - 2 * M);
  y = event ? 350 : 290;

  // One announcement for everybody is long, so it gets the whole width.
  const single = lines.length === 1, size = single && lines[0]!.text.length > 60 ? 58 : 66;
  for (const l of lines) {
    c.fillStyle = COLOURS.tarpDark; c.font = body(34, 600);
    c.fillText(when(l.at), M, y);
    c.fillStyle = COLOURS.ink; c.font = display(size);
    y = write(c, `“${l.text}”`, M, y + size + 4, W - 2 * M, size * 1.08) + 18;
  }

  c.fillStyle = COLOURS.ink; c.font = body(34, 600);
  y = write(c, `First check that these gates are open: ${gateList(options)}.`, M, y + 8, W - 2 * M, 44);

  const foot = H - 230;
  map(c, plan, options, y, foot - 40);
  c.fillStyle = COLOURS.ink; c.font = body(31);
  const end = write(c, `Planned for ${venueText(options)}. ${evidence}`, M, foot + 20, W - 2 * M, 42);
  c.fillStyle = '#47646a'; c.font = body(26);
  write(c, `Rehearsed with Choke Point. ${WARNING}`, M, end + 6, W - 2 * M, 34);
}

/** The yard from above, with an arrow from each side to the gate it is told to use. */
function map(c: CanvasRenderingContext2D, plan: Plan, o: Options, top: number, bottom: number): void {
  const s = Math.min((W - 2 * M) / 66, (bottom - top) / 34), x0 = W / 2 - 19 * s, y0 = (top + bottom) / 2 + 13 * s;
  const px = (x: number): number => x0 + x * s, py = (y: number): number => y0 - y * s;
  c.fillStyle = COLOURS.yard; c.fillRect(px(0), py(26), 44 * s, 26 * s);
  c.strokeStyle = COLOURS.ink; c.lineWidth = 0.35 * s; c.lineCap = 'round';
  for (const [ax, ay, bx, by] of fences(o.widths)) { c.beginPath(); c.moveTo(px(Math.max(ax, -12)), py(ay)); c.lineTo(px(bx), py(by)); c.stroke(); }
  c.setLineDash([0.7 * s, 0.9 * s]); c.lineWidth = 0.14 * s;
  for (const x of [44 / 3, 88 / 3]) { c.beginPath(); c.moveTo(px(x), py(0.8)); c.lineTo(px(x), py(25.2)); c.stroke(); }
  c.setLineDash([]);

  c.strokeStyle = c.fillStyle = COLOURS.tarp; c.lineWidth = 0.75 * s; c.lineJoin = 'round';
  plan.gates.forEach((g, z) => {
    if (!g) return;
    const [ax] = SIDE_SPOTS[z]!, [gx, gy] = GATE_SPOTS[g], ay = 19 - 1.6 * z;
    // A little way in from the gate, all the lines that lead there become one.
    const bx = gx + (g === 'main' ? 2.5 : g === 'east' ? -2.5 : 0), by = gy + (g === 'south' ? 2.5 : 0);
    const [mx, my] = g === 'south' ? [gx, 9] : [(ax + bx) / 2, 13];
    c.beginPath(); c.moveTo(px(ax), py(ay)); c.quadraticCurveTo(px(mx), py(my), px(bx), py(by)); c.stroke();
  });
  // One arrowhead for each gate in use, pointing out of the yard.
  for (const g of new Set(plan.gates)) {
    if (!g) continue;
    const [gx, gy] = GATE_SPOTS[g];
    c.save(); c.translate(px(gx), py(gy)); c.rotate(g === 'main' ? Math.PI : g === 'south' ? Math.PI / 2 : 0);
    c.beginPath(); c.moveTo(-2.5 * s, 0); c.lineTo(1.2 * s, 0); c.stroke();
    c.beginPath(); c.moveTo(2.9 * s, 0); c.lineTo(0.9 * s, -1.1 * s); c.lineTo(0.9 * s, 1.1 * s); c.fill(); c.restore();
  }

  c.fillStyle = COLOURS.ink; c.textAlign = 'center'; c.font = display(Math.max(30, 1.9 * s));
  ['West side', 'Middle', 'East side'].forEach((name, z) => c.fillText(name, px(SIDE_SPOTS[z]![0]), py(22.2)));
  c.font = body(Math.max(26, 1.5 * s), 600);
  c.textAlign = 'right'; c.fillText(NAMES.main, px(-0.8), py(17));
  c.textAlign = 'left'; c.fillText(NAMES.east, px(45), py(16.8));
  if (!o.widths.east) c.fillText('shut', px(45), py(14.6));
  c.fillText(o.widths.south ? NAMES.south : 'South gate shut', px(o.widths.south ? 26.6 + o.widths.south / 2 : 20), py(-2.4));
}

/** The window that shows the card, and the ways to take it along. */
export class Card {
  private readonly box = document.getElementById('card') as HTMLDialogElement;
  private readonly canvas = this.box.querySelector('canvas')!;
  private readonly event = this.box.querySelector('input')!;
  private readonly note = this.box.querySelector<HTMLElement>('[role=status]')!;
  private data: CardData | null = null;

  constructor() {
    const on = (id: string, f: () => void): void => { document.getElementById(id)!.addEventListener('click', f); };
    this.event.addEventListener('input', () => this.show());
    on('cardClose', () => this.box.close());
    on('cardPrint', () => print());
    on('cardSave', () => { void this.save(); });
    on('cardShare', () => { void this.share(); });
    on('cardCopy', () => { void this.copy(); });
    const probe = new File([''], 'card.png', { type: 'image/png' });
    document.getElementById('cardShare')!.hidden = !navigator.canShare?.({ files: [probe] });
  }

  open(data: CardData): void {
    this.data = data; this.note.textContent = '';
    this.show();
    this.box.showModal();
    this.box.scrollTop = 0;
  }

  private show(): void {
    if (!this.data) return;
    drawCard(this.canvas, this.data, this.event.value.trim());
    this.canvas.setAttribute('aria-label', cardText(this.data, this.event.value.trim()));
  }

  private async picture(): Promise<File> {
    const blob = await new Promise<Blob>((resolve, reject) => this.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no picture'))), 'image/png'));
    return new File([blob], 'rain-announcement.png', { type: 'image/png' });
  }

  private async save(): Promise<void> {
    const file = await this.picture(), a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    this.note.textContent = 'Saved as rain-announcement.png.';
  }

  private async share(): Promise<void> {
    try { await navigator.share({ files: [await this.picture()] }); } catch (e) {
      if ((e as Error).name !== 'AbortError') this.note.textContent = 'This browser could not share the picture. Save it instead.';
    }
  }

  private async copy(): Promise<void> {
    try { await navigator.clipboard.writeText(cardText(this.data!, this.event.value.trim())); this.note.textContent = 'Copied. Paste it into a message.'; }
    catch { this.note.textContent = 'This browser does not allow copying. Save the picture instead.'; }
  }
}
