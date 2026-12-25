// Turns uneven sensor readings into a steady view.
// Phones deliver readings irregularly: a Pixel 8 with Firefox showed 35 per second with
// gaps up to 165 ms. So instead of filtering reading by reading, every frame fits a short
// constant-speed motion through the readings around the wanted moment. That averages out
// noise, bridges gaps, and predicts briefly if the next reading is late.
const REACH = 200; // ms, readings this far from the wanted moment still count
const EASE = 60; // ms, softens corrections when a late reading comes in
const MAX_PREDICT = 200; // ms past the newest reading, then hold still
const HISTORY = 700; // ms

const mul = (a, b) => [ // quaternions [x, y, z, w]
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];

// Rotation vector (axis * angle, world axes) that turns b into a, and back.
function difference(a, b) {
  const d = mul(a, [-b[0], -b[1], -b[2], b[3]]);
  const s = Math.hypot(d[0], d[1], d[2]), sign = d[3] < 0 ? -1 : 1;
  const k = s < 1e-9 ? 2 * sign : (2 * sign * Math.atan2(s, Math.abs(d[3]))) / s;
  return [d[0] * k, d[1] * k, d[2] * k];
}
function turn(q, r) {
  const a = Math.hypot(...r), k = a < 1e-9 ? 0.5 : Math.sin(a / 2) / a;
  const p = mul([r[0] * k, r[1] * k, r[2] * k, Math.cos(a / 2)], q), l = Math.hypot(...p);
  return p.map((v) => v / l);
}

export function createStabilizer() {
  let past = []; // { t, q }, oldest first
  let out = null, outTime = 0;

  // Weighted straight-line fit around time t; returns the pose there and the turning speed.
  function fit(t) {
    const ref = past[past.length - 1].q;
    let W = 0, mt = 0;
    const mx = [0, 0, 0];
    const rows = past.map((p) => {
      const dt = p.t - t, u = Math.min(1, Math.abs(dt) / REACH);
      // The tiny extra weight keeps the nearest readings in use when none is within reach.
      const w = (1 - u * u) ** 2 + 1e-6 * Math.exp(-Math.abs(dt) / 50);
      const x = difference(p.q, ref);
      W += w;
      mt += w * dt;
      for (let i = 0; i < 3; i++) mx[i] += w * x[i];
      return { w, dt, x };
    });
    mt /= W;
    for (let i = 0; i < 3; i++) mx[i] /= W;
    let vv = 0;
    const c = [0, 0, 0];
    for (const { w, dt, x } of rows) {
      vv += (w / W) * (dt - mt) ** 2;
      for (let i = 0; i < 3; i++) c[i] += (w / W) * (dt - mt) * (x[i] - mx[i]);
    }
    const speed = c.map((v) => v / (vv + 10)); // rad per ms; +10 ms² avoids wild slopes
    return { q: turn(ref, mx.map((v, i) => v - speed[i] * mt)), speed };
  }

  return {
    push(t, q) {
      past.push({ t, q });
      while (past[0].t < t - HISTORY) past.shift();
    },
    reset() { past = []; out = null; },
    // now, lag in ms. Call once per frame.
    sample(now, lag) {
      if (!past.length) return null;
      const limit = past[past.length - 1].t + MAX_PREDICT, t = now - lag;
      const { q, speed } = fit(Math.min(t, limit));
      const dt = now - outTime;
      outTime = now;
      if (!out || dt > 250) out = q;
      else {
        const predicted = t < limit ? turn(out, speed.map((v) => v * dt)) : out;
        out = turn(predicted, difference(q, predicted).map((v) => v * (1 - Math.exp(-dt / EASE))));
      }
      return out;
    },
  };
}
