// audio.js — every sound is synthesized with WebAudio: engine hum, countdown beeps,
// pickup chimes, boost whoosh, rocket launch, spin-out wobble and the finish fanfare.
// No audio files, so the game stays fully offline from its own folder.

let ctx = null, master = null, engineOsc = null, engineGain = null, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 720;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(master);
    engineOsc.start();
  } catch { ctx = null; }
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; }
export function isMuted() { return muted; }

export function engineSound(speedRatio, racing) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(58 + Math.abs(speedRatio) * 168, t, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.045 + Math.abs(speedRatio) * 0.05 : 0, t, 0.09);
}

function tone(freq, dur, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, freqFrom, freqTo) {
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(freqFrom, t0);
  filter.frequency.exponentialRampToValueAtTime(freqTo, t0 + dur);
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(t0);
}

export const sfx = {
  countBeep(final) { tone(final ? 880 : 440, final ? 0.55 : 0.22, 'square', 0.16); },
  pickup() { tone(988, 0.12, 'sine', 0.2); tone(1319, 0.18, 'sine', 0.2, null, 0.08); },
  coin() { tone(1568, 0.09, 'triangle', 0.16); tone(2093, 0.14, 'triangle', 0.14, null, 0.05); },
  boost() { noiseBurst(0.45, 0.24, 500, 2400); tone(392, 0.4, 'sawtooth', 0.07, 784); },
  rocket() { noiseBurst(0.7, 0.2, 300, 1800); },
  explosion() { noiseBurst(0.5, 0.34, 900, 120); tone(110, 0.45, 'sine', 0.3, 42); },
  spin() { tone(660, 0.7, 'triangle', 0.2, 165); },
  shield() { tone(523, 0.3, 'sine', 0.18, 1047); },
  lap(finalLap) { tone(784, 0.16, 'square', 0.13); tone(finalLap ? 1175 : 988, 0.3, 'square', 0.13, null, 0.14); },
  fanfare(win) {
    const notes = win ? [523, 659, 784, 1047, 784, 1047] : [392, 523, 659, 784];
    notes.forEach((n, i) => tone(n, 0.34, 'triangle', 0.22, null, i * 0.16));
  },
};
