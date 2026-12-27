import React from "react";
import {
  type CalculateMetadataFunction,
  Composition,
  getInputProps,
} from "remotion";
import {
  TravelRouteComposition,
  type TravelRouteCompositionProps,
} from "./TravelRouteComposition";
import {
  DEFAULT_CONFIG_FILE,
  resolveConfigAsync,
  resolveConfigSync,
} from "./utils/loadConfig";

const calculateTravelMetadata: CalculateMetadataFunction<
  TravelRouteCompositionProps
> = async ({ props }) => {
  const mergedInput = getInputProps() as
    | TravelRouteCompositionProps
    | undefined;
  const selectedFile =
    props.configFile || mergedInput?.configFile || DEFAULT_CONFIG_FILE;
  const resolvedConfig = await resolveConfigAsync(selectedFile, {
    fps: props.fps ?? mergedInput?.fps,
    durationInSeconds:
      props.durationInSeconds ?? mergedInput?.durationInSeconds,
    durationInFrames: props.durationInFrames ?? mergedInput?.durationInFrames,
  });
  const fps = resolvedConfig.video.fps;
  const durationInFrames = Math.max(
    180,
    Math.round(resolvedConfig.video.durationInSeconds * fps)
  );

  return {
    durationInFrames,
    fps,
    width: resolvedConfig.video.width,
    height: resolvedConfig.video.height,
    props: {
      ...props,
      configFile: selectedFile,
      config: resolvedConfig,
    },
  };
};

export const RemotionRoot: React.FC = () => {
  const rawInput = getInputProps() as TravelRouteCompositionProps | undefined;
  const initialConfigFile = rawInput?.configFile || DEFAULT_CONFIG_FILE;
  const initialConfig = resolveConfigSync(initialConfigFile, {
    fps: rawInput?.fps,
    durationInSeconds: rawInput?.durationInSeconds,
    durationInFrames: rawInput?.durationInFrames,
  });

  const { video } = initialConfig;
  const initialDurationInFrames = Math.max(
    180,
    Math.round(video.durationInSeconds * video.fps)
  );

  return (
    <>
      <Composition
        id={video.id}
        component={TravelRouteComposition}
        durationInFrames={initialDurationInFrames}
        fps={video.fps}
        width={video.width}
        height={video.height}
        defaultProps={{
          configFile: initialConfigFile,
          fps: rawInput?.fps,
          durationInSeconds: rawInput?.durationInSeconds,
          durationInFrames: rawInput?.durationInFrames,
        }}
        calculateMetadata={calculateTravelMetadata}
      />
    </>
  );
};
