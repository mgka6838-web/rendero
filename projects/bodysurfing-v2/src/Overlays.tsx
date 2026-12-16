import React from 'react';
import {spring, useCurrentFrame} from 'remotion';
import {C, FPS, MONO, SANS} from './lib';
import {EASE, S, V3, clamp01, figurePoint, heightAt, mix, poseAt, project, shotAt, waveAt, ws, zoomFx, faceZ, dzAt} from './world';

/* ---------------- primitives ---------------- */
const prog = (t: number, s: number, d = 0.3) => EASE(clamp01((t - s) / d));
const pop = (t: number, s: number) => (t < s ? 0 : spring({frame: (t - s) * FPS, fps: FPS, config: {damping: 11, stiffness: 230, mass: 0.6}}));
const within = (t: number, s: number, e: number) => t >= s && t < e;
const Y0 = 250, Y1 = 870;
const clampX = (x: number, w: number) => Math.max(16, Math.min(704 - w, x));
const clampY = (y: number) => Math.max(Y0 + 18, Math.min(Y1 - 18, y));

export const PillBox: React.FC<{x: number; y: number; text: string; p: number; color?: string; size?: number; anchor?: 'l' | 'r' | 'c'; bg?: string; weight?: number}> = ({x, y, text, p, color = C.white, size = 20, anchor = 'c', bg = 'rgba(20,20,25,0.86)', weight = 700}) => {
  if (p <= 0) return null;
  const w = text.length * size * 0.62 + 28;
  const left = clampX(anchor === 'c' ? x - w / 2 : anchor === 'r' ? x - w : x, w);
  return (
    <div style={{position: 'absolute', left, top: clampY(y), transform: `translateY(-50%) translateX(${(1 - p) * (anchor === 'r' ? 14 : anchor === 'l' ? -14 : 0)}px) translateY(${(1 - p) * 8}px)`, opacity: p,
      background: bg, border: `1px solid ${C.hair}`, borderRadius: 10, padding: '6px 13px', fontFamily: MONO, fontWeight: weight, fontSize: size, color, whiteSpace: 'nowrap', letterSpacing: 0.4,
      boxShadow: '0 8px 24px rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)'}}>
      {text}
    </div>
  );
};

/** callout whose anchor tracks a 3D point projected through the live camera */
export const Track: React.FC<{t: number; p: V3 | ((t: number) => V3); s: number; e?: number; text: string; dx: number; dy: number; color?: string; size?: number}> = ({t, p, s, e = 999, text, dx, dy, color = C.white, size = 19}) => {
  if (t < s || t >= e) return null;
  const P = typeof p === 'function' ? p(t) : p;
  const a = project(t, P);
  if (a.z > 1) return null;
  const out = e < 900 ? 1 - prog(t, e - 0.15, 0.15) : 1;
  const dot = pop(t, s);
  const line = prog(t, s + 0.04, 0.2);
  const lx = Math.max(30, Math.min(690, a.x + dx)), ly = clampY(a.y + dy);
  const len = Math.hypot(lx - a.x, ly - a.y);
  const anchor = dx < -10 ? 'r' : dx > 10 ? 'l' : 'c';
  return (
    <div style={{position: 'absolute', inset: 0, opacity: out}}>
      <svg width={720} height={1280} style={{position: 'absolute', left: 0, top: 0}}>
        <line x1={a.x} y1={a.y} x2={lx} y2={ly} stroke={color} strokeWidth={1.6} strokeDasharray={len} strokeDashoffset={len * (1 - line)} opacity={0.9} />
        <circle cx={a.x} cy={a.y} r={6 * dot} fill={color} />
        <circle cx={a.x} cy={a.y} r={(11 + 5 * ((t * 1.5) % 1)) * dot} fill="none" stroke={color} strokeOpacity={0.45 * (1 - ((t * 1.5) % 1))} strokeWidth={1.5} />
      </svg>
      <PillBox x={lx + (anchor === 'l' ? 4 : anchor === 'r' ? -4 : 0)} y={ly} text={text} p={prog(t, s + 0.12, 0.25)} color={color} size={size} anchor={anchor} />
    </div>
  );
};

export const Mark: React.FC<{t: number; s: number; x: number; y: number; kind: 'check' | 'x'; size?: number}> = ({t, s, x, y, kind, size = 64}) => {
  const p = pop(t, s);
  if (p <= 0) return null;
  const col = kind === 'check' ? C.green : C.red;
  const draw = prog(t, s + 0.05, 0.22);
  const L = 120;
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100" style={{position: 'absolute', left: x - size / 2, top: clampY(y) - size / 2, transform: `scale(${p})`, overflow: 'visible'}}>
      <circle r={44} fill="rgba(15,15,15,0.85)" stroke={col} strokeWidth={4} />
      {kind === 'check' ? (
        <path d="M -20 2 L -6 16 L 22 -14" stroke={col} strokeWidth={9} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={L} strokeDashoffset={L * (1 - draw)} />
      ) : (
        <g stroke={col} strokeWidth={9} strokeLinecap="round">
          <line x1={-17} y1={-17} x2={-17 + 34 * Math.min(1, draw * 2)} y2={-17 + 34 * Math.min(1, draw * 2)} />
          {draw > 0.5 && <line x1={17} y1={-17} x2={17 - 34 * (draw - 0.5) * 2} y2={-17 + 34 * (draw - 0.5) * 2} />}
        </g>
      )}
    </svg>
  );
};

