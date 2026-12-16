import React from 'react';
import {C, Callout, MONO, Pill, SANS, Stage, Tag, lin, pop, prog, ws, we, EASE} from './lib';
import {SDefs, Swimmer, crestY, linePath, slopeDeg, surfacePath} from './Parts';
import {interpolate} from 'remotion';

const SVG: React.FC<{children: React.ReactNode}> = ({children}) => (
  <svg width={720} height={660} viewBox="0 0 720 660" style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
    <SDefs />
    {children}
  </svg>
);

export const B = {
  s1: 0, s2: ws(19) - 0.05, s3: ws(49) - 0.05, s4: ws(63) - 0.05, s5: ws(89) - 0.05, s6: ws(102) - 0.05,
  s7: ws(127) - 0.05, s7b: ws(142) - 0.05, s8: ws(149) - 0.05, s9: ws(158) - 0.05, s10: ws(171) - 0.05, end: 99,
};

/* ---------------- Scene 1: hook ---------------- */
const IconCard: React.FC<{x: number; t: number; s: number; label: string; kind: 'board' | 'motor' | 'paddle'; fade: number}> = ({x, t, s, label, kind, fade}) => {
  const p = pop(t, s);
  if (p <= 0) return null;
  const strike = prog(t, s + 0.28, 0.2);
  const y = 130;
  return (
    <g transform={`translate(${x},${y}) scale(${p * (1 - 0.35 * fade)})`} opacity={1 - 0.75 * fade}>
      <rect x={-78} y={-62} width={156} height={124} rx={14} fill={C.card} stroke={C.hair} />
      {kind === 'board' && (
        <g transform="rotate(-20)">
          <ellipse cx={0} cy={-6} rx={58} ry={15} fill="#cbd5e1" />
          <line x1={-52} y1={-6} x2={52} y2={-6} stroke="#64748b" strokeWidth={2} />
        </g>
      )}
      {kind === 'motor' && (
        <g transform={`translate(0,-8) rotate(${t * 240})`}>
          {[0, 120, 240].map((a) => (
            <ellipse key={a} cx={0} cy={-20} rx={9} ry={20} fill="#cbd5e1" transform={`rotate(${a})`} />
          ))}
          <circle r={8} fill="#64748b" />
        </g>
      )}
      {kind === 'paddle' && (
        <g transform="rotate(35) translate(0,-6)">
          <rect x={-3} y={-46} width={6} height={70} rx={3} fill="#cbd5e1" />
          <rect x={-12} y={20} width={24} height={30} rx={10} fill="#cbd5e1" />
        </g>
      )}
      <text x={0} y={48} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={15} fill={C.dim} letterSpacing={1}>
        {label}
      </text>
      {strike > 0 && <line x1={-70} y1={54} x2={-70 + 140 * strike} y2={54 - 108 * strike} stroke={C.red} strokeWidth={5} strokeLinecap="round" />}
    </g>
  );
};

export const Scene1: React.FC<{t: number}> = ({t}) => {
  const fade = prog(t, ws(6), 0.4);
  const out = prog(t, ws(16) - 0.1, 0.25);
  const bodyP = pop(t, ws(7) - 0.05);
  const rise = prog(t, ws(13) - 0.1, 0.9);
  const sea = 660 - 260 * rise;
  const c = 360 + lin(t, ws(13), B.s2, -40, 30);
  const fn = (x: number) => crestY(x, sea, c - 90, 150 * rise, 90, 0.35) + Math.sin(x / 40 + t * 3) * 3 * rise;
  const sx = 360;
  const sy = rise > 0 ? fn(sx) - 14 : 330;
  const rot = rise > 0 ? Math.max(-16, Math.min(16, slopeDeg(fn, sx) * 0.6)) : 0;
  const title = prog(t, ws(16), 0.35);
  return (
    <Stage t={t} s={B.s1} e={B.s2} push={0.05}>
      <SVG>
        <g opacity={1 - out}>
          <IconCard x={150} t={t} s={ws(1)} label="BOARD" kind="board" fade={fade} />
          <IconCard x={360} t={t} s={ws(3)} label="MOTOR" kind="motor" fade={fade} />
          <IconCard x={570} t={t} s={ws(5)} label="PADDLE" kind="paddle" fade={fade} />
        </g>
        {rise > 0 && <path d={surfacePath(fn)} fill="url(#waterg)" />}
        {rise > 0 && <path d={linePath(fn)} stroke={C.sky} strokeWidth={2.5} fill="none" opacity={0.9} />}
        {bodyP > 0 && <Swimmer x={sx} y={sy} rot={rot} scale={1.3 * bodyP} t={t} glow={1} armFwd={1} />}
      </SVG>
      <Callout ax={360 - 30} ay={330} lx={130} ly={250} text="100% BODY" t={t} s={ws(8)} color={C.sky} until={ws(13) - 0.1} />
      <Callout ax={480} ay={sea - 40} lx={590} ly={250} text="WAVE ENERGY" t={t} s={ws(15)} color={C.mag} until={B.s2} />
      {title > 0 && (
        <div style={{position: 'absolute', left: 0, right: 0, top: 70, textAlign: 'center', opacity: title, transform: `translateY(${(1 - title) * 16}px)`}}>
          <div style={{fontFamily: MONO, fontSize: 18, color: C.sky, letterSpacing: 4, fontWeight: 700}}>THE BEAUTY OF</div>
          <div style={{fontFamily: SANS, fontSize: 64, color: '#fff', fontWeight: 800, letterSpacing: -1.5, marginTop: 4}}>Bodysurfing</div>
          <div style={{margin: '8px auto 0', height: 3, width: 260 * title, background: C.box}} />
        </div>
      )}
    </Stage>
  );
};

