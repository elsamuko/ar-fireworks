// Smoke left behind by the shells: soft puffs that drift, grow and light up with the bursts around them.
const LIFE = 16, MAX = 90; // seconds, puffs in total
const FLOATS = 8; // per puff: position, radius, colour, seed

const rnd = (a, b) => a + Math.random() * (b - a);
const turn = rnd(0, 2 * Math.PI), wind = [3 * Math.cos(turn), 3 * Math.sin(turn), 0.5]; // m/s
let puffs = [];

export function addSmoke(at, t, big) {
  const spread = big ? 75 : 34;
  for (let i = 0; i < (big ? 14 : 6); i++) {
    puffs.push({
      t, p: at.map((v) => v + rnd(-spread, spread) * Math.random()), v: wind.map((v) => v + rnd(-0.8, 0.8)),
      radius: rnd(15, 24) * (big ? 1.5 : 1), density: rnd(0.6, 1), seed: rnd(0, 100),
    });
  }
  if (puffs.length > MAX) puffs = puffs.slice(-MAX); // the oldest are the faintest
}

// lights: [{ p, c }], c already as bright as the burst is right now
export function smokeAt(t, lights) {
  puffs = puffs.filter((s) => t - s.t < LIFE);
  const data = new Float32Array(puffs.length * FLOATS);
  puffs.forEach((s, i) => {
    const age = t - s.t, p = s.p.map((v, k) => v + s.v[k] * age);
    const density = s.density * Math.min(1, age / 1.2) * (1 - age / LIFE) ** 1.5;
    const c = [0.02, 0.02, 0.023]; // hardly visible without a burst
    for (const l of lights) {
      const d2 = (l.p[0] - p[0]) ** 2 + (l.p[1] - p[1]) ** 2 + (l.p[2] - p[2]) ** 2;
      const k = 0.3 / (1 + d2 / 3600);
      for (let j = 0; j < 3; j++) c[j] += l.c[j] * k;
    }
    data.set([...p, s.radius * (2.6 - 1.6 * Math.exp(-age / 4)), ...c.map((v) => v * density), s.seed], i * FLOATS);
  });
  return { data, count: puffs.length };
}
