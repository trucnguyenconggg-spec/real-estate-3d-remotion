#!/usr/bin/env node
/**
 * Multi-video Energetic Reels TTS + FFmpeg Silence Removal + Duration Auto-Sync
 *
 * 1. Reads `narration` segments from the selected config JSON (e.g. configs/ganh-da-dia.json).
 * 2. Synthesizes voiceover via `edge-tts` using default male voice `vi-VN-NamMinhNeural`
 *    at `--rate=+12%` (energetic 2-3s Reels pacing while keeping warm chest tone).
 * 3. Applies FFmpeg `silenceremove` to strip overly long robotic dead pauses while keeping
 *    clean natural breath gaps (0.16-0.22s), plus broadcast vocal EQ & loudness normalization.
 * 4. Measures exact final MP3 duration with `ffprobe` to sync `durationInSeconds` and
 *    `durationInFrames` into `out/render-props.json`.
 * 5. Writes `out/caption.txt` from `config.captionPost` (if present) so TikTok/Reels/Telegram
 *    always receives a ready-to-post caption.
 *
 * Usage:
 *   node scripts/generate-tts.mjs --config configs/ganh-da-dia.json --voice vi-VN-NamMinhNeural --rate=+12% --force
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_VOICE = "vi-VN-NamMinhNeural";
const DEFAULT_RATE = "+12%";

function parseArgs(argv) {
  const args = {
    config: "configs/ganh-da-dia.json",
    voice: "",
    rate: DEFAULT_RATE,
    // Add 1.8s (~54 frames @ 30fps, within 45-60 frames) lingering breathing tail after voiceover ends
    paddingSec: 1.8,
    propsOut: "out/render-props.json",
    captionOut: "out/caption.txt",
    force: false,
    skipTts: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--config" && argv[i + 1]) {
      args.config = argv[++i];
    } else if (token.startsWith("--config=")) {
      args.config = token.slice("--config=".length);
    } else if (token === "--voice" && argv[i + 1]) {
      args.voice = argv[++i];
    } else if (token.startsWith("--voice=")) {
      args.voice = token.slice("--voice=".length);
    } else if (token === "--rate" && argv[i + 1]) {
      args.rate = argv[++i];
    } else if (token.startsWith("--rate=")) {
      args.rate = token.slice("--rate=".length);
    } else if (token === "--padding-sec" && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (Number.isFinite(parsed) && parsed >= 0) args.paddingSec = parsed;
    } else if (token === "--props-out" && argv[i + 1]) {
      args.propsOut = argv[++i];
    } else if (token === "--caption-out" && argv[i + 1]) {
      args.captionOut = argv[++i];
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

function extractNarrationSegments(narration, baseRate) {
  if (!narration) return [];
  if (typeof narration === "string") {
    const text = cleanLine(narration);
    return text
      ? [{ id: "full", phase: "waypoint", text, rate: baseRate, pauseAfterSec: 0 }]
      : [];
  }
  if (!Array.isArray(narration)) return [];

  // Natural emotional breathing pauses between cinematic narration segments
  const phaseDefaults = {
    hook: { pauseAfterSec: 0.36 },
    waypoint: { pauseAfterSec: 0.38 },
    outro: { pauseAfterSec: 0 },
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
        rate: prosody.rate ?? baseRate,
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
  return Math.max(0.85, Math.min(1.28, 1 + pct / 100));
}

/**
 * Runs edge-tts with native `--rate` (e.g. `--rate=+12%`).
 * If Microsoft rejects `--rate` transiently, retries cleanly without `--rate`
 * and signals the caller to apply equivalent `atempo` locally in ffmpeg.
 */
