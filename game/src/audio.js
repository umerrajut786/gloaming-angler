// Tiny WebAudio synth: splashes, plinks and a reel click. No assets.
// Everything is created lazily on the first user gesture; M mutes.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (muted) return null;
  if (!ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, freq = 900, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  cast() { noise(0.35, 0.06, 2400); tone(700, 0.3, 'sine', 0.04, 180); },
  splash(big = false) { noise(big ? 0.5 : 0.3, big ? 0.16 : 0.1, 1100); tone(220, 0.18, 'sine', 0.05, 90); },
  nibble() { tone(980, 0.07, 'sine', 0.05); },
  bite() { tone(1240, 0.12, 'triangle', 0.14); tone(1660, 0.16, 'triangle', 0.12, null, 0.09); noise(0.25, 0.1, 1400); },
  reel() { tone(1800 + Math.random() * 500, 0.03, 'square', 0.015); },
  surge() { tone(160, 0.35, 'sawtooth', 0.05, 90); },
  snap() { noise(0.12, 0.18, 3200); tone(900, 0.25, 'square', 0.06, 140); },
  caught(rarity = 1) {
    const base = [523, 659, 784, 1047];
    base.forEach((f, i) => tone(f * (rarity >= 4 ? 1.335 : 1), 0.32, 'triangle', 0.11, null, i * 0.11));
    noise(0.4, 0.08, 1600, 0.05);
  },
  coin() { tone(1568, 0.09, 'square', 0.05); tone(2093, 0.18, 'square', 0.045, null, 0.07); },
  denied() { tone(220, 0.16, 'square', 0.06, 180); },
  ui() { tone(740, 0.06, 'sine', 0.05); },
};
