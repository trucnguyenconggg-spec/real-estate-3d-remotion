/**
 * V2 Refined Travel Documentary SFX Synthesizer
 * Generates deep, velvety, clean WAV sound effects (no harsh laser/beam sounds):
 * - whoosh-deep.wav  : Deep low-passed aerial fly-through whoosh
 * - pop-soft.wav     : Warm, subtle organic pop when photo cards appear
 * - chime-warm.wav   : Clean, minimalist warm harmonic swell for Hook/Outro
 * - ambient-ocean.wav: Whisper-soft 43s warm cinematic pad
 *
 * Run: node scripts/generate-sfx.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../public/sfx");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Remove legacy V1 harsh beam/whoosh files
for (const oldFile of [
  "beam-launch.wav",
  "whoosh-flyin.wav",
  "whoosh-soft.wav",
  "pin-pop.wav",
  "chime-luxury.wav",
  "ambient-bed.wav",
]) {
  const full = path.join(OUT_DIR, oldFile);
  if (fs.existsSync(full)) fs.unlinkSync(full);
}

const SAMPLE_RATE = 44100;

function writeStereoWav(filename, left, right) {
  const numSamples = left.length;
  const numChannels = 2;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = SAMPLE_RATE * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buffer.writeInt16LE(Math.round(l * 32767), offset);
    buffer.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(path.join(OUT_DIR, filename), buffer);
  console.log(`Generated ${filename} (${(buffer.length / 1024).toFixed(1)} KB)`);
}

function createRng(seed = 77) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

// Smooth 2-stage cascaded low-pass filter for warm, hiss-free air whooshes
function createWarmLPF() {
  let y1 = 0;
  let y2 = 0;
  return (x, cutoffHz) => {
    const dt = 1 / SAMPLE_RATE;
    const rc = 1 / (2 * Math.PI * Math.max(40, cutoffHz));
    const alpha = dt / (rc + dt);
    y1 += alpha * (x - y1);
    y2 += alpha * (y1 - y2);
    return y2;
  };
}

// 1. Deep, Velvety Aerial Whoosh (2.2s) — zero harsh highs
function generateWhooshDeep() {
  const duration = 2.2;
  const n = Math.floor(SAMPLE_RATE * duration);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const rngL = createRng(109);
  const rngR = createRng(219);
  const lpfL = createWarmLPF();
  const lpfR = createWarmLPF();
  let subPhase = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const p = t / duration;
    // Smooth cosine bell peaking gently around 38%
    const env = Math.pow(Math.sin(Math.PI * Math.pow(p, 0.78)), 1.9);
    // Warm low-pass sweep: 95Hz -> 480Hz -> 110Hz (deep & clean, never harsh)
    const cutoff = 95 + 385 * Math.pow(Math.sin(Math.PI * p), 1.6);

    const airL = lpfL(rngL(), cutoff) * env * 1.45;
    const airR = lpfR(rngR(), cutoff * 1.03) * env * 1.45;

    // Gentle deep sub swell (78Hz -> 46Hz)
    const subFreq = 78 - 32 * p;
    subPhase += (2 * Math.PI * subFreq) / SAMPLE_RATE;
    const sub = Math.sin(subPhase) * env * 0.34;

    // Subtle stereo glide South->North feel
    const pan = 0.5 + 0.22 * Math.sin((p - 0.5) * Math.PI);
    left[i] = Math.tanh((airL * (1.1 - pan * 0.25) + sub) * 1.05) * 0.78;
    right[i] = Math.tanh((airR * (0.85 + pan * 0.25) + sub) * 1.05) * 0.78;
  }
  writeStereoWav("whoosh-deep.wav", left, right);
}

// 2. Soft, Warm Organic Pop (0.34s) — subtle & clean when photo card pops in
function generatePopSoft() {
  const duration = 0.34;
  const n = Math.floor(SAMPLE_RATE * duration);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  let ph1 = 0;
  let ph2 = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.006);
    const bodyEnv = attack * Math.exp(-t * 28);
    // Smooth warm pitch lift (270Hz -> 540Hz) like a refined marimba bubble
    const freq = 270 + 270 * (1 - Math.exp(-t * 68));
    ph1 += (2 * Math.PI * freq) / SAMPLE_RATE;

    // Whisper-soft warm harmonic overtone (1046.5Hz C6)
    const bellEnv = attack * Math.exp(-t * 14);
    ph2 += (2 * Math.PI * 1046.5) / SAMPLE_RATE;

    const sample = Math.sin(ph1) * bodyEnv * 0.58 + Math.sin(ph2) * bellEnv * 0.14;
    left[i] = Math.tanh(sample * 1.1) * 0.72;
    right[i] = Math.tanh(sample * 1.06) * 0.72;
  }
  writeStereoWav("pop-soft.wav", left, right);
}

// 3. Clean Warm Harmonic Chime (2.6s) — minimalist editorial reveal for Hook & Outro
function generateChimeWarm() {
  const duration = 2.6;
  const n = Math.floor(SAMPLE_RATE * duration);
  const left = new Float32Array(n);
  const right = new Float32Array(n);

  // Warm open Cadd9 voicing (C5, G5, D6, E6) with soft attack
  const notes = [
    { freq: 523.25, delay: 0.0, pan: -0.25, gain: 0.28 },
    { freq: 783.99, delay: 0.06, pan: 0.2, gain: 0.22 },
    { freq: 1174.66, delay: 0.13, pan: -0.15, gain: 0.16 },
    { freq: 1318.51, delay: 0.2, pan: 0.25, gain: 0.14 },
  ];

  for (const note of notes) {
    const startSample = Math.floor(note.delay * SAMPLE_RATE);
    for (let i = startSample; i < n; i++) {
      const t = (i - startSample) / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.018);
      const decay = Math.exp(-t * 1.75);
      const tone =
        (Math.sin(2 * Math.PI * note.freq * t) +
          0.18 * Math.sin(2 * Math.PI * note.freq * 2.0 * t) * Math.exp(-t * 4.5)) *
        attack *
        decay *
        note.gain;

      const panL = Math.cos(((note.pan + 1) * Math.PI) / 4);
      const panR = Math.sin(((note.pan + 1) * Math.PI) / 4);
      left[i] += tone * panL;
      right[i] += tone * panR;
    }
  }

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const warmBass =
      Math.sin(2 * Math.PI * 130.81 * t) *
      Math.min(1, t / 0.12) *
      Math.exp(-t * 1.4) *
      0.18;
    left[i] = Math.tanh((left[i] + warmBass) * 1.0) * 0.78;
    right[i] = Math.tanh((right[i] + warmBass) * 1.0) * 0.78;
  }
  writeStereoWav("chime-warm.wav", left, right);
}

// 4. Whisper-Soft 43s Warm Coastal Ambient Pad
function generateAmbientOcean() {
  const duration = 43.0;
  const n = Math.floor(SAMPLE_RATE * duration);
  const left = new Float32Array(n);
  const right = new Float32Array(n);

  const voices = [
    { fL: 130.81, fR: 131.02, gain: 0.24, lfo: 0.09 }, // C3
    { fL: 196.0, fR: 196.26, gain: 0.19, lfo: 0.12 },  // G3
    { fL: 261.63, fR: 261.95, gain: 0.14, lfo: 0.15 }, // C4
    { fL: 293.66, fR: 294.02, gain: 0.11, lfo: 0.08 }, // D4
    { fL: 329.63, fR: 329.28, gain: 0.09, lfo: 0.11 }, // E4
  ];

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const fadeIn = Math.min(1, t / 1.8);
    const fadeOut = Math.min(1, (duration - t) / 2.8);
    const env = fadeIn * fadeOut;

    let sL = 0;
    let sR = 0;
    for (const v of voices) {
      const mod = 0.8 + 0.2 * Math.sin(2 * Math.PI * v.lfo * t);
      sL += Math.sin(2 * Math.PI * v.fL * t) * v.gain * mod;
      sR += Math.sin(2 * Math.PI * v.fR * t) * v.gain * mod;
    }

    left[i] = Math.tanh(sL * 0.85) * env * 0.3;
    right[i] = Math.tanh(sR * 0.85) * env * 0.3;
  }
  writeStereoWav("ambient-ocean.wav", left, right);
}

generateWhooshDeep();
generatePopSoft();
generateChimeWarm();
generateAmbientOcean();
console.log("All V2 refined SFX generated successfully!");