function runEdgeTtsSingle({ text, voice, rate, outPath }) {
  const tmpTxt = `${outPath}.txt`;
  fs.writeFileSync(tmpTxt, text, "utf8");

  const useNativeRate = Boolean(rate && rate !== "+0%");

  try {
    let lastErr = null;
    for (let attempt = 1; attempt <= 4; attempt++) {
      // Attempts 1-2 use native edge-tts --rate=+12%; attempts 3-4 fall back to neutral + ffmpeg atempo
      const tryNativeRate = useNativeRate && attempt <= 2;
      const cliArgs = [
        "--voice",
        voice,
        ...(tryNativeRate ? [`--rate=${rate}`] : []),
        "--file",
        tmpTxt,
        "--write-media",
        outPath,
      ];
      try {
        execEdgeTtsCli(cliArgs);
        if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
          return { appliedNativeRate: tryNativeRate };
        }
      } catch (err) {
        lastErr = err;
        const backoff = attempt * 1500;
        console.warn(
          `[generate-tts] edge-tts attempt ${attempt}/4 (${tryNativeRate ? `rate=${rate}` : "neutral fallback"}) failed; retrying in ${backoff}ms...`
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

function synthesizeEnergeticVoiceover({ segments, voice, outPath }) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "remotion-tts-"));
  const segmentTimings = [];

  try {
    const cleanedPaths = [];
    let cursorSec = 0;

    segments.forEach((seg, idx) => {
      if (idx > 0) {
        sleepMs(950);
      }
      const rawMp3 = path.join(tmpDir, `raw-${idx}.mp3`);
      const cleanWav = path.join(tmpDir, `clean-${idx}.wav`);
      const tempo = parseRateToTempo(seg.rate);

      console.log(
        `[generate-tts] Beat ${idx + 1}/${segments.length} (${seg.id}) rate=${seg.rate}: "${seg.text}"`
      );
      const { appliedNativeRate } = runEdgeTtsSingle({
        text: seg.text,
        voice,
        rate: seg.rate,
        outPath: rawMp3,
      });

      // Only trim excessively long silences (> 0.7s) to keep natural emotional breathing between phrases
      const filters = [
        "aresample=48000",
        "aformat=sample_fmts=fltp:channel_layouts=stereo",
      ];
      if (!appliedNativeRate && Math.abs(tempo - 1.0) > 0.005) {
        filters.push(`atempo=${tempo.toFixed(3)}`);
      }
      filters.push(
        "silenceremove=start_periods=1:start_duration=0.05:start_threshold=-42dB:stop_periods=-1:stop_duration=0.7:stop_threshold=-42dB"
      );

      execFileSync(
        "ffmpeg",
        [
          "-y",
          "-v",
          "error",
          "-i",
          rawMp3,
          "-af",
          filters.join(","),
          "-ar",
          "48000",
          "-ac",
          "2",
          cleanWav,
        ],
        { stdio: "inherit" }
      );

      const cleanDur = probeAudioDurationSec(cleanWav);
      const startSec = Number(cursorSec.toFixed(2));
      const endSec = Number((cursorSec + cleanDur).toFixed(2));
      segmentTimings.push({ id: seg.id, phase: seg.phase, startSec, endSec });

      cleanedPaths.push({ wav: cleanWav, pauseAfterSec: Math.max(0, seg.pauseAfterSec) });
      cursorSec += cleanDur + Math.max(0, seg.pauseAfterSec);
    });

    const inputArgs = [];
    const filterParts = [];
    cleanedPaths.forEach((entry, idx) => {
      inputArgs.push("-i", entry.wav);
      const pad =
        entry.pauseAfterSec > 0.01
          ? `apad=pad_dur=${entry.pauseAfterSec.toFixed(3)}`
          : "anull";
      filterParts.push(`[${idx}:a]${pad}[s${idx}]`);
    });

    const concatInputs = cleanedPaths.map((_, idx) => `[s${idx}]`).join("");
    const filterComplex = [
      ...filterParts,
      `${concatInputs}concat=n=${cleanedPaths.length}:v=0:a=1[joined]`,
      // Warm broadcast male vocal mastering: clean low-cut, chest warmth, crisp presence, -15 LUFS
      `[joined]highpass=f=85,equalizer=f=220:t=q:w=1.2:g=1.6,equalizer=f=3200:t=q:w=1.5:g=2.4,acompressor=threshold=-20dB:ratio=2.4:attack=8:release=100,loudnorm=I=-15:TP=-1.5:LRA=8[out]`,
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

function writeCaptionFileIfAvailable(config, captionOutAbs) {
  const post = config.captionPost;
  const hook = post?.hook || config.hook?.title || config.title || "";
  const description =
    post?.description || config.subtitle || config.outro?.question || "";
  const hashtags =
    Array.isArray(post?.hashtags) && post.hashtags.length > 0
      ? post.hashtags
      : ["#PhuYen", "#BoPhoVePhuYen", "#DuLichPhuYen", "#ReelsVietNam"];

  const formattedTags = hashtags
    .map((t) => (String(t).startsWith("#") ? String(t).trim() : `#${String(t).trim()}`))
    .filter((t) => t.length > 1)
    .join(" ");

  const content = [hook.trim(), "", description.trim(), "", formattedTags]
    .join("\n")
    .trim();

  if (content) {
    fs.mkdirSync(path.dirname(captionOutAbs), { recursive: true });
    fs.writeFileSync(captionOutAbs, `${content}\n`, "utf8");
    console.log(`[generate-tts] Wrote caption -> ${captionOutAbs}`);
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
  const fallbackDurationSec = Number(config.video?.durationInSeconds) || 28;
  const chosenVoice = args.voice || config.audio?.voice || DEFAULT_VOICE;
  const chosenRate = args.rate || config.audio?.rate || DEFAULT_RATE;

  const voiceoverRel = (
    config.audio?.voiceover ||
    config.audio?.voiceoverPath ||
    `audio/${configId}-vo.mp3`
  ).replace(/^\.?\//, "");

  const voiceoverAbs = path.resolve(cwd, "public", voiceoverRel);
  const segments = extractNarrationSegments(config.narration, chosenRate);

  let generated = false;
  let segmentTimings = [];

  if (!args.skipTts && segments.length > 0) {
    const existsAndNonEmpty =
      fs.existsSync(voiceoverAbs) && fs.statSync(voiceoverAbs).size > 0;

    if (!existsAndNonEmpty || args.force) {
      fs.mkdirSync(path.dirname(voiceoverAbs), { recursive: true });
      console.log(
        `[generate-tts] Synthesizing energetic Reels voiceover (${chosenVoice}, rate=${chosenRate}, ${segments.length} beats, ffmpeg silenceremove) -> public/${voiceoverRel}`
      );
      segmentTimings = synthesizeEnergeticVoiceover({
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

  // Ensure natural ocean-waves ambient fallback exists if configured and missing
  const ambientTrackRel = (
    config.audio?.ambientTrack || "audio/ocean-waves.mp3"
  ).replace(/^\.?\//, "");
  const ambientTrackAbs = path.resolve(cwd, "public", ambientTrackRel);
  if (!fs.existsSync(ambientTrackAbs) || fs.statSync(ambientTrackAbs).size === 0) {
    try {
      fs.mkdirSync(path.dirname(ambientTrackAbs), { recursive: true });
      execFileSync(
        "ffmpeg",
        [
          "-y",
          "-v",
          "error",
          "-f",
          "lavfi",
          "-i",
          "anoisesrc=color=pink:sample_rate=48000:duration=45",
          "-af",
          "lowpass=f=480,highpass=f=65,tremolo=f=0.14:d=0.62,aecho=0.8:0.7:140|260:0.35|0.22,volume=0.85,afade=t=in:st=0:d=1.5,afade=t=out:st=43.5:d=1.5",
          "-ar",
          "48000",
          "-ac",
          "2",
          "-b:a",
          "128k",
          ambientTrackAbs,
        ],
        { stdio: "inherit" }
      );
      console.log(`[generate-tts] Synthesized ocean ambient fallback -> public/${ambientTrackRel}`);
    } catch (err) {
      console.warn(`[generate-tts] Optional ocean ambient fallback skipped: ${err.message}`);
    }
  }

  // Always ensure out/caption.txt is ready for TikTok/Reels/Telegram
  const captionOutAbs = path.resolve(cwd, args.captionOut);
  if (!fs.existsSync(captionOutAbs) || config.captionPost) {
    writeCaptionFileIfAvailable(config, captionOutAbs);
  }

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
    caption_file: args.captionOut,
    tts_generated: String(generated),
  });

  console.log(`[generate-tts] Wrote Remotion props -> ${args.propsOut}`);
  console.log(JSON.stringify(propsPayload, null, 2));
}

main();
