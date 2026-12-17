// Declarative per-frame description of every HUD element (all rendered as lit 3D meshes in hud.tsx).
// Every element carries a screen-space rect so the presenter can keep out of it.
import {spring} from 'remotion';
import {C, FPS, MONO, W} from './lib';
import {EASE, S, V3, clamp01, dzAt, faceZ, figurePoint, heightAt, mix, poseAt, project, shotAt, waveAt, ws} from './world';

export type Rect = [number, number, number, number];
export type El = {k: string; key: string; rect: Rect | null; [x: string]: any};

export const prog = (t: number, s: number, d = 0.3) => EASE(clamp01((t - s) / d));
export const pop = (t: number, s: number) => (t < s ? 0 : spring({frame: (t - s) * FPS, fps: FPS, config: {damping: 11, stiffness: 230, mass: 0.6}}));
const within = (t: number, s: number, e: number) => t >= s && t < e;
export const Y0 = 262, Y1 = 1150;
export const clampY = (y: number) => Math.max(Y0 + 20, Math.min(Y1 - 20, y));

let mctx: CanvasRenderingContext2D | null = null;
export const measure = (text: string, size: number, weight = 700, family = MONO) => {
  if (!mctx) mctx = document.createElement('canvas').getContext('2d');
  mctx!.font = `${weight} ${size}px ${family}`;
  return mctx!.measureText(text).width;
};
export const slabDims = (text: string, size: number) => ({w: Math.ceil(measure(text, size) + 34), h: Math.ceil(size * 1.05 + 22)});

const surfP = (t: number, x: number, z: number, lift = 0): V3 => {
  const w = waveAt(t);
  return [x, heightAt(w, x, z, t) + lift, z + dzAt(w, x, z)];
};
const fig = (local: V3) => (t: number) => figurePoint(poseAt(t), local);

/* ---------- element constructors ---------- */
const slabRect = (x: number, y: number, w: number, h: number, anchor: 'c' | 'l' | 'r'): Rect => {
  let left = anchor === 'c' ? x - w / 2 : anchor === 'r' ? x - w : x;
  left = Math.max(28, Math.min(692 - w, left));
  return [left, y - h / 2, left + w, y + h / 2];
};

/** callout tracking a projected 3D point: anchor dot + 3D leader + beveled slab */
const track = (key: string, t: number, p: V3 | ((t: number) => V3), s: number, text: string, dx: number, dy: number, color = C.white, size = 19, e = 999, snap = false): El | null => {
  if (t < s || t >= e) return null;
  const P = typeof p === 'function' ? p(t) : p;
  const a = project(t, P);
  if (a.z > 1) return null;
  const lx = Math.max(30, Math.min(690, a.x + dx)), ly = clampY(a.y + dy);
  const anchor: 'c' | 'l' | 'r' = dx < -10 ? 'r' : dx > 10 ? 'l' : 'c';
  const {w, h} = slabDims(text, size);
  const sx = lx + (anchor === 'l' ? 4 : anchor === 'r' ? -4 : 0);
  const r = slabRect(sx, ly, w, h, anchor);
  const out = e < 900 ? prog(t, e - 0.15, 0.15) : 0;
  return {k: 'callout', key, ax: a.x, ay: a.y, lx, ly, sx: (r[0] + r[2]) / 2, w, h, text, color, size, s, t, out, snap,
    rect: [Math.min(r[0], a.x - 14), Math.min(r[1], a.y - 14), Math.max(r[2], a.x + 14), Math.max(r[3], a.y + 14)]};
};
const slab = (key: string, x: number, y: number, text: string, s: number, opts: {color?: string; size?: number; anchor?: 'c' | 'l' | 'r'; icon?: string; e?: number; tilt?: number; bg?: string} = {}): El => {
  const size = opts.size ?? 22;
  const {w, h} = slabDims(text, size);
  const iw = opts.icon ? h : 0;
  const r = slabRect(x, clampY(y), w + iw, h, opts.anchor ?? 'c');
  return {k: 'slab', key, x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2, w: w + iw, h, iw, text, s, color: opts.color ?? C.white, size, icon: opts.icon, e: opts.e ?? 999, tilt: opts.tilt ?? 0, bg: opts.bg, rect: r};
};
const mark = (key: string, x: number, y: number, s: number, kind: 'check' | 'x', size = 64): El => ({k: 'mark', key, x, y: clampY(y), s, kind, size, rect: [x - size / 2, clampY(y) - size / 2, x + size / 2, clampY(y) + size / 2]});
type Row = {label: string; f: number; color: string; s: number; tag?: string; tagOn?: number};
const bars = (key: string, x: number, y: number, w: number, title: string, s: number, rows: Row[], out = 999): El => {
  const h = 56 + rows.length * 44;
  return {k: 'bars', key, x, y, w, h, title, s, rows, out, rect: [x, y, x + w, y + h]};
};

