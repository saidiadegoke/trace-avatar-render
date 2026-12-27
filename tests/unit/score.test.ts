import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findFfmpeg } from '../../src/mp4';
import { checkLines, loudnessCheck, measureMp4, movingCheck, parseMeasure, scenesCheck, smoothCheck, syncCheck, textCheck } from '../../src/score';
import type { Measure } from '../../src/score';
import type { TimelineEvent } from '../../src/timeline';

const AUDIO = `
[silencedetect @ 0x1] silence_start: 0
[silencedetect @ 0x1] silence_end: 1.8 | silence_duration: 1.8
[silencedetect @ 0x1] silence_start: 3.2
[silencedetect @ 0x1] silence_end: 3.4 | silence_duration: 0.2
size=N/A time=00:00:10.02 bitrate=N/A speed=86x
[Parsed_ebur128_0 @ 0x2] Summary:

  Integrated loudness:
    I:         -16.3 LUFS
    Threshold: -27.9 LUFS

  True peak:
    Peak:       -1.6 dBFS
`;
const VIDEO = `
[freezedetect @ 0x3] lavfi.freezedetect.freeze_start: 4.2
[freezedetect @ 0x3] lavfi.freezedetect.freeze_duration: 3.5
[freezedetect @ 0x3] lavfi.freezedetect.freeze_end: 7.7
[freezedetect @ 0x3] lavfi.freezedetect.freeze_start: 9
frame=  300 fps=0.0 q=-0.0 Lsize=N/A time=00:00:10.00 bitrate=N/A speed=80x
`;

const measure = (over: Partial<Measure> = {}): Measure => ({ audioMs: 10_000, videoMs: 10_000, loudness: { i: -16, peak: -1.5 }, onsets: [], stills: [], ...over });

describe('parseMeasure', () => {
  it('reads lengths, loudness, where sound starts and still stretches (one still to the end)', () => {
    expect(parseMeasure(AUDIO, VIDEO, 30)).toEqual({
      audioMs: 10_020, videoMs: 10_000, loudness: { i: -16.3, peak: -1.6 },
      onsets: [1800, 3400], stills: [{ from: 4200, to: 7700 }, { from: 9000, to: 10_000 }],
    });
  });
  it('sound from the first moment starts at 0; no sound pass, no sound', () => {
    expect(parseMeasure('[silencedetect] silence_start: 2\nsize=N/A time=00:00:03.00', '', 30).onsets).toEqual([0]);
    expect(parseMeasure(null, VIDEO, 30)).toMatchObject({ audioMs: null, loudness: null, onsets: [] });
  });
});

