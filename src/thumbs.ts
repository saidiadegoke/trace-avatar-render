/**
 * Thumbnails (TRACE_AVATAR_THUMBNAILS.md): three moments of the recording to choose from, each as a picture with the
 * video's title on the product's colour, and as a plain one. Taken from the captured pages, not the finished video:
 * no camera move, window or caption in them, and what was blurred while filming is blurred here. PURE, but for the
 * drawing (Layers.thumb).
 */
import type { CapturedFrame } from './capture';
import { isBlank } from './check';
import type { Rect } from './camera';
import type { Image } from './image';
import type { TimelineEvent } from './timeline';

export type ThumbKind = 'result' | 'start' | 'main';
export interface ThumbOptions {
  /** The words on it. Default: the title card's, else the guide's title. */
  title?: string;
  /** The colour behind them (CSS hex). Default: the strongest colour on the app's own screens. */
  color?: string;
  /** Which one comes first (it's used until someone picks another). Default 'result'. */
  first?: 'result' | 'start';
}
/** One moment: with the title, and without (the picture shown before the video plays). */
export interface Thumb { kind: ThumbKind; file: string; plain: string }

/** A frame this long before a step acts: the page rests, with the cursor on what it's about to use. */
const BEFORE_MS = 40;
/** How far in a picture about one part of a page goes. */
export const THUMB_ZOOM = 1.35;

export interface Moment { kind: ThumbKind; frame: number; /** The part it's about (capture pixels). */ at?: Rect }

/** Steps that only show or say something; any other does something in the app. */
const TELLS = new Set(['hover', 'note', 'scene', 'scroll', 'wait', 'card']);

/**
 * The moments to choose from, the first one first: the result (the screen the last thing done led to, as the video starts
 * to explain it; else the last screen), the start (the first thing done), and the main points: the other parts it
 * speaks about, longest first (`spokenMs` by step index, else its words' length), for the caller to take the first
 * that looks different. A spoken note with no element comes after the parts that have one: its page may still be
 * loading as it starts, so it's taken as it ends.
 */
export function momentsOf(frames: readonly CapturedFrame[], events: readonly TimelineEvent[], o: { from: number; to: number; first?: 'result' | 'start'; spokenMs?: ReadonlyMap<number, number>; scale?: number; blank?: (i: number) => boolean }): Moment[] {
  const s = o.scale ?? 1;
  const lo = Math.max(0, frames.findIndex((f) => f.t >= o.from));
  /** The frame showing at t, or the nearest one before it that isn't one colour all over. */
  const showing = (t: number): number | null => {
    let i = lo;
    while (i + 1 < frames.length && frames[i + 1].t <= t) i += 1;
    while (i > lo && o.blank?.(i)) i -= 1;
    return o.blank?.(i) ? null : i;
  };
  const steps = events.filter((e) => e.type === 'step' && e.t >= o.from && e.t <= o.to).sort((a, b) => a.t - b.t);
  const does = steps.filter((e) => !TELLS.has(e.stepType ?? ''));
  const act = does.find((e) => e.rect) ?? steps.find((e) => e.rect);
  const lastDone = does[does.length - 1];
  const after = lastDone && steps.find((e) => e.t > lastDone.t && e.rect);
  const weight = (e: TimelineEvent) => o.spokenMs?.get(e.index ?? -1) ?? (e.say?.length ?? 0);
  const mains = steps.filter((e) => e !== act && e !== after && !['wait', 'card'].includes(e.stepType ?? '') && weight(e) > 0)
    .sort((a, b) => Number(!!b.rect) - Number(!!a.rect) || weight(b) - weight(a) || a.t - b.t);
  const of = (kind: ThumbKind, e: TimelineEvent | undefined): Moment[] => {
    if (!e) return [];
    const r = e.rect;
    const ends = e.stepType === 'note' ? steps.find((x) => x.t > e.t)?.t ?? o.to : e.t;
    const frame = showing(ends - BEFORE_MS);
    return frame === null ? [] : [{ kind, frame, ...(r ? { at: { x: r.x * s, y: r.y * s, w: r.w * s, h: r.h * s } } : {}) }];
  };
  const end = showing(o.to);
  const result: Moment[] = after ? of('result', after) : end === null ? [] : [{ kind: 'result', frame: end }];
  const start = of('start', act);
  return [...(o.first === 'start' ? [...start, ...result] : [...result, ...start]), ...mains.flatMap((e) => of('main', e))];
}

/**
 * The part of a W×H page to show in a box of this shape: as much as fits, from the page's top left corner, where its
 * words begin. About one part: closer in, unless it's too wide for that; moved only when the part isn't in view, and
 * then to the part's left edge, so no line loses its first words, and down just enough to have all of it.
 */
