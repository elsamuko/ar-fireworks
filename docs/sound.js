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

  bangs.length = 0;
  for (let i = 0; i < BANGS; i++) bangs.push(makeBang());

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
const MATCH = { boom: 0.65, launch: 0.7, crackle: 1 }; // measured, makes headphone mode as loud as stereo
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

// Modelled on a recording: a sharp crack, a rough body mostly between 100 and 600 Hz with a few
// more hits right behind it, and a tail that keeps rolling.
const BANDS = [[57, 0], [113, 0], [226, 0], [453, -2], [905, -9], [4500, -7]]; // Hz, dB
const DECAY = [[0, 4], [0.015, 0], [0.045, -1.5], [0.09, -4], [0.16, -7], [0.275, -12], [0.475, -16], [0.8, -21.5], [1.25, -28], [1.7, -60]]; // s, dB
const CRACK = 0.9, BOOM = 1, BIG = 1.7; // loudness of the first snap, the whole bang, and the last one of the finale
const BANGS = 3; // different ones, each also played at varying speed
const bangs = [];
function makeBang() {
  const rate = ctx.sampleRate, buf = ctx.createBuffer(1, Math.ceil(1.7 * rate), rate), d = buf.getChannelData(0);
  const level = new Float32Array(d.length);
  for (let i = 0, k = 1; i < d.length; i++) {
    const t = i / rate;
    if (t > DECAY[k][0] && k < DECAY.length - 1) k++;
    const [t0, a] = DECAY[k - 1], [t1, b] = DECAY[k];
    level[i] = 10 ** ((a + ((b - a) * (t - t0)) / (t1 - t0)) / 20);
  }
  for (let h = 0; h < 8; h++) { // echoes from the ground and trees
    const start = Math.floor((0.015 + 0.3 * Math.random() ** 1.5) * rate), fade = (0.006 + 0.02 * Math.random()) * rate;
    const base = level[start] * (0.3 + 1.2 * Math.random());
    for (let i = start; i < Math.min(d.length, start + 6 * fade); i++) level[i] += base * Math.exp(-(i - start) / fade);
  }
  for (const [freq, db] of BANDS) {
    // band-pass filter over white noise; high notes fade a little faster
    const w = (2 * Math.PI * freq) / rate, alpha = Math.sin(w) / 2.8, a0 = 1 + alpha;
    const b0 = alpha / a0, a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - alpha) / a0;
    const gain = 10 ** (db / 20) * Math.sqrt(1000 / freq), dull = freq / 2000 / rate;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < d.length; i++) {
      const x = Math.random() * 2 - 1, y = b0 * (x - x2) - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      d[i] += y * gain * level[i] * Math.exp(-i * dull);
    }
  }
  const soft = 1 - Math.exp((-2 * Math.PI * 600) / rate); // distance muffles the body, but not the crack
  for (let i = 0, y = 0; i < d.length; i++) d[i] = y += soft * (d[i] - y);
  for (let i = 0; i < 0.02 * rate; i++) { // the crack: a pressure wave and a snap
    const t = i / rate;
    d[i] += CRACK * ((1 - t / 0.004) * Math.exp(-t / 0.004) + 0.6 * (Math.random() * 2 - 1) * Math.exp(-t / 0.003));
  }
  return buf;
}
export function boom(delay, place, big = false) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, src = ctx.createBufferSource();
  src.buffer = bangs[Math.floor(Math.random() * BANGS)];
  const speed = big ? 0.55 : 0.9 + 0.2 * Math.random(); // the big one is deeper and rolls on
  src.playbackRate.value = speed;
  const g = voice(spot('boom', place, t, t + src.buffer.duration / speed));
  g.gain.value = BOOM * (big ? BIG : 1);
  src.connect(g);
  src.start(t);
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
