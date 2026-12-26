/**
 * Synthesizes studio-grade cinematic SFX WAV assets into public/sfx/.
 * Run: node scripts/generate-sfx.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../public/sfx");
fs.mkdirSync(OUT_DIR, { recursive: true });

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
  buffer.writeUInt16LE(1, 20); // PCM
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

// Deterministic PRNG for repeatable pink/white noise
function createRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

// Simple 2-pole state-variable bandpass/lowpass filter
function createSVF() {
  let low = 0;
  let band = 0;
  return (input, cutoffHz, q = 1.2) => {
    const f = 2 * Math.sin(Math.PI * Math.min(cutoffHz, SAMPLE_RATE * 0.42) / SAMPLE_RATE);
    const damp = 1 / Math.max(0.5, q);
    low = low + f * band;
    const high = input - low - damp * band;
    band = f * high + band;
    return { low, band, high };
  };
}

// 1. Cinematic Fly-in Whoosh (3.4s)
function generateWhooshFlyIn() {
  const duration = 3.4;
  const n = Math.floor(SAMPLE_RATE * duration);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const rngL = createRng(101);
  const rngR = createRng(202);
  const svfL = createSVF();
  const svfR = createSVF();
  let phaseSub = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const p = t / duration;
    // Asymmetric swell peaking around p=0.45 then smooth air tail
    const env = Math.pow(Math.sin(Math.PI * Math.pow(p, 0.78)), 1.6);
    const cutoff = 140 + 1850 * Math.pow(Math.sin(Math.PI * Math.pow(p, 0.8)), 2.2);

    const fL = svfL(rngL(), cutoff, 1.4);
    const fR = svfR(rngR(), cutoff * 1.04, 1.4);

    // Deep sub-bass dive
    const subFreq = 92 - 48 * p;
    phaseSub += (2 * Math.PI * subFreq) / SAMPLE_RATE;
    const sub = Math.sin(phaseSub) * Math.sin(Math.PI * p) * 0.28;

    // Gentle stereo pan sweep L -> R
    const pan = 0.5 + 0.28 * Math.sin((p - 0.5) * Math.PI);
    const airL = (fL.band * 0.65 + fL.low * 0.35) * env * (1 - pan * 0.35);
    const airR = (fR.band * 0.65 + fR.low * 0.35) * env * (0.65 + pan * 0.35);

    left[i] = Math.tanh((airL * 0.75 + sub) * 1.15) * 0.85;
    right[i] = Math.tanh((airR * 0.75 + sub) * 1.15) * 0.85;
  }
  writeStereoWav("whoosh-flyin.wav", left, right);
}

// 2. Soft Transition / Card Slide Whoosh (1.05s)
function generateWhooshSoft() {
  const duration = 1.05;
  const n = Math.floor(SAMPLE_RATE * duration);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const rngL = createRng(303);
  const rngR = createRng(404);
  const svfL = createSVF();
  const svfR = createSVF();

  for (let i = 0; i < n; i++) {
    const p = i / n;
    const env = Math.pow(Math.sin(Math.PI * Math.pow(p, 0.72)), 1.8);
    const cutoff = 280 + 2400 * Math.sin(Math.PI * p);
    const fL = svfL(rngL(), cutoff, 1.8);
    const fR = svfR(rngR(), cutoff * 1.08, 1.8);
    left[i] = Math.tanh(fL.band * env * 0.75) * 0.65;
    right[i] = Math.tanh(fR.band * env * 0.75) * 0.65;
  }
  writeStereoWav("whoosh-soft.wav", left, right);
}

// 3. Glowing Beam Launch Sweep (0.85s)
function generateBeamLaunch() {
  const duration = 0.85;
  const n = Math.floor(SAMPLE_RATE * duration);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const rng = createRng(505);
  const svf = createSVF();
  let ph1 = 0;
  let ph2 = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const p = t / duration;
    const env = Math.sin(Math.PI * Math.pow(p, 0.6)) * Math.exp(-t * 2.2);
    const freq = 340 + 780 * Math.pow(p, 1.4);
    ph1 += (2 * Math.PI * freq) / SAMPLE_RATE;
    ph2 += (2 * Math.PI * freq * 1.502) / SAMPLE_RATE;
    const shimmer = (Math.sin(ph1) * 0.55 + Math.sin(ph2) * 0.25) * env;
    const air = svf(rng(), 900 + 2800 * p, 2.5).band * env * 0.35;
    left[i] = (shimmer + air) * 0.55;
    right[i] = (shimmer * 0.96 + air * 1.05) * 0.55;
  }
  writeStereoWav("beam-launch.wav", left, right);
}

// 4. Crisp Glass Pin Pop (0.42s)
function generatePinPop() {
  const duration = 0.42;
  const n = Math.floor(SAMPLE_RATE * duration);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  let phBody = 0;
  let phBell = 0;
  let phSpark = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    // Fast upward pitch-bent bubble pop
    const popEnv = Math.exp(-t * 36) * Math.min(1, t / 0.003);
    const popFreq = 420 + 620 * (1 - Math.exp(-t * 85));
    phBody += (2 * Math.PI * popFreq) / SAMPLE_RATE;

    // Subtle crystalline confirmation ping
    const bellEnv = Math.exp(-t * 11) * Math.min(1, t / 0.005);
    phBell += (2 * Math.PI * 1318.5) / SAMPLE_RATE; // E6
    phSpark += (2 * Math.PI * 1975.5) / SAMPLE_RATE; // B6

    const body = Math.sin(phBody) * popEnv * 0.65;
    const bell = (Math.sin(phBell) * 0.28 + Math.sin(phSpark) * 0.12) * bellEnv;

    left[i] = Math.tanh((body + bell) * 1.2) * 0.78;
    right[i] = Math.tanh((body + bell * 0.94) * 1.2) * 0.78;
  }
  writeStereoWav("pin-pop.wav", left, right);
}

// 5. Luxury Closing Chime (3.0s) — Warm Cmaj9 shimmering arpeggio bell
function generateChimeLuxury() {
  const duration = 3.0;
  const n = Math.floor(SAMPLE_RATE * duration);
  const left = new Float32Array(n);
  const right = new Float32Array(n);

  // C5, G5, B5, D6, E6
  const notes = [
    { freq: 523.25, delay: 0.0, pan: -0.35, gain: 0.34 },
    { freq: 783.99, delay: 0.055, pan: 0.25, gain: 0.28 },
    { freq: 987.77, delay: 0.11, pan: -0.2, gain: 0.24 },
    { freq: 1174.66, delay: 0.17, pan: 0.35, gain: 0.22 },
    { freq: 1318.51, delay: 0.23, pan: 0.0, gain: 0.26 },
  ];

  for (const note of notes) {
    const startSample = Math.floor(note.delay * SAMPLE_RATE);
    for (let i = startSample; i < n; i++) {
      const t = (i - startSample) / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.008);
      const decay1 = Math.exp(-t * 1.45);
      const decay2 = Math.exp(-t * 3.8);
      const sample =
        (Math.sin(2 * Math.PI * note.freq * t) * decay1 +
          0.32 * Math.sin(2 * Math.PI * note.freq * 2.0 * t) * decay2 +
          0.12 * Math.sin(2 * Math.PI * note.freq * 3.003 * t) * Math.exp(-t * 6.0)) *
        attack *
        note.gain;

      const panL = Math.cos(((note.pan + 1) * Math.PI) / 4);
      const panR = Math.sin(((note.pan + 1) * Math.PI) / 4);
      left[i] += sample * panL;
      right[i] += sample * panR;
    }
  }

  // Soft warm sub bloom underneath
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const sub = Math.sin(2 * Math.PI * 130.81 * t) * Math.min(1, t / 0.08) * Math.exp(-t * 1.2) * 0.22;
    left[i] = Math.tanh((left[i] + sub) * 1.05) * 0.85;
    right[i] = Math.tanh((right[i] + sub) * 1.05) * 0.85;
  }

  writeStereoWav("chime-luxury.wav", left, right);
}

// 6. Subtle Luxury Ambient Bed (36s) — airy cinematic harmonic pad
function generateAmbientBed() {
  const duration = 36.0;
  const n = Math.floor(SAMPLE_RATE * duration);
  const left = new Float32Array(n);
  const right = new Float32Array(n);

  // Warm Cmaj9 drone voices with gentle slow LFO movement
  const voices = [
    { fL: 130.81, fR: 131.05, gain: 0.26, lfo: 0.11 }, // C3
    { fL: 196.0, fR: 196.32, gain: 0.20, lfo: 0.14 },  // G3
    { fL: 246.94, fR: 247.25, gain: 0.14, lfo: 0.17 }, // B3
    { fL: 293.66, fR: 294.1, gain: 0.12, lfo: 0.09 },  // D4
    { fL: 329.63, fR: 329.2, gain: 0.11, lfo: 0.13 },  // E4
  ];

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    // Fade in 1.5s, fade out 2.5s
    const fadeIn = Math.min(1, t / 1.5);
    const fadeOut = Math.min(1, (duration - t) / 2.5);
    const env = fadeIn * fadeOut;

    let sL = 0;
    let sR = 0;
    for (const v of voices) {
      const mod = 0.78 + 0.22 * Math.sin(2 * Math.PI * v.lfo * t);
      sL += Math.sin(2 * Math.PI * v.fL * t) * v.gain * mod;
      sR += Math.sin(2 * Math.PI * v.fR * t) * v.gain * mod;
    }

    left[i] = Math.tanh(sL * 0.9) * env * 0.35;
    right[i] = Math.tanh(sR * 0.9) * env * 0.35;
  }

  writeStereoWav("ambient-bed.wav", left, right);
}

generateWhooshFlyIn();
generateWhooshSoft();
generateBeamLaunch();
generatePinPop();
generateChimeLuxury();
generateAmbientBed();
console.log("All SFX generated successfully!");