const Counter: React.FC<{t: number; s: number; d: number; from: number; to: number; dec?: number; unit: string; x: number; y: number; label: string; color?: string; anchor?: 'l' | 'r' | 'c'}> = ({t, s, d, from, to, dec = 1, unit, x, y, label, color = C.white, anchor = 'c'}) => {
  const p = prog(t, s, 0.25);
  if (p <= 0) return null;
  const v = mix(from, to, EASE(clamp01((t - s) / d)));
  return <PillBox x={x} y={y} p={p} text={`${label} ${v.toFixed(dec)} ${unit}`} color={color} size={21} anchor={anchor} />;
};

/** horizontal speed bars card */
const Bars: React.FC<{t: number; s: number; x: number; y: number; w: number; rows: {label: string; v: (t: number) => number; max: number; unit: string; color: string; s: number}[]; title: string; out?: number}> = ({t, s, x, y, w, rows, title, out = 999}) => {
  const p = prog(t, s, 0.3);
  if (p <= 0 || t > out + 0.2) return null;
  const o = 1 - prog(t, out, 0.2);
  return (
    <div style={{position: 'absolute', left: x, top: y, width: w, opacity: p * o, transform: `perspective(900px) rotateX(${(1 - p) * 18 + 6}deg) scale(${0.9 + 0.1 * p})`, transformOrigin: '50% 100%',
      background: 'rgba(20,20,24,0.88)', border: `1px solid ${C.hair}`, borderRadius: 14, padding: '14px 18px 16px', boxShadow: '0 16px 40px rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)'}}>
      <div style={{fontFamily: MONO, fontSize: 14, color: C.dim, letterSpacing: 1.5, marginBottom: 10}}>{title}</div>
      {rows.map((r, i) => {
        const rp = prog(t, r.s, 0.3);
        const v = r.v(t);
        return (
          <div key={i} style={{display: 'flex', alignItems: 'center', gap: 12, marginTop: i ? 10 : 0, opacity: rp, transform: `translateX(${(1 - rp) * -16}px)`}}>
            <div style={{width: 74, fontFamily: MONO, fontWeight: 700, fontSize: 16, color: r.color}}>{r.label}</div>
            <div style={{flex: 1, height: 14, borderRadius: 7, background: '#1f1f24', overflow: 'hidden'}}>
              <div style={{width: `${(100 * Math.min(1, v / r.max) * rp).toFixed(1)}%`, height: '100%', background: r.color, borderRadius: 7, boxShadow: `0 0 12px ${r.color}`}} />
            </div>
            <div style={{width: 96, textAlign: 'right', fontFamily: MONO, fontWeight: 700, fontSize: 18, color: C.white}}>{v.toFixed(1)} {r.unit}</div>
          </div>
        );
      })}
    </div>
  );
};

