// All sounds are synthesised. `delay` is the travel time from the shell to the viewer.
let ctx, out, echo, noise;

export function initSound(volume) { // must be called from a tap
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  ctx.resume();

  out = ctx.createGain();
  out.gain.value = volume;
  const comp = ctx.createDynamicsCompressor();
  out.connect(comp).connect(ctx.destination);

  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // Outdoor rumble: a decaying-noise impulse response, muffled.
  const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const r = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) r[i] = (Math.random() * 2 - 1) * Math.exp((-4.5 * i) / len);
  }
  const conv = ctx.createConvolver();
  conv.buffer = ir;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 650;
  echo = ctx.createGain();
  echo.gain.value = 0.5;
  echo.connect(lp).connect(conv).connect(out);
}

export const setVolume = (v) => { if (out) out.gain.value = v; };
export const resumeSound = () => ctx?.resume();

// ---- where a sound comes from ----
// place: { pan, pos }, pan -1..1 for speakers, pos in metres from the viewer's head (world axes) for headphones.
const MATCH = { boom: 0.7, launch: 0.7, crackle: 1 }; // measured, makes headphone mode as loud as stereo
let headphones = false, spatialUntil = 0;
export const setHeadphones = (on) => { headphones = on; }; // from the next sound on

// Returns the node to play into. until: when the sound is over; track: positions passed from t to until.
function spot(kind, { pan, pos }, t, until, track) {
  if (headphones) {
    const p = ctx.createPanner(), g = ctx.createGain(), all = ctx.createGain();
    p.panningModel = 'HRTF';
    p.rolloffFactor = 0; // the levels already are those at the viewer
    const axes = [p.positionX, p.positionY, p.positionZ];
    axes.forEach((a, i) => {
      a.value = pos[i];
      if (!track) return;
      a.setValueAtTime(track[0][i], t);
      track.forEach((q, k) => { if (k) a.linearRampToValueAtTime(q[i], t + ((until - t) * k) / (track.length - 1)); });
    });
    g.gain.value = MATCH[kind];
    all.connect(p).connect(g).connect(out);
    const around = ctx.createGain(); // the rumble comes from everywhere, so it does not turn along
    around.gain.value = Math.SQRT1_2;
    all.connect(around).connect(echo);
    spatialUntil = Math.max(spatialUntil, until + 0.5);
    return all;
  }
  const tail = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
  if (tail.pan) tail.pan.value = pan;
  tail.connect(out);
  tail.connect(echo);
  return tail;
}

// Call every frame with the camera matrix, so that sounds stay in place when the phone turns.
export function listen(cam) {
  if (!ctx || ctx.currentTime > spatialUntil) return;
  const l = ctx.listener, v = [-cam[6], -cam[7], -cam[8], cam[3], cam[4], cam[5]]; // forward, up
  if (l.forwardX) [l.forwardX, l.forwardY, l.forwardZ, l.upX, l.upY, l.upZ].forEach((a, i) => { a.value = v[i]; });
  else l.setOrientation(...v); // Firefox
}

function voice(dest) {
  const g = ctx.createGain();
  g.gain.value = 0;
  g.connect(dest);
  return g;
}

function burstOfNoise(dest, t, dur, type, freq) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  src.buffer = noise;
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  src.connect(f).connect(dest);
  src.start(t, Math.random() * (2 - Math.min(dur, 1.9)), dur);
  return f;
}

export function boom(delay, place, big = false) {
  const long = big ? 2 : 1; // the big one is deeper and rolls on
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const dest = spot('boom', place, t, t + long), g = voice(dest);
  g.gain.setValueAtTime(0.9, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + long);
  burstOfNoise(g, t, long, 'lowpass', 1800).frequency.exponentialRampToValueAtTime(90, t + 0.7 * long);

  const o = ctx.createOscillator(), og = voice(dest);
  o.frequency.setValueAtTime(big ? 80 : 110, t);
  o.frequency.exponentialRampToValueAtTime(big ? 24 : 32, t + 0.35 * long);
  og.gain.setValueAtTime(1, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.6 * long);
  o.connect(og);
  o.start(t);
  o.stop(t + 0.6 * long);
}

export function launch(delay, place, flight, track) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const g = voice(spot('launch', place, t, t + flight, track));
  g.gain.setValueAtTime(0.35, t);
  g.gain.exponentialRampToValueAtTime(0.03, t + 0.18);
  g.gain.exponentialRampToValueAtTime(0.001, t + flight);
  burstOfNoise(g, t, flight, 'bandpass', 300).frequency.exponentialRampToValueAtTime(1500, t + flight);
}

// Modelled on a recording: not single pops, but hundreds of snaps of about a millisecond
// that merge into a dense crackle and thin out at the end.
const SNAPS = 18; // per visible spark tip
export function crackle(delay, place, pops) {
  if (!ctx) return;
  const rate = ctx.sampleRate, first = Math.min(...pops), spread = 0.15;
  const buf = ctx.createBuffer(1, Math.ceil((Math.max(...pops) - first + 1) * rate), rate);
  const d = buf.getChannelData(0), hiss = noise.getChannelData(0);
  for (const p of pops) {
    for (let k = 0; k < SNAPS; k++) {
      const start = Math.floor((p - first - spread * Math.log(1 - Math.random())) * rate);
      const level = 0.14 + Math.random() ** 5; // many faint ones, few loud
      const fade = (0.0003 + 0.0009 * Math.random()) * rate, end = Math.min(d.length, start + 6 * fade);
      const keep = Math.exp(-1 / fade);
      let j = Math.floor(Math.random() * (hiss.length - 1000));
      for (let i = start, v = level; i < end; i++, v *= keep) d[i] += hiss[j++] * v;
    }
  }
  const src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter();
  src.buffer = buf;
  low.type = 'highpass';
  low.frequency.value = 300;
  high.type = 'lowpass'; // distance swallows the treble
  high.frequency.value = 3600;
  const start = ctx.currentTime + delay + first;
  const g = voice(spot('crackle', place, start, start + buf.duration));
  g.gain.value = 0.15; // stays behind the bangs
  src.connect(low).connect(high).connect(g);
  src.start(start);
}