/* ---------------- Scene 2: energy vs water ---------------- */
export const Scene2: React.FC<{t: number}> = ({t}) => {
  const lam = 420, k = (2 * Math.PI) / lam, om = (2 * Math.PI) / 2.6, A = 40, y0 = 250;
  const tt = t - B.s2;
  const eta = (x: number) => y0 - A * Math.cos(k * x - om * tt);
  const depths = [32, 95, 165, 240];
  const cols = [60, 160, 260, 360, 460, 560, 660];
  const parts = prog(t, B.s2 + 0.1, 0.5);
  const hi = t >= ws(36);
  const strikeW = prog(t, ws(26) + 0.1, 0.2);
  const showWaterArrow = t >= ws(24) - 0.1 && t < ws(31) - 0.05;
  // energy marker rides crest: k x - om tt = 2 pi n
  const crestX = ((om * tt) / k) % lam;
  const eP = prog(t, ws(31), 0.3);
  return (
    <Stage t={t} s={B.s2} e={B.s3} push={0.05}>
      <SVG>
        <path d={surfacePath(eta, 660)} fill="url(#waterg)" />
        <path d={linePath(eta)} stroke={C.sky} strokeWidth={2.5} fill="none" />
        {depths.map((d, ri) =>
          cols.map((x0, ci) => {
            const r = A * Math.exp(-k * d);
            const ph = k * x0 - om * tt;
            const px = x0 - r * Math.sin(ph);
            const py = y0 + d - r * Math.cos(ph);
            const isHi = hi && ri === 0 && x0 === 360;
            const s = pop(t, B.s2 + 0.1 + (ri * 7 + ci) * 0.02);
            return (
              <g key={`${ri}-${ci}`} opacity={parts}>
                <circle cx={x0} cy={y0 + d} r={Math.max(r, 1.5)} fill="none" stroke={isHi ? C.mag : 'rgba(255,255,255,0.18)'} strokeWidth={isHi ? 2.5 : 1} strokeDasharray={isHi ? '0' : '3 4'} />
                <circle cx={px} cy={py} r={(isHi ? 9 : 5) * s} fill={isHi ? C.mag : '#e2e8f0'} filter={isHi ? 'url(#glow2)' : undefined} />
              </g>
            );
          })
        )}
        {showWaterArrow && (
          <g opacity={prog(t, ws(24) - 0.1, 0.25)}>
            <line x1={150} y1={110} x2={480} y2={110} stroke={C.dim} strokeWidth={6} strokeLinecap="round" />
            <path d="M 480 92 L 516 110 L 480 128 Z" fill={C.dim} />
            <text x={150} y={84} fontFamily={MONO} fontWeight={700} fontSize={18} fill={C.dim}>WATER → BEACH?</text>
            {strikeW > 0 && <line x1={140} y1={140} x2={140 + 390 * strikeW} y2={140 - 70 * strikeW} stroke={C.red} strokeWidth={6} strokeLinecap="round" />}
          </g>
        )}
        {eP > 0 &&
          [0, 1, 2].map((n) => {
            const x = crestX - lam + n * lam;
            return (
              <g key={n} opacity={eP} transform={`translate(${x},${y0 - A - 26})`}>
                <path d="M -18 -10 L 0 0 L -18 10 M -4 -10 L 14 0 L -4 10" stroke={C.mag} strokeWidth={4} fill="none" strokeLinecap="round" filter="url(#glow2)" />
              </g>
            );
          })}
      </SVG>
      <Tag text="WAVE ANATOMY" t={t} s={ws(19)} color={C.sky} />
      {t >= ws(31) && t < ws(36) + 0.3 && <Pill x={360} y={110} text="ENERGY TRAVELS →" t={t} s={ws(31)} color={C.mag} size={22} />}
      <Callout ax={360} ay={y0 + 32} lx={540} ly={470} text="LOOPS IN A CIRCLE" t={t} s={ws(41)} color={C.mag} />
      <Callout ax={160} ay={y0 + 165} lx={140} ly={560} text="SMALLER LOOPS DEEPER" t={t} s={ws(44) + 0.2} color={C.dim} size={16} />
      <Pill x={360} y={110} text="NET DRIFT: TINY" t={t} s={ws(46)} color={C.green} size={22} />
    </Stage>
  );
};

