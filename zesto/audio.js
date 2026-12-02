// Sound effects made in the browser (Web Audio), so there are no files to license.
// Music: BRAND.music in assets.js points at a looping file (currently CC0 "Happy Clappy Loop" by OwlishMedia, OpenGameArt).
let ctx = null, master = null;
let muted = false;
try { muted = localStorage.getItem('zesto-muted') === '1'; } catch {}

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

export function isMuted() { return muted; }
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('zesto-muted', muted ? '1' : '0'); } catch {}
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

// Quiet: attract mode plays silently so an idle stall isn't beeping all day
let quiet = false;
export function setQuiet(q) { quiet = q; }

function tone({ type = 'sine', from, to = from, dur = 0.12, vol = 0.4, delay = 0 }) {
  if (!ctx || quiet) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise({ dur = 0.15, vol = 0.25, freq = 1200, delay = 0 }) {
  if (!ctx || quiet) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

export const sfx = {
  // catch: a juicy "pop" that rises in pitch as the combo grows
  catch(combo = 0) {
    const base = 520 * Math.pow(1.06, Math.min(combo, 12));
    tone({ type: 'sine', from: base, to: base * 1.8, dur: 0.11, vol: 0.35 });
    noise({ dur: 0.08, vol: 0.12, freq: 2500 });
  },
  golden() {
    [880, 1109, 1319, 1760].forEach((f, i) => tone({ type: 'triangle', from: f, dur: 0.18, vol: 0.28, delay: i * 0.06 }));
  },
  bee() {
    if (!ctx || quiet) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 170;
    lfo.frequency.value = 38; lg.gain.value = 40;
    lfo.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(master);
    o.start(t); lfo.start(t); o.stop(t + 0.37); lfo.stop(t + 0.37);
    tone({ type: 'square', from: 220, to: 110, dur: 0.25, vol: 0.12 });
  },
  bounce() { tone({ type: 'triangle', from: 300, to: 180, dur: 0.09, vol: 0.2 }); },
  combo() { [660, 990].forEach((f, i) => tone({ type: 'square', from: f, dur: 0.08, vol: 0.12, delay: i * 0.07 })); },
  tick() { tone({ type: 'square', from: 1200, dur: 0.04, vol: 0.08 }); },
  end() { [784, 659, 523, 392].forEach((f, i) => tone({ type: 'triangle', from: f, dur: 0.22, vol: 0.25, delay: i * 0.12 })); },
  start() { [523, 659, 784].forEach((f, i) => tone({ type: 'triangle', from: f, dur: 0.14, vol: 0.22, delay: i * 0.08 })); },
};

// ---------- Optional music ----------
// Played as a Web Audio buffer so the loop repeats with no gap, and the mute button covers it.
let musicBuf = null, musicLoading = null, musicSrc = null, musicGain = null, musicWanted = false;
function loadMusic(url) {
  if (!musicLoading) {
    musicLoading = fetch(url)
      .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(b => ctx.decodeAudioData(b))
      .then(buf => (musicBuf = buf))
      .catch(() => null); // no music file: stay silent
  }
  return musicLoading;
}
export function startMusic(url) {
  if (!url || !ctx) return; // no licensed music file set yet
  musicWanted = true;
  loadMusic(url).then(buf => {
    if (!buf || !musicWanted) return;
    stopSource();
    if (!musicGain) { musicGain = ctx.createGain(); musicGain.gain.value = 0.5; musicGain.connect(master); }
    musicSrc = ctx.createBufferSource();
    musicSrc.buffer = buf; musicSrc.loop = true;
    musicSrc.connect(musicGain);
    musicSrc.start();
  });
}
function stopSource() { if (musicSrc) { try { musicSrc.stop(); } catch {} musicSrc.disconnect(); musicSrc = null; } }
export function stopMusic() { musicWanted = false; stopSource(); }
