// Presenter: a flat, saturated-orange blob with two white tick-mark eyes (Grok-agent style, original geometry).
import React from 'react';
import {useCurrentFrame} from 'remotion';
import amp from '../public/amp.json';
import {FPS, W} from './lib';
import {EASE, clamp01, mix, ws} from './world';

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
// eye expressions
type Ex = 'normal' | 'squint' | 'widen' | 'flat' | 'happy';
const EX_T: [number, Ex][] = [
  [-1, 'normal'], [0, 'squint'], [6, 'widen'], [9, 'normal'], [16, 'happy'], [19, 'squint'], [22, 'normal'], [24, 'squint'],
  [30, 'widen'], [33, 'normal'], [46, 'flat'], [49, 'normal'], [56, 'squint'], [58, 'widen'], [63, 'flat'], [68, 'normal'],
  [76, 'widen'], [80, 'normal'], [89, 'squint'], [97, 'widen'], [102, 'flat'], [104, 'squint'], [113, 'widen'], [114, 'normal'],
  [116, 'widen'], [117, 'normal'], [127, 'widen'], [133, 'normal'], [158, 'happy'], [160, 'normal'], [164, 'happy'], [171, 'normal'], [174, 'widen'], [176, 'happy'],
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
  A('shake', 0, 0.45), A('shake', 2, 0.45), A('shake', 4, 0.45), A('hop', 6, 0.5), A('lean', 13, 0.9), A('hop', 16, 0.5),
  A('lean', 23, 0.8), A('shake', 24, 0.45, 0.7), A('lean', 31, 1.0), A('loop', 41, 1.6), A('lean', 51, 0.9), A('wide', 56, 0.9),
  A('tall', 58, 1.0), A('lean', 62, 0.6), A('lean', 70, 0.8), A('hop', 82, 0.55), A('squash', 86, 0.6), A('lean', 91, 0.7),
  A('tumble', 99, 1.0), A('hop', 103, 0.4, 0.6), A('jitter', 104, 3.0), A('hop', 116, 0.55), A('hop', 118, 0.32, 0.5), A('hop', 120, 0.32, 0.5),
  A('dive', 122, 0.9), A('lean', 133, 0.8), A('lean', 137, 0.8), A('tall', 140, 0.7, 0.6), A('slide', 142, 2.2), A('lean', 150, 0.7),
  A('hop', 155, 0.5), A('wide', 157, 0.6, 0.6), A('lean', 159, 0.8), A('hop', 166, 0.5), A('hop', 170, 0.5), A('lean', 174, 0.7),
  A('hop', 176, 0.55), A('hop', 178, 0.5),
];
const SPARKLE: [number, number][] = [[16, 0.9], [113, 0.7], [164, 2.6], [174, 1.2], [176, 2.6]];

const trackIdx = <T,>(tr: [number, ...T[]][], t: number) => {
  let i = 0;
  for (let k = 0; k < tr.length; k++) if (t >= at(tr[k][0] as number)) i = k;
  return i;
};
const blendK = (t: number, s: number, d = 0.28) => EASE(clamp01((t - s) / d));

/* ---------- state ---------- */
const EYE: Record<Ex, {len: number; rot: number; curve: number; w: number}> = {
  normal: {len: 33, rot: 22, curve: 4, w: 12},
  squint: {len: 17, rot: 42, curve: 2, w: 11},
  widen: {len: 40, rot: 14, curve: 5, w: 12},
  flat: {len: 26, rot: 90, curve: 0, w: 10},
  happy: {len: 26, rot: 62, curve: 11, w: 11},
};

const ampAt = (f: number) => ((amp as number[])[f] ?? 0);