/* ---------------- Scene 3: shoaling ---------------- */
export const Scene3: React.FC<{t: number}> = ({t}) => {
  const p = lin(t, B.s3, B.s4, 0, 1);
  const pe = EASE(p);
  const sea = 330;
  const c = 80 + 420 * (1 - Math.pow(1 - p, 2));
  const H = 22 + 120 * Math.pow(p, 1.4);
  const w = 100 - 45 * p;
  const asym = 0.15 + 0.5 * p;
  const fn = (x: number) => crestY(x, sea, c, H, w, asym);
  const bed = (x: number) => 620 - (x / 720) * 230;
  const spd = 1 - 0.55 * pe;
  const hgt = 0.2 + 0.8 * Math.pow(p, 1.2);
  const bars = prog(t, ws(56) - 0.1, 0.3);
  const bars2 = prog(t, ws(58) - 0.1, 0.3);
  return (
    <Stage t={t} s={B.s3} e={B.s4} push={0.05} drift={-12}>
      <SVG>
        <path d={surfacePath(fn, 660)} fill="url(#waterg)" />
        <path d={linePath(fn)} stroke={C.sky} strokeWidth={2.5} fill="none" />
        <path d={`M -20 660 L -20 ${bed(-20)} L 740 ${bed(740)} L 740 660 Z`} fill="#1c1a17" stroke="#3a342b" strokeWidth={2} />
        {Array.from({length: 14}).map((_, i) => (
          <line key={i} x1={i * 55} y1={bed(i * 55) + 14} x2={i * 55 + 26} y2={bed(i * 55 + 26) + 30} stroke="#2d2822" strokeWidth={2} />
        ))}
        <g opacity={bars}>
          <text x={430} y={66} fontFamily={MONO} fontSize={15} fontWeight={700} fill={C.dim}>SPEED</text>
          <rect x={510} y={54} width={170} height={12} rx={6} fill="#1f1f1f" />
          <rect x={510} y={54} width={170 * spd} height={12} rx={6} fill={C.red} />
        </g>
        <g opacity={bars2}>
          <text x={430} y={98} fontFamily={MONO} fontSize={15} fontWeight={700} fill={C.dim}>HEIGHT</text>
          <rect x={510} y={86} width={170} height={12} rx={6} fill="#1f1f1f" />
          <rect x={510} y={86} width={170 * hgt} height={12} rx={6} fill={C.green} />
        </g>
      </SVG>
      <Tag text="SHALLOW WATER" t={t} s={ws(53)} color={C.sky} />
      <Callout ax={600} ay={bed(600)} lx={620} ly={560} text="SEABED RISES" t={t} s={ws(53) + 0.1} color={C.dim} size={16} />
      <Callout ax={c} ay={fn(c) - 4} lx={c - 70} ly={130} text="STACKS UP" t={t} s={ws(58)} color={C.white} until={ws(62) - 0.05} />
      <Callout ax={c + 20} ay={fn(c + 20)} lx={250} ly={140} text="STEEP FACE" t={t} s={ws(62)} color={C.green} />
    </Stage>
  );
};

