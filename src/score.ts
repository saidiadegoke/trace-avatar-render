/**
 * The scorecard (TRACE_AVATAR_FUNDAMENTALS.md §2): what code can tell about a finished video, measured on the file
 * itself and on the timeline that made it. No AI: the frames check (check.ts) adds its own two lines afterwards.
 *
 *   scenes    each line plays on its own step's page
 *   sync      each line starts within 300 ms of its place; the sound is the video's length ±50 ms
 *   moving    no still picture over 3 s while a line plays (cards aside)
 *   smooth    no jump over 200 ms in the recording while things move
 *   text      the app's body text at least 14 px high in this size
 *   loudness  −16 LUFS ±1, true peaks at or under −1 dBTP
 *
 * A check is ok true, false, or null (not measured: no sound, no samples). The pure parts are exported for tests.
 */

import { spawn } from 'node:child_process';
import { sourceAt } from './timeline';
import type { Segment, TimelineEvent } from './timeline';
import type { PlannedLine } from './narration';
import { LOUDNESS } from './mp4';

export type ScoreId = 'scenes' | 'sync' | 'moving' | 'smooth' | 'text' | 'loudness' | 'screens' | 'personal';
export interface ScoreCheck { id: ScoreId; ok: boolean | null; detail: string; value?: number }
export interface Scorecard { v: 1; at: string; checks: ScoreCheck[] }

export const SYNC_MS = 300;
export const LENGTH_MS = 50;
export const STILL_MS = 3000;
export const JUMP_MS = 200;
export const TEXT_PX = 14;

/** What ffmpeg read from an encoded MP4. */
export interface Measure {
  audioMs: number | null;
  videoMs: number | null;
  /** Integrated loudness (LUFS) and true peak (dBTP). */
  loudness: { i: number; peak: number } | null;
  /** Where sound starts after silence (ms in the video). */
  onsets: number[];
  /** Still stretches of the picture (ms in the video). */
  stills: Array<{ from: number; to: number }>;
}

const sec = (s: string) => Math.round(Number(s) * 1000);
const clock = (s: string) => { const [h, m, x] = s.split(':').map(Number); return Math.round(((h * 60 + m) * 60 + x) * 1000); };
const lastOf = (text: string, re: RegExp) => { let v: string | null = null; for (const m of text.matchAll(re)) v = m[1]; return v; };

/** The audio pass's stderr (ebur128 + silencedetect) and the video pass's (freezedetect) to a Measure. */
export function parseMeasure(audio: string | null, video: string, fps: number): Measure {
  const frames = lastOf(video, /frame=\s*(\d+)/g);
  const stills: Measure['stills'] = [];
  let from: number | null = null;
  for (const m of video.matchAll(/freeze_(start|end): ([\d.]+)/g)) {
    if (m[1] === 'start') from = sec(m[2]);
    else if (from !== null) { stills.push({ from, to: sec(m[2]) }); from = null; }
  }
  const videoMs = frames !== null ? Math.round((Number(frames) * 1000) / fps) : null;
  if (from !== null && videoMs !== null) stills.push({ from, to: videoMs }); // still to the end
  if (audio === null) return { audioMs: null, videoMs, loudness: null, onsets: [], stills };
  const time = lastOf(audio, /time=(\d+:\d+:[\d.]+)/g);
  const summary = audio.slice(audio.lastIndexOf('Summary:'));
  const i = summary.match(/I:\s+(-?[\d.]+) LUFS/);
  const peak = summary.match(/Peak:\s+(-?[\d.]+|-inf) dBFS/);
  const onsets: number[] = [];
  const firstStart = audio.match(/silence_start: ([\d.]+)/);
  if (!firstStart || sec(firstStart[1]) > 0) onsets.push(0);
  for (const m of audio.matchAll(/silence_end: ([\d.]+)/g)) onsets.push(sec(m[1]));
  return {
    audioMs: time ? clock(time) : null, videoMs,
    loudness: i && peak ? { i: Number(i[1]), peak: peak[1] === '-inf' ? -Infinity : Number(peak[1]) } : null,
    onsets, stills,
  };
}

const run = (bin: string, args: string[]) => new Promise<string>((resolve, reject) => {
  const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = '';
  p.stderr.on('data', (d) => { err += String(d); });
  p.on('error', reject);
  p.on('close', (code) => (code === 0 ? resolve(err) : reject(new Error(`ffmpeg exited with ${code}: ${err.trim().split('\n').slice(-3).join(' ')}`))));
});

