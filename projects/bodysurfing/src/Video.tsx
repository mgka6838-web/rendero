import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {C, useT} from './lib';
import {Captions} from './Captions';
import {Robot} from './Robot';
import {Scene1, Scene2, Scene3, Scene4, Scene5, Scene6, Scene7, Scene7b, Scene8, Scene9, Scene10} from './Scenes';

const Bg: React.FC = () => {
  const f = useCurrentFrame();
  const off = (f * 0.4) % 40;
  return (
    <AbsoluteFill style={{background: C.bg}}>
      <AbsoluteFill style={{
        backgroundImage: `linear-gradient(${C.grid} 1px, transparent 1px), linear-gradient(90deg, ${C.grid} 1px, transparent 1px)`,
        backgroundSize: '40px 40px', backgroundPosition: `${-off}px ${off * 0.5}px`,
      }} />
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 45%, rgba(59,130,246,0.06) 0%, rgba(0,0,0,0) 55%), radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.55) 100%)'}} />
    </AbsoluteFill>
  );
};

export const Video: React.FC = () => {
  const t = useT();
  return (
    <AbsoluteFill style={{background: C.bg, overflow: 'hidden'}}>
      <Bg />
      <Scene1 t={t} /><Scene2 t={t} /><Scene3 t={t} /><Scene4 t={t} /><Scene5 t={t} />
      <Scene6 t={t} /><Scene7 t={t} /><Scene7b t={t} /><Scene8 t={t} /><Scene9 t={t} /><Scene10 t={t} />
      <div style={{position: 'absolute', left: 0, top: 800, width: 720, height: 140, background: 'linear-gradient(rgba(15,15,15,0) 0%, rgba(15,15,15,0.92) 75%, #0F0F0F 100%)'}} />
      <Robot />
      <Captions />
    </AbsoluteFill>
  );
};