/* ---------------- Scene 4: too late, wave passes under ---------------- */
const SpeedBars: React.FC<{t: number; s: number; you: number; youColor: string; label?: string}> = ({t, s, you, youColor}) => {
  const p = prog(t, s, 0.3);
  if (p <= 0) return null;
  return (
    <g opacity={p}>
      <text x={150} y={76} fontFamily={MONO} fontSize={16} fontWeight={700} fill={C.dim} textAnchor="end">WAVE</text>
      <rect x={165} y={63} width={300 * p} height={14} rx={7} fill={C.sky} />
      <text x={150} y={110} fontFamily={MONO} fontSize={16} fontWeight={700} fill={C.dim} textAnchor="end">YOU</text>
      <rect x={165} y={97} width={300 * you * p} height={14} rx={7} fill={youColor} />
    </g>
  );
};

export const Scene4: React.FC<{t: number}> = ({t}) => {
  const sea = 400;
  const c = lin(t, ws(68), ws(89), -160, 820);
  const fn = (x: number) => crestY(x, sea, c, 130, 70, 0.45) + Math.sin(x / 35 + t * 2) * 2;
  const sx = 400 + lin(t, ws(68), ws(89), 0, 40);
  const kick = t > ws(69) ? 0.6 : 0;
  const sy = fn(sx) - 12;
  const rot = Math.max(-28, Math.min(28, slopeDeg(fn, sx)));
  const missed = pop(t, ws(88) + 0.15);
  return (
    <Stage t={t} s={B.s4} e={B.s5} push={0.04}>
      <SVG>
        <path d={surfacePath(fn, 660)} fill="url(#waterg)" />
        <path d={linePath(fn)} stroke={C.sky} strokeWidth={2.5} fill="none" />
        <Swimmer x={sx} y={sy} rot={rot} scale={1.05} kick={kick} t={t} armFwd={0.3} />
        <SpeedBars t={t} s={ws(73)} you={0.32} youColor={C.red} />
        {missed > 0 && (
          <g transform={`translate(360,560) scale(${missed}) rotate(-6)`}>
            <rect x={-120} y={-34} width={240} height={68} rx={10} fill="none" stroke={C.red} strokeWidth={4} />
            <text x={0} y={14} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={40} fill={C.red} letterSpacing={2}>MISSED</text>
          </g>
        )}
      </SVG>
      <Tag text="FAILURE MODE" t={t} s={ws(63)} color={C.red} />
      <Callout ax={sx} ay={sea - 10} lx={560} ly={250} text="TOO LATE" t={t} s={ws(71)} color={C.red} until={ws(82)} />
      <Callout ax={sx} ay={sy} lx={600} ly={230} text="LIFTED…" t={t} s={ws(82)} color={C.white} until={ws(86)} />
      <Callout ax={sx} ay={sy} lx={600} ly={230} text="…PASSES UNDER" t={t} s={ws(86)} color={C.red} />
    </Stage>
  );
};

/* ---------------- Scene 5: over the falls ---------------- */
export const Scene5: React.FC<{t: number}> = ({t}) => {
  const throwP = prog(t, ws(95), 0.9);
  const lipX = 470 + 90 * throwP;
  const lipY = 230 + 150 * throwP;
  const face = `M -20 620 L -20 520 C 120 520 240 500 330 330 C 370 250 410 200 450 205 C ${490 + 40 * throwP} 210 ${lipX + 20} ${lipY - 80} ${lipX} ${lipY} C ${lipX - 30} ${lipY - 30} 470 ${290 + 60 * throwP} 430 ${310 + 70 * throwP} C 420 420 470 520 740 540 L 740 620 Z`;
  const fall = prog(t, ws(97), 1.0);
  const ang = fall * 250;
  const fx = 420 + 130 * fall;
  const fy = 215 + 250 * Math.pow(fall, 1.6) - 60 * Math.sin(fall * Math.PI);
  const shake = t > ws(99) && t < ws(99) + 0.3 ? Math.sin(t * 90) * 4 : 0;
  return (
    <Stage t={t} s={B.s5} e={B.s6} push={0.06}>
      <SVG>
        <g transform={`translate(${shake},0)`}>
          <path d={face} fill="url(#faceg)" stroke={C.sky} strokeWidth={2.5} />
          {Array.from({length: 18}).map((_, i) => {
            const a = (i / 18) * Math.PI * 2 + t * 4;
            const r = 30 + (i % 4) * 12;
            return <circle key={i} cx={560 + Math.cos(a) * r * throwP} cy={560 + Math.sin(a) * r * 0.5 * throwP} r={6 + (i % 3) * 3} fill="#e2e8f0" opacity={0.5 * throwP} />;
          })}
          <Swimmer x={fx} y={fy} rot={ang} scale={1.0} t={t} kick={fall > 0 ? 0.8 : 0} armFwd={0.5} />
        </g>
      </SVG>
      <Tag text="FAILURE MODE #2" t={t} s={ws(89)} color={C.red} />
      <Callout ax={430} ay={240} lx={180} ly={170} text="TOO DEEP" t={t} s={ws(91)} color={C.red} until={ws(97)} />
      <Callout ax={lipX} ay={lipY} lx={620} ly={150} text="LIP PITCHES" t={t} s={ws(95)} color={C.white} />
      <Pill x={360} y={90} text="OVER THE FALLS" t={t} s={ws(99)} color={C.red} size={28} />
    </Stage>
  );
};

