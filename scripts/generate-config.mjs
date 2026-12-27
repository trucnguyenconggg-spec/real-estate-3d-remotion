#!/usr/bin/env node
/**
 * AI Multi-Video Reels Config & Social Caption Generator (Gemini API)
 *
 * - Uses model `gemini-3.5-flash-lite` by default.
 * - Automatically reads EVERY `.txt` and `.md` file inside `knowledge/`
 *   (phuyen_local_voice.txt, cliche_blacklist.txt, audience_soul.md, content_backlog.md,
 *   local-facts.md, script-rules.md, etc.).
 * - Enforces 70% emotion/spiritual experience - 30% geographic/factual info ratio.
 * - Structures each 25-30s video into 8-10 short shots (2-3s/shot) alternating
 *   full-screen real photographs (Ken Burns) and live 3D MapLibre shots.
 * - Outputs both `configs/auto-latest.json` (mirrored to `public/configs/`)
 *   and `out/caption.txt` (ready-to-copy TikTok/Reels hook, description & local hashtags).
 *
 * Usage:
 *   GEMINI_API_KEY=... node scripts/generate-config.mjs --topic "Gành Đá Đĩa sáng sớm..."
 */

import fs from "node:fs";
import path from "node:path";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

function parseArgs(argv) {
  const args = {
    topic: process.env.TOPIC_OR_SCRIPT || "",
    out: "configs/auto-latest.json",
    captionOut: "out/caption.txt",
    model: process.env.GEMINI_MODEL || DEFAULT_MODEL,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--topic" && argv[i + 1]) {
      args.topic = argv[++i];
    } else if (token === "--out" && argv[i + 1]) {
      args.out = argv[++i];
    } else if (token === "--caption-out" && argv[i + 1]) {
      args.captionOut = argv[++i];
    } else if (token === "--model" && argv[i + 1]) {
      args.model = argv[++i];
    }
  }
  return args;
}

/**
 * Automatically loads ALL `.txt` and `.md` files in `knowledge/` so every new
 * brand voice, audience soul, backlog, or blacklist doc is picked up automatically.
 */
function loadAllKnowledgeDocs(cwd) {
  const dir = path.resolve(cwd, "knowledge");
  if (!fs.existsSync(dir)) return [];

  return fs
    .readdirSync(dir)
    .filter((file) => /\.(txt|md)$/i.test(file))
    .sort((a, b) => a.localeCompare(b, "vi"))
    .map((file) => ({
      filename: file,
      content: fs.readFileSync(path.join(dir, file), "utf8").trim(),
    }))
    .filter((doc) => doc.content.length > 0);
}

function loadBlacklist(cwd) {
  const absPath = path.resolve(cwd, "knowledge", "cliche_blacklist.txt");
  if (!fs.existsSync(absPath)) return [];
  return fs
    .readFileSync(absPath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
}

function listAvailableImages(cwd) {
  const imgDir = path.resolve(cwd, "public", "images");
  if (!fs.existsSync(imgDir)) return ["images/ganh-da-dia-hook.jpg"];
  const files = fs
    .readdirSync(imgDir)
    .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f))
    .sort()
    .map((f) => `images/${f}`);
  return files.length > 0 ? files : ["images/ganh-da-dia-hook.jpg"];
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

