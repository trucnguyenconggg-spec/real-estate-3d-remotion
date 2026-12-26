import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
// Ensure MapLibre GL JS v5/v6 WebGL2 + 3D AWS Terrain renders reliably on headless Linux
Config.setChromiumOpenGlRenderer("swangle");
Config.setConcurrency(4);
