/** Casino sounds synthesised with Web Audio, so there are no audio files to load. */
let ctx: AudioContext | null = null;
let enabled = true;

export function setSound(on: boolean) {
  enabled = on;
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** A chip clack: a short filtered noise burst. */
function clack(c: AudioContext, at: number, pitch = 2500, gain = 0.35) {
  const len = Math.floor(c.sampleRate * 0.04);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = pitch;
  f.Q.value = 3;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(c.destination);
  src.start(at);
}

function tone(c: AudioContext, at: number, freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.15) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + dur + 0.05);
}

export const sound = {
  chip() {
    const c = ac();
    if (c) clack(c, c.currentTime, 2800 + Math.random() * 600);
  },
  lock() {
    const c = ac();
    if (!c) return;
    clack(c, c.currentTime, 2200);
    clack(c, c.currentTime + 0.07, 2600);
    clack(c, c.currentTime + 0.12, 3000, 0.25);
  },
  win() {
    const c = ac();
    if (!c) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(c, c.currentTime + i * 0.08, f, 0.35, 'triangle'));
    for (let i = 0; i < 5; i++) clack(c, c.currentTime + 0.3 + i * 0.05, 3000 + i * 200, 0.2);
  },
  lose() {
    const c = ac();
    if (!c) return;
    tone(c, c.currentTime, 196, 0.25, 'sawtooth', 0.08);
    tone(c, c.currentTime + 0.18, 147, 0.4, 'sawtooth', 0.08);
  },
  fanfare() {
    const c = ac();
    if (!c) return;
    [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(c, c.currentTime + i * 0.12, f, 0.4, 'triangle'));
  },
};

/** Keeps the screen on during a game, so the phone doesn't lock and drop the connection. */
let lock: WakeLockSentinel | null = null;
let wantLock = false;

export async function keepAwake(on: boolean) {
  wantLock = on;
  if (!on) {
    await lock?.release().catch(() => {});
    lock = null;
    return;
  }
  if (lock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => (lock = null));
  } catch {
    lock = null;
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wantLock) void keepAwake(true);
  });
}