function normalizeShots(rawShots, template, availableImages) {
  const imageSet = new Set(availableImages);
  const pickImage = (candidate, fallback) => {
    if (typeof candidate === "string" && imageSet.has(candidate)) {
      return candidate;
    }
    return imageSet.has(fallback) ? fallback : availableImages[0];
  };

  const validTransitions = new Set(["fade", "slide-left", "slide-up", "zoom"]);
  const validKenBurns = new Set(["zoom-in", "zoom-out", "pan-left", "pan-right"]);
  const validSfx = new Set(["whoosh", "pop", "chime", "none"]);

  const source =
    Array.isArray(rawShots) && rawShots.length >= 6
      ? rawShots.slice(0, 10)
      : template.shots || [];

  const fallbackCenter = template.map?.overviewCenter || [13.3541, 109.2938];

  return source.map((s, idx) => {
    const ref =
      (template.shots && template.shots[idx % template.shots.length]) || {};
    const type =
      idx === 0
        ? "photo"
        : s.type === "map3d" || s.type === "photo"
          ? s.type
          : idx % 2 === 1
            ? "map3d"
            : "photo";
    const durationSec = Math.max(
      2.0,
      Math.min(3.5, Number(s.durationSec) || (idx === 0 ? 2.5 : 2.8))
    );

    const base = {
      id: typeof s.id === "string" && s.id.trim() ? s.id.trim() : `shot-${idx + 1}`,
      durationSec: Number(durationSec.toFixed(2)),
      type,
      caption: String(s.caption || ref.caption || "")
        .trim()
        .toUpperCase(),
      ...(typeof s.highlightWord === "string" && s.highlightWord.trim()
        ? { highlightWord: s.highlightWord.trim().toUpperCase() }
        : {}),
      transition: validTransitions.has(s.transition)
        ? s.transition
        : type === "map3d"
          ? "zoom"
          : idx % 2 === 0
            ? "slide-left"
            : "fade",
      sfx: validSfx.has(s.sfx)
        ? s.sfx
        : idx === 0
          ? "chime"
          : type === "map3d"
            ? "whoosh"
            : "pop",
    };

    if (type === "photo") {
      Object.assign(base, {
        image: pickImage(s.image, ref.image || availableImages[0]),
        imageCredit:
          typeof s.imageCredit === "string" && s.imageCredit.trim()
            ? s.imageCredit.trim()
            : ref.imageCredit || "Ảnh: Wikimedia Commons",
        kenBurns: validKenBurns.has(s.kenBurns)
          ? s.kenBurns
          : idx === 0
            ? "zoom-in"
            : ["zoom-in", "pan-right", "zoom-out", "pan-left"][idx % 4],
        ...(idx === 0 || s.isHook
          ? {
              isHook: true,
              hookEyebrow:
                typeof s.hookEyebrow === "string" && s.hookEyebrow.trim()
                  ? s.hookEyebrow.trim().toUpperCase()
                  : "BỎ PHỐ VỀ PHÚ YÊN",
              hookTitle:
                typeof s.hookTitle === "string" && s.hookTitle.trim()
                  ? s.hookTitle.trim().toUpperCase()
                  : base.caption,
              ...(typeof s.hookSubtitle === "string" && s.hookSubtitle.trim()
                ? { hookSubtitle: s.hookSubtitle.trim() }
                : {}),
            }
          : {}),
      });
    } else {
      const center =
        Array.isArray(s.camera?.center) &&
        s.camera.center.length === 2 &&
        Number.isFinite(Number(s.camera.center[0])) &&
        Number.isFinite(Number(s.camera.center[1]))
          ? [Number(s.camera.center[0]), Number(s.camera.center[1])]
          : ref.camera?.center || fallbackCenter;

      Object.assign(base, {
        camera: {
          center,
          zoomStart: Number.isFinite(Number(s.camera?.zoomStart))
            ? Number(s.camera.zoomStart)
            : 14.2,
          zoomEnd: Number.isFinite(Number(s.camera?.zoomEnd))
            ? Number(s.camera.zoomEnd)
            : 15.6,
          pitchStart: Number.isFinite(Number(s.camera?.pitchStart))
            ? Math.min(68, Math.max(45, Number(s.camera.pitchStart)))
            : 58,
          pitchEnd: Number.isFinite(Number(s.camera?.pitchEnd))
            ? Math.min(68, Math.max(45, Number(s.camera.pitchEnd)))
            : 64,
          bearingStart: Number.isFinite(Number(s.camera?.bearingStart))
            ? Number(s.camera.bearingStart)
            : -30 + idx * 14,
          bearingEnd: Number.isFinite(Number(s.camera?.bearingEnd))
            ? Number(s.camera.bearingEnd)
            : -10 + idx * 14,
          pinLabel:
            typeof s.camera?.pinLabel === "string" && s.camera.pinLabel.trim()
              ? s.camera.pinLabel.trim()
              : ref.camera?.pinLabel || "Phú Yên",
          ...(typeof s.camera?.pinSublabel === "string" &&
          s.camera.pinSublabel.trim()
            ? { pinSublabel: s.camera.pinSublabel.trim() }
            : {}),
          pinColor:
            typeof s.camera?.pinColor === "string" &&
            s.camera.pinColor.startsWith("#")
              ? s.camera.pinColor
              : "#38BDF8",
        },
      });
    }

    if (s.infoCard && typeof s.infoCard.title === "string" && s.infoCard.title.trim()) {
      base.infoCard = {
        ...(s.infoCard.eyebrow ? { eyebrow: String(s.infoCard.eyebrow).trim() } : {}),
        title: String(s.infoCard.title).trim(),
        ...(s.infoCard.metric ? { metric: String(s.infoCard.metric).trim() } : {}),
        ...(s.infoCard.detail ? { detail: String(s.infoCard.detail).trim() } : {}),
        accentColor:
          typeof s.infoCard.accentColor === "string" &&
          s.infoCard.accentColor.startsWith("#")
            ? s.infoCard.accentColor
            : "#FACC15",
      };
    }

    return base;
  });
}