describe('the checks', () => {
  it('sync: each line heard within 300 ms of its place, and as long as the picture', () => {
    const lines = [{ index: 0, start: 1700 }, { index: 1, start: 3300 }];
    expect(syncCheck(lines, measure({ onsets: [1800, 3400] }))).toMatchObject({ id: 'sync', ok: true, value: 100 });
    expect(syncCheck(lines, measure({ onsets: [1800, 3900] }))).toMatchObject({ ok: false, detail: expect.stringMatching(/step 2/) });
    expect(syncCheck(lines, measure({ onsets: [1700, 3300], audioMs: 9_800 }))).toMatchObject({ ok: false, detail: 'the sound is 200 ms shorter than the picture' });
    expect(syncCheck([], measure())).toMatchObject({ ok: null });
  });

  it('moving: a still picture over 3 s under a line fails; under a card it is fine', () => {
    const stills = [{ from: 4000, to: 8000 }];
    expect(movingCheck(stills, [{ from: 3000, to: 9000 }], [])).toMatchObject({ ok: false, value: 4000 });
    expect(movingCheck(stills, [{ from: 3000, to: 9000 }], [{ from: 4000, to: 6000 }])).toMatchObject({ ok: true, value: 2000 });
    expect(movingCheck(stills, [{ from: 0, to: 2000 }], [])).toMatchObject({ ok: true, value: 0 });
    expect(movingCheck(stills, [], [])).toMatchObject({ ok: null });
  });

  it('smooth: a gap in the middle of movement is a jump; a still page sending nothing is not', () => {
    const segs = [{ from: 0, to: 10_000 }];
    const moving = [0, 33, 66, 99, 450, 483, 516];
    expect(smoothCheck(moving, segs)).toMatchObject({ ok: false, value: 351 });
    const still = [0, 33, 66, 2000, 2033, 2066];
    expect(smoothCheck([0, 33, 66, 99, 450, 1200, 1233], segs)).toMatchObject({ ok: true });
    expect(smoothCheck(still, [{ from: 0, to: 66 }, { from: 2000, to: 3000 }])).toMatchObject({ ok: true });
  });

  it('smooth: told when the page moved, a pause is no jump however short, and a gap while moving is', () => {
    const segs = [{ from: 0, to: 10_000 }];
    const stamps = [0, 33, 66, 99, 900, 933, 966];
    expect(smoothCheck(stamps, segs)).toMatchObject({ ok: false });
    expect(smoothCheck(stamps, segs, [{ from: 0, to: 110 }, { from: 890, to: 966 }])).toMatchObject({ ok: true });
    expect(smoothCheck(stamps, segs, [{ from: 0, to: 966 }])).toMatchObject({ ok: false, value: 801 });
    expect(smoothCheck(stamps, segs, [])).toMatchObject({ ok: true });
  });

  it('text: the median of the steps\' samples against 14 px', () => {
    expect(textCheck([12, 20, 21])).toMatchObject({ ok: true, value: 20 });
    expect(textCheck([9, 10, 30])).toMatchObject({ ok: false, value: 10 });
    expect(textCheck([])).toMatchObject({ ok: null });
  });

  it('loudness: −16 LUFS ±1 with peaks at or under −1', () => {
    expect(loudnessCheck(measure(), true)).toMatchObject({ ok: true, value: -16 });
    expect(loudnessCheck(measure({ loudness: { i: -20, peak: -3 } }), true)).toMatchObject({ ok: false });
    expect(loudnessCheck(measure({ loudness: { i: -16, peak: -0.2 } }), true)).toMatchObject({ ok: false });
    expect(loudnessCheck(measure(), false)).toMatchObject({ ok: null });
  });

  it('scenes: a line that plays while another page shows', () => {
    const events: TimelineEvent[] = [
      { t: 0, type: 'ready', url: '/' },
      { t: 1000, type: 'step', index: 0, url: '/' },
      { t: 2000, type: 'ready', url: '/orders' },
      { t: 3000, type: 'step', index: 1, url: '/orders' },
    ];
    const segs = [{ from: 0, to: 4000 }];
    const page = (src: number) => (src < 2000 ? '/' : '/orders');
    expect(scenesCheck([{ index: 0, text: 'a', start: 100, ms: 800 }, { index: 1, text: 'b', start: 2100, ms: 700 }], events, segs, page)).toMatchObject({ ok: true });
    expect(scenesCheck([{ index: 1, text: 'b', start: 1500, ms: 1000 }], events, segs, page)).toMatchObject({ ok: false, detail: expect.stringMatching(/step 2/) });
  });

  it('the check\'s findings as two lines', () => {
    expect(checkLines(undefined).map((c) => c.ok)).toEqual([null, null]);
    expect(checkLines({ flags: [], blank: [] }).map((c) => c.ok)).toEqual([true, true]);
    const two = checkLines({ flags: [{ kind: 'empty', at: 2000, note: 'No orders yet' }, { kind: 'personal-data', at: 3000, note: 'a phone number' }], blank: [] });
    expect(two).toMatchObject([{ id: 'screens', ok: false, detail: 'empty at 2.0 s' }, { id: 'personal', ok: false, detail: '3.0 s: a phone number' }]);
  });
});

describe('measureMp4 (the real ffmpeg)', () => {
  const ff = findFfmpeg();
  it.skipIf(!ff)('reads a still picture with a tone a second in', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'tar-score-')), 'x.mp4');
    const made = spawnSync(ff!, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=64x64:r=30:d=5', '-f', 'lavfi', '-i', 'sine=f=440:d=1',
      '-af', 'adelay=1000:all=1,apad', '-shortest', '-c:v', 'libx264', '-c:a', 'aac', file]);
    expect(made.status).toBe(0);
    const m = await measureMp4(ff!, file, 30, { audio: true });
    expect(m.videoMs).toBe(5000);
    expect(Math.abs(m.audioMs! - 5000)).toBeLessThan(100);
    expect(m.onsets.some((t) => Math.abs(t - 1000) < 100)).toBe(true);
    expect(m.stills).toHaveLength(1);
    expect(m.loudness).not.toBeNull();
  });
});