/* ---------- per-shot content ---------- */
export const elementsAt = (t: number): El[] => {
  const sh = shotAt(t);
  const id = sh.id;
  const els: El[] = [];
  const add = (e: El | null) => { if (e) els.push(e); };

  /* hook: three tactile cards (board / motor / paddle) struck out */
  if (t <= S('A3').e) {
    const collapse = prog(t, ws(6) - 0.1, 0.35);
    const items: {kind: string; label: string; s: number; x: number; strike: number}[] = [
      {kind: 'board', label: 'BOARD', s: ws(0), x: 150, strike: 1}, {kind: 'motor', label: 'MOTOR', s: ws(2), x: 360, strike: 3}, {kind: 'paddle', label: 'PADDLE', s: ws(4), x: 570, strike: 5},
    ];
    items.forEach((it, i) => {
      if (t < it.s - 0.05) return;
      const nextS = items[i + 1]?.s ?? ws(6);
      const dock = prog(t, nextS - 0.12, 0.3);
      const x = mix(360, it.x, dock), y = mix(600, mix(380, 350, collapse), dock);
      const sc = mix(1.3, 0.74, dock) * (1 - 0.18 * collapse);
      add({k: 'hook', key: 'hook' + i, kind: it.kind, label: it.label, x, y, sc, s: it.s - 0.05, strikeS: ws(it.strike) + 0.05, fade: collapse, rect: [x - 95 * sc, y - 85 * sc, x + 95 * sc, y + 85 * sc]});
    });
  }
  if (id === 'A3') {
    add(track('a3you', t, fig([0, 0.2, 0.69]), ws(7), 'YOU', 120, -90, C.sky, 22));
    add(mark('a3chk', 600, 780, ws(8) + 0.1, 'check'));
  }
  if (id === 'A4') {
    add(track('a4ride', t, fig([0, 0.2, 0.3]), ws(13), 'RIDING', -120, -110));
    add(track('a4wave', t, (tt) => { const w = waveAt(tt); return surfP(tt, 1.5, w.zc + 0.2); }, ws(15), 'WAVE', 110, -120, C.sky));
  }
  if (id === 'A5') add({k: 'title', key: 'title', s: ws(18), tagS: ws(16), y: 780, rect: [80, 700, 640, 860]});
  if (id === 'B0') {
    add(slab('secret', 360, 560, 'THE SECRET', ws(21) - 0.05, {size: 30, icon: 'lock'}));
    for (let i = 0; i < 3; i++) {
      const q = clamp01((t - (ws(19) + i * 0.3)) / 1.0);
      if (q > 0 && q < 1) { const a = project(t, surfP(t, 0, -1.6)); add({k: 'ripple', key: 'rip' + i, x: a.x, y: a.y, q, rect: null}); }
    }
  }
  if (id === 'B1') {
    const beach = project(t, [0, 0.4, 7.5]);
    add(slab('beach', beach.x, beach.y - 70, 'BEACH →', ws(28) - 0.1, {color: '#F5D38A', size: 18, anchor: 'r'}));
    const pts: [number, number][] = [];
    for (let i = 0; i <= 12; i++) { const z = -5 + i * 1.0; const a = project(t, surfP(t, -3.2, z, 0.9)); pts.push([a.x, a.y - 40]); }
    const xed = t > ws(27);
    add({k: 'arrow', key: 'b1arrow', pts, p: prog(t, ws(24) + 0.05, 0.6), color: xed ? C.red : C.white, dim: xed, rect: null});
    add(slab('water', pts[3][0], pts[3][1] - 50, 'WATER', ws(25), {color: xed ? C.red : C.white, size: 19}));
    add(mark('b1x', 360, pts[6][1] - 30, ws(27), 'x', 78));
  }
  if (id === 'B2') {
    add(track('energy', t, (tt) => { const w = waveAt(tt); return [-3.2, heightAt(w, -3.2, w.pulseZ, tt) - 0.8, w.pulseZ]; }, ws(31), 'ENERGY →', 0, -150, C.sky, 22));
    add(mark('b2chk', 600, 340, ws(33), 'check'));
    add(slab('b2stay', 190, 800, 'WATER STAYS PUT', ws(34), {color: C.dim, size: 18}));
  }
  if (id === 'C0' || id === 'C1') {
    const hl: V3 = (() => { const z0 = 0, y0 = -0.35; const a = 0.6 * Math.exp((2 * Math.PI / 6) * y0); const th = (2 * Math.PI / 6) * z0 - (2 * Math.PI / 2.6) * t; return [0, y0 + a * Math.cos(th), z0 - a * Math.sin(th)]; })();
    add(track('bit', t, hl, ws(37), 'A BIT OF WATER', -30, -170, '#FF7A1A', 19));
    if (id === 'C0') add(track('loops', t, [0, -0.35 - 0.85 * 3, 3], ws(41), 'LOOPS IN A CIRCLE', 60, 140, C.sky));
    if (id === 'C1') {
      add(track('depth', t, [0, -0.35 - 0.85 * 2, -2], ws(45) + 0.1, 'smaller with depth', -60, 170, C.dim, 17));
      add(slab('barely', 330, 840, 'BARELY MOVES', ws(46), {size: 21}));
      add(mark('c1chk', 590, 840, ws(48), 'check', 56));
    }
  }
  if (id === 'D0') {
    add(track('shallow', t, [-4, -1.3, 7], ws(53), 'SHALLOW', -20, -150, '#F5D38A'));
    add(bars('dbars', 120, 300, 480, 'WATER DEPTH', ws(51) - 0.1, [{label: 'DEPTH', f: mix(0.95, 0.25, prog(t, ws(53), 1.2)), color: '#F5D38A', s: ws(51), tag: 'SHALLOWER', tagOn: ws(54)}]));
  }
  if (id === 'D1') {
    add(track('crest', t, (tt) => { const w = waveAt(tt); return surfP(tt, -4, w.zc, 0.1); }, ws(55), 'CREST', 90, -120));
    add(bars('d1bars', 100, 720, 520, 'SWELL SPEED', ws(56) - 0.1, [{label: 'SPEED', f: mix(0.9, 0.45, prog(t, ws(56), 0.9)), color: C.sky, s: ws(56) - 0.05, tag: 'SLOWS', tagOn: ws(57)}]));
  }
  if (id === 'D2') {
    add(track('stack', t, (tt) => { const w = waveAt(tt); return surfP(tt, -4, w.zc, 0.1); }, ws(58), 'STACKS UP ↑', -110, -90));
    add(bars('d2bars', 100, 760, 520, 'WAVE SHAPE', ws(59) - 0.1, [
      {label: 'HEIGHT', f: mix(0.35, 0.9, prog(t, ws(59), 1.4)), color: C.white, s: ws(59) - 0.05},
      {label: 'STEEP', f: mix(0.2, 0.95, prog(t, ws(62) - 0.05, 0.6)), color: C.red, s: ws(61), tag: 'STEEP', tagOn: ws(62)},
    ]));
  }
  if (id === 'E0') {
    add(track('most', t, fig([0, 0.2, 0.2]), ws(66), 'MOST PEOPLE', 90, -130));
    add(slab('miss', 360, 800, 'MISS', ws(67), {color: C.red, size: 30, icon: 'x'}));
  }
  if (id === 'E1') {
    add({k: 'timing', key: 'timing', x: 70, y: 720, w: 580, h: 100, s: ws(69) - 0.1, m: prog(t, ws(70), 1.0), late: ws(72), rect: [70, 720, 650, 820]});
    add(track('swim', t, fig([0, 0.25, 0.4]), ws(70), 'SWIMMING', -100, -140));
  }
  if (id === 'E2') {
    add(bars('e2bars', 80, 650, 560, 'SPEED', ws(73), [
      {label: 'WAVE', f: 0.92 * prog(t, ws(74), 0.5), color: C.sky, s: ws(74) - 0.05},
      {label: 'YOU', f: 0.3 * prog(t, ws(78), 0.4), color: '#FF7A1A', s: ws(78) - 0.05, tag: 'SLOWER', tagOn: ws(79)},
    ]));
    add(slab('faster', 360, 570, 'WAVE IS FASTER', ws(76), {color: C.red, size: 22}));
  }
  if (id === 'E3') {
    add(track('lifted', t, fig([0, 0.2, 0]), ws(82), '↑ LIFTED', 110, -120, C.white, 19, ws(85)));
    add(track('passes', t, (tt) => { const w = waveAt(tt); return [-2.6, heightAt(w, -2.6, w.zc, tt) - 0.3, w.zc]; }, ws(86), 'WAVE PASSES →', 40, 150, C.sky));
    add(mark('e3x', 140, 340, ws(88) + 0.2, 'x'));
  }
  if (id === 'F0') {
    add(track('deep', t, (tt) => { const w = waveAt(tt); return [-2.6, heightAt(w, -2.6, w.zc, tt, false), w.zc + 0.3]; }, ws(91), 'TOO DEEP', -40, -150, C.red, 22));
  }
  if (id === 'F1') {
    add(slab('falls', 360, 310, 'OVER THE FALLS', ws(99), {color: C.red, size: 26, icon: 'warn'}));
    add(mark('f1x', 360, 820, ws(101) + 0.15, 'x'));
  }
  if (within(t, S('G0').s, S('G0').e + 0.15)) add({k: 'fix', key: 'fix', s: S('G0').s, e: S('G0').e, bs: ws(103) - 0.05, rect: [120, 470, 600, 680]});
  if (id === 'G1') {
    add(track('kick', t, fig([0, 0, -1.1]), ws(104), 'KICK HARD', -110, -100, '#FF7A1A', 22));
    add(bars('g1bars', 80, 900, 560, 'MATCH ITS SPEED', ws(106) - 0.1, [
      {label: 'WAVE', f: 0.85, color: C.sky, s: ws(106)},
      {label: 'YOU', f: mix(0.3, 0.85, prog(t, ws(107), ws(113) - ws(107))), color: '#FF7A1A', s: ws(106) + 0.1, tag: 'MATCHED', tagOn: ws(113)},
    ]));
    add(mark('g1chk', 600, 860, ws(113) + 0.05, 'check', 60));
  }
  if (id === 'G2') add(track('lift', t, fig([0, 0.25, 0]), ws(116) - 0.05, 'LIFT ↑', 100, -150, C.green, 24));
  if (id === 'G3') {
    // EXACT VALUE ON TRIGGER FRAME: "2" appears (and only ever reads 2) from the frame "two" is voiced.
    if (t >= ws(118)) add({k: 'big', key: 'two', x: 360, y: 760, text: '2', sub: 'MORE STROKES', s: ws(118), pip2: ws(120), rect: [230, 650, 490, 900]});
    add(track('stroke', t, fig([0.3, 0.1, 0.6]), ws(120) - 0.05, 'STROKE', 110, -130, C.sky));
  }
  if (id === 'G4') {
    add(track('drop', t, fig([0, 0.2, 0]), ws(122), 'DROP ↓', -120, -110, C.white, 22));
    add(track('steep', t, (tt) => { const w = waveAt(tt); return surfP(tt, 1.8, faceZ(w, 0.3) + w.peel * 1.8); }, ws(125), 'STEEP FACE', 60, -150, C.sky));
  }
  if (id === 'H0') {
    add(track('body', t, fig([0, 0.15, 0]), ws(129), 'YOUR BODY', -110, -140, C.white, 22));
    add(slab('board', 430, 320, '= THE BOARD', ws(132), {color: '#FF7A1A', size: 26}));
  }
  if (id === 'H1') {
    add(track('hull', t, fig([0, 0.15, 0.1]), ws(133), 'CHEST = HULL', -60, -170));
    // spoken "One": label snaps in fully legible on the trigger frame
    add(track('arm', t, fig([0.3, 0, 1.0]), ws(137), 'ONE ARM FORWARD', 40, -110, C.sky, 19, 999, true));
    add(track('legs', t, fig([0, 0, -1.3]), ws(140), 'LEGS LONG', -60, 140, '#FF7A1A'));
  }
  if (id === 'H2') {
    add(slab('lean', 360, 320, 'LEAN', ws(142), {size: 24, tilt: -0.38 * prog(t, ws(142) + 0.1, 0.5)}));
    add(track('trim', t, fig([0, 0.2, 0.4]), ws(144), 'TRIM →', 110, -110, C.sky, 22));
    add(track('open', t, (tt) => { const w = waveAt(tt); const x = poseAt(tt).pos[0] + 3; return surfP(tt, x, faceZ(w, 0.25) + w.peel * x); }, ws(147), 'OPEN FACE', 20, 160, C.dim, 17));
  }
  if (id === 'I0') {
    add(track('plane', t, fig([0.3, 0, 1.15]), ws(150), 'HAND PLANE', 60, -150, '#FF7A1A'));
    add(track('fins', t, fig([0, 0, -1.55]), ws(153), 'FINS', -80, -120, '#FF7A1A'));
  }
  if (within(t, S('I0').s, S('I0').e + 0.2)) add({k: 'gear', key: 'gear', x: 70, y: 700, w: 580, h: 170, s: ws(150) - 0.1, e: S('I0').e, rows: [
    {name: 'hand_plane', tag: '+LIFT', s: ws(150), v: ws(154), col: C.sky, pct: 0.72},
    {name: 'fins', tag: '+SPEED', s: ws(153), v: ws(156), col: '#FF7A1A', pct: 0.86},
  ], rect: [70, 700, 650, 870]});
  if (within(t, S('J0').s, S('J0').e + 0.3)) add({k: 'plaque', key: 'plaque', s: S('J0').s, e: S('J0').e, hl: ws(160) - 0.05, hl2: ws(163) - 0.05, x: 360, y: 590, w: 580, h: 300, rect: [70, 440, 650, 740]});
  if (id === 'K0') add(slab('purest', 360, 320, 'PUREST FORM', ws(170) - 0.05, {color: C.green, size: 24, icon: 'check'}));
  if (id === 'K1') {
    add(track('k1you', t, fig([0, 0.2, 0.3]), ws(172), 'YOU', -100, -120, C.white, 22));
    add(track('k1en', t, (tt) => { const w = waveAt(tt); const x = poseAt(tt).pos[0] + 2; return [x, heightAt(w, x, w.pulseZ, tt), w.pulseZ]; }, ws(174), 'MOVING ENERGY', 40, 150, C.sky));
  }
  if (t >= S('K2').s) add({k: 'end', key: 'end', s: S('K2').s, tap: ws(178) - 0.05, x: 360, y: 690, w: 400, h: 420, rect: [160, 480, 560, 900]});
  return els;
};

/** where the presenter can perch on top of a prop (screen coords of the prop's top edge) */
export const PERCH = {
  plaque: {x: 540, y: 440},
  end: {x: 360, y: 480},
};
export const lastWordEnd = W[W.length - 1].end;