function normalizeGeneratedConfig(raw, template, availableImages, outRel) {
  const configId = path.basename(outRel, path.extname(outRel));
  const shots = normalizeShots(raw.shots, template, availableImages);
  const totalShotSec = Number(
    shots.reduce((sum, s) => sum + s.durationSec, 0).toFixed(2)
  );
  const durationSec =
    Number.isFinite(Number(raw.video?.durationInSeconds)) &&
    Number(raw.video.durationInSeconds) >= 18 &&
    Number(raw.video.durationInSeconds) <= 40
      ? Number(raw.video.durationInSeconds)
      : Math.max(24, Math.min(32, totalShotSec));

  const firstMapShot = shots.find((s) => s.type === "map3d" && s.camera);
  const primaryCenter =
    firstMapShot?.camera?.center || template.map.overviewCenter;

  const narration =
    Array.isArray(raw.narration) && raw.narration.length > 0
      ? raw.narration.map((seg, idx) => ({
          id: typeof seg.id === "string" && seg.id ? seg.id : `beat-${idx + 1}`,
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
          text: String(seg.text || "").trim(),
        }))
      : template.narration;

  const hashtags =
    Array.isArray(raw.captionPost?.hashtags) &&
    raw.captionPost.hashtags.length > 0
      ? raw.captionPost.hashtags.map((h) => String(h).trim())
      : [
          "#BoPhoVePhuYen",
          "#PhuYen",
          "#DuLichCham",
          "#BienPhuYen",
          "#ReelsVietNam",
        ];

  const captionPost = {
    hook:
      typeof raw.captionPost?.hook === "string" && raw.captionPost.hook.trim()
        ? raw.captionPost.hook.trim()
        : raw.title || template.title,
    description:
      typeof raw.captionPost?.description === "string" &&
      raw.captionPost.description.trim()
        ? raw.captionPost.description.trim()
        : raw.subtitle || template.subtitle,
    hashtags,
  };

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
    template: "reels-shots",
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
          : "BỎ PHỐ VỀ PHÚ YÊN",
      topRightLabel: "Bản đồ vệ tinh 3D",
      subBadge:
        typeof raw.chrome?.subBadge === "string" && raw.chrome.subBadge.trim()
          ? raw.chrome.subBadge.trim()
          : template.chrome.subBadge,
    },
    hook: {
      visualType: "photo",
      durationSec: shots[0]?.durationSec || 2.5,
      image: shots[0]?.image || template.hook.image,
      imageCredit: shots[0]?.imageCredit || "Ảnh: Wikimedia Commons",
      eyebrow: shots[0]?.hookEyebrow || "BỎ PHỐ VỀ PHÚ YÊN",
      title: shots[0]?.hookTitle || raw.title || template.hook.title,
      subtitle: shots[0]?.hookSubtitle || raw.subtitle || template.hook.subtitle,
      note: "",
    },
    outro: {
      badge:
        typeof raw.outro?.badge === "string" && raw.outro.badge.trim()
          ? raw.outro.badge.trim().toUpperCase()
          : "GHI CHÚ BẢN ĐỊA",
      question:
        typeof raw.outro?.question === "string" && raw.outro.question.trim()
          ? raw.outro.question.trim()
          : template.outro.question,
    },
    theme: template.theme,
    map: {
      ...template.map,
      overviewCenter: primaryCenter,
      outroCenter: primaryCenter,
    },
    routeWaypoints: [primaryCenter],
    waypoints: template.waypoints || [],
    shots,
    ...(Array.isArray(raw.subtitles) && raw.subtitles.length > 0
      ? {
          subtitles: raw.subtitles.map((c, idx) => ({
            id: typeof c.id === "string" && c.id ? c.id : `sub-${idx + 1}`,
            startSec: Number(c.startSec) || idx * 2.2,
            endSec: Number(c.endSec) || idx * 2.2 + 2.1,
            text: String(c.text || "").trim(),
            ...(typeof c.highlightWord === "string" && c.highlightWord.trim()
              ? { highlightWord: c.highlightWord.trim() }
              : {}),
          })),
        }
      : {}),
    narration,
    keywords: [],
    captionPost,
    audio: {
      enabled: true,
      voice: "vi-VN-NamMinhNeural",
      rate: "+12%",
      voiceover: `audio/${configId}-vo.mp3`,
      bgm: "sfx/ambient-ocean.wav",
      ambientTrack: "audio/ocean-waves.mp3",
      ambientTrackVolume: 0.1,
      voiceVolume: 1.0,
      bgmVolumeWhenVoice: 0.14,
      masterVolume: 0.92,
      ambientVolume: 0.18,
      sfx: {
        whooshDeep: "sfx/whoosh-deep.wav",
        popSoft: "sfx/pop-soft.wav",
        chimeWarm: "sfx/chime-warm.wav",
        ambientOcean: "sfx/ambient-ocean.wav",
      },
    },
  };
}