export const blobState = (frame: number) => {
  const t = frame / FPS;
  // shape
  const si = trackIdx(SHAPE_T as any, t);
  const sCur = SHAPES[SHAPE_T[si][1]], sPrev = SHAPES[SHAPE_T[Math.max(0, si - 1)][1]];
  const sk = si === 0 ? 1 : blendK(t, at(SHAPE_T[si][0]), 0.32);
  const shape: Pt[] = sCur.map((p, i) => [mix(sPrev[i][0], p[0], sk), mix(sPrev[i][1], p[1], sk)]);
  // eyes
  const ei = trackIdx(EX_T as any, t);
  const eC = EYE[EX_T[ei][1]], eP = EYE[EX_T[Math.max(0, ei - 1)][1]];
  const ek = ei === 0 ? 1 : blendK(t, at(EX_T[ei][0]), 0.16);
  const eye = {len: mix(eP.len, eC.len, ek), rot: mix(eP.rot, eC.rot, ek), curve: mix(eP.curve, eC.curve, ek), w: mix(eP.w, eC.w, ek)};
  // automatic "waiting": long silent gaps -> flat eyes
  let gap = 0;
  for (let i = 0; i < W.length - 1; i++) {
    const g0 = W[i].end, g1 = W[i + 1].start;
    if (g1 - g0 >= 0.5 && t > g0 + 0.08 && t < g1 - 0.05) gap = Math.min(1, (t - g0 - 0.08) / 0.12, (g1 - 0.05 - t) / 0.1);
  }
  eye.rot = mix(eye.rot, 90, gap * 0.85); eye.len = mix(eye.len, 24, gap * 0.8); eye.curve = mix(eye.curve, 0, gap);
  // blink (deterministic schedule)
  let blink = 1;
  for (const bt of [1.6, 4.4, 8.9, 12.2, 15.6, 19.0, 23.9, 27.4, 31.6, 36.6, 40.3, 44.0, 47.0, 50.6, 53.4, 57.4, 60.4, 63.6]) {
    const d = t - bt;
    if (d >= 0 && d < 0.16) blink = Math.min(blink, Math.abs(d - 0.08) / 0.08);
  }
  // gaze
  const gi = trackIdx(GAZE_T as any, t);
  const gC = GAZE_T[gi], gP = GAZE_T[Math.max(0, gi - 1)];
  const gk = gi === 0 ? 1 : blendK(t, at(gC[0]), 0.3);
  let tilt = mix(gP[1], gC[1], gk), lookX = mix(gP[2], gC[2], gk), lookY = mix(gP[3], gC[3], gk);
  // voice-driven squash & stretch ("lip sync")
  const a = ampAt(frame) * 0.6 + ampAt(frame - 1) * 0.3 + ampAt(frame - 2) * 0.1;
  let onset = 0;
  for (const w of W) { const d = t - w.start; if (d >= 0 && d < 0.4) onset = Math.max(onset, Math.exp(-d / 0.09) * Math.sin(Math.min(1, d / 0.03) * Math.PI * 0.5)); }
  let sx = 1 - 0.05 * a + 0.035 * onset, sy = 1 + 0.085 * a - 0.05 * onset;
  let dx = 0, dy = -6 * a - 5 * onset, rot = 0, extraSpin = 0;
  // idle breathing
  sy += 0.012 * Math.sin(t * 2.3); sx -= 0.008 * Math.sin(t * 2.3);
  for (const ac of ACTS) {
    const u = (t - ac.s) / ac.d;
    if (u < 0 || u > 1) continue;
    const amp1 = ac.a ?? 1;
    const bell = Math.sin(Math.PI * u);
    switch (ac.k) {
      case 'hop': {
        const h = 4 * u * (1 - u);
        dy -= 46 * h * amp1;
        // anticipation squash, stretch in air, squash on landing
        if (u < 0.12) { sy -= 0.14 * amp1 * Math.sin((u / 0.12) * Math.PI); sx += 0.1 * amp1 * Math.sin((u / 0.12) * Math.PI); }
        else if (u > 0.88) { const l = Math.sin(((u - 0.88) / 0.12) * Math.PI); sy -= 0.16 * amp1 * l; sx += 0.12 * amp1 * l; }
        else { sy += 0.08 * amp1 * h; sx -= 0.05 * amp1 * h; }
        break;
      }
      case 'shake': dx += Math.sin(u * Math.PI * 4) * 10 * (1 - u) * amp1; rot += Math.sin(u * Math.PI * 4) * 4 * (1 - u) * amp1; break;
      case 'lean': {
        const e = EASE(Math.min(1, u * 3)) * (1 - EASE(clamp01((u - 0.6) / 0.4)));
        dy -= 22 * e * amp1; sy += 0.09 * e * amp1; sx -= 0.05 * e * amp1; rot += -5 * e; lookY -= 6 * e;
        break;
      }
      case 'loop': { const ph = u * Math.PI * 2; dx += Math.sin(ph) * 26 * bell; dy += (Math.cos(ph) - 1) * 18 * bell; break; }
      case 'tumble': extraSpin += EASE(u) * 360; dy -= 30 * bell; break;
      case 'jitter': { const e = Math.min(1, u * 8, (1 - u) * 8); dy -= Math.abs(Math.sin(t * 22)) * 7 * e; sx += 0.03 * Math.sin(t * 44) * e; break; }
      case 'slide': { const e = Math.sin(u * Math.PI * 2); dx += 34 * e; rot += 10 * e; break; }
      case 'squash': sy -= 0.2 * bell * amp1; sx += 0.16 * bell * amp1; break;
      case 'tall': sy += 0.2 * bell * amp1; sx -= 0.12 * bell * amp1; break;
      case 'wide': sx += 0.16 * bell * amp1; sy -= 0.1 * bell * amp1; break;
      case 'dive': { dy += 18 * bell; dx += 20 * bell; rot += 22 * bell; sx += 0.12 * bell; sy -= 0.08 * bell; break; }
    }
  }
  // entrance
  const ent = EASE(clamp01(t / 0.45));
  let spark = 0;
  for (const [wi, d] of SPARKLE) { const u = (t - at(wi)) / d; if (u >= 0 && u <= 1) spark = Math.max(spark, Math.min(1, u * 6, (1 - u) * 5)); }
  return {t, shape, eye, blink, tilt, lookX, lookY, sx, sy, dx, dy, rot: rot + tilt * 0.4 + extraSpin, ent, spark, a, shapeKey: SHAPE_T[si][1], sk};
};