/** SVG arrow that draws along a polyline in screen coords */
const Arrow: React.FC<{pts: [number, number][]; p: number; color: string; width?: number; dash?: boolean}> = ({pts, p, color, width = 5, dash}) => {
  if (p <= 0) return null;
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const d = pts.map((q, i) => `${i ? 'L' : 'M'} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' ');
  const a = pts[pts.length - 1], b = pts[pts.length - 2];
  const ang = Math.atan2(a[1] - b[1], a[0] - b[0]);
  const hp = clamp01((p - 0.85) / 0.15);
  return (
    <svg width={720} height={1280} style={{position: 'absolute', left: 0, top: 0}}>
      <path d={d} stroke={color} strokeWidth={width} fill="none" strokeLinecap="round" strokeDasharray={dash ? '10 10' : `${len}`} strokeDashoffset={dash ? -len * (1 - p) : len * (1 - p)} opacity={dash ? p : 1} />
      {hp > 0 && <path d={`M ${a[0]} ${a[1]} L ${a[0] - 20 * Math.cos(ang - 0.45)} ${a[1] - 20 * Math.sin(ang - 0.45)} M ${a[0]} ${a[1]} L ${a[0] - 20 * Math.cos(ang + 0.45)} ${a[1] - 20 * Math.sin(ang + 0.45)}`} stroke={color} strokeWidth={width} strokeLinecap="round" opacity={hp} />}
    </svg>
  );
};

/* ---------------- hook icon cards ---------------- */
const Icon: React.FC<{kind: 'board' | 'motor' | 'paddle'; t: number}> = ({kind, t}) => (
  <svg width={120} height={90} viewBox="-60 -45 120 90">
    {kind === 'board' && (<g transform="rotate(-18)"><ellipse rx={52} ry={13} fill="#cbd5e1" /><line x1={-46} x2={46} stroke="#64748b" strokeWidth={2} /><path d="M 30 10 L 38 22 L 26 12 Z" fill="#94a3b8" /></g>)}
    {kind === 'motor' && (<g><rect x={-10} y={-40} width={20} height={44} rx={5} fill="#94a3b8" /><g transform={`translate(0,18) rotate(${t * 720})`}>{[0, 120, 240].map((a) => <ellipse key={a} cy={-13} rx={6} ry={13} fill="#cbd5e1" transform={`rotate(${a})`} />)}<circle r={5} fill="#475569" /></g></g>)}
    {kind === 'paddle' && (<g transform="rotate(40)"><rect x={-3} y={-44} width={6} height={66} rx={3} fill="#cbd5e1" /><rect x={-11} y={18} width={22} height={28} rx={10} fill="#cbd5e1" /></g>)}
  </svg>
);
const Hook: React.FC<{t: number}> = ({t}) => {
  if (t > S('A3').e) return null;
  const items: {kind: 'board' | 'motor' | 'paddle'; label: string; s: number; x: number}[] = [
    {kind: 'board', label: 'BOARD', s: ws(0), x: 150}, {kind: 'motor', label: 'MOTOR', s: ws(2), x: 360}, {kind: 'paddle', label: 'PADDLE', s: ws(4), x: 570},
  ];
  const collapse = prog(t, ws(6) - 0.1, 0.35);
  return (
    <>
      {items.map((it, i) => {
        const p = pop(t, it.s - 0.05);
        if (p <= 0) return null;
        const active = t < (items[i + 1]?.s ?? ws(6)) - 0.1;
        // active card big in center, then docks to a row
        const dock = prog(t, (items[i + 1]?.s ?? ws(6)) - 0.12, 0.3);
        const bigX = 360, bigY = 560;
        const rowY = mix(330, 300, collapse);
        const x = mix(bigX, it.x, dock), y = mix(bigY, rowY, dock);
        const sc = mix(1.25, 0.72, dock) * p * (1 - 0.15 * collapse);
        const strike = prog(t, ws([1, 3, 5][i]) + 0.05, 0.18);
        return (
          <div key={i} style={{position: 'absolute', left: x - 90, top: y - 80, width: 180, height: 160, transform: `scale(${sc})`, opacity: 1 - collapse * 0.55,
            background: 'rgba(22,22,26,0.92)', border: `1px solid ${active ? 'rgba(239,68,68,0.6)' : C.hair}`, borderRadius: 16, boxShadow: '0 18px 40px rgba(0,0,0,0.6)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'}}>
            <Icon kind={it.kind} t={t} />
            <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 18, color: C.dim, letterSpacing: 2, marginTop: 6}}>{it.label}</div>
            <svg width={180} height={160} style={{position: 'absolute', left: 0, top: 0}}>
              <line x1={22} y1={140} x2={22 + 136 * strike} y2={140 - 120 * strike} stroke={C.red} strokeWidth={7} strokeLinecap="round" />
            </svg>
            <div style={{position: 'absolute', right: -14, top: -14, transform: `scale(${pop(t, ws([1, 3, 5][i]) + 0.12)})`, width: 34, height: 34, borderRadius: 17, background: C.red, color: '#fff', fontFamily: SANS, fontWeight: 800, fontSize: 22, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>×</div>
          </div>
        );
      })}
    </>
  );
};

/* ---------------- title lockup ---------------- */
const Title: React.FC<{t: number}> = ({t}) => {
  const sh = S('A5');
  if (!within(t, sh.s, sh.e)) return null;
  const word = 'BODYSURFING';
  const tag = prog(t, ws(16), 0.3);
  return (
    <div style={{position: 'absolute', left: 0, right: 0, top: 730, display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
      <div style={{fontFamily: MONO, fontSize: 16, color: C.sky, letterSpacing: 3, opacity: tag, transform: `translateY(${(1 - tag) * 10}px)`}}>// WAVE PHYSICS · EP.01</div>
      <div style={{display: 'flex', marginTop: 8}}>
        {word.split('').map((ch, i) => {
          const p = pop(t, ws(18) + i * 0.025);
          return <span key={i} style={{fontFamily: SANS, fontWeight: 800, fontSize: 64, color: '#fff', letterSpacing: -1, display: 'inline-block', transform: `translateY(${(1 - p) * 30}px) scale(${0.6 + 0.4 * p})`, opacity: Math.min(1, p * 1.5), textShadow: '0 6px 30px rgba(0,0,0,0.8)'}}>{ch}</span>;
        })}
      </div>
      <div style={{height: 2, marginTop: 10, width: 420 * prog(t, ws(18) + 0.25, 0.4), background: `linear-gradient(90deg, transparent, ${C.sky}, transparent)`}} />
    </div>
  );
};

/* ---------------- grid wave (The fix?) ---------------- */
const GridWave: React.FC<{t: number}> = ({t}) => {
  const sh = S('G0');
  if (!within(t, sh.s, sh.e + 0.15)) return null;
  const tiles = [];
  const cols = 9, rows = 9, sz = 56, gap = 10;
  const x0 = (720 - (cols * sz + (cols - 1) * gap)) / 2, y0 = 290;
  const out = prog(t, sh.e - 0.05, 0.18);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const d = Math.hypot(c - 4, r - 4);
    const s = sh.s + d * 0.03;
    const p = pop(t, s);
    const lit = Math.max(0, 1 - Math.abs(t - sh.s - 0.25 - d * 0.05) / 0.18);
    tiles.push(<div key={`${r}-${c}`} style={{position: 'absolute', left: x0 + c * (sz + gap), top: y0 + r * (sz + gap), width: sz, height: sz, borderRadius: 8, transform: `scale(${p * (1 - out)})`,
      background: `rgba(34,197,94,${0.06 + 0.35 * lit})`, border: `1px solid rgba(34,197,94,${0.18 + 0.5 * lit})`}} />);
  }
  const bp = pop(t, ws(103) - 0.05);
  return (
    <>
      <div style={{position: 'absolute', inset: 0, background: `rgba(10,10,10,${0.55 * (1 - out)})`}} />
      {tiles}
      <div style={{position: 'absolute', left: 0, right: 0, top: 540, display: 'flex', justifyContent: 'center', transform: `scale(${bp * (1 - out)})`}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 14, background: '#0f1a12', border: `2px solid ${C.green}`, borderRadius: 18, padding: '16px 28px', boxShadow: `0 0 40px rgba(34,197,94,0.35)`}}>
          <svg width={40} height={40} viewBox="-20 -20 40 40"><path d="M -11 1 L -3 9 L 12 -8" stroke={C.green} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={40} strokeDashoffset={40 * (1 - prog(t, ws(103) + 0.1, 0.25))} /></svg>
          <span style={{fontFamily: MONO, fontWeight: 700, fontSize: 40, color: C.green, letterSpacing: 2}}>THE FIX</span>
        </div>
      </div>
    </>
  );
};

/* ---------------- macOS card (gear) ---------------- */
const GearCard: React.FC<{t: number}> = ({t}) => {
  const sh = S('I0');
  if (!within(t, sh.s, sh.e + 0.2)) return null;
  const p = prog(t, ws(150) - 0.1, 0.3);
  const out = prog(t, sh.e - 0.1, 0.25);
  const rows = [
    {name: 'hand_plane', tag: '+LIFT', s: ws(150), v: ws(154), col: C.sky, pct: 0.72},
    {name: 'fins', tag: '+SPEED', s: ws(153), v: ws(156), col: '#FF7A1A', pct: 0.86},
  ];
  return (
    <div style={{position: 'absolute', left: 70, width: 580, top: 650, opacity: p * (1 - out), transform: `scale(${0.85 + 0.15 * p}) translateY(${out * 20}px)`, transformOrigin: '50% 0%',
      background: '#17171b', border: `1px solid ${C.hair}`, borderRadius: 12, overflow: 'hidden', boxShadow: '0 24px 60px rgba(0,0,0,0.7)'}}>
      <div style={{height: 34, background: '#202026', display: 'flex', alignItems: 'center', padding: '0 12px', gap: 8, borderBottom: `1px solid ${C.hair}`}}>
        {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => <div key={c} style={{width: 12, height: 12, borderRadius: 6, background: c}} />)}
        <div style={{flex: 1, textAlign: 'center', fontFamily: MONO, fontSize: 14, color: C.dim, marginRight: 52}}>gear.cfg</div>
      </div>
      <div style={{padding: '14px 18px 18px'}}>
        {rows.map((r, i) => {
          const rp = prog(t, r.s - 0.05, 0.3);
          const vp = prog(t, r.v - 0.1, 0.5);
          return (
            <div key={i} style={{display: 'flex', alignItems: 'center', gap: 12, marginTop: i ? 12 : 0, opacity: rp, transform: `translateY(${(1 - rp) * 10}px)`}}>
              <div style={{width: 140, fontFamily: MONO, fontSize: 19, fontWeight: 700, color: C.white}}>{r.name}</div>
              <div style={{flex: 1, height: 12, borderRadius: 6, background: '#26262c', overflow: 'hidden'}}><div style={{width: `${100 * r.pct * vp}%`, height: '100%', background: r.col, borderRadius: 6}} /></div>
              <div style={{width: 92, textAlign: 'right', fontFamily: MONO, fontSize: 18, fontWeight: 700, color: r.col, transform: `scale(${1 + 0.06 * Math.sin(Math.PI * clamp01((t - r.v) / 0.3))})`}}>{r.tag}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------- 2.5D history card ---------------- */
const History: React.FC<{t: number}> = ({t}) => {
  const sh = S('J0');
  if (!within(t, sh.s, sh.e + 0.3)) return null;
  const tau = t - sh.s;
  const p = prog(t, sh.s, 0.45);
  const out = prog(t, sh.e - 0.05, 0.3);
  const hl = prog(t, ws(160) - 0.05, 0.9);
  const hl2 = prog(t, ws(163) - 0.05, 0.4);
  return (
    <div style={{position: 'absolute', left: 60, width: 600, top: 330, perspective: 1100, opacity: 1 - out}}>
      <div style={{transform: `rotateX(${mix(26, 12, p) + 1.5 * Math.sin(tau)}deg) rotateY(${mix(-24, -10, p) + tau * 2}deg) rotateZ(-2deg) translateY(${(1 - p) * 60 + out * -40}px) scale(${0.9 + 0.08 * p + out * 0.3})`,
        transformStyle: 'preserve-3d', background: '#f4efe4', borderRadius: 10, padding: '26px 30px 28px', boxShadow: '0 40px 80px rgba(0,0,0,0.7)', opacity: p}}>
        <div style={{fontFamily: MONO, fontSize: 14, color: '#7a6f5a', letterSpacing: 2}}>HISTORY · HAWAIʻI</div>
        <div style={{fontFamily: SANS, fontWeight: 800, fontSize: 40, color: '#1b1b1b', marginTop: 8, letterSpacing: -0.5}}>Ancient Hawaiians</div>
        <div style={{fontFamily: SANS, fontWeight: 600, fontSize: 30, color: '#2b2b2b', marginTop: 10, lineHeight: 1.3}}>
          <span style={{background: `linear-gradient(90deg, rgba(255,214,10,0.85) ${hl * 100}%, transparent ${hl * 100}%)`, padding: '0 4px'}}>rode waves for centuries</span>
        </div>
        <div style={{height: 1, background: '#d8cfbd', margin: '18px 0 12px'}} />
        <div style={{fontFamily: MONO, fontSize: 17, color: '#4a4436'}}>
          <span style={{background: `linear-gradient(90deg, rgba(96,165,250,0.45) ${hl2 * 100}%, transparent ${hl2 * 100}%)`}}>heʻe umauma</span> = body surfing, “chest sliding”
        </div>
      </div>
    </div>
  );
};

/* ---------------- iPhone end card ---------------- */
const EndCard: React.FC<{t: number}> = ({t}) => {
  const sh = S('K2');
  if (t < sh.s) return null;
  const p = prog(t, sh.s, 0.45);
  const tap = prog(t, ws(178) - 0.05, 0.12);
  const done = t > ws(178) + 0.12;
  const press = done ? 1 - 0.06 * Math.sin(Math.PI * clamp01((t - ws(178) - 0.12) / 0.2)) : 1 - 0.06 * tap;
  return (
    <div style={{position: 'absolute', left: 175, top: 300, width: 370, height: 560, transform: `translateY(${(1 - p) * 500}px) rotate(${(1 - p) * 6}deg)`, borderRadius: 52, background: '#050505', border: '3px solid #2a2a2e', boxShadow: '0 30px 80px rgba(0,0,0,0.8)', overflow: 'hidden'}}>
      <div style={{position: 'absolute', left: 125, top: 14, width: 120, height: 32, borderRadius: 16, background: '#000'}} />
      <div style={{position: 'absolute', inset: 10, borderRadius: 44, background: 'linear-gradient(180deg, #0d1a2e 0%, #0b0b0d 60%)', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 76}}>
        <svg width={110} height={110} viewBox="-55 -55 110 110">
          <rect x={-46} y={-44} width={92} height={88} rx={34} fill="#FF6A13" />
          <g stroke="#fff" strokeWidth={7} strokeLinecap="round"><line x1={-18} y1={-14} x2={-12} y2={4} /><line x1={8} y1={-14} x2={14} y2={4} /></g>
        </svg>
        <div style={{fontFamily: SANS, fontWeight: 800, fontSize: 30, color: '#fff', marginTop: 16}}>Wave Physics</div>
        <div style={{fontFamily: MONO, fontSize: 15, color: C.dim, marginTop: 6}}>explained in 60 seconds</div>
        <div style={{display: 'flex', gap: 22, marginTop: 22}}>
          {[['01', 'bodysurf'], ['02', 'rips'], ['03', 'tides']].map(([n, l], i) => {
            const q = pop(t, sh.s + 0.25 + i * 0.08);
            return <div key={n} style={{transform: `scale(${q})`, textAlign: 'center'}}><div style={{width: 64, height: 64, borderRadius: 14, background: i ? '#16161a' : '#1d3a66', border: `1px solid ${C.hair}`, fontFamily: MONO, fontWeight: 700, fontSize: 20, color: i ? C.dim : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>{n}</div><div style={{fontFamily: MONO, fontSize: 12, color: C.dim, marginTop: 6}}>{l}</div></div>;
          })}
        </div>
        <div style={{marginTop: 34, transform: `scale(${press})`, width: 250, height: 60, borderRadius: 30, background: done ? '#1f1f24' : C.blue, border: done ? `1px solid ${C.hair}` : 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          fontFamily: SANS, fontWeight: 800, fontSize: 24, color: '#fff', boxShadow: done ? 'none' : '0 0 30px rgba(59,130,246,0.55)'}}>
          {done ? <><span style={{color: C.green}}>✓</span> Following</> : 'Follow'}
        </div>
      </div>
      {/* tap cursor */}
      <div style={{position: 'absolute', left: 205 + (1 - tap) * 60, top: 470 + (1 - tap) * 60, width: 36, height: 36, borderRadius: 18, background: 'rgba(255,255,255,0.85)', opacity: prog(t, ws(177), 0.15) * (done ? 1 - prog(t, ws(178) + 0.4, 0.3) : 1), transform: `scale(${1 - 0.25 * tap})`, boxShadow: '0 0 0 6px rgba(255,255,255,0.2)'}} />
    </div>
  );
};

/* ---------------- shot overlays ---------------- */
const surfP = (t: number, x: number, z: number, lift = 0): V3 => {
  const w = waveAt(t);
  return [x, heightAt(w, x, z, t) + lift, z + dzAt(w, x, z)];
};
const fig = (local: V3) => (t: number) => figurePoint(poseAt(t), local);

const Shots: React.FC<{t: number}> = ({t}) => {
  const sh = shotAt(t);
  const id = sh.id;
  const els: React.ReactNode[] = [];
  const k = (n: React.ReactNode) => els.push(<React.Fragment key={els.length}>{n}</React.Fragment>);
  if (id === 'A3') {
    k(<Track t={t} p={fig([0, 0.2, 0.62])} s={ws(7)} text="YOU" dx={120} dy={-90} color={C.sky} size={22} />);
    k(<Mark t={t} s={ws(8) + 0.1} x={600} y={770} kind="check" />);
  }
  if (id === 'A4') {
    k(<Track t={t} p={fig([0, 0.2, 0.3])} s={ws(13)} text="RIDING" dx={-120} dy={-110} color={C.white} />);
    k(<Track t={t} p={(tt) => { const w = waveAt(tt); return surfP(tt, 1.5, w.zc + 0.2); }} s={ws(15)} text="WAVE" dx={110} dy={-120} color={C.sky} />);
  }
  if (id === 'B0') {
    const p = pop(t, ws(21) - 0.05);
    k(<div style={{position: 'absolute', left: 0, right: 0, top: 520, display: 'flex', justifyContent: 'center', transform: `scale(${p})`}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 12, background: 'rgba(20,20,25,0.88)', border: `1px solid ${C.hair}`, borderRadius: 14, padding: '12px 22px', fontFamily: MONO, fontWeight: 700, fontSize: 30, color: C.white, letterSpacing: 2}}>
        <svg width={30} height={34} viewBox="0 0 30 34"><rect x={2} y={14} width={26} height={18} rx={4} fill={C.sky} /><path d="M 8 14 V 9 a 7 7 0 0 1 14 0 V 14" stroke={C.sky} strokeWidth={4} fill="none" transform={`translate(0, ${-3 * prog(t, ws(21) + 0.3, 0.3)})`} /></svg>
        THE SECRET
      </div>
    </div>);
    for (let i = 0; i < 3; i++) {
      const s = ws(19) + i * 0.3;
      const q = clamp01((t - s) / 1.0);
      if (q > 0 && q < 1) { const a = project(t, surfP(t, 0, -1.6)); k(<svg width={720} height={1280} style={{position: 'absolute', left: 0, top: 0}}><ellipse cx={a.x} cy={a.y} rx={40 + 220 * q} ry={(40 + 220 * q) * 0.32} fill="none" stroke={C.sky} strokeWidth={2} opacity={(1 - q) * 0.8} /></svg>); }
    }
  }
  if (id === 'B1') {
    const beach = project(t, [0, 0.4, 7.5]);
    k(<PillBox x={beach.x} y={beach.y - 70} p={prog(t, ws(28) - 0.1, 0.25)} text="BEACH →" color="#F5D38A" size={18} anchor="r" />);
    const pts: [number, number][] = [];
    for (let i = 0; i <= 12; i++) { const z = -5 + i * 1.0; const a = project(t, surfP(t, -3.2, z, 0.9)); pts.push([a.x, a.y - 40]); }
    const ap = prog(t, ws(24) + 0.05, 0.6);
    const xed = t > ws(27);
    k(<Arrow pts={pts} p={ap} color={xed ? 'rgba(239,68,68,0.55)' : C.white} width={5} />);
    k(<PillBox x={pts[3][0]} y={pts[3][1] - 46} p={prog(t, ws(25), 0.25) * (xed ? 0.6 : 1)} text="WATER" color={xed ? C.red : C.white} size={19} anchor="c" />);
    k(<Mark t={t} s={ws(27)} x={360} y={pts[6][1] - 30} kind="x" size={78} />);
  }
  if (id === 'B2') {
    k(<Track t={t} p={(tt) => { const w = waveAt(tt); return [-3.2, heightAt(w, -3.2, w.pulseZ, tt) - 0.8, w.pulseZ]; }} s={ws(31)} text="ENERGY →" dx={0} dy={-150} color={C.sky} size={22} />);
    k(<Mark t={t} s={ws(33)} x={600} y={330} kind="check" />);
    k(<Counter t={t} s={ws(34)} d={0.6} from={0} to={0} dec={1} unit="m" x={170} y={790} label="water moved:" color={C.dim} />);
  }
  if (id === 'C0' || id === 'C1') {
    const hl: V3 = (() => { const z0 = 0, y0 = -0.35; const a = 0.6 * Math.exp((2 * Math.PI / 6) * y0); const th = (2 * Math.PI / 6) * z0 - (2 * Math.PI / 2.6) * t; return [0, y0 + a * Math.cos(th), z0 - a * Math.sin(th)]; })();
    k(<Track t={t} p={hl} s={ws(37)} text="1 BIT OF WATER" dx={-30} dy={-170} color="#FF7A1A" size={19} />);
    if (id === 'C0') k(<Track t={t} p={[0, -0.35 - 0.85 * 3, 3]} s={ws(41)} text="⟳ LOOPS" dx={110} dy={140} color={C.sky} />);
    if (id === 'C1') {
      k(<Track t={t} p={[0, -0.35 - 0.85 * 2, -2]} s={ws(45) + 0.1} text="smaller with depth" dx={-60} dy={170} color={C.dim} size={17} />);
      k(<Counter t={t} s={ws(46)} d={0.8} from={0.6} to={0.0} dec={2} unit="m" x={360} y={820} label="net drift:" color={C.white} />);
      k(<Mark t={t} s={ws(48)} x={600} y={820} kind="check" size={56} />);
    }
  }
  if (id === 'D0' || id === 'D1' || id === 'D2') {
    if (id === 'D0') {
      k(<Track t={t} p={[-4, -1.3, 7]} s={ws(53)} text="SHALLOW" dx={-20} dy={-150} color="#F5D38A" />);
      k(<Counter t={t} s={ws(51)} d={1.2} from={8} to={2} dec={1} unit="m" x={360} y={300} label="depth" color={C.dim} />);
    }
    if (id === 'D1') {
      k(<Track t={t} p={(tt) => { const w = waveAt(tt); return surfP(tt, -4, w.zc, 0.1); }} s={ws(55)} text="CREST" dx={90} dy={-120} color={C.white} />);
      k(<Bars t={t} s={ws(56) - 0.1} x={80} y={690} w={560} title="SWELL SPEED" rows={[{label: 'SPEED', v: (tt) => mix(7.0, 4.1, prog(tt, ws(56), 0.9)), max: 8, unit: 'm/s', color: C.sky, s: ws(56) - 0.05}]} />);
    }
    if (id === 'D2') {
      k(<Track t={t} p={(tt) => { const w = waveAt(tt); return surfP(tt, -4, w.zc, 0.1); }} s={ws(58)} text="STACKS UP ↑" dx={-110} dy={-90} color={C.white} />);
      k(<Counter t={t} s={ws(59)} d={1.4} from={1.1} to={2.4} dec={1} unit="m" x={360} y={790} label="height" color={C.white} />);
      k(<Counter t={t} s={ws(62) - 0.05} d={0.6} from={18} to={52} dec={0} unit="°" x={360} y={840} label="face" color={C.red} />);
    }
  }
  if (id === 'E0') {
    k(<Track t={t} p={fig([0, 0.2, 0.2])} s={ws(66)} text="MOST PEOPLE" dx={90} dy={-130} color={C.white} />);
    k(<PillBox x={360} y={790} p={prog(t, ws(67), 0.2)} text="✕ MISS" color={C.red} size={28} />);
  }
  if (id === 'E1') {
    const p = prog(t, ws(69) - 0.1, 0.3);
    const m = prog(t, ws(70), 1.0);
    k(<div style={{position: 'absolute', left: 70, width: 580, top: 720, height: 90, opacity: p, transform: `translateY(${(1 - p) * 20}px)`, background: 'rgba(20,20,24,0.88)', border: `1px solid ${C.hair}`, borderRadius: 14}}>
      <div style={{position: 'absolute', left: 18, top: 10, fontFamily: MONO, fontSize: 14, color: C.dim, letterSpacing: 1.5}}>TIMING</div>
      <div style={{position: 'absolute', left: 18, right: 18, top: 44, height: 12, borderRadius: 6, background: '#26262c'}} />
      <div style={{position: 'absolute', left: 140, width: 150, top: 44, height: 12, borderRadius: 6, background: 'rgba(34,197,94,0.7)'}} />
      <div style={{position: 'absolute', left: 150, top: 62, fontFamily: MONO, fontSize: 13, color: C.green}}>GO WINDOW</div>
      <div style={{position: 'absolute', left: 18 + mix(0, 480, m), top: 36, width: 4, height: 28, borderRadius: 2, background: m > 0.5 ? C.red : C.white}} />
      <div style={{position: 'absolute', left: 18 + mix(0, 480, m) - 30, top: 66, fontFamily: MONO, fontSize: 14, fontWeight: 700, color: C.red, opacity: prog(t, ws(72), 0.2)}}>TOO LATE</div>
    </div>);
    k(<Track t={t} p={fig([0, 0.25, 0.4])} s={ws(70)} text="SWIMMING" dx={-100} dy={-140} color={C.white} />);
  }
  if (id === 'E2') {
    k(<Bars t={t} s={ws(73)} x={80} y={640} w={560} title="SPEED" rows={[
      {label: 'WAVE', v: (tt) => 5.0 * prog(tt, ws(74), 0.5), max: 6, unit: 'm/s', color: C.sky, s: ws(74) - 0.05},
      {label: 'YOU', v: (tt) => 1.5 * prog(tt, ws(78), 0.4), max: 6, unit: 'm/s', color: '#FF7A1A', s: ws(78) - 0.05},
    ]} />);
    k(<PillBox x={360} y={560} p={prog(t, ws(76), 0.2)} text="3.3× FASTER" color={C.red} size={22} />);
  }
  if (id === 'E3') {
    k(<Track t={t} p={fig([0, 0.2, 0])} s={ws(82)} e={ws(85)} text="↑ LIFTED" dx={110} dy={-120} color={C.white} />);
    k(<Track t={t} p={(tt) => { const w = waveAt(tt); return [-2.6, heightAt(w, -2.6, w.zc, tt) - 0.3, w.zc]; }} s={ws(86)} text="WAVE PASSES →" dx={40} dy={150} color={C.sky} />);
    k(<Mark t={t} s={ws(88) + 0.2} x={140} y={330} kind="x" />);
  }
  if (id === 'F0') {
    k(<Track t={t} p={(tt) => { const w = waveAt(tt); return [-2.6, heightAt(w, -2.6, w.zc, tt, false), w.zc + 0.3]; }} s={ws(91)} text="TOO DEEP" dx={-40} dy={-150} color={C.red} size={22} />);
    k(<div style={{position: 'absolute', inset: 0, background: `radial-gradient(ellipse 70% 55% at 50% 45%, rgba(239,68,68,0) 55%, rgba(239,68,68,${(0.22 + 0.06 * Math.sin(t * 8)) * prog(t, ws(91), 0.3)}) 100%)`}} />);
  }
  if (id === 'F1') {
    k(<PillBox x={360} y={300} p={prog(t, ws(99), 0.2)} text="⚠ OVER THE FALLS" color={C.red} size={26} />);
    k(<Mark t={t} s={ws(101) + 0.15} x={360} y={810} kind="x" />);
  }
  if (id === 'G1') {
    k(<Track t={t} p={fig([0, 0, -1.1])} s={ws(104)} text="KICK" dx={-110} dy={-100} color="#FF7A1A" size={22} />);
    k(<Bars t={t} s={ws(106) - 0.1} x={80} y={660} w={560} title="MATCH THE SPEED" rows={[
      {label: 'WAVE', v: () => 5.0, max: 6, unit: 'm/s', color: C.sky, s: ws(106)},
      {label: 'YOU', v: (tt) => mix(1.5, 5.0, prog(tt, ws(107), (ws(113) - ws(107)))), max: 6, unit: 'm/s', color: '#FF7A1A', s: ws(106) + 0.1},
    ]} />);
    k(<Mark t={t} s={ws(113) + 0.05} x={600} y={610} kind="check" size={60} />);
  }
  if (id === 'G2') {
    k(<Track t={t} p={fig([0, 0.25, 0])} s={ws(116) - 0.05} text="LIFT ↑" dx={100} dy={-150} color={C.green} size={24} />);
  }
  if (id === 'G3') {
    [118, 120].forEach((wi, i) => {
      const p = pop(t, ws(wi) - 0.03);
      if (p > 0) k(<div style={{position: 'absolute', left: 250 + i * 130, top: 720, width: 100, height: 100, transform: `scale(${p})`, borderRadius: 20, background: 'rgba(20,20,24,0.9)', border: `2px solid ${C.sky}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 44, color: '#fff'}}>{i + 1}</div><div style={{fontFamily: MONO, fontSize: 12, color: C.dim}}>STROKE</div></div>);
    });
    k(<Track t={t} p={fig([0.3, 0.1, 0.6])} s={ws(118) - 0.05} text="STROKE" dx={110} dy={-130} color={C.sky} />);
  }
  if (id === 'G4') {
    k(<Track t={t} p={fig([0, 0.2, 0])} s={ws(122)} text="DROP ↓" dx={-120} dy={-110} color={C.white} size={22} />);
    k(<Track t={t} p={(tt) => { const w = waveAt(tt); return surfP(tt, 1.8, faceZ(w, 0.3) + w.peel * 1.8); }} s={ws(125)} text="STEEP FACE" dx={60} dy={-150} color={C.sky} />);
  }
  if (id === 'H0') {
    k(<Track t={t} p={fig([0, 0.15, 0])} s={ws(129)} text="BODY" dx={-110} dy={-140} color={C.white} size={22} />);
    k(<PillBox x={430} y={300} p={prog(t, ws(132), 0.2)} text="= BOARD" color="#FF7A1A" size={26} anchor="c" />);
  }
  if (id === 'H1') {
    k(<Track t={t} p={fig([0, 0.15, 0.1])} s={ws(133)} text="CHEST = HULL" dx={-60} dy={-170} color={C.white} />);
    k(<Track t={t} p={fig([0.3, 0, 1.0])} s={ws(137)} text="ARM FORWARD" dx={70} dy={-110} color={C.sky} />);
    k(<Track t={t} p={fig([0, 0, -1.3])} s={ws(140)} text="LEGS LONG" dx={-60} dy={140} color="#FF7A1A" />);
  }
  if (id === 'H2') {
    k(<Counter t={t} s={ws(142)} d={0.6} from={0} to={22} dec={0} unit="°" x={360} y={300} label="lean" color={C.white} />);
    k(<Track t={t} p={fig([0, 0.2, 0.4])} s={ws(144)} text="TRIM →" dx={110} dy={-110} color={C.sky} size={22} />);
    k(<Track t={t} p={(tt) => { const w = waveAt(tt); return surfP(tt, poseAt(tt).pos[0] + 3, faceZ(w, 0.25) + w.peel * (poseAt(tt).pos[0] + 3)); }} s={ws(147)} text="OPEN FACE" dx={20} dy={160} color={C.dim} size={17} />);
  }
  if (id === 'I0') {
    k(<Track t={t} p={fig([0.3, 0, 1.15])} s={ws(150)} text="HAND PLANE" dx={60} dy={-150} color="#FF7A1A" />);
    k(<Track t={t} p={fig([0, 0, -1.55])} s={ws(153)} text="FINS" dx={-80} dy={-120} color="#FF7A1A" />);
  }
  if (id === 'K0') {
    k(<PillBox x={360} y={300} p={prog(t, ws(170) - 0.05, 0.25)} text="PUREST FORM ✓" color={C.green} size={24} />);
  }
  if (id === 'K1') {
    k(<Track t={t} p={fig([0, 0.2, 0.3])} s={ws(172)} text="YOU" dx={-100} dy={-120} color={C.white} size={22} />);
    k(<Track t={t} p={(tt) => { const w = waveAt(tt); return [poseAt(tt).pos[0] + 2, heightAt(w, poseAt(tt).pos[0] + 2, w.pulseZ, tt), w.pulseZ]; }} s={ws(174)} text="MOVING ENERGY" dx={40} dy={150} color={C.sky} />);
  }
  return <>{els}</>;
};

