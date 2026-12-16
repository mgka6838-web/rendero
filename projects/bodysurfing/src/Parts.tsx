import React from 'react';
import {C} from './lib';

/** prone bodysurfer, side view, facing right, origin at chest. */
export const Swimmer: React.FC<{
  x: number; y: number; rot?: number; scale?: number; kick?: number; t?: number; armFwd?: number; knee?: number; chestGlow?: number; glow?: number; color?: string;
}> = ({x, y, rot = 0, scale = 1, kick = 0, t = 0, armFwd = 1, knee = 0, chestGlow = 0, glow = 0, color = '#E5E7EB'}) => {
  const f1 = Math.sin(t * 18) * 14 * kick;
  const f2 = -f1;
  const arm = armFwd; // 0 = at side, 1 = forward
  const handX = 18 + (85 - 18) * arm;
  const handY = 6 + (-4 - 6) * arm + (1 - arm) * 14;
  const leg = (dy: number, flut: number) => {
    const kx = -62 - 34, ky = dy + Math.sin((knee * Math.PI) / 180) * -16 + flut * 0.5;
    const fx = -62 - 72 + Math.sin((knee * Math.PI) / 180) * 18, fy = dy + flut + Math.sin((knee * Math.PI) / 180) * -34;
    return <path d={`M -58 ${dy} L ${kx} ${ky} L ${fx} ${fy}`} stroke={color} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
  };
  return (
    <g transform={`translate(${x},${y}) rotate(${rot}) scale(${scale})`}>
      {glow > 0 && <ellipse cx={-20} cy={0} rx={120} ry={34} fill={C.sky} opacity={0.18 * glow} filter="url(#sglow)" />}
      {leg(2, f1)}
      {leg(-3, f2)}
      {/* torso */}
      <rect x={-64} y={-14} width={88} height={28} rx={14} fill={color} />
      {chestGlow > 0 && <rect x={-16} y={2} width={42} height={13} rx={6} fill={C.sky} opacity={chestGlow} />}
      {/* back arm */}
      <path d={`M 12 4 L ${-30} 12`} stroke="#bfc4cc" strokeWidth={9} strokeLinecap="round" />
      {/* head */}
      <circle cx={38} cy={-6} r={13} fill={color} />
      {/* lead arm */}
      <path d={`M 14 -2 L ${handX} ${handY}`} stroke={color} strokeWidth={10} strokeLinecap="round" />
    </g>
  );
};

export const SDefs: React.FC = () => (
  <defs>
    <filter id="sglow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="8" />
    </filter>
    <filter id="glow2" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="3" result="b" />
      <feMerge>
        <feMergeNode in="b" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <linearGradient id="waterg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#1f4f86" stopOpacity="0.95" />
      <stop offset="0.5" stopColor="#12304f" stopOpacity="0.9" />
      <stop offset="0.85" stopColor="#0a1828" stopOpacity="0.6" />
      <stop offset="1" stopColor="#0a1828" stopOpacity="0" />
    </linearGradient>
    <linearGradient id="faceg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#3b82c4" />
      <stop offset="0.6" stopColor="#1d4f80" />
      <stop offset="1" stopColor="#0d2742" />
    </linearGradient>
  </defs>
);

/** solitary asymmetric crest; returns surface y at x */
export const crestY = (x: number, sea: number, c: number, H: number, w: number, asym = 0) => {
  const d = x - c;
  const ww = d > 0 ? w * (1 - asym) : w * (1 + asym * 0.6);
  const s = 1 / Math.cosh(d / ww);
  return sea - H * s * s;
};

export const surfacePath = (fn: (x: number) => number, bottom = 660, x0 = -20, x1 = 740, step = 6) => {
  let d = `M ${x0} ${bottom} L ${x0} ${fn(x0)}`;
  for (let x = x0; x <= x1; x += step) d += ` L ${x} ${fn(x).toFixed(1)}`;
  d += ` L ${x1} ${bottom} Z`;
  return d;
};
export const linePath = (fn: (x: number) => number, x0 = -20, x1 = 740, step = 6) => {
  let d = `M ${x0} ${fn(x0)}`;
  for (let x = x0; x <= x1; x += step) d += ` L ${x} ${fn(x).toFixed(1)}`;
  return d;
};

export const slopeDeg = (fn: (x: number) => number, x: number) => (Math.atan2(fn(x + 4) - fn(x - 4), 8) * 180) / Math.PI;