const R = 104; // px radius
const CX = 360, GROUND = 1222;

const Eye: React.FC<{x: number; y: number; e: {len: number; rot: number; curve: number; w: number}; blink: number; mirror?: boolean}> = ({x, y, e, blink, mirror}) => {
  const L = Math.max(2, e.len * (0.12 + 0.88 * blink));
  const c = e.curve * blink;
  return (
    <g transform={`translate(${x},${y}) rotate(${e.rot})`}>
      <path d={`M 0 ${-L / 2} Q ${mirror ? -c : -c} 0 0 ${L / 2}`} stroke="#FFFFFF" strokeWidth={e.w} strokeLinecap="round" fill="none" />
    </g>
  );
};

export const Blob: React.FC = () => {
  const frame = useCurrentFrame();
  const s = blobState(frame);
  const ghosts = frame < 16 ? [] : [6, 4, 2].map((k) => blobState(frame - k));
  const ground = (st: ReturnType<typeof blobState>) => {
    // y-up unit shape -> screen, anchored on bottom so squash keeps feet on ground
    const scale = R * st.ent;
    const pts = st.shape.map(([x, y]) => [x * scale * st.sx, -(y + 0.92) * scale * st.sy] as Pt);
    return pts;
  };
  const pts = ground(s);
  const cy = GROUND + s.dy * s.ent + (1 - s.ent) * 120;
  const cx = CX + s.dx;
  const height = -s.dy; // hop height
  const shadowW = R * 1.05 * (1 - Math.min(0.5, height / 140)) * s.sx * s.ent;
  // eye anchor: center of the shape, slightly high
  const eyeY = -(0.18 + 0.92) * R * s.ent * s.sy;
  const crestShift = s.shapeKey === 'crest' ? -18 * s.sk : s.shapeKey === 'stream' ? 34 * s.sk : 0;
  const dropShift = s.shapeKey === 'drop' ? 14 * s.sk : 0;
  const sparkles = Array.from({length: 5}, (_, i) => {
    const ph = s.t * 2.4 + (i * Math.PI * 2) / 5;
    const rx = R * 1.45, ry = R * 0.55;
    return {x: Math.cos(ph) * rx, y: -R * 1.0 + Math.sin(ph) * ry, z: Math.sin(ph), sc: 0.6 + 0.4 * Math.sin(s.t * 7 + i)};
  });
  const star = (x: number, y: number, r: number, o: number, key: string) => (
    <path key={key} d={`M ${x} ${y - r} Q ${x} ${y} ${x + r} ${y} Q ${x} ${y} ${x} ${y + r} Q ${x} ${y} ${x - r} ${y} Q ${x} ${y} ${x} ${y - r} Z`} fill="#FFFFFF" opacity={o} />
  );
  return (
    <svg width={720} height={1280} viewBox="0 0 720 1280" style={{position: 'absolute', left: 0, top: 0, pointerEvents: 'none'}}>
      {/* contact shadow */}
      <ellipse cx={CX + s.dx * 0.8} cy={GROUND + 6} rx={shadowW} ry={11 * (1 - Math.min(0.5, height / 140))} fill="#000" opacity={0.55} />
      <ellipse cx={CX + s.dx * 0.8} cy={GROUND + 6} rx={shadowW * 1.25} ry={16} fill={ORANGE} opacity={0.07} />
      {/* motion trail */}
      {ghosts.map((g, i) => {
        const gp = ground(g);
        const gx = CX + g.dx, gy = GROUND + g.dy * g.ent + (1 - g.ent) * 120;
        const moved = Math.hypot(gx - cx, gy - cy) + Math.abs(g.rot - s.rot) * 0.6;
        const o = Math.min(0.22, moved / 140) * (0.5 + i * 0.25);
        if (o < 0.01) return null;
        return (
          <g key={i} transform={`translate(${gx},${gy}) rotate(${g.rot}, 0, ${-R * 0.92})`} opacity={o}>
            <path d={pathOf(gp)} fill={ORANGE} />
          </g>
        );
      })}
      {/* sparkles behind */}
      {s.spark > 0 && sparkles.filter((p) => p.z < 0).map((p, i) => star(cx + p.x, cy + p.y, 9 * p.sc * s.spark, 0.7 * s.spark, 'b' + i))}
      <g transform={`translate(${cx},${cy}) rotate(${s.rot}, 0, ${-R * 0.92})`}>
        <path d={pathOf(pts)} fill={ORANGE} />
        <g transform={`translate(${s.lookX + crestShift * 0.3},${eyeY + s.lookY + dropShift}) rotate(${s.tilt * 0.6})`}>
          <Eye x={-27 + crestShift * 0.2} y={0} e={s.eye} blink={s.blink} />
          <Eye x={23 + crestShift * 0.2} y={0} e={s.eye} blink={s.blink} />
        </g>
      </g>
      {s.spark > 0 && sparkles.filter((p) => p.z >= 0).map((p, i) => star(cx + p.x, cy + p.y, 11 * p.sc * s.spark, s.spark, 'f' + i))}
      {s.spark > 0 && [0, 1].map((i) => {
        // small orbiting loops near the eyes
        const ph = s.t * 5 + i * Math.PI;
        return <circle key={'l' + i} cx={cx + (i ? 20 : -24) + Math.cos(ph) * 18} cy={cy + eyeY - 30 + Math.sin(ph) * 8} r={4 * s.spark} fill="none" stroke="#FFFFFF" strokeWidth={2} opacity={0.8 * s.spark} />;
      })}
    </svg>
  );
};
