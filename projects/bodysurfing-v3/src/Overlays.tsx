// v3: only screen-space post effects remain here (DoF, zoom-through flash, vignette, caption scrim).
// Every label/prop moved to the lit 3D HUD layer (hud.tsx). Bottom scrim removed: the presenter roams the whole frame.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {FPS} from './lib';
import {shotAt, zoomFx, ws, EASE, clamp01} from './world';

const prog = (t: number, s: number, d = 0.3) => EASE(clamp01((t - s) / d));
const DOF_SHOTS = ['A3', 'H0', 'H1', 'I0', 'E2', 'G3', 'C1', 'J0'];

export const Overlays: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  const sh = shotAt(t);
  const dof = DOF_SHOTS.includes(sh.id) ? (sh.id === 'J0' ? 1.6 : 1) : 0;
  const z = zoomFx(t);
  const red = sh.id === 'F0' ? prog(t, ws(91), 0.3) : 0;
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
      {red > 0 && <div style={{position: 'absolute', inset: 0, background: `radial-gradient(ellipse 70% 55% at 50% 45%, rgba(239,68,68,0) 55%, rgba(239,68,68,${(0.22 + 0.06 * Math.sin(t * 8)) * red}) 100%)`}} />}
      <div style={{position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 80% 65% at 50% 50%, rgba(0,0,0,0) 58%, rgba(0,0,0,0.5) 100%)'}} />
      {/* readability scrim for the caption block only */}
      <div style={{position: 'absolute', left: 0, right: 0, top: 0, height: 250, background: 'linear-gradient(rgba(15,15,15,0.85) 0%, rgba(15,15,15,0.6) 65%, rgba(15,15,15,0) 100%)'}} />
    </>
  );
};