/** Read an MP4 with ffmpeg: one pass for the sound (when it has any), one for the picture. */
export async function measureMp4(ffmpeg: string, file: string, fps: number, o: { audio: boolean }): Promise<Measure> {
  const base = ['-hide_banner', '-nostdin', '-i', file];
  const [audio, video] = await Promise.all([
    o.audio ? run(ffmpeg, [...base, '-vn', '-af', 'ebur128=peak=true,silencedetect=noise=-40dB:d=0.1', '-f', 'null', '-']) : Promise.resolve(null),
    run(ffmpeg, [...base, '-an', '-vf', `freezedetect=n=-60dB:d=${STILL_MS / 1000}`, '-f', 'null', '-']),
  ]);
  return parseMeasure(audio, video, fps);
}

const s1 = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Check 1: each line starts and ends on the page its step is on. `lines` on the held timeline (no title card). */
export function scenesCheck(lines: readonly PlannedLine[], events: readonly TimelineEvent[], segs: readonly Segment[], page: (src: number) => string): ScoreCheck {
  if (!lines.length) return { id: 'scenes', ok: null, detail: 'no narration' };
  const off: number[] = [];
  for (const l of lines) {
    const step = events.find((e) => e.type === 'step' && e.index === l.index);
    if (!step?.url) continue;
    const a = page(sourceAt(segs, l.start));
    const b = page(sourceAt(segs, l.start + l.ms));
    if (a !== step.url || b !== step.url) off.push(l.index + 1);
  }
  return off.length
    ? { id: 'scenes', ok: false, value: off.length, detail: `step ${off.join(', ')}: the line plays while another page shows` }
    : { id: 'scenes', ok: true, detail: `all ${lines.length} lines on their own page` };
}

/** Check 2: each line's sound starts within SYNC_MS of its place, and the sound is as long as the picture. */
export function syncCheck(lines: ReadonlyArray<{ index: number; start: number }>, m: Measure): ScoreCheck {
  if (!lines.length || m.audioMs === null) return { id: 'sync', ok: null, detail: 'no narration' };
  let worst = 0;
  const late: number[] = [];
  for (const l of lines) {
    const d = m.onsets.reduce((best, t) => Math.min(best, Math.abs(t - l.start)), Infinity);
    worst = Math.max(worst, d);
    if (d > SYNC_MS) late.push(l.index + 1);
  }
  const gap = m.videoMs === null ? 0 : Math.abs(m.audioMs - m.videoMs);
  const problems = [
    ...(late.length ? [`step ${late.join(', ')}: the line isn't heard where it belongs`] : []),
    ...(gap > LENGTH_MS ? [`the sound is ${gap} ms ${m.audioMs < (m.videoMs ?? 0) ? 'shorter' : 'longer'} than the picture`] : []),
  ];
  const w = Number.isFinite(worst) ? Math.round(worst) : null;
  return problems.length
    ? { id: 'sync', ok: false, ...(w !== null ? { value: w } : {}), detail: problems.join('; ') }
    : { id: 'sync', ok: true, ...(w !== null ? { value: w } : {}), detail: `every line within ${w} ms of its place` };
}

const overlap = (a: { from: number; to: number }, b: { from: number; to: number }) => Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from));

/** Check 3: the longest still picture while a line plays, cards aside (a card is still by design). Times in the video. */
export function movingCheck(stills: Measure['stills'], spoken: ReadonlyArray<{ from: number; to: number }>, cards: ReadonlyArray<{ from: number; to: number }>): ScoreCheck {
  if (!spoken.length) return { id: 'moving', ok: null, detail: 'no narration' };
  let worst = 0;
  for (const st of stills) {
    const heard = spoken.reduce((n, l) => n + overlap(st, l), 0);
    const carded = cards.reduce((n, c) => n + overlap(st, c), 0);
    worst = Math.max(worst, heard - carded);
  }
  return worst > STILL_MS
    ? { id: 'moving', ok: false, value: worst, detail: `the picture stands still for ${s1(worst)} while a line plays` }
    : { id: 'moving', ok: true, value: worst, detail: worst ? `longest still picture under a line: ${s1(worst)}` : 'the picture keeps moving under every line' };
}

