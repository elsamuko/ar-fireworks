// Steadies the sensor orientation and lines it up with the camera picture.
// - Adaptive low-pass: heavy while the phone is nearly still, light once it really turns.
// - Short history: the camera picture arrives late, so the pose is read back equally late.
const MIN_CUTOFF = 2.5; // Hz, smoothing at rest
const RESPONSE = 30; // extra Hz per radian between filtered and measured pose
const HISTORY = 500; // ms

function blend(a, b, k) { // normalised lerp, fine for the small steps here
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const q = a.map((v, i) => v + (b[i] * s - v) * k);
  const l = Math.hypot(...q);
  return q.map((v) => v / l);
}

function angleBetween(a, b) {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  return 4 * Math.asin(Math.min(1, Math.hypot(...a.map((v, i) => v - b[i] * s)) / 2));
}

export function createStabilizer() {
  const past = []; // { t, q }, oldest first
  return {
    push(t, q) {
      const last = past[past.length - 1];
      if (last) {
        const dt = (t - last.t) / 1000;
        if (dt <= 0) return;
        const cutoff = MIN_CUTOFF + RESPONSE * angleBetween(last.q, q);
        q = blend(last.q, q, 1 - Math.exp(-2 * Math.PI * cutoff * dt));
      }
      past.push({ t, q });
      while (past.length > 2 && past[1].t < t - HISTORY) past.shift();
    },
    sample(t) {
      let i = past.length - 1;
      if (i < 0) return null;
      while (i > 0 && past[i].t > t) i--;
      const a = past[i], b = past[i + 1];
      if (!b || t <= a.t) return a.q;
      return blend(a.q, b.q, (t - a.t) / (b.t - a.t));
    },
  };
}