/* ---------------- Scene 6: the fix ---------------- */
export const Scene6: React.FC<{t: number}> = ({t}) => {
  const sea = 420;
  const cA = interpolate(t, [ws(104), ws(114)], [-220, 330], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: (x) => x});
  const c = cA + lin(t, ws(114), B.s7, 0, 50);
  const fn = (x: number) => crestY(x, sea, c, 150, 72, 0.45) + Math.sin(x / 35 + t * 2) * 2;
  const kickP = prog(t, ws(104), 0.3);
  const youSpd = lin(t, ws(104), ws(113), 0.3, 1);
  const off = interpolate(t, [ws(114), ws(122), ws(126)], [30, 30, 62], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: EASE});
  const sx = Math.max(330 + 90 * EASE(lin(t, ws(104), ws(114), 0, 1)), c + off);
  const sy = fn(sx) - 12;
  const rot = Math.max(-28, Math.min(28, slopeDeg(fn, sx)));
  const kick = t < ws(121) ? kickP : 0.15;
  const matched = t >= ws(113);
  const scroll = (t * 220) % 80;
  return (
    <Stage t={t} s={B.s6} e={B.s7} push={0.05}>
      <SVG>
        <path d={surfacePath(fn, 660)} fill="url(#waterg)" />
        <path d={linePath(fn)} stroke={C.sky} strokeWidth={2.5} fill="none" />
        {Array.from({length: 11}).map((_, i) => (
          <line key={i} x1={i * 80 - scroll} y1={600} x2={i * 80 - scroll + 34} y2={600} stroke="rgba(255,255,255,0.2)" strokeWidth={3} strokeLinecap="round" />
        ))}
        <Swimmer x={sx} y={sy} rot={rot} scale={1.1} kick={kick} t={t} armFwd={t > ws(122) ? 1 : 0.4} glow={matched ? 1 : 0} />
        <SpeedBars t={t} s={ws(104)} you={youSpd} youColor={matched ? C.green : C.red} />
        {matched && (
          <g transform={`translate(520,104) scale(${pop(t, ws(113))})`}>
            <rect x={-6} y={-16} width={150} height={32} rx={8} fill="rgba(34,197,94,0.12)" stroke={C.green} />
            <text x={69} y={6} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={17} fill={C.green}>MATCHED ✓</text>
          </g>
        )}
      </SVG>
      <Tag text="THE FIX" t={t} s={ws(103)} color={C.green} />
      <Callout ax={sx - 90} ay={sy + 4} lx={130} ly={250} text="KICK HARD" t={t} s={ws(104)} color={C.white} until={ws(114)} />
      <Callout ax={sx} ay={sy - 10} lx={180} ly={240} text="FEEL THE LIFT" t={t} s={ws(114)} color={C.sky} until={ws(117)} />
      <Pill x={140} y={240} text="STROKE 1" t={t} s={ws(118)} color={C.white} />
      <Pill x={140} y={290} text="STROKE 2" t={t} s={ws(119)} color={C.white} />
      <Callout ax={sx + 20} ay={sy} lx={580} ly={250} text="DROP IN" t={t} s={ws(122)} color={C.green} />
    </Stage>
  );
};

