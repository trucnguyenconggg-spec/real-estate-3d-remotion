#!/usr/bin/env node
/**
 * Multi-video TTS + Duration Auto-Sync Script
 *
 * 1. Reads `narration` lines from the selected config JSON (e.g. configs/cu-lao-mai-nha.json).
 * 2. Generates `public/audio/<id>-vo.mp3` via `edge-tts` (vi-VN-NamMinhNeural or vi-VN-HoaiMyNeural)
 *    if the file does not yet exist (or when `--force` is passed).
 * 3. Uses `ffprobe` to measure exact MP3 duration and outputs synchronized
 *    `durationInSeconds` and `durationInFrames` into a Remotion props JSON file
 *    (default: `out/render-props.json`) so narration is never truncated and has no awkward trailing silence.
 *
 * Usage:
 *   node scripts/generate-tts.mjs --config configs/cu-lao-mai-nha.json --voice vi-VN-NamMinhNeural
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const args = {
    config: "configs/cu-lao-mai-nha.json",
    voice: "vi-VN-NamMinhNeural",
    rate: "+0%",
    paddingSec: 1.2,
    propsOut: "out/render-props.json",
    force: false,
    skipTts: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--config" && argv[i + 1]) {
      args.config = argv[++i];
    } else if (token === "--voice" && argv[i + 1]) {
      args.voice = argv[++i];
    } else if (token === "--rate" && argv[i + 1]) {
      args.rate = argv[++i];
    } else if (token === "--padding-sec" && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (Number.isFinite(parsed) && parsed >= 0) args.paddingSec = parsed;
    } else if (token === "--props-out" && argv[i + 1]) {
      args.propsOut = argv[++i];
    } else if (token === "--force") {
      args.force = true;
    } else if (token === "--skip-tts") {
      args.skipTts = true;
    }
  }

  return args;
}

function extractNarrationText(narration) {
  if (!narration) return "";
  const cleanLine = (raw) => {
    const trimmed = String(raw || "")
      .normalize("NFC")
      .replace(/\s+/g, " ")
      .trim();
    if (!trimmed) return "";
    return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
  };
  if (typeof narration === "string") return cleanLine(narration);
  if (Array.isArray(narration)) {
    return narration
      .map((item) => cleanLine(typeof item === "string" ? item : item?.text || ""))
      .filter(Boolean)
      .join(" ");
  }
  return "";
}

function runEdgeTts({ text, voice, rate, outPath }) {
  const tmpTxt = `${outPath}.txt`;
  fs.writeFileSync(tmpTxt, text, "utf8");

  const cliArgs = [
    "--voice",
    voice,
    `--rate=${rate}`,
    "--file",
    tmpTxt,
    "--write-media",
    outPath,
  ];

  try {
    try {
      execFileSync("edge-tts", cliArgs, { stdio: "inherit" });
    } catch (primaryErr) {
      // Fallback to `python3 -m edge_tts` in case PATH doesn't include ~/.local/bin
      if (primaryErr && primaryErr.code === "ENOENT") {
        execFileSync("python3", ["-m", "edge_tts", ...cliArgs], {
          stdio: "inherit",
        });
      } else {
        throw primaryErr;
      }
    }
  } finally {
    if (fs.existsSync(tmpTxt)) {
      fs.unlinkSync(tmpTxt);
    }
  }
}

function probeAudioDurationSec(audioPath) {
  const raw = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      audioPath,
    ],
    { encoding: "utf8" }
  ).trim();

  const duration = Number(raw);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error(`ffprobe returned invalid duration "${raw}" for ${audioPath}`);
  }
  return duration;
}

function appendGithubOutputs(entries) {
  const ghOut = process.env.GITHUB_OUTPUT;
  if (!ghOut) return;
  const lines = Object.entries(entries).map(([k, v]) => `${k}=${v}`);
  fs.appendFileSync(ghOut, `${lines.join("\n")}\n`, "utf8");
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const normalizedConfigRel = args.config.trim().replace(/^\.?\//, "");
  const configAbs = path.resolve(cwd, normalizedConfigRel);

  if (!fs.existsSync(configAbs)) {
    console.error(`[generate-tts] Config file not found: ${configAbs}`);
    process.exit(1);
  }

  const config = JSON.parse(fs.readFileSync(configAbs, "utf8"));
  const configId =
    config.id || path.basename(normalizedConfigRel, path.extname(normalizedConfigRel));
  const fps = Number(config.video?.fps) || 30;
  const fallbackDurationSec = Number(config.video?.durationInSeconds) || 32;

  const voiceoverRel = (
    config.audio?.voiceover ||
    config.audio?.voiceoverPath ||
    `audio/${configId}-vo.mp3`
  ).replace(/^\.?\//, "");

  const voiceoverAbs = path.resolve(cwd, "public", voiceoverRel);
  const narrationText = extractNarrationText(config.narration);

  let generated = false;
  if (!args.skipTts && narrationText) {
    const existsAndNonEmpty =
      fs.existsSync(voiceoverAbs) && fs.statSync(voiceoverAbs).size > 0;

    if (!existsAndNonEmpty || args.force) {
      fs.mkdirSync(path.dirname(voiceoverAbs), { recursive: true });
      console.log(
        `[generate-tts] Generating Vietnamese voiceover (${args.voice}) -> public/${voiceoverRel}`
      );
      runEdgeTts({
        text: narrationText,
        voice: args.voice,
        rate: args.rate,
        outPath: voiceoverAbs,
      });
      generated = true;
    } else {
      console.log(
        `[generate-tts] Reusing existing voiceover file: public/${voiceoverRel}`
      );
    }
  } else if (!narrationText) {
    console.log(
      `[generate-tts] No narration array in ${normalizedConfigRel}; skipping edge-tts generation.`
    );
  }

  let audioDurationSec = null;
  let durationInSeconds = fallbackDurationSec;

  if (fs.existsSync(voiceoverAbs) && fs.statSync(voiceoverAbs).size > 0) {
    try {
      audioDurationSec = probeAudioDurationSec(voiceoverAbs);
      durationInSeconds = Number((audioDurationSec + args.paddingSec).toFixed(2));
      console.log(
        `[generate-tts] ffprobe measured ${audioDurationSec.toFixed(2)}s (+${args.paddingSec}s pad) -> durationInSeconds=${durationInSeconds}s`
      );
    } catch (err) {
      console.warn(
        `[generate-tts] Warning: ffprobe failed (${err.message}); falling back to config duration (${fallbackDurationSec}s).`
      );
    }
  }

  const durationInFrames = Math.ceil(durationInSeconds * fps);
  const propsPayload = {
    configFile: normalizedConfigRel,
    durationInSeconds,
    durationInFrames,
  };

  const propsOutAbs = path.resolve(cwd, args.propsOut);
  fs.mkdirSync(path.dirname(propsOutAbs), { recursive: true });
  fs.writeFileSync(propsOutAbs, `${JSON.stringify(propsPayload, null, 2)}\n`, "utf8");

  // Mirror config JSON into public/configs/ so Remotion's browser bundle can fetch dynamic configs
  const mirrorAbs = path.resolve(
    cwd,
    "public",
    "configs",
    path.basename(normalizedConfigRel)
  );
  fs.mkdirSync(path.dirname(mirrorAbs), { recursive: true });
  fs.copyFileSync(configAbs, mirrorAbs);

  const voiceoverExists =
    fs.existsSync(voiceoverAbs) && fs.statSync(voiceoverAbs).size > 0;

  appendGithubOutputs({
    config_id: configId,
    voiceover_file: voiceoverRel,
    voiceover_abs: voiceoverExists ? `public/${voiceoverRel}` : "",
    audio_duration_seconds: audioDurationSec ?? "",
    duration_seconds: durationInSeconds,
    duration_frames: durationInFrames,
    props_file: args.propsOut,
    tts_generated: String(generated),
  });

  console.log(`[generate-tts] Wrote Remotion props -> ${args.propsOut}`);
  console.log(JSON.stringify(propsPayload, null, 2));
}

main();
