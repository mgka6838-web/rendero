// Presenter: a flat, saturated-orange blob with two white tick-mark eyes (Grok-agent style, original geometry).
import React from 'react';
import {useCurrentFrame, getInputProps} from 'remotion';
import amp from '../public/amp.json';
import {FPS, W} from './lib';
import {EASE, clamp01, mix, ws, project, poseAt, figurePoint, waveAt, heightAt, dzAt, V3} from './world';
import {elementsAt, PERCH, Rect} from './spec';

const ORANGE = '#FF6A13';
const N = 72;
type Pt = [number, number];

/* ---------- shape library (y-up, unit radius ~1) ---------- */
const squircle = (): Pt[] => {
  const n = 3.1;
  return Array.from({length: N}, (_, i) => {
    const a = (i / N) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const r = Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(s), n), -1 / n);
    return [c * r * 1.02, s * r * 0.96];
  });
};
const droplet = (): Pt[] =>
  Array.from({length: N}, (_, i) => {
    const a = (i / N) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const up = Math.max(0, s);
    // round bottom, pointed top
    const x = c * (1 - 0.82 * Math.pow(up, 1.6)) * 0.98;
    const y = s >= 0 ? s * (1 + 0.62 * Math.pow(up, 3)) : s * 0.92;
    return [x, y - 0.1];
  });
const streamline = (): Pt[] =>
  Array.from({length: N}, (_, i) => {
    const a = (i / N) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const front = c > 0 ? 1 - 0.35 * Math.pow(Math.abs(s), 0.8) * 0 : 1;
    const x = c * 1.55 * front;
    const y = s * 0.7 * (c > 0 ? 1 - 0.45 * c * c : 1);
    return [x, y - 0.24];
  });
// wave crest curling to the right: explicit outline, resampled by arc length
const crestOutline: Pt[] = [
  [1.0, -0.12], [1.04, 0.22], [0.92, 0.58], [0.62, 0.86], [0.22, 0.98], [-0.2, 0.9], [-0.55, 0.62], [-0.85, 0.22],
  [-1.04, -0.3], [-1.02, -0.7], [-0.78, -0.93], [-0.3, -0.96], [0.3, -0.96], [0.74, -0.9], [0.7, -0.62], [0.52, -0.38],
  [0.44, -0.08], [0.5, 0.2], [0.66, 0.34], [0.82, 0.28], [0.9, 0.1],
];
const resample = (poly: Pt[], n: number): Pt[] => {
  const segs: number[] = [];
  let tot = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push(d); tot += d;
  }
  const out: Pt[] = [];
  for (let k = 0; k < n; k++) {
    let target = (k / n) * tot, i = 0;
    while (target > segs[i]) { target -= segs[i]; i++; }
    const a = poly[i], b = poly[(i + 1) % poly.length], f = target / segs[i];
    out.push([mix(a[0], b[0], f), mix(a[1], b[1], f)]);
  }
  return out;
};
const SHAPES: Record<string, Pt[]> = {blob: squircle(), drop: droplet(), stream: streamline(), crest: resample(crestOutline, N)};