/* ---------------- Scene 7: body = planing hull ---------------- */
export const Scene7: React.FC<{t: number}> = ({t}) => {
  const ghost = prog(t, ws(127), 0.35) * (1 - prog(t, ws(132) + 0.3, 0.4));
  const chest = prog(t, ws(133), 0.25);
  const arm = interpolate(t, [ws(137), ws(137) + 0.35], [0.15, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: EASE});
  const knee = interpolate(t, [ws(140), ws(140) + 0.35], [45, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: EASE});
  const cx = 380, cy = 330, sc = 2.3;
  const water = cy + 32;
  const flow = (t * 300) % 60;
  return (
    <Stage t={t} s={B.s7} e={B.s7b} push={0.05}>
      <SVG>
        <rect x={-20} y={water} width={760} height={300} fill="url(#waterg)" />
        <line x1={-20} y1={water} x2={740} y2={water} stroke={C.sky} strokeWidth={2.5} />
        {Array.from({length: 14}).map((_, i) => (
          <line key={i} x1={i * 60 - flow} y1={water + 20 + (i % 3) * 18} x2={i * 60 - flow + 28} y2={water + 20 + (i % 3) * 18} stroke="rgba(255,255,255,0.25)" strokeWidth={2} strokeLinecap="round" />
        ))}
        {/* spray off the chest */}
        {Array.from({length: 8}).map((_, i) => {
          const a = ((t * 2 + i / 8) % 1);
          return <circle key={i} cx={cx + 40 - a * 260} cy={water - 4 - Math.sin(a * Math.PI) * 30} r={3 + (i % 3)} fill="#cfe5ff" opacity={(1 - a) * 0.8} />;
        })}
        {ghost > 0 && (
          <path d={`M ${cx - 300} ${cy + 26} Q ${cx - 300} ${cy + 6} ${cx - 200} ${cy + 4} L ${cx + 150} ${cy + 4} Q ${cx + 250} ${cy + 8} ${cx + 270} ${cy + 26} Q ${cx + 250} ${cy + 40} ${cx + 150} ${cy + 44} L ${cx - 200} ${cy + 44} Q ${cx - 300} ${cy + 44} ${cx - 300} ${cy + 26} Z`} fill="none" stroke={C.box} strokeWidth={2.5} strokeDasharray="10 7" opacity={ghost} />
        )}
        <Swimmer x={cx} y={cy} scale={sc} t={t} kick={0.12} armFwd={arm} knee={knee} chestGlow={chest} glow={prog(t, ws(132), 0.3)} />
      </SVG>
      <Tag text="BODY = BOARD" t={t} s={ws(132)} color={C.sky} />
      <Callout ax={cx + 10} ay={cy + 28} lx={300} ly={520} text="CHEST = HULL" t={t} s={ws(134)} color={C.sky} />
      <Callout ax={cx + 190} ay={cy - 8} lx={560} ly={170} text="ONE ARM FORWARD" t={t} s={ws(137)} color={C.white} />
      <Callout ax={cx - 250} ay={cy} lx={150} ly={170} text="LEGS LONG" t={t} s={ws(140)} color={C.white} />
    </Stage>
  );
};

/* ---------------- Scene 7b: trim across the face ---------------- */
export const Scene7b: React.FC<{t: number}> = ({t}) => {
  const p = lin(t, ws(143), B.s8, 0, 1);
  const lean = prog(t, ws(142), 0.3);
  const rx = 230 + 360 * EASE(p);
  const ry = 330 + 20 * Math.sin(p * Math.PI * 1.5);
  const lipFn = (x: number) => 150 + 20 * Math.sin(x / 90 + t * 1.2) + (x < 220 ? (220 - x) * 0.25 : 0);
  let trail = '';
  for (let i = 0; i <= 40; i++) {
    const q = (i / 40) * p;
    const x = 230 + 360 * EASE(q);
    const y = 330 + 20 * Math.sin(q * Math.PI * 1.5);
    trail += `${i === 0 ? 'M' : 'L'} ${x} ${y + 18} `;
  }
  return (
    <Stage t={t} s={B.s7b} e={B.s8} push={0.06} drift={-10}>
      <SVG>
        <path d={`M -20 520 L -20 ${lipFn(-20)} ${Array.from({length: 40}).map((_, i) => `L ${-20 + i * 20} ${lipFn(-20 + i * 20).toFixed(1)}`).join(' ')} L 760 520 Z`} fill="url(#faceg)" />
        <path d={Array.from({length: 40}).map((_, i) => `${i ? 'L' : 'M'} ${-20 + i * 20} ${lipFn(-20 + i * 20).toFixed(1)}`).join(' ')} stroke="#bfdbfe" strokeWidth={3} fill="none" />
        <rect x={-20} y={520} width={760} height={140} fill="#0d2742" />
        {Array.from({length: 22}).map((_, i) => (
          <circle key={i} cx={(i * 37) % 210} cy={200 + ((i * 53) % 300)} r={10 + (i % 4) * 6 + Math.sin(t * 5 + i) * 3} fill="#e2e8f0" opacity={0.55} />
        ))}
        <path d={trail} stroke="#e0f2fe" strokeWidth={4} fill="none" strokeDasharray="2 10" strokeLinecap="round" opacity={0.9} />
        <Swimmer x={rx} y={ry} rot={-8 * lean} scale={0.9} t={t} kick={0.4} armFwd={1} glow={1} />
      </SVG>
      <Tag text="TRIM" t={t} s={ws(142)} color={C.sky} />
      <Pill x={105} y={570} text="WHITEWATER" t={t} s={ws(143)} color={C.dim} size={16} />
      <Callout ax={rx} ay={ry - 18} lx={rx > 400 ? 330 : 470} ly={240} text="LEAN" t={t} s={ws(142)} color={C.white} until={ws(144)} />
      <Callout ax={560} ay={lipFn(560) + 120} lx={560} ly={600} text="OPEN FACE →" t={t} s={ws(147)} color={C.green} />
    </Stage>
  );
};

