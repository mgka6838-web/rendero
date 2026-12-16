import React from 'react';
import {C, SANS, W, prog, useT} from './lib';

type Chunk = {idx: number[]; start: number};
const chunks: Chunk[] = (() => {
  const out: Chunk[] = [];
  let cur: number[] = [];
  W.forEach((w, i) => {
    cur.push(i);
    const punct = /[.,?!]$/.test(w.text);
    if (punct || cur.length >= 3) {
      out.push({idx: cur, start: out.length === 0 ? 0 : W[cur[0]].start});
      cur = [];
    }
  });
  if (cur.length) out.push({idx: cur, start: W[cur[0]].start});
  return out;
})();

const clean = (s: string) => s.replace(/[.,!]$/, '');

const Handle: React.FC<{style: React.CSSProperties}> = ({style}) => (
  <div style={{position: 'absolute', width: 4, height: 4, background: C.box, ...style}} />
);

export const Captions: React.FC = () => {
  const t = useT();
  let ci = -1;
  for (let i = 0; i < chunks.length; i++) if (t >= chunks[i].start - 0.02) ci = i;
  if (ci < 0) ci = 0;
  if (ci < 0) return null;
  const ch = chunks[ci];
  const lastEnd = W[ch.idx[ch.idx.length - 1]].end;
  const next = chunks[ci + 1];
  // hide only if long silence after chunk (keep on screen otherwise)
  if (!next && t > lastEnd + 1.2) return null;
  let active = ch.idx[0];
  for (const i of ch.idx) if (t >= W[i].start - 0.02) active = i;
  const chars = ch.idx.map((i) => W[i].text).join(' ').length;
  const fs = chars > 20 ? 44 : chars > 14 ? 48 : 52;
  const p = ci === 0 && t < 0.1 ? 1 : prog(t, ch.start - 0.02, 0.16);
  return (
    <div style={{position: 'absolute', left: 40, right: 40, top: 70, height: 150, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
      <div style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: 18, rowGap: 6, transform: `scale(${0.94 + 0.06 * p})`, opacity: 0.4 + 0.6 * p}}>
        {ch.idx.map((i) => {
          const on = i === active;
          return (
            <span key={i} style={{position: 'relative', fontFamily: SANS, fontWeight: on ? 800 : 700, fontSize: fs, lineHeight: 1.15, color: on ? '#FFFFFF' : '#A8A8A8', letterSpacing: -0.5, padding: '0 2px'}}>
              {clean(W[i].text)}
              {on && (
                <div style={{position: 'absolute', left: -8, right: -8, top: -2, bottom: -2, border: `2px solid ${C.box}`}}>
                  <Handle style={{left: -3, top: -3}} />
                  <Handle style={{right: -3, top: -3}} />
                  <Handle style={{left: -3, bottom: -3}} />
                  <Handle style={{right: -3, bottom: -3}} />
                </div>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
};