/* ---------- smooth closed path ---------- */
const pathOf = (p: Pt[]) => {
  const n = p.length;
  let d = `M ${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)} `;
  for (let i = 0; i < n; i++) {
    const p0 = p[(i - 1 + n) % n], p1 = p[i], p2 = p[(i + 1) % n], p3 = p[(i + 2) % n];
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)} `;
  }
  return d + 'Z';
};

/* ---------- tracks (all bound to word indices) ---------- */
const at = (i: number) => (i < 0 ? 0 : ws(i) - 0.04);
// shape track
const SHAPE_T: [number, string][] = [
  [-1, 'blob'], [25, 'drop'], [29, 'blob'], [39, 'drop'], [49, 'blob'], [94, 'crest'], [102, 'blob'],
  [129, 'stream'], [142, 'blob'], [171, 'drop'], [176, 'blob'],
];
// eye expressions: one per sentence, chosen to suit it
type Ex = 'normal' | 'skeptical' | 'curious' | 'excited' | 'proud' | 'playful' | 'awed' | 'worried' | 'wince' | 'focused' | 'blissful';
const EX_T: [number, Ex][] = [
  [-1, 'normal'], [0, 'skeptical'], [6, 'curious'], [9, 'excited'], [16, 'proud'], [19, 'playful'], [22, 'curious'], [30, 'awed'],
  [36, 'curious'], [41, 'excited'], [46, 'normal'], [49, 'focused'], [58, 'awed'], [63, 'worried'], [76, 'awed'], [80, 'worried'],
  [89, 'focused'], [97, 'wince'], [102, 'curious'], [104, 'focused'], [111, 'excited'], [122, 'excited'], [127, 'proud'], [133, 'focused'],
  [137, 'proud'], [142, 'blissful'], [149, 'excited'], [158, 'awed'], [164, 'blissful'], [176, 'playful'],
];
// gaze/tilt: [word, tiltDeg, lookX, lookY]
const GAZE_T: [number, number, number, number][] = [
  [-1, 0, 0, 0], [0, -6, -4, 0], [2, 6, 4, 0], [4, -6, -4, 0], [6, 0, 0, -6], [13, -8, 0, -9], [16, 0, 0, 0], [19, 10, 5, 0],
  [22, 0, 0, -8], [30, -6, 0, -10], [36, 0, 0, -8], [49, -10, 0, -10], [63, 12, 0, 0], [68, 0, 0, -8], [80, 0, 0, -10],
  [89, -10, -4, -6], [102, 8, 0, 0], [104, 0, 0, -8], [122, -10, 6, -6], [127, 0, 0, 0], [133, -8, 0, -10], [142, -14, 6, -4],
  [149, 0, 0, -10], [158, 8, 0, -4], [164, 0, 0, 0], [176, -6, 0, -10],
];
// impulses
type Act = {k: 'hop' | 'shake' | 'lean' | 'loop' | 'tumble' | 'jitter' | 'slide' | 'squash' | 'tall' | 'dive' | 'wide'; s: number; d: number; a?: number};
const A = (k: Act['k'], wi: number, d: number, a = 1): Act => ({k, s: at(wi), d, a});
const ACTS: Act[] = [
  A('shake', 0, 0.45), A('shake', 2, 0.45), A('shake', 4, 0.45), A('shake', 24, 0.45, 0.7), A('loop', 41, 1.6), A('wide', 56, 0.9),
  A('tall', 58, 1.0), A('squash', 86, 0.6), A('tumble', 99, 1.0), A('jitter', 104, 3.0), A('tall', 140, 0.7, 0.6), A('slide', 142, 2.2),
  A('wide', 157, 0.6, 0.6),
];
const SPARKLE: [number, number][] = [[16, 0.9], [113, 0.7], [164, 2.6], [174, 1.2], [176, 2.6]];

const trackIdx = <T,>(tr: [number, ...T[]][], t: number) => {
  let i = 0;
  for (let k = 0; k < tr.length; k++) if (t >= at(tr[k][0] as number)) i = k;
  return i;
};
const blendK = (t: number, s: number, d = 0.28) => EASE(clamp01((t - s) / d));

/* ---------- state ---------- */
type EyeP = {len: number; rot: number; curve: number; w: number; dy: number};
const e = (len: number, rot: number, curve: number, w = 12, dy = 0): EyeP => ({len, rot, curve, w, dy});
const EYE: Record<Ex, {L: EyeP; R: EyeP}> = {
  normal: {L: e(33, 22, 4), R: e(33, 22, 4)},
  skeptical: {L: e(16, 40, 2, 11, 2), R: e(32, 22, 4, 12, -3)},
  curious: {L: e(36, 16, 5, 12, -4), R: e(24, 30, 3, 12, 3)},
  excited: {L: e(40, 12, 5, 13, -3), R: e(40, 12, 5, 13, -3)},
  awed: {L: e(44, 4, 2, 13, -5), R: e(44, 4, 2, 13, -5)},
  proud: {L: e(26, 82, 11, 11), R: e(26, 82, 11, 11)},
  blissful: {L: e(30, 90, 8, 10, 2), R: e(30, 90, 8, 10, 2)},
  playful: {L: e(38, 16, 5, 13, -3), R: e(26, 90, 10, 11, 2)},
  worried: {L: e(28, -24, 3, 11, -2), R: e(28, 24, 3, 11, -2)},
  wince: {L: e(26, 0, -12, 12), R: e(26, 0, 12, 12)},
  focused: {L: e(19, 44, 2, 12), R: e(19, 44, 2, 12)},
};

const ampAt = (f: number) => ((amp as number[])[f] ?? 0);

/* =====================================================================
   ROAMING PATH: ballistic hops between word-keyed waypoints that cover every
   corner and edge, wall bounces, and perches on props. Each waypoint is resolved
   against keep-out rects (caption block, active HUD elements, the surfer) sampled
   over its whole dwell (lookahead), and each hop picks the arc that crosses the
   fewest keep-outs.
   ===================================================================== */
export const R = 76; // px radius (v2: 104)
const HALF_W = 1.2 * R, BODY_H = 2.3 * R;
const TOP = 412, BOT = 1250, XL = 96, XR = 624;
type P2 = [number, number];
const SP: Record<string, P2> = {
  TL: [XL, TOP], TC: [360, TOP], TR: [XR, TOP], UL: [XL, 620], UR: [XR, 620], ML: [XL, 820], MR: [XR, 820],
  LL: [XL, 1030], LR: [XR, 1030], BL: [XL, BOT], BLm: [232, BOT], BC: [360, BOT], BRm: [488, BOT], BR: [XR, BOT],
};
const CANDS = Object.keys(SP);
type WP = {w: number; spot: string; kind?: 'land' | 'wall' | 'perch'; perch?: (t: number) => P2};
const crestPerch = (t: number): P2 => {
  // sit on the bright cross-section profile, on the steepening front face just ahead of the crest
  const w = waveAt(t);
  const x = -4, z = w.zc + 1.0;
  const p = project(t, [x, heightAt(w, x, z, t) + 0.02, z + dzAt(w, x, z)]);
  return [Math.max(XL, Math.min(XR, p.x)), Math.max(TOP, Math.min(BOT, p.y))];
};
const WPS: WP[] = [
  {w: -1, spot: 'BC'}, {w: 2, spot: 'BR'}, {w: 4, spot: 'BL'},
  {w: 6, spot: 'ML'}, {w: 7, spot: 'LL'},
  {w: 9, spot: 'WR', kind: 'wall'}, {w: 10, spot: 'BR'}, {w: 13, spot: 'TR'}, {w: 15, spot: 'UR'},
  {w: 16, spot: 'TL'}, {w: 18, spot: 'TC'},
  {w: 19, spot: 'TR'}, {w: 21, spot: 'UR'},
  {w: 22, spot: 'MR'}, {w: 24, spot: 'WL', kind: 'wall'}, {w: 25, spot: 'LL'}, {w: 28, spot: 'BR'},
  {w: 30, spot: 'BL'}, {w: 33, spot: 'TL'}, {w: 35, spot: 'ML'},
  {w: 36, spot: 'BC'}, {w: 39, spot: 'LR'}, {w: 41, spot: 'BR'}, {w: 44, spot: 'BL'}, {w: 46, spot: 'LL'}, {w: 48, spot: 'UL'},
  {w: 49, spot: 'TL'}, {w: 51, spot: 'TR'}, {w: 53, spot: 'MR'}, {w: 55, spot: 'LR'}, {w: 58, spot: 'crest', kind: 'perch', perch: crestPerch}, {w: 62, spot: 'BR'},
  {w: 63, spot: 'BL'}, {w: 66, spot: 'LL'},
  {w: 68, spot: 'UL'}, {w: 70, spot: 'TR'}, {w: 72, spot: 'MR'},
  {w: 73, spot: 'BR'}, {w: 76, spot: 'BL'}, {w: 80, spot: 'LL'}, {w: 82, spot: 'UL'}, {w: 86, spot: 'ML'}, {w: 88, spot: 'BL'},
  {w: 89, spot: 'BR'}, {w: 91, spot: 'LR'}, {w: 94, spot: 'TR'}, {w: 97, spot: 'WR', kind: 'wall'}, {w: 98, spot: 'BC'}, {w: 101, spot: 'BL'},
  {w: 102, spot: 'TL'}, {w: 103, spot: 'BR'},
  {w: 104, spot: 'BL'}, {w: 106, spot: 'LL'}, {w: 108, spot: 'BC'}, {w: 111, spot: 'BR'}, {w: 113, spot: 'LR'},
  {w: 114, spot: 'TL'}, {w: 116, spot: 'TR'}, {w: 118, spot: 'LR'}, {w: 120, spot: 'BL'}, {w: 122, spot: 'BC'}, {w: 125, spot: 'BR'},
  {w: 127, spot: 'TL'}, {w: 129, spot: 'TR'}, {w: 132, spot: 'BL'},
  {w: 133, spot: 'BR'}, {w: 137, spot: 'TL'}, {w: 140, spot: 'BL'},
  {w: 142, spot: 'BC'}, {w: 144, spot: 'BR'}, {w: 147, spot: 'LR'},
  {w: 149, spot: 'TR'}, {w: 150, spot: 'TL'}, {w: 152, spot: 'WL', kind: 'wall'}, {w: 153, spot: 'BL'}, {w: 156, spot: 'BR'},
  {w: 158, spot: 'plaque', kind: 'perch', perch: () => [PERCH.plaque.x, PERCH.plaque.y]},
  {w: 164, spot: 'BL'}, {w: 166, spot: 'BC'}, {w: 168, spot: 'BR'}, {w: 170, spot: 'TR'},
  {w: 171, spot: 'TL'}, {w: 173, spot: 'LL'}, {w: 175, spot: 'BC'},
  {w: 176, spot: 'end', kind: 'perch', perch: () => [PERCH.end.x, PERCH.end.y]},
];
const wpT = (wp: WP) => (wp.w < 0 ? 0 : ws(wp.w) - 0.05);
const bodyRect = (x: number, y: number, pad = 0): Rect => [x - HALF_W - pad, y - BODY_H - pad, x + HALF_W + pad, y + pad];
const hit = (a: Rect, b: Rect) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const CAPTION: Rect = [0, 0, 720, 232];
const surferRect = (t: number): Rect | null => {
  const p = poseAt(t);
  if (p.vis <= 0) return null;
  const pts: V3[] = [[0, 0.1, 0.85], [0, 0, -1.5], [0, 0, -1.95], [0.6, 0, 0.6], [-0.6, 0, 0.6], [0, 0.3, 0], [0, -0.2, 0],
    [0.3, 0, 1.4], [-0.3, 0, 1.4], [0.3, 0.55, 0.4], [-0.3, 0.55, 0.4], [0.3, -0.55, 0.4], [-0.3, -0.55, 0.4], [0.65, 0, 0.25], [-0.65, 0, 0.25], [0.3, 0, -0.2], [-0.3, 0, -0.2]];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const q of pts) {
    const s = project(t, figurePoint(p, q));
    if (s.z > 1) continue;
    x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y);
  }
  if (x0 > x1) return null;
  return [x0 - 24, y0 - 24, x1 + 24, y1 + 24];
};
const keepOuts = (t: number): Rect[] => {
  const out: Rect[] = [CAPTION];
  for (const e of elementsAt(t)) if (e.rect) out.push([e.rect[0] - 8, e.rect[1] - 8, e.rect[2] + 8, e.rect[3] + 8]);
  const sr = surferRect(t);
  if (sr) out.push(sr);
  return out;
};

type Leg = {t0: number; t1: number; from: P2; to: P2 | ((t: number) => P2); H: number; kind: string; tEnd: number};
let LEGS: Leg[] | null = null;
const resolvePath = (): Leg[] => {
  const legs: Leg[] = [];
  let prev: P2 = SP.BC;
  let prevName = 'BC';
  const koCache = new Map<number, Rect[]>();
  const ko = (t: number) => { const k = Math.round(t * 30); if (!koCache.has(k)) koCache.set(k, keepOuts(k / 30)); return koCache.get(k)!; };
  for (let i = 0; i < WPS.length; i++) {
    const wp = WPS[i];
    const t0 = wpT(wp);
    const tNext = i + 1 < WPS.length ? wpT(WPS[i + 1]) : 999;
    let to: P2 | ((t: number) => P2);
    let toPt: P2;
    if (wp.kind === 'perch' && wp.perch) { to = wp.perch; toPt = wp.perch(Math.min(tNext, t0 + 0.6)); }
    else if (wp.kind === 'wall') {
      const x = wp.spot === 'WL' ? XL - 10 : XR + 10;
      const y = Math.max(TOP + 60, Math.min(BOT - 200, (prev[1] + 760) / 2));
      to = toPt = [x, y];
    } else {
      const pref = SP[wp.spot];
      // lookahead over the dwell: first candidate (nearest to preferred) that stays clear of every keep-out
      const dwellEnd = Math.min(tNext + 0.4, (i + 2 < WPS.length ? wpT(WPS[i + 2]) : t0 + 2));
      const samples: number[] = [];
      for (let k = 0; k <= 6; k++) samples.push(mix(t0 + 0.15, dwellEnd, k / 6));
      const order = CANDS.filter((c) => c !== prevName).sort((a, b) => Math.hypot(SP[a][0] - pref[0], SP[a][1] - pref[1]) - Math.hypot(SP[b][0] - pref[0], SP[b][1] - pref[1]));
      let pick = order[0], best = 1e9;
      for (const c of order) {
        const r = bodyRect(SP[c][0], SP[c][1], 4);
        let n = 0;
        for (const ts of samples) for (const k of ko(ts)) if (hit(r, k)) n++;
        const score = n * 1000 + Math.hypot(SP[c][0] - pref[0], SP[c][1] - pref[1]) * 0.1;
        if (score < best) { best = score; pick = c; }
        if (n === 0) break;
      }
      to = toPt = SP[pick];
      prevName = pick;
    }
    if (wp.kind !== 'land' && wp.kind !== undefined) prevName = wp.spot;
    const dist = Math.hypot(toPt[0] - prev[0], toPt[1] - prev[1]);
    const gapPrev = i > 0 ? t0 - legs[legs.length - 1].t0 : 1;
    const dur = Math.max(0.2, Math.min(0.3 + dist / 1500, 0.64, 0.88 * (tNext - t0), wp.kind === 'wall' ? 0.36 : 9));
    // arc options: hop over, dip under, or a taller hop; keep the body below the caption block
    const room = Math.min(prev[1], toPt[1]) - TOP;
    const Hs = [Math.min(50 + 0.22 * dist, room), -(30 + 0.08 * dist), Math.min(90 + 0.3 * dist, room)].map((h) => (h < 12 && h >= 0 ? -(30 + 0.08 * dist) : h));
    let bestH = Hs[0], bestN = 1e9;
    for (const H of Hs) {
      let n = 0;
      for (let k = 1; k < 8; k++) {
        const u = k / 8; const tt = t0 + dur * u;
        const x = mix(prev[0], toPt[0], u), y = Math.min(BOT + 4, mix(prev[1], toPt[1], u) - H * 4 * u * (1 - u));
        for (const r of ko(tt)) if (hit(bodyRect(x, y), r)) n++;
      }
      if (n < bestN) { bestN = n; bestH = H; }
    }
    legs.push({t0, t1: t0 + (i === 0 ? 0 : dur), from: prev, to, H: i === 0 ? 0 : bestH, kind: wp.kind ?? 'land', tEnd: tNext});
    void gapPrev;
    prev = toPt;
  }
  return legs;
};
const legAt = (t: number) => {
  if (!LEGS) LEGS = resolvePath();
  let i = 0;
  for (let k = 0; k < LEGS.length; k++) if (t >= LEGS[k].t0) i = k;
  return {leg: LEGS[i], i, legs: LEGS};
};
const tgtOf = (l: Leg, t: number): P2 => (typeof l.to === 'function' ? l.to(t) : l.to);
export const blobPos = (t: number) => {
  const {leg, i, legs} = legAt(t);
  const air = t < leg.t1;
  let x: number, y: number, vx = 0;
  if (air) {
    const u = clamp01((t - leg.t0) / (leg.t1 - leg.t0));
    const ue = u; // ballistic: linear in x, parabolic in y
    const to = tgtOf(leg, t);
    x = mix(leg.from[0], to[0], ue);
    y = Math.min(BOT + 4, mix(leg.from[1], to[1], ue) - leg.H * 4 * ue * (1 - ue));
    vx = (to[0] - leg.from[0]) / (leg.t1 - leg.t0);
  } else {
    [x, y] = tgtOf(leg, t);
  }
  // squash & stretch from the path
  let sx = 1, sy = 1, rot = 0;
  const since = t - leg.t1;
  if (air) {
    const u = (t - leg.t0) / (leg.t1 - leg.t0);
    sy += 0.1 * Math.sin(Math.PI * u); sx -= 0.07 * Math.sin(Math.PI * u);
    rot += Math.max(-14, Math.min(14, vx * 0.012));
  } else if (leg.kind !== 'wall' && since < 0.2 && i > 0) {
    const b = Math.sin(Math.PI * (since / 0.2));
    sy -= 0.2 * b; sx += 0.16 * b;
  }
  if (leg.kind === 'wall') {
    const d = Math.abs(t - leg.t1);
    if (d < 0.09) { const b = Math.cos((d / 0.09) * Math.PI * 0.5); sx -= 0.26 * b; sy += 0.12 * b; }
  }
  // anticipation before the next take-off
  const nx = legs[i + 1];
  if (nx && nx.t0 - t < 0.08 && nx.t0 - t > 0 && leg.kind !== 'wall') { const b = Math.sin(Math.PI * (1 - (nx.t0 - t) / 0.08)); sy -= 0.12 * b; sx += 0.08 * b; }
  return {x, y, sx, sy, rot, air, perch: leg.kind === 'perch' && !air};
};

export const blobState = (frame: number) => {
  const t = frame / FPS;
  // shape
  const si = trackIdx(SHAPE_T as any, t);
  const sCur = SHAPES[SHAPE_T[si][1]], sPrev = SHAPES[SHAPE_T[Math.max(0, si - 1)][1]];
  const sk = si === 0 ? 1 : blendK(t, at(SHAPE_T[si][0]), 0.32);
  const shape: Pt[] = sCur.map((p, i) => [mix(sPrev[i][0], p[0], sk), mix(sPrev[i][1], p[1], sk)]);
  // eyes (per-sentence expression, left/right independent)
  const ei = trackIdx(EX_T as any, t);
  const eC = EYE[EX_T[ei][1]], eP = EYE[EX_T[Math.max(0, ei - 1)][1]];
  const ek = ei === 0 ? 1 : blendK(t, at(EX_T[ei][0]), 0.16);
  const bl = (a: EyeP, b: EyeP): EyeP => ({len: mix(a.len, b.len, ek), rot: mix(a.rot, b.rot, ek), curve: mix(a.curve, b.curve, ek), w: mix(a.w, b.w, ek), dy: mix(a.dy, b.dy, ek)});
  const eyeL = bl(eP.L, eC.L), eyeR = bl(eP.R, eC.R);
  let gap = 0;
  for (let i = 0; i < W.length - 1; i++) {
    const g0 = W[i].end, g1 = W[i + 1].start;
    if (g1 - g0 >= 0.5 && t > g0 + 0.08 && t < g1 - 0.05) gap = Math.min(1, (t - g0 - 0.08) / 0.12, (g1 - 0.05 - t) / 0.1);
  }
  for (const ey of [eyeL, eyeR]) { ey.rot = mix(ey.rot, 90, gap * 0.85); ey.len = mix(ey.len, 24, gap * 0.8); ey.curve = mix(ey.curve, 0, gap); }
  let blink = 1;
  for (const bt of [1.6, 4.4, 8.9, 12.2, 15.6, 19.0, 23.9, 27.4, 31.6, 36.6, 40.3, 44.0, 47.0, 50.6, 53.4, 57.4, 60.4, 63.6]) {
    const d = t - bt;
    if (d >= 0 && d < 0.16) blink = Math.min(blink, Math.abs(d - 0.08) / 0.08);
  }
  const gi = trackIdx(GAZE_T as any, t);
  const gC = GAZE_T[gi], gP = GAZE_T[Math.max(0, gi - 1)];
  const gk = gi === 0 ? 1 : blendK(t, at(gC[0]), 0.3);
  const pos = blobPos(t);
  let tilt = mix(gP[1], gC[1], gk);
  // look toward the stage centre from wherever it is
  let lookX = Math.max(-8, Math.min(8, (360 - pos.x) / 32)), lookY = mix(gP[3], gC[3], gk) * 0.6 + Math.max(-6, Math.min(6, (640 - pos.y) / 70));
  const a = ampAt(frame) * 0.6 + ampAt(frame - 1) * 0.3 + ampAt(frame - 2) * 0.1;
  let onset = 0;
  for (const w of W) { const d = t - w.start; if (d >= 0 && d < 0.4) onset = Math.max(onset, Math.exp(-d / 0.09) * Math.sin(Math.min(1, d / 0.03) * Math.PI * 0.5)); }
  let sx = (1 - 0.05 * a + 0.035 * onset) * pos.sx, sy = (1 + 0.085 * a - 0.05 * onset) * pos.sy;
  let dx = 0, dy = pos.air ? 0 : -4 * a - 3 * onset, rot = pos.rot, extraSpin = 0;
  sy += 0.012 * Math.sin(t * 2.3); sx -= 0.008 * Math.sin(t * 2.3);
  for (const ac of ACTS) {
    const u = (t - ac.s) / ac.d;
    if (u < 0 || u > 1) continue;
    const amp1 = ac.a ?? 1;
    const bell = Math.sin(Math.PI * u);
    switch (ac.k) {
      case 'shake': dx += Math.sin(u * Math.PI * 4) * 8 * (1 - u) * amp1; rot += Math.sin(u * Math.PI * 4) * 4 * (1 - u) * amp1; break;
      case 'loop': { const ph = u * Math.PI * 2; dx += Math.sin(ph) * 18 * bell; dy += (Math.cos(ph) - 1) * 12 * bell; break; }
      case 'tumble': extraSpin += EASE(u) * 360; break;
      case 'jitter': { const e2 = Math.min(1, u * 8, (1 - u) * 8); dy -= Math.abs(Math.sin(t * 22)) * 5 * e2; sx += 0.03 * Math.sin(t * 44) * e2; break; }
      case 'slide': { const e2 = Math.sin(u * Math.PI * 2); rot += 10 * e2; break; }
      case 'squash': sy -= 0.2 * bell * amp1; sx += 0.16 * bell * amp1; break;
      case 'tall': sy += 0.14 * bell * amp1; sx -= 0.1 * bell * amp1; break;
      case 'wide': sx += 0.14 * bell * amp1; sy -= 0.09 * bell * amp1; break;
      default: break;
    }
  }
  const ent = EASE(clamp01(t / 0.45));
  let spark = 0;
  for (const [wi, d] of SPARKLE) { const u = (t - at(wi)) / d; if (u >= 0 && u <= 1) spark = Math.max(spark, Math.min(1, u * 6, (1 - u) * 5)); }
  return {t, shape, eyeL, eyeR, blink, tilt, lookX, lookY, sx, sy, dx, dy, rot: rot + tilt * 0.4 + extraSpin, ent, spark, a, shapeKey: SHAPE_T[si][1], sk, x: pos.x, y: pos.y, air: pos.air};
};

const Eye: React.FC<{x: number; y: number; e: EyeP; blink: number}> = ({x, y, e, blink}) => {
  const L = Math.max(2, e.len * (0.12 + 0.88 * blink) * (R / 104));
  const c = e.curve * blink * (R / 104);
  return (
    <g transform={`translate(${x},${y + e.dy * (R / 104)}) rotate(${e.rot})`}>
      <path d={`M 0 ${-L / 2} Q ${-c} 0 0 ${L / 2}`} stroke="#FFFFFF" strokeWidth={e.w * (R / 104) * 1.05} strokeLinecap="round" fill="none" />
    </g>
  );
};

const DEBUG = !!(getInputProps() as any)?.debug;
export const Blob: React.FC = () => {
  const frame = useCurrentFrame();
  const s = blobState(frame);
  const ghosts = frame < 16 ? [] : [6, 4, 2].map((k) => blobState(frame - k));
  const outline = (st: ReturnType<typeof blobState>) => {
    const scale = R * st.ent;
    return st.shape.map(([x, y]) => [x * scale * st.sx, -(y + 0.92) * scale * st.sy] as Pt);
  };
  const pts = outline(s);
  const cx = s.x + s.dx;
  const cy = s.y + s.dy * s.ent + (1 - s.ent) * 90;
  const shadowW = R * 1.0 * s.sx * s.ent * (s.air ? 0.45 : 1);
  const eyeY = -(0.18 + 0.92) * R * s.ent * s.sy;
  const k = R / 104;
  const crestShift = (s.shapeKey === 'crest' ? -18 * s.sk : s.shapeKey === 'stream' ? 34 * s.sk : 0) * k;
  const dropShift = (s.shapeKey === 'drop' ? 14 * s.sk : 0) * k;
  const sparkles = Array.from({length: 5}, (_, i) => {
    const ph = s.t * 2.4 + (i * Math.PI * 2) / 5;
    return {x: Math.cos(ph) * R * 1.45, y: -R * 1.0 + Math.sin(ph) * R * 0.55, z: Math.sin(ph), sc: 0.6 + 0.4 * Math.sin(s.t * 7 + i)};
  });
  const star = (x: number, y: number, r: number, o: number, key: string) => (
    <path key={key} d={`M ${x} ${y - r} Q ${x} ${y} ${x + r} ${y} Q ${x} ${y} ${x} ${y + r} Q ${x} ${y} ${x - r} ${y} Q ${x} ${y} ${x} ${y - r} Z`} fill="#FFFFFF" opacity={o} />
  );
  const pivot = -R * 0.92;
  return (
    <svg width={720} height={1280} viewBox="0 0 720 1280" style={{position: 'absolute', left: 0, top: 0, pointerEvents: 'none'}}>
      {DEBUG && keepOuts(frame / FPS).map((r, i) => <rect key={'d' + i} x={r[0]} y={r[1]} width={r[2] - r[0]} height={r[3] - r[1]} fill="none" stroke="#0f0" strokeWidth={2} />)}
      {DEBUG && (() => { const r = bodyRect(s.x, s.y); return <rect x={r[0]} y={r[1]} width={r[2] - r[0]} height={r[3] - r[1]} fill="none" stroke="#f0f" strokeWidth={2} />; })()}
      <ellipse cx={s.x + s.dx * 0.8} cy={s.y + 5} rx={shadowW} ry={8 * (s.air ? 0.5 : 1)} fill="#000" opacity={s.air ? 0.25 : 0.5} />
      <ellipse cx={s.x + s.dx * 0.8} cy={s.y + 5} rx={shadowW * 1.25} ry={12} fill={ORANGE} opacity={0.08} />
      {ghosts.map((g, i) => {
        const gp = outline(g);
        const gx = g.x + g.dx, gy = g.y + g.dy * g.ent + (1 - g.ent) * 90;
        const moved = Math.hypot(gx - cx, gy - cy) + Math.abs(g.rot - s.rot) * 0.6;
        const o = Math.min(0.22, moved / 140) * (0.5 + i * 0.25);
        if (o < 0.01) return null;
        return (
          <g key={i} transform={`translate(${gx},${gy}) rotate(${g.rot}, 0, ${pivot})`} opacity={o}>
            <path d={pathOf(gp)} fill={ORANGE} />
          </g>
        );
      })}
      {s.spark > 0 && sparkles.filter((p) => p.z < 0).map((p, i) => star(cx + p.x, cy + p.y, 7 * p.sc * s.spark, 0.7 * s.spark, 'b' + i))}
      <g transform={`translate(${cx},${cy}) rotate(${s.rot}, 0, ${pivot})`}>
        <path d={pathOf(pts)} fill={ORANGE} />
        <g transform={`translate(${s.lookX + crestShift * 0.3},${eyeY + s.lookY * k + dropShift}) rotate(${s.tilt * 0.6})`}>
          <Eye x={-27 * k + crestShift * 0.2} y={0} e={s.eyeL} blink={s.blink} />
          <Eye x={23 * k + crestShift * 0.2} y={0} e={s.eyeR} blink={s.blink} />
        </g>
      </g>
      {s.spark > 0 && sparkles.filter((p) => p.z >= 0).map((p, i) => star(cx + p.x, cy + p.y, 9 * p.sc * s.spark, s.spark, 'f' + i))}
      {s.spark > 0 && [0, 1].map((i) => {
        const ph = s.t * 5 + i * Math.PI;
        return <circle key={'l' + i} cx={cx + (i ? 16 : -18) + Math.cos(ph) * 14} cy={cy + eyeY - 24 + Math.sin(ph) * 6} r={3.4 * s.spark} fill="none" stroke="#FFFFFF" strokeWidth={2} opacity={0.8 * s.spark} />;
      })}
    </svg>
  );
};
