import { describe, expect, it } from 'vitest';
import { appColor, momentsOf, readable, regionOf, sameLook, thumbLayout } from '../../src/thumbs';
import type { Image } from '../../src/image';
import type { TimelineEvent } from '../../src/timeline';

const img = (paint: (x: number, y: number) => [number, number, number], width = 100, height = 60): Image => {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set([...paint(x, y), 255], (y * width + x) * 4);
  return { width, height, data };
};
const frames = Array.from({ length: 11 }, (_, k) => ({ t: 1000 + k * 100, png: Buffer.alloc(0) }));
const step = (t: number, index: number, stepType: string, say?: string, rect: TimelineEvent['rect'] | null = { x: 10, y: 20, w: 20, h: 10 }): TimelineEvent => ({ t, type: 'step', index, stepType, ...(say ? { say } : {}), ...(rect ? { rect } : {}) });

describe('thumbnails: the moments', () => {
  const events = [step(1100, 0, 'wait', 'A very long wait, which is never the main point.', null), step(1300, 1, 'click', 'Open Money.'), step(1600, 2, 'hover', 'Short.'), step(1800, 3, 'hover', 'This one is spoken about longest.')];
  const kinds = (m: ReturnType<typeof momentsOf>) => m.map((x) => [x.kind, x.frame]);
  it('the result (what the last thing done led to), the start (just before the first click), then what it speaks about; at capture pixels', () => {
    expect(momentsOf(frames, events, { from: 1000, to: 2000, scale: 2 })).toEqual([
      { kind: 'result', frame: 5, at: { x: 20, y: 40, w: 40, h: 20 } },
      { kind: 'start', frame: 2, at: { x: 20, y: 40, w: 40, h: 20 } },
      { kind: 'main', frame: 7, at: { x: 20, y: 40, w: 40, h: 20 } },
    ]);
  });
  it('ends on something done: the last screen; a pitch opens on its start', () => {
    const ends = [step(1300, 1, 'click', 'Open.'), step(1600, 2, 'type', 'A name.'), step(1800, 3, 'click', 'Save.')];
    expect(kinds(momentsOf(frames, ends, { from: 1000, to: 2000, first: 'start' }))).toEqual([['start', 2], ['result', 10], ['main', 5], ['main', 7]]);
  });
  it('the time a line takes to say beats its length; a note is after the parts it points at, and taken as it ends', () => {
    const more = [step(1200, 0, 'click', 'Go.'), step(1300, 1, 'note', 'A long note while the page is loading.', null), step(1500, 2, 'hover', 'First.'), step(1700, 3, 'hover', 'Longer words here.'), step(1900, 4, 'hover', 'Short.')];
    expect(kinds(momentsOf(frames, more, { from: 1000, to: 2000, spokenMs: new Map([[1, 9000], [3, 1000], [4, 5000]]) }))).toEqual([['result', 4], ['start', 1], ['main', 8], ['main', 6], ['main', 4]]);
  });
  it('never a blank screen: the one before it; none at all when they all are', () => {
    const one = [step(1300, 1, 'click', 'Open.')];
    expect(kinds(momentsOf(frames, one, { from: 1000, to: 2000, blank: (i) => i >= 9 }))).toEqual([['result', 8], ['start', 2]]);
    expect(momentsOf(frames, events, { from: 1000, to: 2000, blank: () => true })).toEqual([]);
  });
  it('a director\'s scenes have no element: the whole page then', () => {
    expect(momentsOf(frames, [step(1500, 0, 'scene', 'A scene.', null)], { from: 1000, to: 2000 })).toEqual([{ kind: 'result', frame: 10 }, { kind: 'main', frame: 4 }]);
  });
});

describe('thumbnails: the picture', () => {
  it('starts at the page\'s left edge; a part out of view: from that part\'s left edge, down just enough; never past the page', () => {
    expect(regionOf(1600, 900, 1)).toEqual({ x: 0, y: 0, w: 900, h: 900 });
    expect(regionOf(1600, 900, 1, { x: 200, y: 80, w: 200, h: 40 }, 1.5)).toEqual({ x: 0, y: 0, w: 600, h: 600 });
    expect(regionOf(1600, 900, 1, { x: 700, y: 80, w: 200, h: 40 }, 1.5)).toEqual({ x: 673, y: 0, w: 600, h: 600 });
    expect(regionOf(1600, 900, 1, { x: 700, y: 700, w: 200, h: 40 }, 1.5)).toEqual({ x: 673, y: 167, w: 600, h: 600 });
    expect(regionOf(1600, 900, 1, { x: 1500, y: 880, w: 90, h: 20 }, 1.5)).toEqual({ x: 1000, y: 300, w: 600, h: 600 });
    // Too wide to be close: all of the height, from where its words begin.
    expect(regionOf(1600, 900, 1, { x: 300, y: 80, w: 1200, h: 40 }, 1.5)).toEqual({ x: 273, y: 0, w: 900, h: 900 });
    // Taller than the page is wide: the full width.
    expect(regionOf(400, 700, 1)).toEqual({ x: 0, y: 0, w: 400, h: 400 });
  });
  it('sizes: 1280×720, 1080×1080, 1080×1920, whatever the video\'s own', () => {
    expect([[1920, 1080], [1080, 1080], [1080, 1920]].map(([w, h]) => { const l = thumbLayout(w, h); return [l.width, l.height, l.min]; })).toEqual([[1280, 720, 48], [1080, 1080, 41], [1080, 1920, 41]]);
  });
  it('two moments that look the same are one', () => {
    const a = img(() => [250, 250, 250]);
    expect(sameLook(a, img((x, y) => (x < 4 && y < 4 ? [20, 20, 200] : [250, 250, 250])))).toBe(true); // the cursor alone
    expect(sameLook(a, img((x) => (x < 20 ? [77, 22, 209] : [250, 250, 250])))).toBe(false);
  });
  it('the colour: the app\'s own strong one, not its greys or a few points; the words read on it', () => {
    const app = img((x, y) => (y < 6 ? [77, 22, 209] : x === 50 && y === 30 ? [255, 0, 0] : [245, 245, 250]));
    expect(appColor([app])).toBe('#4d16d1');
    expect(appColor([img((x, y) => (x === 50 && y === 30 ? [255, 0, 0] : [230, 230, 230]))])).toBe('#1f2937');
    expect(readable('#4d16d1')).toEqual({ color: '#4d16d1', ink: '#ffffff' });
    // A pale colour stays itself, with dark words.
    expect(readable('#fd0')).toEqual({ color: '#ffdd00', ink: '#0f172a' });
    // In between, neither reads: a little darker, with white.
    const mid = readable('#7a7a7a');
    expect(mid.ink).toBe('#ffffff');
    expect(parseInt(mid.color.slice(1, 3), 16)).toBeGreaterThan(0x68);
    expect(parseInt(mid.color.slice(1, 3), 16)).toBeLessThan(0x7a);
    expect(readable('rebeccapurple')).toEqual({ color: '#1f2937', ink: '#ffffff' });
  });
});
