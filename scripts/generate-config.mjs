#!/usr/bin/env node
/**
 * AI Multi-Video Config Generator (Gemini API)
 *
 * Reads:
 *   - Raw idea or rough script (`--topic` or env `TOPIC_OR_SCRIPT`)
 *   - `knowledge/phuyen_local_voice.txt`
 *   - `knowledge/cliche_blacklist.txt`
 *   - `knowledge/local-facts.md` (if present)
 *   - `configs/cu-lao-mai-nha.json` (reference schema)
 *
 * Calls Gemini API (`GEMINI_API_KEY`) to produce a validated schema-compliant JSON file
 * at `configs/auto-latest.json` (and mirrors it to `public/configs/auto-latest.json`
 * so Remotion loads it dynamically via `staticFile()`).
 *
 * Usage:
 *   GEMINI_API_KEY=... node scripts/generate-config.mjs --topic "Đi Bãi Xép ngắm biển buổi sáng..."
 */

import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const args = {
    topic: process.env.TOPIC_OR_SCRIPT || "",
    out: "configs/auto-latest.json",
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--topic" && argv[i + 1]) {
      args.topic = argv[++i];
    } else if (token === "--out" && argv[i + 1]) {
      args.out = argv[++i];
    } else if (token === "--model" && argv[i + 1]) {
      args.model = argv[++i];
    }
  }
  return args;
}

function readOptionalFile(absPath) {
  return fs.existsSync(absPath) ? fs.readFileSync(absPath, "utf8").trim() : "";
}

function loadBlacklist(absPath) {
  if (!fs.existsSync(absPath)) return [];
  return fs
    .readFileSync(absPath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
}

function listAvailableImages(cwd) {
  const imgDir = path.resolve(cwd, "public", "images");
  if (!fs.existsSync(imgDir)) return ["images/hon-yen.png"];
  const files = fs
    .readdirSync(imgDir)
    .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f))
    .map((f) => `images/${f}`);
  return files.length > 0 ? files : ["images/hon-yen.png"];
}

function extractJsonObject(rawText) {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Gemini response did not contain a valid JSON object.");
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

function findBlacklistedTerms(obj, blacklist) {
  const serialized = JSON.stringify(obj).toLowerCase();
  return blacklist.filter((term) => serialized.includes(term.toLowerCase()));
}

async function callGemini({ apiKey, model, systemInstruction, userPrompt }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature: 0.45,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 600)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || "")
    .join("\n")
    .trim();

  if (!text) {
    throw new Error("Gemini API returned empty content.");
  }
  return extractJsonObject(text);
}

