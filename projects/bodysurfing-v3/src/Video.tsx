import React from 'react';
import {AbsoluteFill} from 'remotion';
import {C} from './lib';
import {Captions} from './Captions';
import {Stage3D} from './Stage3D';
import {Overlays} from './Overlays';
import {Hud} from './hud';
import {Blob} from './Blob';
export const Video: React.FC = () => (
  <AbsoluteFill style={{background: C.bg, overflow: 'hidden'}}>
    <Stage3D />
    <Overlays />
    <Hud />
    <Blob />
    <Captions />
  </AbsoluteFill>
);
