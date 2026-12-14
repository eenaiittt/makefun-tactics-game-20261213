// Tiny WebAudio synth: no audio files, everything is oscillators and noise.
// The context is created lazily on the first user gesture, as browsers
// require, and every call is a no-op until then (or when muted).

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) ctx = new AC();
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.08, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  move() { noise(0.12, 0.03); tone(220, 0.1, 'sine', 0.03, 180); },
  swing() { noise(0.14, 0.07); tone(900, 0.12, 'sawtooth', 0.03, 300); },
  hit() { noise(0.16, 0.12); tone(140, 0.18, 'square', 0.07, 70); },
  crit() { noise(0.2, 0.14); tone(1200, 0.22, 'sawtooth', 0.06, 200); tone(90, 0.3, 'square', 0.1, 50, 0.02); },
  miss() { noise(0.1, 0.04); tone(500, 0.1, 'sine', 0.04, 900); },
  bow() { tone(1400, 0.08, 'triangle', 0.05, 700); noise(0.08, 0.04); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.07, null, i * 0.09)); },
  nova() { noise(0.5, 0.16); tone(70, 0.5, 'sawtooth', 0.12, 40); },
  guard() { tone(392, 0.2, 'triangle', 0.08); tone(523, 0.26, 'triangle', 0.08, null, 0.1); },
  die() { tone(330, 0.4, 'triangle', 0.09, 110); noise(0.25, 0.06, 0.05); },
  level() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.24, 'triangle', 0.08, null, i * 0.1)); },
  turn() { tone(440, 0.14, 'triangle', 0.07); tone(440, 0.14, 'triangle', 0.07, null, 0.18); },
  victory() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.09, null, i * 0.16)); },
  defeat() { [392, 370, 349, 311].forEach((f, i) => tone(f, 0.42, 'triangle', 0.09, null, i * 0.24)); },
};

// A quiet plucked-string loop for the title and battles, scheduled a bar at
// a time so it can stop cleanly. Notes are a simple D-dorian figure.
let musicTimer = null;
let bar = 0;
const FIGURE = [293.66, 349.23, 440, 349.23, 392, 440, 587.33, 440];
const BASS = [146.83, 146.83, 174.61, 130.81];

export function startMusic() {
  if (!ctx || musicTimer) return;
  const playBar = () => {
    if (!muted) {
      FIGURE.forEach((f, i) => tone(f, 0.42, 'triangle', 0.035, null, i * 0.3));
      tone(BASS[bar % BASS.length], 2.2, 'sine', 0.05);
    }
    bar += 1;
  };
  playBar();
  musicTimer = setInterval(playBar, 2400);
}

export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}