/* ---------------- Scene 8: gear ---------------- */
export const Scene8: React.FC<{t: number}> = ({t}) => {
  const c1 = pop(t, ws(150));
  const c2 = pop(t, ws(153));
  const card = (x: number, s: number, title: string, children: React.ReactNode) => (
    <g transform={`translate(${x},300) scale(${s})`}>
      <rect x={-140} y={-170} width={280} height={340} rx={16} fill={C.card} stroke={C.hair} />
      <rect x={-140} y={-170} width={280} height={36} rx={16} fill="#1c1c1c" />
      <circle cx={-118} cy={-152} r={5} fill="#ff5f57" />
      <circle cx={-100} cy={-152} r={5} fill="#febc2e" />
      <circle cx={-82} cy={-152} r={5} fill="#28c840" />
      <text x={0} y={130} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={20} fill={C.white}>{title}</text>
      {children}
    </g>
  );
  const fl = Math.sin(t * 10) * 10;
  return (
    <Stage t={t} s={B.s8} e={B.s9} push={0.04}>
      <SVG>
        {c1 > 0 && card(190, c1, 'HAND PLANE', (
          <g transform={`translate(0,${-10 + Math.sin(t * 3) * 4})`}>
            <path d="M -90 30 Q -90 0 -50 -4 L 60 -8 Q 100 -6 100 20 Q 96 44 60 44 L -50 44 Q -90 44 -90 30 Z" fill={C.blue} stroke="#93c5fd" strokeWidth={2} />
            <rect x={-40} y={-30} width={70} height={30} rx={8} fill="none" stroke="#cbd5e1" strokeWidth={3} />
            <path d="M -50 -26 Q -10 -70 50 -40 L 60 -20 L -40 -12 Z" fill="#e5e7eb" />
          </g>
        ))}
        {c2 > 0 && card(530, c2, 'FINS', (
          <g transform="translate(0,-10)">
            {[-40, 40].map((dx, i) => (
              <g key={dx} transform={`translate(${dx},0) rotate(${i ? fl : -fl})`}>
                <rect x={-14} y={-60} width={28} height={40} rx={10} fill="#e5e7eb" />
                <path d="M -16 -24 L 16 -24 L 30 60 Q 0 72 -30 60 Z" fill={C.mag} opacity={0.9} />
              </g>
            ))}
          </g>
        ))}
      </SVG>
      <Tag text="OPTIONAL GEAR" t={t} s={ws(150)} color={C.sky} />
      <Pill x={190} y={560} text="+ LIFT" t={t} s={ws(155)} color={C.green} size={24} />
      <Pill x={530} y={560} text="+ SPEED" t={t} s={ws(157)} color={C.green} size={24} />
    </Stage>
  );
};

