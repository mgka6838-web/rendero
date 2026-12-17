import React from 'react';
import {Composition} from 'remotion';
import {Video} from './Video';
export const DURATION = 1926;
export const Root: React.FC = () => (
  <Composition id="BodysurfingV3" component={Video} durationInFrames={DURATION} fps={30} width={720} height={1280} />
);
