import React from 'react';
import {interpolate, staticFile, useCurrentFrame} from 'remotion';
import amp from '../public/amp.json';
import {C, EASE, FPS, ws} from './lib';

// Arm pose: shoulder angle / elbow angle in degrees; 0 = hanging down, positive = swings outward/up
type Pose = {l: [number, number]; r: [number, number]; tilt: number; fingers?: number; plane?: boolean; wave?: boolean; shrug?: boolean};
const P: Record<string, Pose> = {
  idle: {l: [14, -25], r: [14, -25], tilt: 0},
  pointUp: {l: [14, -25], r: [165, 10], tilt: -3},
  pointStage: {l: [14, -25], r: [135, 55], tilt: -5},
  count1: {l: [14, -25], r: [95, 72], tilt: 3, fingers: 1},
  count2: {l: [14, -25], r: [95, 72], tilt: 3, fingers: 2},
  count3: {l: [14, -25], r: [95, 72], tilt: 3, fingers: 3},
  palms: {l: [58, 48], r: [58, 48], tilt: 0},
  shrug: {l: [38, 95], r: [38, 95], tilt: 7, shrug: true},
  plane: {l: [14, -25], r: [92, 10], tilt: -4, plane: true},
  wave: {l: [14, -25], r: [150, 20], tilt: -4, wave: true},
};

// pose track keyed to word indices
const TRACK: [number, string][] = [
  [-1, 'palms'], [1, 'count1'], [3, 'count2'], [5, 'count3'], [6, 'palms'], [13, 'pointStage'], [16, 'pointUp'],
  [19, 'pointStage'], [24, 'shrug'], [30, 'pointStage'], [36, 'count1'], [41, 'pointStage'], [49, 'palms'], [53, 'pointStage'],
  [63, 'shrug'], [68, 'pointStage'], [80, 'palms'], [89, 'pointStage'], [97, 'shrug'], [102, 'pointUp'], [104, 'pointStage'],
  [117, 'count2'], [121, 'pointStage'], [127, 'palms'], [133, 'pointStage'], [142, 'plane'], [149, 'plane'], [153, 'pointStage'],
  [158, 'pointUp'], [164, 'palms'], [171, 'pointStage'], [176, 'wave'],
];
const track = TRACK.map(([i, n]) => ({t: i < 0 ? 0 : ws(i) - 0.08, pose: P[n]}));

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

const Arm: React.FC<{sx: number; sy: number; a: number; b: number; mirror: boolean; fingers?: number; plane?: boolean}> = ({sx, sy, a, b, mirror, fingers, plane}) => {
  const L1 = 70, L2 = 62;
  return (
    <g transform={`translate(${sx},${sy}) scale(${mirror ? -1 : 1},1)`}>
      <g transform={`rotate(${a})`}>
        <rect x={-15} y={-8} width={30} height={L1 + 12} rx={15} fill="url(#armg)" stroke="#2c2c2c" />
        <circle cx={0} cy={0} r={17} fill="#1b1b1b" stroke="#333" />
        <g transform={`translate(0,${L1}) rotate(${b})`}>
          <rect x={-13} y={-6} width={26} height={L2 + 8} rx={13} fill="url(#armg)" stroke="#2c2c2c" />
          <circle cx={0} cy={0} r={11} fill="#262626" />
          <circle cx={0} cy={0} r={3} fill={C.sky} opacity={0.8} />
          <g transform={`translate(0,${L2 + 10})`}>
            {plane && <rect x={-30} y={4} width={60} height={14} rx={7} fill={C.blue} stroke="#93c5fd" strokeWidth={1.5} />}
            <rect x={-14} y={-12} width={28} height={26} rx={10} fill="#d9dde3" stroke="#9aa3ad" />
            {fingers !== undefined &&
              Array.from({length: 3}).map((_, k) => (
                <rect key={k} x={-11 + k * 8} y={k < fingers ? 10 : 8} width={6} height={k < fingers ? 22 : 8} rx={3} fill="#d9dde3" stroke="#9aa3ad" />
              ))}
          </g>
        </g>
      </g>
    </g>
  );
};

