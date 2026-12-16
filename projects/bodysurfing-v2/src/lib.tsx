import React from 'react';
import {Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import words from '../public/word_timestamps.json';
import {loadFont} from '@remotion/google-fonts/Inter';
import {loadFont as loadMono} from '@remotion/google-fonts/JetBrainsMono';

export const {fontFamily: SANS} = loadFont('normal', {weights: ['500', '600', '700', '800'], subsets: ['latin']});
export const {fontFamily: MONO} = loadMono('normal', {weights: ['500', '700'], subsets: ['latin']});

export type Word = {word: string; text: string; start: number; end: number};
export const W = words as Word[];
export const FPS = 30;
/** start time (s) of word i */
export const ws = (i: number) => W[i].start;
export const we = (i: number) => W[i].end;
export const EASE = Easing.bezier(0.16, 1, 0.3, 1);

export const C = {
  bg: '#0F0F0F',
  grid: '#161616',
  box: '#4A72B0',
  white: '#F3F4F6',
  dim: '#9CA3AF',
  green: '#22C55E',
  red: '#EF4444',
  blue: '#3B82F6',
  sky: '#60A5FA',
  mag: '#EC4899',
  card: '#161616',
  hair: 'rgba(255,255,255,0.12)',
  water: '#1E3A5F',
};

export const useT = () => useCurrentFrame() / FPS;

/** eased 0..1 progress starting at time s over dur seconds */
export const prog = (t: number, s: number, dur = 0.35) =>
  interpolate(t, [s, s + dur], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: EASE});

export const lin = (t: number, a: number, b: number, from: number, to: number) =>
  interpolate(t, [a, b], [from, to], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

/** pop scale with slight overshoot 0 -> 1.04 -> 1 */
export const pop = (t: number, s: number) => {
  if (t < s) return 0;
  const f = (t - s) * FPS;
  return spring({frame: f, fps: FPS, config: {damping: 12, stiffness: 220, mass: 0.6}});
};

export const Pill: React.FC<{x: number; y: number; text: string; t: number; s: number; color?: string; size?: number; anchor?: 'c' | 'l' | 'r'}> = ({x, y, text, t, s, color = C.white, size = 20, anchor = 'c'}) => {
  const p = prog(t, s, 0.3);
  if (p <= 0) return null;
  const wEst = text.length * (size * 0.6 + 0.5) + 26;
  let left = anchor === 'c' ? x - wEst / 2 : anchor === 'r' ? x - wEst : x;
  left = Math.max(14, Math.min(706 - wEst, left));
  return (
    <div
      style={{
        position: 'absolute', left, top: y, transform: `translate(0, -50%) translateY(${(1 - p) * 10}px) scale(${0.9 + 0.1 * p})`,
        opacity: p, background: 'rgba(20,20,25,0.88)', border: `1px solid ${C.hair}`, borderRadius: 10,
        padding: '6px 12px', fontFamily: MONO, fontWeight: 700, fontSize: size, color, whiteSpace: 'nowrap', letterSpacing: 0.5,
        boxShadow: '0 6px 20px rgba(0,0,0,0.5)',
      }}
    >
      {text}
    </div>
  );
};

/** Callout: anchor dot at (ax,ay), leader to (lx,ly), pill at label */
export const Callout: React.FC<{ax: number; ay: number; lx: number; ly: number; text: string; t: number; s: number; color?: string; size?: number; until?: number}> = ({ax, ay, lx, ly, text, t, s, color = C.white, size = 19, until}) => {
  if (t < s) return null;
  if (until !== undefined && t > until) return null;
  const dot = pop(t, s);
  const line = prog(t, s + 0.05, 0.22);
  const len = Math.hypot(lx - ax, ly - ay);
  const anchor = lx < ax - 20 ? 'r' : lx > ax + 20 ? 'l' : 'c';
  return (
    <>
      <svg style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}} width={720} height={660}>
        <line x1={ax} y1={ay} x2={lx} y2={ly} stroke={color} strokeWidth={1.5} strokeDasharray={len} strokeDashoffset={len * (1 - line)} opacity={0.85} />
        <circle cx={ax} cy={ay} r={6 * dot} fill={color} />
        <circle cx={ax} cy={ay} r={11 * dot} fill="none" stroke={color} strokeOpacity={0.35} strokeWidth={1.5} />
      </svg>
      <Pill x={lx + (anchor === 'l' ? 4 : anchor === 'r' ? -4 : 0)} y={ly} text={text} t={t} s={s + 0.15} color={color} size={size} anchor={anchor as any} />
    </>
  );
};

/** wrapper for a stage scene (y 240..900) with slow push-in */
export const Stage: React.FC<{t: number; s: number; e: number; children: React.ReactNode; push?: number; drift?: number}> = ({t, s, e, children, push = 0.04, drift = 0}) => {
  if (t < s || t >= e) return null;
  const p = (t - s) / (e - s);
  const sc = 1 + push * p;
  const enter = prog(t, s, 0.3);
  return (
    <div style={{position: 'absolute', left: 0, top: 240, width: 720, height: 660, overflow: 'visible', transform: `translateX(${drift * p}px) scale(${sc * (0.96 + 0.04 * enter)})`, transformOrigin: '50% 50%'}}>
      {children}
    </div>
  );
};

export const Tag: React.FC<{text: string; t: number; s: number; color: string}> = ({text, t, s, color}) => {
  const p = pop(t, s);
  if (p <= 0) return null;
  return (
    <div style={{position: 'absolute', left: 24, top: 18, transform: `scale(${p})`, transformOrigin: 'left center', fontFamily: MONO, fontSize: 16, fontWeight: 700, color, border: `1px solid ${color}`, borderRadius: 6, padding: '4px 10px', background: 'rgba(15,15,15,0.8)', letterSpacing: 1}}>
      {text}
    </div>
  );
};
