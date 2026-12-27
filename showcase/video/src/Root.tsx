import React from 'react';
import { Composition } from 'remotion';
import { DompetKuDemo } from './DompetKuDemo';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="DompetKuDemo"
      component={DompetKuDemo}
      durationInFrames={1560}
      fps={30}
      width={1080}
      height={1920}
    />
  );
};