export function regionOf(W: number, H: number, aspect: number, at?: Rect, zoom = 1): Rect {
  const all = Math.min(W, H * aspect);
  const pad = all * 0.03;
  const w = at && at.w + 2 * pad <= all / zoom ? all / zoom : all;
  const h = w / aspect;
  if (!at) return { x: 0, y: 0, w, h };
  const x = at.x + at.w + pad <= w ? 0 : Math.max(0, Math.min(W - w, at.x - pad));
  const bottom = at.y + Math.min(at.h, h - 2 * pad) + pad;
  return { x, y: Math.max(0, Math.min(H - h, bottom - h)), w, h };
}

/** Whether two moments look the same: hardly a point differs between their pictures. */
export function sameLook(a: Image, b: Image): boolean {
  if (a.width !== b.width || a.height !== b.height) return false;
  let sum = 0;
  for (let i = 0; i < a.data.length; i += 4) sum += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
  return sum / ((a.data.length / 4) * 3) < 2;
}

export const greyOf = (img: Image): Uint8Array => Uint8Array.from({ length: img.data.length / 4 }, (_, k) => (img.data[k * 4] + img.data[k * 4 + 1] + img.data[k * 4 + 2]) / 3);
export const blankImage = (img: Image): boolean => isBlank(greyOf(img));

/** A dark neutral, for an app with no colour of its own. */
const NEUTRAL = '#1f2937';
const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** The app's own colour: the strong one most of its screens' points share (a button, a menu), else a dark neutral. */
export function appColor(images: readonly Image[]): string {
  const seen = new Map<number, [number, number, number, number]>();
  let all = 0;
  for (const img of images) {
    const step = Math.max(1, Math.round(Math.sqrt((img.width * img.height) / 60_000)));
    for (let y = 0; y < img.height; y += step) for (let x = 0; x < img.width; x += step) {
      const i = (y * img.width + x) * 4;
      const [r, g, b] = [img.data[i], img.data[i + 1], img.data[i + 2]];
      all += 1;
      if (Math.max(r, g, b) - Math.min(r, g, b) < 90) continue;
      const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const c = seen.get(k) ?? [0, 0, 0, 0];
      seen.set(k, [c[0] + 1, c[1] + r, c[2] + g, c[3] + b]);
    }
  }
  const top = [...seen.values()].sort((a, b) => b[0] - a[0])[0];
  return top && top[0] / all >= 0.003 ? hex([top[1] / top[0], top[2] / top[0], top[3] / top[0]]) : NEUTRAL;
}

const DARK_INK = '#0f172a';

/**
 * The colour with words that read on it (WCAG 4.5:1): white on a strong colour, dark on a pale one, which keeps its own
 * look. One in between, where neither reads, is darkened a little for white. Anything but a hex colour gives the neutral.
 */
export function readable(color: string): { color: string; ink: string } {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return { color: NEUTRAL, ink: '#ffffff' };
  const rgb = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  let c = rgb(m[1].length === 3 ? [...m[1]].map((x) => x + x).join('') : m[1]);
  const light = (v: readonly number[]) => {
    const [r, g, b] = v.map((x) => { const u = x / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const white = () => 1.05 / (light(c) + 0.05);
  if (white() < 4.5 && (light(c) + 0.05) / (light(rgb(DARK_INK.slice(1))) + 0.05) >= 4.5) return { color: hex(c), ink: DARK_INK };
  while (white() < 4.5) c = c.map((v) => v * 0.94);
  return { color: hex(c), ink: '#ffffff' };
}

/** A thumbnail's size and boxes for a video's shape: title beside the screen (wide), or above it. */
export function thumbLayout(width: number, height: number): { width: number; height: number; title: Rect; screen: Rect; font: number; min: number; radius: number } {
  const wide = width / height > 1.2;
  const W = wide ? Math.round((720 * width) / height) : 1080;
  const H = wide ? 720 : Math.round((1080 * height) / width);
  // The smallest words still read when the picture is shown 320 px wide (12 px there).
  const min = Math.ceil((12 * W) / 320);
  if (wide) return { width: W, height: H, title: { x: W * 0.05, y: 60, w: W * 0.355, h: H - 120 }, screen: { x: W * 0.43, y: H * 0.115, w: W * 0.57, h: H * 0.77 }, font: 88, min, radius: 22 };
  const top = H > 1500 ? H * 0.075 : H * 0.06;
  const words = H > 1500 ? H * 0.23 : H * 0.25;
  const x = W * 0.075;
  const y = top + words + H * 0.03;
  return { width: W, height: H, title: { x, y: top, w: W - 2 * x, h: words }, screen: { x, y, w: W - 2 * x, h: H - y }, font: H > 1500 ? 136 : 112, min, radius: 34 };
}