/* ---------------- Scene 9: history ---------------- */
export const Scene9: React.FC<{t: number}> = ({t}) => {
  const line = prog(t, ws(158), 1.6);
  const badge = pop(t, ws(170));
  const ring = (t - ws(170)) * 1.6;
  return (
    <Stage t={t} s={B.s9} e={B.s10} push={0.05}>
      <SVG>
        {/* island + waves */}
        <g opacity={prog(t, ws(158), 0.4)} transform="translate(160,250)">
          <path d="M -90 40 Q -40 -50 10 -20 Q 50 -70 100 40 Z" fill="#1f2a1f" stroke="#3f5a3f" strokeWidth={2} />
          <path d="M -120 46 Q -90 36 -60 46 T 0 46 T 60 46 T 120 46" stroke={C.sky} strokeWidth={2.5} fill="none" />
          <g transform="translate(40,-34)">
            <path d="M 0 0 L 0 -40" stroke="#6b8f5e" strokeWidth={4} />
            <path d="M 0 -40 Q -20 -44 -30 -30 M 0 -40 Q 20 -46 30 -30 M 0 -40 Q -6 -56 -22 -58 M 0 -40 Q 8 -58 24 -56" stroke="#6b8f5e" strokeWidth={4} fill="none" />
          </g>
        </g>
        <line x1={80} y1={400} x2={80 + 560 * line} y2={400} stroke={C.box} strokeWidth={3} />
        {[0, 0.33, 0.66, 1].map((q, i) => (
          <circle key={i} cx={80 + 560 * q} cy={400} r={line >= q ? 8 * pop(t, ws(158) + q * 1.6) : 0} fill={i === 3 ? C.green : C.sky} />
        ))}
        <text x={80} y={440} fontFamily={MONO} fontSize={16} fontWeight={700} fill={C.dim}>CENTURIES AGO</text>
        <text x={640} y={440} textAnchor="end" fontFamily={MONO} fontSize={16} fontWeight={700} fill={line > 0.95 ? C.green : '#333'}>TODAY</text>
        {badge > 0 &&
          [0, 1, 2].map((n) => {
            const r = ((ring + n * 0.33) % 1) * 160;
            return <circle key={n} cx={480} cy={230} r={60 + r} fill="none" stroke={C.sky} strokeOpacity={0.5 * (1 - r / 160)} strokeWidth={2} />;
          })}
        {badge > 0 && (
          <g transform={`translate(480,230) scale(${badge})`}>
            <circle r={78} fill="#0f1a2a" stroke={C.sky} strokeWidth={3} />
            <text y={-6} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={30} fill="#fff">PUREST</text>
            <text y={24} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={14} fill={C.sky}>WAVE RIDING</text>
          </g>
        )}
      </SVG>
      <Tag text="HISTORY" t={t} s={ws(158)} color={C.sky} />
      <Pill x={160} y={140} text="ANCIENT HAWAIʻI" t={t} s={ws(159)} color={C.white} />
      <Pill x={420} y={520} text="RIDDEN FOR CENTURIES" t={t} s={ws(163)} color={C.sky} />
    </Stage>
  );
};

/* ---------------- Scene 10: CTA ---------------- */
export const Scene10: React.FC<{t: number}> = ({t}) => {
  const draw = prog(t, B.s10, 0.8);
  const fn = (x: number) => 250 + 40 * Math.sin(x / 70 - t * 3);
  const sx = 360;
  const btn = pop(t, ws(176));
  const cur = prog(t, ws(176) + 0.2, 0.5);
  const click = t > ws(177) + 0.1 ? prog(t, ws(177) + 0.1, 0.4) : 0;
  const press = t > ws(177) + 0.1 && t < ws(177) + 0.25 ? 0.95 : 1;
  return (
    <Stage t={t} s={B.s10} e={B.end} push={0.04}>
      <SVG>
        <path d={linePath(fn, -20, -20 + 760 * draw, 6)} stroke={C.mag} strokeWidth={4} fill="none" filter="url(#glow2)" />
        <Swimmer x={sx} y={fn(sx) - 12} rot={slopeDeg(fn, sx)} scale={1.2} t={t} kick={0.3} glow={1} />
        {btn > 0 && (
          <g transform={`translate(360,480) scale(${btn * press})`}>
            <rect x={-190} y={-42} width={380} height={84} rx={42} fill={C.box} />
            <text x={0} y={12} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={34} fill="#fff">+ Follow for more</text>
          </g>
        )}
        {click > 0 && <circle cx={420} cy={490} r={20 + 60 * click} fill="none" stroke="#fff" strokeOpacity={1 - click} strokeWidth={3} />}
        {cur > 0 && (
          <g transform={`translate(${600 - 180 * cur},${640 - 150 * cur})`}>
            <path d="M 0 0 L 0 34 L 9 26 L 16 42 L 22 39 L 15 24 L 27 24 Z" fill="#fff" stroke="#000" strokeWidth={1.5} />
          </g>
        )}
      </SVG>
      <Callout ax={sx + 10} ay={fn(sx) - 14} lx={170} ly={120} text="YOU" t={t} s={ws(172)} color={C.white} />
      <Callout ax={560} ay={fn(560)} lx={580} ly={120} text="MOVING ENERGY" t={t} s={ws(174)} color={C.mag} />
    </Stage>
  );
};
