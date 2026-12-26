import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
// Ensure MapLibre GL JS v5 WebGL2 canvas renders reliably even in headless Linux environments
Config.setChromiumOpenGlRenderer("swangle");
Config.setConcurrency(2);
