// Harvest Cup — procedural sound.
// One job: every sound the game makes, synthesised with WebAudio.
// No audio files, no network; the context starts on the first user gesture.

let ctx = null;
let crowd = null;
let crowdGain = null;
let muted = false;

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  // A looped crowd bed: filtered noise, kept quiet until a goal lifts it.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 480;
  filter.Q.value = 0.6;
  crowdGain = ctx.createGain();
  crowdGain.gain.value = 0.0;
  src.connect(filter).connect(crowdGain).connect(ctx.destination);
  src.start();
  crowd = src;
  return ctx;
}

// Call from a user gesture (first key or click) so the browser allows sound.
export function unlockAudio() {
  const c = ensureCtx();
  if (c && c.state === 'suspended') c.resume();
}

function tone(freq, dur, type, vol, when = 0, slideTo = null) {
  if (muted) return;
  const c = ensureCtx();
  if (!c) return;
  const t0 = c.currentTime + when;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export function playKick(power = 0.5) {
  tone(150 + power * 90, 0.09, 'sine', 0.5, 0, 60);
  tone(900, 0.03, 'square', 0.08);
}

export function playWhistle(times = 1) {
  for (let i = 0; i < times; i++) {
    tone(2350, 0.22, 'square', 0.12, i * 0.28);
    tone(2480, 0.22, 'square', 0.07, i * 0.28);
  }
}

export function playGoalCheer() {
  if (muted) return;
  const c = ensureCtx();
  if (!c) return;
  // The crowd bed swells, then settles back over a few seconds.
  const now = c.currentTime;
  crowdGain.gain.cancelScheduledValues(now);
  crowdGain.gain.setValueAtTime(crowdGain.gain.value, now);
  crowdGain.gain.linearRampToValueAtTime(0.22, now + 0.25);
  crowdGain.gain.exponentialRampToValueAtTime(0.02, now + 3.2);
  tone(523, 0.5, 'triangle', 0.12, 0.05);
  tone(659, 0.5, 'triangle', 0.12, 0.12);
  tone(784, 0.8, 'triangle', 0.14, 0.2);
}

export function playSave() {
  tone(300, 0.12, 'sine', 0.25, 0, 140);
}

export function setMuted(m) {
  muted = m;
  if (crowdGain) crowdGain.gain.value = 0;
}

// The game loop hands each event in once; the sound module decides what to play.
export function playEvent(ev) {
  if (!ev) return;
  if (ev.type === 'kick') playKick(ev.power ?? 0.5);
  else if (ev.type === 'goal') playGoalCheer();
  else if (ev.type === 'whistle') playWhistle(ev.times ?? 1);
  else if (ev.type === 'save') playSave();
}
