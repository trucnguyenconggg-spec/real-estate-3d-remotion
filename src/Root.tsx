import React from "react";
import { Composition } from "remotion";
import { RealEstateComposition } from "./RealEstateComposition";
import { projectConfig } from "./types/config";

export const RemotionRoot: React.FC = () => {
  const { video } = projectConfig;
  const durationInFrames = Math.round(video.durationInSeconds * video.fps);

  return (
    <>
      <Composition
        id={video.id}
        component={RealEstateComposition}
        durationInFrames={durationInFrames}
        fps={video.fps}
        width={video.width}
        height={video.height}
        defaultProps={{
          config: projectConfig,
        }}
      />
    </>
  );
};