/**
 * Check 4: jumps. A gap over JUMP_MS between recorded frames in the middle of movement (frames came quickly on both
 * sides of it), inside a kept stretch: a still page sends no frames, and that isn't a jump. With `moving` (when the
 * page saw something move), only a gap over JUMP_MS while it moved counts: a pause between two movements looks the same
 * from the frames alone (found 2026-12-27: most "jumps" were a guide's own pauses).
 */
export function smoothCheck(stamps: readonly number[], segs: readonly Segment[], moving?: ReadonlyArray<{ from: number; to: number }>): ScoreCheck {
  const kept = segs.filter((s) => !s.hold && s.card === undefined);
  const inside = (a: number, b: number) => kept.some((s) => a >= s.from && b <= s.to);
  let jumps = 0;
  let worst = 0;
  for (let i = moving ? 0 : 1; i + (moving ? 1 : 2) < stamps.length; i += 1) {
    const gap = stamps[i + 1] - stamps[i];
    if (gap <= JUMP_MS || !inside(stamps[i], stamps[i + 1])) continue;
    if (moving) {
      const lost = Math.round(Math.max(0, ...moving.map((m) => overlap(m, { from: stamps[i], to: stamps[i + 1] }))));
      if (lost > JUMP_MS) { jumps += 1; worst = Math.max(worst, lost); }
      continue;
    }
    if (stamps[i] - stamps[i - 1] < 100 && stamps[i + 2] - stamps[i + 1] < 100) { jumps += 1; worst = Math.max(worst, Math.round(gap)); }
  }
  return jumps
    ? { id: 'smooth', ok: false, value: worst, detail: `${jumps} jump${jumps > 1 ? 's' : ''} while moving (longest ${worst} ms)` }
    : { id: 'smooth', ok: true, detail: 'no jumps while moving' };
}

/** Check 6: the app's body text as seen in this size (px high in the output), one sample a step. */
export function textCheck(px: readonly number[]): ScoreCheck {
  if (!px.length) return { id: 'text', ok: null, detail: 'not measured' };
  const sorted = px.slice().sort((a, b) => a - b);
  const median = Math.round(sorted[Math.floor(sorted.length / 2)] * 10) / 10;
  return median >= TEXT_PX
    ? { id: 'text', ok: true, value: median, detail: `body text about ${median} px high` }
    : { id: 'text', ok: false, value: median, detail: `body text about ${median} px high (at least ${TEXT_PX} reads well)` };
}

/** Check 7: levelled sound. */
export function loudnessCheck(m: Measure, narrated: boolean): ScoreCheck {
  if (!narrated || !m.loudness) return { id: 'loudness', ok: null, detail: 'no narration' };
  const { i, peak } = m.loudness;
  const ok = Math.abs(i - LOUDNESS) <= 1 && peak <= -1;
  const p = Number.isFinite(peak) ? `${peak} dBTP` : 'silent';
  return { id: 'loudness', ok, value: i, detail: ok ? `${i} LUFS, peaks ${p}` : `${i} LUFS, peaks ${p} (aim: ${LOUDNESS} LUFS ±1, peaks under −1 dBTP)` };
}

/** The frames check's findings as the scorecard's two lines (the AI's part: bad screens and personal data). */
export function checkLines(c: { flags: ReadonlyArray<{ kind: string; at: number; note: string }>; blank: readonly number[] } | undefined): ScoreCheck[] {
  if (!c) return [{ id: 'screens', ok: null, detail: 'not checked' }, { id: 'personal', ok: null, detail: 'not checked' }];
  const bad = c.flags.filter((f) => ['error', 'empty', 'stalled', 'wrong-page', 'blank'].includes(f.kind));
  const personal = c.flags.filter((f) => f.kind === 'personal-data');
  const n = bad.length + c.blank.length;
  return [
    n ? { id: 'screens', ok: false, value: n, detail: [...bad.map((f) => `${f.kind} at ${s1(f.at)}`), ...c.blank.map((t) => `blank at ${t} s`)].join('; ').slice(0, 200) }
      : { id: 'screens', ok: true, detail: 'no error, empty or blank screens' },
    personal.length ? { id: 'personal', ok: false, value: personal.length, detail: personal.map((f) => `${s1(f.at)}: ${f.note}`).join('; ').slice(0, 200) }
      : { id: 'personal', ok: true, detail: 'nothing personal showing' },
  ];
}

export const scorecardOf = (checks: ScoreCheck[], at = new Date()): Scorecard => ({ v: 1, at: at.toISOString(), checks });