function normalizeGeneratedConfig(raw, template, availableImages, outRel) {
  const configId = path.basename(outRel, path.extname(outRel));
  const imageSet = new Set(availableImages);
  const pickImage = (candidate, fallback) => {
    if (typeof candidate === "string" && imageSet.has(candidate)) {
      return candidate;
    }
    return imageSet.has(fallback) ? fallback : availableImages[0];
  };

  const rawWaypoints =
    Array.isArray(raw.waypoints) && raw.waypoints.length >= 2
      ? raw.waypoints
      : Array.isArray(raw.stops) && raw.stops.length >= 2
        ? raw.stops
        : template.waypoints;

  const fallbackColors = ["#38BDF8", "#34D399", "#F5C451", "#FB923C"];

  const waypoints = rawWaypoints.map((wp, idx) => {
    const ref = template.waypoints[idx % template.waypoints.length];
    const coords =
      Array.isArray(wp.coordinates) &&
      wp.coordinates.length === 2 &&
      Number.isFinite(Number(wp.coordinates[0])) &&
      Number.isFinite(Number(wp.coordinates[1]))
        ? [Number(wp.coordinates[0]), Number(wp.coordinates[1])]
        : ref.coordinates;

    return {
      id: typeof wp.id === "string" && wp.id.trim() ? wp.id.trim() : `stop-${idx + 1}`,
      order: idx + 1,
      legBadge:
        typeof wp.legBadge === "string" && wp.legBadge.trim()
          ? wp.legBadge.trim()
          : `CHẶNG ${idx + 1}`,
      name:
        typeof wp.name === "string" && wp.name.trim()
          ? wp.name.trim()
          : ref.name,
      shortName:
        typeof wp.shortName === "string" && wp.shortName.trim()
          ? wp.shortName.trim()
          : typeof wp.name === "string"
            ? wp.name.trim().slice(0, 22)
            : ref.shortName,
      time:
        typeof wp.time === "string" && wp.time.trim()
          ? wp.time.trim()
          : ref.time,
      km: Number.isFinite(Number(wp.km)) ? Number(wp.km) : idx * 4.5,
      caption:
        typeof wp.caption === "string" && wp.caption.trim()
          ? wp.caption.trim()
          : ref.caption,
      ...(typeof wp.tip === "string" && wp.tip.trim()
        ? { tip: wp.tip.trim() }
        : {}),
      coordinates: coords,
      routeWaypointIndex: idx,
      image: pickImage(wp.image, ref.image),
      imageCredit:
        typeof wp.imageCredit === "string" && wp.imageCredit.trim()
          ? wp.imageCredit.trim()
          : "Ảnh: Tư liệu Phú Yên",
      color:
        typeof wp.color === "string" && wp.color.startsWith("#")
          ? wp.color
          : fallbackColors[idx % fallbackColors.length],
      camera: {
        zoom: Number.isFinite(Number(wp.camera?.zoom))
          ? Number(wp.camera.zoom)
          : ref.camera.zoom,
        pitch: Number.isFinite(Number(wp.camera?.pitch))
          ? Math.min(68, Math.max(52, Number(wp.camera.pitch)))
          : 62,
        bearingStart: Number.isFinite(Number(wp.camera?.bearingStart))
          ? Number(wp.camera.bearingStart)
          : ref.camera.bearingStart,
        bearingEnd: Number.isFinite(Number(wp.camera?.bearingEnd))
          ? Number(wp.camera.bearingEnd)
          : ref.camera.bearingEnd,
      },
    };
  });

  // Build routeWaypoints with interpolated midpoints so spline curves smoothly between stops
  let routeWaypoints;
  if (
    Array.isArray(raw.routeWaypoints) &&
    raw.routeWaypoints.length >= waypoints.length &&
    raw.routeWaypoints.every(
      (pt) =>
        Array.isArray(pt) &&
        pt.length === 2 &&
        Number.isFinite(Number(pt[0])) &&
        Number.isFinite(Number(pt[1]))
    )
  ) {
    routeWaypoints = raw.routeWaypoints.map(([lat, lng]) => [
      Number(lat),
      Number(lng),
    ]);
    // Snap each waypoint's routeWaypointIndex to nearest index in routeWaypoints
    waypoints.forEach((wp, idx) => {
      const candidateIdx = Number(rawWaypoints[idx]?.routeWaypointIndex);
      if (
        Number.isInteger(candidateIdx) &&
        candidateIdx >= 0 &&
        candidateIdx < routeWaypoints.length
      ) {
        wp.routeWaypointIndex = candidateIdx;
      } else {
        wp.routeWaypointIndex = Math.round(
          (idx / Math.max(1, waypoints.length - 1)) * (routeWaypoints.length - 1)
        );
      }
    });
  } else {
    routeWaypoints = [];
    for (let i = 0; i < waypoints.length; i++) {
      waypoints[i].routeWaypointIndex = routeWaypoints.length;
      routeWaypoints.push(waypoints[i].coordinates);
      if (i < waypoints.length - 1) {
        const a = waypoints[i].coordinates;
        const b = waypoints[i + 1].coordinates;
        routeWaypoints.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      }
    }
  }

  const avgLat =
    waypoints.reduce((s, w) => s + w.coordinates[0], 0) / waypoints.length;
  const avgLng =
    waypoints.reduce((s, w) => s + w.coordinates[1], 0) / waypoints.length;

  const durationSec =
    Number.isFinite(Number(raw.video?.durationInSeconds)) &&
    Number(raw.video.durationInSeconds) >= 15
      ? Number(raw.video.durationInSeconds)
      : 32;

  const validVariants = new Set(["amber", "cyan", "white-outline", "red-pulse"]);
  const validAnims = new Set(["pop", "slide"]);

  const keywords =
    Array.isArray(raw.keywords) && raw.keywords.length > 0
      ? raw.keywords.map((kw, idx) => ({
          id: typeof kw.id === "string" && kw.id ? kw.id : `kw-${idx + 1}`,
          startSec: Number.isFinite(Number(kw.startSec))
            ? Number(kw.startSec)
            : idx * 4,
          endSec: Number.isFinite(Number(kw.endSec))
            ? Number(kw.endSec)
            : idx * 4 + 3.5,
          text: String(kw.text || "").trim().toUpperCase(),
          variant: validVariants.has(kw.variant) ? kw.variant : "cyan",
          animation: validAnims.has(kw.animation) ? kw.animation : "pop",
        }))
      : template.keywords;

  const narration =
    Array.isArray(raw.narration) && raw.narration.length > 0
      ? raw.narration.map((seg, idx) => ({
          id: typeof seg.id === "string" && seg.id ? seg.id : `seg-${idx + 1}`,
          phase:
            seg.phase === "hook" ||
            seg.phase === "waypoint" ||
            seg.phase === "outro"
              ? seg.phase
              : idx === 0
                ? "hook"
                : idx === raw.narration.length - 1
                  ? "outro"
                  : "waypoint",
          ...(Number.isInteger(seg.waypointIndex)
            ? { waypointIndex: seg.waypointIndex }
            : {}),
          text: String(seg.text || "").trim(),
        }))
      : template.narration;

  return {
    id: configId,
    title:
      typeof raw.title === "string" && raw.title.trim()
        ? raw.title.trim()
        : template.title,
    subtitle:
      typeof raw.subtitle === "string" && raw.subtitle.trim()
        ? raw.subtitle.trim()
        : template.subtitle,
    template: "tour-map",
    video: {
      id: "PhuYenTravelRouteV25",
      width: 1080,
      height: 1920,
      fps: 30,
      durationInSeconds: durationSec,
    },
    chrome: {
      topLeftLabel:
        typeof raw.chrome?.topLeftLabel === "string" &&
        raw.chrome.topLeftLabel.trim()
          ? raw.chrome.topLeftLabel.trim().toUpperCase()
          : "KHÁM PHÁ PHÚ YÊN",
      topRightLabel: "Bản đồ vệ tinh 3D",
    },
    hook: {
      visualType: "photo",
      durationSec: 3,
      image: pickImage(raw.hook?.image, "images/hon-yen.png"),
      imageCredit:
        typeof raw.hook?.imageCredit === "string" && raw.hook.imageCredit.trim()
          ? raw.hook.imageCredit.trim()
          : "Ảnh: Tư liệu vùng biển Phú Yên",
      eyebrow:
        typeof raw.hook?.eyebrow === "string" && raw.hook.eyebrow.trim()
          ? raw.hook.eyebrow.trim().toUpperCase()
          : "PHÚ YÊN • LỘ TRÌNH THỰC TẾ",
      title:
        typeof raw.hook?.title === "string" && raw.hook.title.trim()
          ? raw.hook.title.trim().toUpperCase()
          : template.hook.title,
      subtitle:
        typeof raw.hook?.subtitle === "string" && raw.hook.subtitle.trim()
          ? raw.hook.subtitle.trim()
          : template.hook.subtitle,
      note:
        typeof raw.hook?.note === "string" && raw.hook.note.trim()
          ? raw.hook.note.trim()
          : waypoints.map((w) => w.shortName).join(" → "),
    },
    outro: {
      badge:
        typeof raw.outro?.badge === "string" && raw.outro.badge.trim()
          ? raw.outro.badge.trim().toUpperCase()
          : "LƯU Ý CHUYẾN ĐI",
      question:
        typeof raw.outro?.question === "string" && raw.outro.question.trim()
          ? raw.outro.question.trim()
          : template.outro.question,
    },
    theme: template.theme,
    map: {
      ...template.map,
      overviewCenter:
        Array.isArray(raw.map?.overviewCenter) &&
        raw.map.overviewCenter.length === 2
          ? [Number(raw.map.overviewCenter[0]), Number(raw.map.overviewCenter[1])]
          : [Number(avgLat.toFixed(4)), Number(avgLng.toFixed(4))],
      overviewZoom: Number.isFinite(Number(raw.map?.overviewZoom))
        ? Number(raw.map.overviewZoom)
        : 12.0,
      outroCenter:
        Array.isArray(raw.map?.outroCenter) && raw.map.outroCenter.length === 2
          ? [Number(raw.map.outroCenter[0]), Number(raw.map.outroCenter[1])]
          : [Number(avgLat.toFixed(4)), Number(avgLng.toFixed(4))],
      outroZoom: Number.isFinite(Number(raw.map?.outroZoom))
        ? Number(raw.map.outroZoom)
        : 11.8,
    },
    routeWaypoints,
    waypoints,
    narration,
    keywords,
    audio: {
      enabled: true,
      voiceover: `audio/${configId}-vo.mp3`,
      bgm: "sfx/ambient-ocean.wav",
      voiceVolume: 1.0,
      bgmVolumeWhenVoice: 0.15,
      masterVolume: 0.92,
      ambientVolume: 0.24,
      sfx: {
        whooshDeep: "sfx/whoosh-deep.wav",
        popSoft: "sfx/pop-soft.wav",
        chimeWarm: "sfx/chime-warm.wav",
        ambientOcean: "sfx/ambient-ocean.wav",
      },
    },
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const topic = args.topic.trim();

  if (!topic) {
    console.error(
      "[generate-config] Missing topic/script input. Provide --topic or TOPIC_OR_SCRIPT."
    );
    process.exit(1);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error(
      "[generate-config] Missing GEMINI_API_KEY environment variable (configure it in GitHub Secrets)."
    );
    process.exit(1);
  }

  const voiceGuide = readOptionalFile(
    path.resolve(cwd, "knowledge", "phuyen_local_voice.txt")
  );
  const blacklist = loadBlacklist(
    path.resolve(cwd, "knowledge", "cliche_blacklist.txt")
  );
  const localFacts = readOptionalFile(
    path.resolve(cwd, "knowledge", "local-facts.md")
  );
  const templatePath = path.resolve(cwd, "configs", "cu-lao-mai-nha.json");
  const template = JSON.parse(fs.readFileSync(templatePath, "utf8"));
  const availableImages = listAvailableImages(cwd);

  const systemInstruction = `Bạn là biên tập viên video du lịch bản đồ 3D chuyên về Phú Yên.
Trả về DUY NHẤT một JSON hợp lệ theo đúng schema mẫu, không kèm markdown hay giải thích ngoài JSON.

QUY TẮC GIỌNG ĐỊA PHƯƠNG:
${voiceGuide}

KIẾN THỨC ĐỊA PHƯƠNG CHUẨN:
${localFacts}

DANH SÁCH TỪ CẤM TUYỆT ĐỐI KHÔNG ĐƯỢC XUẤT HIỆN TRONG BẤT KỲ TRƯỜNG NÀO:
${blacklist.map((w) => `- ${w}`).join("\n")}

QUY TẮC KỸ THUẬT BẮT BUỘC:
1. Mở đầu (hook) BẮT BUỘC dùng "visualType": "photo", "durationSec": 3.
2. Chỉ sử dụng ảnh có thật trong danh sách sau: ${availableImages.join(", ")}.
3. Mỗi câu trong mảng "narration" dài tối đa 15–18 chữ, ngắt dấu phẩy/chấm tự nhiên cho edge-tts, KHÔNG viết tắt đơn vị (viết "mười lăm phút", "cây số", không viết "15p", "km").
4. Mỗi mục trong mảng "keywords" chỉ 3–5 chữ súc tích, tách bạch với câu đọc narration.
5. "waypoints" gồm 2–4 điểm thực tế có tọa độ [lat, lng] chính xác, "routeWaypoints" đi mượt qua các điểm đó.
6. "video.id" luôn giữ là "PhuYenTravelRouteV25".`;

  const userPrompt = `Ý tưởng / kịch bản thô từ người dùng:
"""
${topic}
"""

Schema JSON mẫu chuẩn (giữ đúng cấu trúc khóa):
${JSON.stringify(template, null, 2)}

Hãy sinh file JSON hoàn chỉnh cho video mới dựa trên ý tưởng trên.`;

  console.log(
    `[generate-config] Calling Gemini (${args.model}) to generate ${args.out}...`
  );
  let generated = await callGemini({
    apiKey,
    model: args.model,
    systemInstruction,
    userPrompt,
  });

  // Self-check against cliché blacklist with 1 automatic rewrite pass if needed
  const violations = findBlacklistedTerms(generated, blacklist);
  if (violations.length > 0) {
    console.warn(
      `[generate-config] Detected blacklisted terms (${violations.join(", ")}); requesting clean rewrite...`
    );
    generated = await callGemini({
      apiKey,
      model: args.model,
      systemInstruction,
      userPrompt: `JSON dưới đây còn dính các từ cấm: ${violations.join(", ")}.
Hãy viết lại các câu/nhãn đó thật tự nhiên, mộc mạc theo giọng Phú Yên và loại bỏ HOÀN TOÀN các từ cấm, giữ nguyên toàn bộ cấu trúc JSON:

${JSON.stringify(generated, null, 2)}`,
    });
  }

  const outRel = args.out.trim().replace(/^\.?\//, "");
  const normalized = normalizeGeneratedConfig(
    generated,
    template,
    availableImages,
    outRel
  );

  const remainingViolations = findBlacklistedTerms(normalized, blacklist);
  if (remainingViolations.length > 0) {
    console.warn(
      `[generate-config] Warning: remaining blacklist hits after rewrite: ${remainingViolations.join(", ")}`
    );
  }

  const outAbs = path.resolve(cwd, outRel);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  fs.writeFileSync(outAbs, `${JSON.stringify(normalized, null, 2)}\n`, "utf8");

  // Mirror to public/configs/<basename>.json so Remotion can fetch via staticFile()
  const mirrorAbs = path.resolve(
    cwd,
    "public",
    "configs",
    path.basename(outRel)
  );
  fs.mkdirSync(path.dirname(mirrorAbs), { recursive: true });
  fs.writeFileSync(
    mirrorAbs,
    `${JSON.stringify(normalized, null, 2)}\n`,
    "utf8"
  );

  console.log(`[generate-config] Generated -> ${outRel}`);
  console.log(`[generate-config] Mirrored  -> public/configs/${path.basename(outRel)}`);
  console.log(
    `[generate-config] Title: "${normalized.title}" | Waypoints: ${normalized.waypoints.length} | Narration beats: ${normalized.narration.length}`
  );
}

main().catch((err) => {
  console.error("[generate-config] Error:", err.message || err);
  process.exit(1);
});