function writeCaptionTxt(captionPost, captionOutAbs) {
  const tags = (captionPost.hashtags || [])
    .map((t) => (t.startsWith("#") ? t : `#${t}`))
    .join(" ");
  const text = `${captionPost.hook}\n\n${captionPost.description}\n\n${tags}\n`;
  fs.mkdirSync(path.dirname(captionOutAbs), { recursive: true });
  fs.writeFileSync(captionOutAbs, text, "utf8");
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

  const knowledgeDocs = loadAllKnowledgeDocs(cwd);
  const blacklist = loadBlacklist(cwd);
  const templatePath = path.resolve(cwd, "configs", "ganh-da-dia.json");
  const template = JSON.parse(fs.readFileSync(templatePath, "utf8"));
  const availableImages = listAvailableImages(cwd);

  const knowledgeBundle = knowledgeDocs
    .map((doc) => `=== ${doc.filename} ===\n${doc.content}`)
    .join("\n\n");

  const systemInstruction = `Bạn là đạo diễn phim ngắn & biên kịch Reels/TikTok điện ảnh (9:16, 25–30 giây) cho kênh "Bỏ Phố Về Phú Yên".
Trả về DUY NHẤT một JSON hợp lệ đúng schema mẫu, không kèm markdown hay giải thích ngoài JSON.

NGUYÊN TẮC KỂ CHUYỆN ĐIỆN ẢNH BẮT BUỘC (v1.0):
1. CẤM mở đầu bằng lời than vãn chung chung ("đầu óc căng thẳng giữa phố ồn...", "mệt mỏi công việc..."). Hook 3 giây đầu BẮT BUỘC là 1 truyền thuyết dân gian, 1 nghịch lý hoặc 1 hình ảnh cụ thể sống động.
2. CẤM đọc thông số Wikipedia khô khan trong lời thoại (không đọc rộng bao nhiêu mét, dài bao nhiêu mét, diện tích bao nhiêu). Chỉ chọn đúng 1 chi tiết đắt giá nhất rồi nối mượt sang cảm xúc con người (70% cảm xúc/trải nghiệm tinh thần — 30% câu chuyện vùng đất).
3. TÁCH SẠCH mẹo đi lại, giờ đi mát, trang phục/giày dép ra "captionPost" (để xuất ra out/caption.txt). Tuyệt đối KHÔNG nhét lời khuyên đi lại vào đoạn kết lời thoại — đoạn kết lời thoại phải lắng đọng, gợi cảm xúc để người xem thở cùng tiếng sóng.
4. Chia video thành 8–9 shot ngắn (2.5–3.5 giây/shot, tổng 25–30 giây) xen kẽ liên tục giữa "photo" (ảnh thật full màn hình 9:16 Ken Burns mượt, KHÔNG dùng infoCard hay khung thẻ nhỏ) và "map3d" (bản đồ vệ tinh 3D bay/xoay mượt, KHÔNG giữ 1 góc tĩnh quá 4 giây).
5. Tạo mảng "subtitles" kiểu phụ đề phim ngắn: mỗi nhịp 4–6 chữ khớp tự nhiên với lời đọc, kèm "highlightWord" là 1–2 chữ đắt giá nhất để tô vàng ấm #FACC15.
6. Mảng "narration" dùng giọng kể gần gũi, tự nhiên, ngắt nghỉ giàu cảm xúc (phù hợp vi-VN-NamMinhNeural tốc độ +12%).
7. Bắt buộc điền "captionPost": { "hook": "...", "description": "...(gồm mẹo đi lại, giờ đẹp, lưu ý thực tế)...", "hashtags": ["#BoPhoVePhuYen", ...] } để xuất file out/caption.txt.
8. Chỉ dùng ảnh có thật trong danh sách sau: ${availableImages.join(", ")}.
9. "video.id" luôn là "PhuYenTravelRouteV25", "template" là "reels-shots".

TOÀN BỘ TÀI LIỆU KIẾN THỨC & TÂM LÝ KHÁN GIẢ TRONG THƯ MỤC knowledge/ (${knowledgeDocs.length} file):
${knowledgeBundle}

DANH SÁCH TỪ CẤM TUYỆT ĐỐI KHÔNG ĐƯỢC XUẤT HIỆN TRONG BẤT KỲ TRƯỜNG NÀO:
${blacklist.map((w) => `- ${w}`).join("\n")}`;

  const userPrompt = `Ý tưởng / chủ đề video từ người dùng:
"""
${topic}
"""

Schema JSON mẫu chuẩn (8–10 shot Reels):
${JSON.stringify(template, null, 2)}

Hãy sinh file JSON hoàn chỉnh (8–10 shot, 25–30s, 70% cảm xúc - 30% địa lý) và đầy đủ captionPost.`;

  console.log(
    `[generate-config] Loaded ${knowledgeDocs.length} knowledge files (${knowledgeDocs.map((d) => d.filename).join(", ")})`
  );
  console.log(
    `[generate-config] Calling Gemini (${args.model}) to generate ${args.out}...`
  );

  let generated = await callGemini({
    apiKey,
    model: args.model,
    systemInstruction,
    userPrompt,
  });

  // Automatic 1-pass rewrite if any blacklisted cliché appears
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
Hãy thay thế bằng chi tiết mộc mạc, chân thật theo giọng Phú Yên và loại bỏ HOÀN TOÀN các từ cấm, giữ nguyên cấu trúc JSON:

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

  // Export out/caption.txt ready for TikTok/Reels/Telegram
  const captionOutAbs = path.resolve(cwd, args.captionOut);
  writeCaptionTxt(normalized.captionPost, captionOutAbs);

  console.log(`[generate-config] Generated -> ${outRel}`);
  console.log(`[generate-config] Mirrored  -> public/configs/${path.basename(outRel)}`);
  console.log(`[generate-config] Caption   -> ${args.captionOut}`);
  console.log(
    `[generate-config] Title: "${normalized.title}" | Shots: ${normalized.shots.length} | Narration beats: ${normalized.narration.length}`
  );
}

main().catch((err) => {
  console.error("[generate-config] Error:", err.message || err);
  process.exit(1);
});