/* ---------------- post: DoF, zoom-through, vignette ---------------- */
const DOF_SHOTS = ['A3', 'H0', 'H1', 'I0', 'E2', 'G3', 'C1', 'J0'];
const Post: React.FC<{t: number}> = ({t}) => {
  const sh = shotAt(t);
  const dof = DOF_SHOTS.includes(sh.id) ? (sh.id === 'J0' ? 1.6 : 1) : 0;
  const z = zoomFx(t);
  return (
    <>
      {dof > 0 && (
        <div style={{position: 'absolute', inset: 0, backdropFilter: `blur(${7 * dof}px)`, WebkitMaskImage: 'radial-gradient(ellipse 46% 30% at 50% 45%, transparent 35%, black 100%)', maskImage: 'radial-gradient(ellipse 46% 30% at 50% 45%, transparent 35%, black 100%)'}} />
      )}
      {z > 0 && (
        <>
          <div style={{position: 'absolute', inset: 0, backdropFilter: `blur(${10 * z}px)`, WebkitMaskImage: 'radial-gradient(circle at 50% 45%, transparent 10%, black 70%)'}} />
          <div style={{position: 'absolute', inset: 0, background: `radial-gradient(circle at 50% 45%, rgba(96,165,250,${0.25 * z}) 0%, rgba(15,15,15,0) 60%)`}} />
        </>
      )}
      <div style={{position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 75% 60% at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)'}} />
      {/* readability scrim for captions + presenter zone */}
      <div style={{position: 'absolute', left: 0, right: 0, top: 0, height: 250, background: 'linear-gradient(rgba(15,15,15,0.85) 0%, rgba(15,15,15,0.6) 65%, rgba(15,15,15,0) 100%)'}} />
      <div style={{position: 'absolute', left: 0, right: 0, top: 860, bottom: 0, background: 'linear-gradient(rgba(15,15,15,0) 0%, rgba(15,15,15,0.82) 30%, #0F0F0F 75%)'}} />
    </>
  );
};

export const Overlays: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  return (
    <>
      <Post t={t} />
      <Hook t={t} />
      <Title t={t} />
      <Shots t={t} />
      <GridWave t={t} />
      <GearCard t={t} />
      <History t={t} />
      <EndCard t={t} />
    </>
  );
};