export const Robot: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  // current + previous pose, eased blend over 0.28s
  let ci = 0;
  for (let i = 0; i < track.length; i++) if (t >= track[i].t) ci = i;
  const cur = track[ci].pose;
  const prev = track[Math.max(0, ci - 1)].pose;
  const k = ci === 0 ? 1 : interpolate(t, [track[ci].t, track[ci].t + 0.28], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: EASE});
  const waveOsc = cur.wave ? Math.sin(t * 9) * 16 * k : 0;
  const la = mix(prev.l[0], cur.l[0], k), lb = mix(prev.l[1], cur.l[1], k);
  const ra = mix(prev.r[0], cur.r[0], k) + waveOsc, rb = mix(prev.r[1], cur.r[1], k) + waveOsc * 0.6;
  const tilt = mix(prev.tilt, cur.tilt, k);
  const shrugY = (cur.shrug ? k : 0) * -8 + (prev.shrug ? 1 - k : 0) * -8;

  const a = (amp as number[])[frame] ?? 0;
  const aS = ((amp as number[])[frame - 1] ?? 0) * 0.4 + a * 0.6;
  const enter = interpolate(t, [0, 0.4], [0.25, 0], {extrapolateRight: 'clamp', easing: EASE});
  const breathe = Math.sin(t * 2.1) * 2.5;
  const bob = aS * 3;
  // blink every ~3.3s
  const bp = (t % 3.3) / 3.3;
  const blink = bp > 0.96 ? 0.15 : 1;
  const cx = 360;
  const eyeLook = tilt * 0.6;

  return (
    <svg width={720} height={380} style={{position: 'absolute', left: 0, top: 900, transform: `translateY(${enter * 380}px)`}} viewBox="0 0 720 380">
      <defs>
        <linearGradient id="headg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3a3e" />
          <stop offset="0.35" stopColor="#141416" />
          <stop offset="1" stopColor="#050505" />
        </linearGradient>
        <linearGradient id="bodyg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a2a2e" />
          <stop offset="1" stopColor="#0a0a0a" />
        </linearGradient>
        <linearGradient id="armg" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3a3a3e" />
          <stop offset="0.5" stopColor="#1c1c1f" />
          <stop offset="1" stopColor="#0c0c0c" />
        </linearGradient>
        <linearGradient id="visor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b1a2b" />
          <stop offset="1" stopColor="#02060b" />
        </linearGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <radialGradient id="floor" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#3B82F6" stopOpacity="0.18" />
          <stop offset="1" stopColor="#3B82F6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={cx} cy={300} rx={260} ry={90} fill="url(#floor)" />
      <g transform={`translate(0,${breathe * 0.5})`}>
        {/* torso */}
        <path d={`M ${cx - 120} 380 L ${cx - 108} 236 Q ${cx - 104} 196 ${cx - 64} 192 L ${cx + 64} 192 Q ${cx + 104} 196 ${cx + 108} 236 L ${cx + 120} 380 Z`} fill="url(#bodyg)" stroke="#333" strokeWidth={1.5} />
        <path d={`M ${cx - 60} 250 L ${cx + 60} 250`} stroke="#2e2e33" strokeWidth={2} />
        {/* chest core light */}
        <circle cx={cx} cy={290} r={18} fill="#0b1a2b" stroke="#2b4a6e" strokeWidth={2} />
        <circle cx={cx} cy={290} r={7 + aS * 5} fill={C.sky} opacity={0.55 + aS * 0.45} filter="url(#glow)" />
        {/* arms */}
        <Arm sx={cx - 116} sy={226 + shrugY} a={la} b={lb} mirror={false} />
        <Arm sx={cx + 116} sy={226 + shrugY} a={ra} b={rb} mirror={true} fingers={cur.fingers !== undefined && k > 0.5 ? cur.fingers : undefined} plane={!!cur.plane && k > 0.4} />
        {/* neck */}
        <rect x={cx - 26} y={170 + shrugY * 0.5} width={52} height={30} rx={8} fill="#161618" stroke="#2a2a2a" />
        {/* head */}
        <g transform={`translate(${cx},${105 + shrugY + bob}) rotate(${tilt})`}>
          <line x1={0} y1={-78} x2={0} y2={-100} stroke="#444" strokeWidth={4} strokeLinecap="round" />
          <circle cx={0} cy={-104} r={6} fill={C.sky} filter="url(#glow)" opacity={0.6 + 0.4 * Math.abs(Math.sin(t * 3))} />
          <rect x={-104} y={-80} width={208} height={156} rx={64} fill="url(#headg)" stroke="#3a3a3e" strokeWidth={2} />
          {/* ear pods */}
          <rect x={-116} y={-22} width={16} height={46} rx={7} fill="#1d1d20" stroke="#333" />
          <rect x={100} y={-22} width={16} height={46} rx={7} fill="#1d1d20" stroke="#333" />
          {/* visor */}
          <rect x={-82} y={-46} width={164} height={96} rx={40} fill="url(#visor)" stroke="#1e3550" strokeWidth={1.5} />
          {/* specular */}
          <path d="M -70 -52 Q 0 -74 70 -52" stroke="rgba(255,255,255,0.22)" strokeWidth={5} fill="none" strokeLinecap="round" />
          {/* eyes */}
          <g filter="url(#glow)">
            <rect x={-48 + eyeLook} y={-24 - 13 * blink} width={26} height={30 * blink} rx={11} fill="#E8F4FF" transform={`translate(0,${13})`} />
            <rect x={22 + eyeLook} y={-24 - 13 * blink} width={26} height={30 * blink} rx={11} fill="#E8F4FF" transform={`translate(0,${13})`} />
          </g>
          {/* mouth light bar = viseme */}
          <rect x={-(14 + aS * 34)} y={28 - aS * 5} width={2 * (14 + aS * 34)} height={4 + aS * 10} rx={4} fill={C.sky} opacity={0.5 + 0.5 * aS} filter="url(#glow)" />
        </g>
      </g>
    </svg>
  );
};
