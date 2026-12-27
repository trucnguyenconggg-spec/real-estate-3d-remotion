#!/usr/bin/env node
/**
 * Multi-video Expressive TTS + Duration Auto-Sync Script
 *
 * 1. Reads `narration` segments from the selected config JSON (e.g. configs/ganh-da-dia.json).
 * 2. Synthesizes each segment with per-beat expressive prosody (`rate`, `pitch`, `pauseAfterSec`)
 *    via `edge-tts` (vi-VN-HoaiMyNeural / vi-VN-NamMinhNeural), stitches them with natural
 *    breathing pauses, and applies warm studio vocal mastering via `ffmpeg`.
 * 3. Uses `ffprobe` to measure exact MP3 duration and writes synchronized
 *    `durationInSeconds` & `durationInFrames` into `out/render-props.json`.
 *
 * Usage:
 *   node scripts/generate-tts.mjs --config configs/ganh-da-dia.json --voice vi-VN-HoaiMyNeural --force
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function parseArgs(argv) {
  const args = {
    config: "configs/cu-lao-mai-nha.json",
    voice: "",
    rate: "+0%",
    pitch: "+0Hz",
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
    } else if (token === "--pitch" && argv[i + 1]) {
      args.pitch = argv[++i];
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

function cleanLine(raw) {
  const trimmed = String(raw || "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim();
  if (!trimmed) return "";
  return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function extractNarrationSegments(narration, defaultRate, defaultPitch) {
  if (!narration) return [];
  if (typeof narration === "string") {
    const text = cleanLine(narration);
    return text
      ? [{ id: "full", text, rate: defaultRate, pitch: defaultPitch, pauseAfterSec: 0 }]
      : [];
  }
  if (!Array.isArray(narration)) return [];

  // Default expressive prosody curves by story phase (rate + natural breathing pauses; pitch kept native for vi-VN neural voices)
  const phaseDefaults = {
    hook: { rate: "+3%", pitch: "+0Hz", pauseAfterSec: 0.42 },
    waypoint: { rate: "-2%", pitch: "+0Hz", pauseAfterSec: 0.48 },
    outro: { rate: "-4%", pitch: "+0Hz", pauseAfterSec: 0 },
  };

  return narration
    .map((item, idx) => {
      const text = cleanLine(typeof item === "string" ? item : item?.text || "");
      if (!text) return null;
      const phase = typeof item === "object" && item?.phase ? item.phase : "waypoint";
      const defaults = phaseDefaults[phase] || phaseDefaults.waypoint;
      const prosody = typeof item === "object" && item?.prosody ? item.prosody : {};
      const isLast = idx === narration.length - 1;
      return {
        id: (typeof item === "object" && item?.id) || `seg-${idx + 1}`,
        phase,
        text,
        rate: prosody.rate ?? defaults.rate ?? defaultRate,
        pitch: prosody.pitch ?? defaults.pitch ?? defaultPitch,
        pauseAfterSec:
          typeof prosody.pauseAfterSec === "number"
            ? prosody.pauseAfterSec
            : isLast
              ? 0
              : defaults.pauseAfterSec,
      };
    })
    .filter(Boolean);
}

function execEdgeTtsCli(cliArgs) {
  try {
    execFileSync("edge-tts", cliArgs, { stdio: "inherit" });
  } catch (primaryErr) {
    if (primaryErr && primaryErr.code === "ENOENT") {
      execFileSync("python3", ["-m", "edge_tts", ...cliArgs], {
        stdio: "inherit",
      });
    } else {
      throw primaryErr;
    }
  }
}

function sleepMs(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function parseRateToTempo(rate) {
  const m = String(rate || "+0%").match(/^([+-]?\d+(?:\.\d+)?)%$/);
  if (!m) return 1.0;
  const pct = Number(m[1]);
  if (!Number.isFinite(pct)) return 1.0;
  return Math.max(0.85, Math.min(1.18, 1 + pct / 100));
}

function runEdgeTtsSingle({ text, voice, outPath }) {
  const tmpTxt = `${outPath}.txt`;
  fs.writeFileSync(tmpTxt, text, "utf8");

  const cliArgs = ["--voice", voice, "--file", tmpTxt, "--write-media", outPath];

  try {
    let lastErr = null;
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        execEdgeTtsCli(cliArgs);
        if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
          return;
        }
      } catch (err) {
        lastErr = err;
        const backoff = attempt * 1800;
        console.warn(
          `[generate-tts] edge-tts attempt ${attempt}/4 failed; waiting ${backoff}ms before retry...`
        );
        sleepMs(backoff);
      }
    }
    throw lastErr || new Error("edge-tts failed after 4 attempts");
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

function synthesizeExpressiveVoiceover({ segments, voice, outPath }) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "remotion-tts-"));
  const segmentTimings = [];

  try {
    const inputArgs = [];
    const filterParts = [];
    let cursorSec = 0;

    segments.forEach((seg, idx) => {
      if (idx > 0) {
        // Polite pause between beats to avoid Microsoft edge-tts burst rate limiting
        sleepMs(1100);
      }
      const segMp3 = path.join(tmpDir, `seg-${idx}.mp3`);
      const tempo = parseRateToTempo(seg.rate);
      console.log(
        `[generate-tts] Beat ${idx + 1}/${segments.length} (${seg.id}) tempo=${tempo.toFixed(2)}x: "${seg.text}"`
      );
      runEdgeTtsSingle({
        text: seg.text,
        voice,
        outPath: segMp3,
      });

      const rawDur = probeAudioDurationSec(segMp3);
      const effectiveDur = rawDur / tempo;
      const startSec = Number(cursorSec.toFixed(2));
      const endSec = Number((cursorSec + effectiveDur).toFixed(2));
      segmentTimings.push({ id: seg.id, phase: seg.phase, startSec, endSec });

      inputArgs.push("-i", segMp3);
      const chain = [
        "aresample=48000",
        "aformat=sample_fmts=fltp:channel_layouts=stereo",
      ];
      if (Math.abs(tempo - 1.0) > 0.005) {
        chain.push(`atempo=${tempo.toFixed(3)}`);
      }
      if (seg.pauseAfterSec > 0.01) {
        chain.push(`apad=pad_dur=${seg.pauseAfterSec.toFixed(3)}`);
      }
      filterParts.push(`[${idx}:a]${chain.join(",")}[s${idx}]`);
      cursorSec += effectiveDur + Math.max(0, seg.pauseAfterSec);
    });

    const concatInputs = segments.map((_, idx) => `[s${idx}]`).join("");
    const filterComplex = [
      ...filterParts,
      `${concatInputs}concat=n=${segments.length}:v=0:a=1[joined]`,
      // Warm broadcast vocal mastering: crisp highs, warm chest resonance, gentle dynamics, -15 LUFS
      `[joined]highpass=f=85,equalizer=f=240:t=q:w=1.2:g=1.5,equalizer=f=3200:t=q:w=1.5:g=2.2,acompressor=threshold=-20dB:ratio=2.4:attack=10:release=110,loudnorm=I=-15:TP=-1.5:LRA=9[out]`,
    ].join(";");

    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-v",
        "error",
        ...inputArgs,
        "-filter_complex",
        filterComplex,
        "-map",
        "[out]",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-b:a",
        "192k",
        outPath,
      ],
      { stdio: "inherit" }
    );

    return segmentTimings;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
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
  const chosenVoice = args.voice || config.audio?.voice || "vi-VN-NamMinhNeural";

  const voiceoverRel = (
    config.audio?.voiceover ||
    config.audio?.voiceoverPath ||
    `audio/${configId}-vo.mp3`
  ).replace(/^\.?\//, "");

  const voiceoverAbs = path.resolve(cwd, "public", voiceoverRel);
  const segments = extractNarrationSegments(config.narration, args.rate, args.pitch);

  let generated = false;
  let segmentTimings = [];

  if (!args.skipTts && segments.length > 0) {
    const existsAndNonEmpty =
      fs.existsSync(voiceoverAbs) && fs.statSync(voiceoverAbs).size > 0;

    if (!existsAndNonEmpty || args.force) {
      fs.mkdirSync(path.dirname(voiceoverAbs), { recursive: true });
      console.log(
        `[generate-tts] Synthesizing expressive Vietnamese voiceover (${chosenVoice}, ${segments.length} beats) -> public/${voiceoverRel}`
      );
      segmentTimings = synthesizeExpressiveVoiceover({
        segments,
        voice: chosenVoice,
        outPath: voiceoverAbs,
      });
      generated = true;
    } else {
      console.log(
        `[generate-tts] Reusing existing voiceover file: public/${voiceoverRel}`
      );
    }
  } else if (segments.length === 0) {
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
      if (segmentTimings.length > 0) {
        console.log("[generate-tts] Per-beat timings:", JSON.stringify(segmentTimings));
      }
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
