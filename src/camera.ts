/**
 * The auto camera: zoom in on the action before it happens, pan between actions close in time, and zoom
 * back out between bursts. Deterministic: the same timeline gives the same camera. PURE.
 *
 * Times are output milliseconds (after cuts); points and rects are source pixels.
 */

export interface Rect { x: number; y: number; w: number; h: number }
/** `until`: the video holds on it (a line runs long), and the step acts then. */
export interface Action { t: number; until?: number; x: number; y: number; kind: string }

export interface CameraOptions {
  width: number;
  height: number;
  /** How far in. Default 1.6. */
  zoom?: number;
  /** The camera arrives this long before the action. Default 400. */
  leadMs?: number;
  /** Each move takes this long. Default 400. */
  easeMs?: number;
  /** Actions closer than this stay in one zoomed shot (the camera pans). Default 2500. */
  joinMs?: number;
  /** Stay in after the last action of a shot. Default 900. */
  holdMs?: number;
  /** A zoom change at most this often: shots closer than this are joined. Default 1500. */
  minChangeMs?: number;
  /** A move to an action farther than this share of the page's width zooms out and back in instead of panning
   *  across the screen. Default 0.45. */
  travel?: number;
  /** The video's length: move in very slowly wherever the camera would otherwise rest for a while (narrated videos, so
   *  a spoken line never plays over a frozen picture). Default off. */
  driftToMs?: number;
}

interface Key { t: number; z: number; x: number; y: number }

/** Steps the camera zooms to; scrolls (and anything without a point) send it back out. */
export const ZOOM_KINDS = new Set(['click', 'dblclick', 'type', 'key', 'hover']);

/** A rest this long gets the slow move; it goes in by this much a second, up to a limit. */
const DRIFT_MIN_MS = 1500;
const DRIFT_PER_S = 0.012;
const DRIFT_MAX = 0.06;
const doneAt = (a: Action) => a.until ?? a.t;

const smooth = (u: number) => u * u * (3 - 2 * u);

/** Keyframes for the camera (exported for tests). */
export function cameraKeys(actions: readonly Action[], o: CameraOptions): Key[] {
  const Z = o.zoom ?? 1.6;
  const lead = o.leadMs ?? 400;
  const ease = o.easeMs ?? 400;
  const join = o.joinMs ?? 2500;
  const hold = o.holdMs ?? 900;
  const minChange = o.minChangeMs ?? 1500;
  const far = (a: Action, b: Action) => Math.hypot(a.x - b.x, a.y - b.y) > (o.travel ?? 0.45) * o.width;
  const sorted = actions.slice().sort((a, b) => a.t - b.t);
  // Shots: runs of zoomable actions; a scroll ends a shot.
  const shots: Action[][] = [];
  let cur: Action[] = [];
  for (const a of sorted) {
    if (!ZOOM_KINDS.has(a.kind)) { if (cur.length) shots.push(cur); cur = []; continue; }
    const last = cur[cur.length - 1];
    if (last && (a.t - doneAt(last) > join || far(a, last))) { shots.push(cur); cur = []; }
    cur.push(a);
  }
  if (cur.length) shots.push(cur);
  // Join shots whose zoom-out and zoom-in would come too close together.
  const merged: Action[][] = [];
  for (const s of shots) {
    const prev = merged[merged.length - 1];
    if (prev) {
      const outAt = doneAt(prev[prev.length - 1]) + hold;
      const inAt = s[0].t - lead - ease;
      const scrollBetween = sorted.some((a) => !ZOOM_KINDS.has(a.kind) && a.t > doneAt(prev[prev.length - 1]) && a.t < s[0].t);
      if (!scrollBetween && !far(prev[prev.length - 1], s[0]) && inAt - (outAt + ease) < minChange) { prev.push(...s); continue; }
    }
    merged.push(s.slice());
  }
  const keys: Key[] = [];
  for (const [n, s] of merged.entries()) {
    const first = s[0];
    const inEnd = Math.max(first.t - lead, (keys[keys.length - 1]?.t ?? -Infinity) + ease);
    keys.push({ t: inEnd - ease, z: 1, x: first.x, y: first.y }, { t: inEnd, z: Z, x: first.x, y: first.y });
    for (let k = 1; k < s.length; k += 1) {
      const a = s[k];
      const prev = keys[keys.length - 1];
      const arrive = Math.max(a.t - lead, prev.t + ease, (s[k - 1].until ?? -Infinity) + ease);
      keys.push({ t: arrive - ease, z: Z, x: prev.x, y: prev.y }, { t: arrive, z: Z, x: a.x, y: a.y });
    }
    const last = keys[keys.length - 1];
    // Out in time for the next shot to come in before its action (a long trip can follow closely), never sooner
    // than 200 ms after this shot's last action.
    const next = merged[n + 1]?.[0];
    const room = next ? next.t - lead - 2 * ease - doneAt(s[s.length - 1]) : Infinity;
    const out = Math.max(doneAt(s[s.length - 1]) + Math.max(200, Math.min(hold, room)), last.t);
    keys.push({ t: out, z: Z, x: last.x, y: last.y }, { t: out + ease, z: 1, x: last.x, y: last.y });
  }
  return o.driftToMs ? drifted(keys, o) : keys;
}

/** The keys with a slow move in over every long rest, from the start of the video to its end. */
function drifted(keys: readonly Key[], o: CameraOptions): Key[] {
  const end = o.driftToMs!;
  const first = keys[0] ?? { x: o.width / 2, y: o.height / 2 };
  const last = keys[keys.length - 1] ?? { ...first, t: 0 };
  const all: Key[] = [
    ...(!keys.length || keys[0].t > 0 ? [{ t: 0, z: 1, x: first.x, y: first.y }] : []),
    ...keys,
    ...(end > last.t ? [{ t: end, z: 1, x: last.x, y: last.y }] : []),
  ];
  return all.map((b, k) => {
    const a = all[k - 1];
    const rests = a && a.z === b.z && (b.z === 1 || (a.x === b.x && a.y === b.y));
    const ms = rests ? b.t - a.t : 0;
    return ms >= DRIFT_MIN_MS ? { ...b, z: b.z * (1 + Math.min(DRIFT_MAX, (DRIFT_PER_S * ms) / 1000)) } : b;
  });
}

/** The camera at each output time: the source rect to show. */
export function cameraPath(actions: readonly Action[], o: CameraOptions): (t: number) => Rect {
  const keys = cameraKeys(actions, o);
  const full: Rect = { x: 0, y: 0, w: o.width, h: o.height };
  const rectOf = (z: number, x: number, y: number): Rect => {
    if (z <= 1.0001) return full;
    const w = o.width / z;
    const h = o.height / z;
    return { x: Math.min(Math.max(0, x - w / 2), o.width - w), y: Math.min(Math.max(0, y - h / 2), o.height - h), w, h };
  };
  return (t) => {
    if (!keys.length) return full;
    const edge = t <= keys[0].t ? keys[0] : t >= keys[keys.length - 1].t ? keys[keys.length - 1] : null;
    if (edge) return rectOf(edge.z, edge.x, edge.y);
    let k = 0;
    while (k < keys.length - 2 && keys[k + 1].t <= t) k += 1;
    const a = keys[k];
    const b = keys[k + 1];
    const u = b.t > a.t ? smooth(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)))) : 1;
    // Ease the visible size (not the zoom factor) so zooming feels even; pan the centre.
    const za = 1 / a.z; const zb = 1 / b.z;
    const z = 1 / (za + (zb - za) * u);
    return rectOf(z, a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
  };
}
