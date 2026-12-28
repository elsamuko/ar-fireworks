// Shell definitions. Every particle is a fixed record; the vertex shader computes
// its position from age, so the CPU does nothing per frame.
// World axes: x/y horizontal, z up, metres, seconds. The viewer stands at the origin.

import { SHAPES, widthOf } from './shapes.js';

export const STRIDE = 19; // floats per particle, see push()
export const GRAVITY = 9.81;

const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const COLORS = {
  red: [1, 0.13, 0.08], gold: [1, 0.62, 0.2], green: [0.2, 1, 0.3], blue: [0.2, 0.38, 1],
  violet: [0.72, 0.22, 1], white: [1, 0.92, 0.8], cyan: [0.15, 0.9, 1], pink: [1, 0.25, 0.55],
};
const VIVID = ['red', 'green', 'blue', 'violet', 'cyan', 'pink', 'gold'].map((k) => COLORS[k]);

class Particles {
  data = [];
  end = 0;
  push({ p, v = [0, 0, 0], c, c2 = c, birth = 0, life, size = 0.9, drag = 1.3, grav = 0.35, flicker = 0, trail = 0 }) {
    this.data.push(...p, ...v, ...c, ...c2, birth, life, size, drag, grav, flicker, trail);
    this.end = Math.max(this.end, birth + life);
  }
  finish() { return { data: new Float32Array(this.data), count: this.data.length / STRIDE, end: this.end }; }
}

// Evenly spread unit vectors with a little jitter.
function sphere(n, jitter = 0.08) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const z = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - z * z), a = i * 2.399963;
    const j = 1 + rnd(jitter, -jitter);
    out.push([r * Math.cos(a) * j, r * Math.sin(a) * j, z * j]);
  }
  return out;
}

const scale = (v, s) => [v[0] * s, v[1] * s, v[2] * s];
const madd = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => scale(a, 1 / Math.hypot(...a));

// Real stars are never identical: each flies a little off, burns shorter or longer, brighter or fainter.
// loose: how far off, in m/s.
const wild = (star, loose = Math.hypot(...star.v) * 0.05) => ({
  ...star,
  v: star.v.map((v) => v + rnd(loose, -loose)),
  life: star.life * rnd(1.2, 0.85),
  size: (star.size ?? 0.9) * rnd(1.2, 0.8),
  grav: (star.grav ?? 0.35) * rnd(1.25, 0.8),
  flicker: Math.max(star.flicker ?? 0, 0.25),
});

// Right and up of a flat picture that faces the viewer.
function facing(at) {
  const right = norm(cross(at, [0, 0, 1]));
  return [right, cross(right, norm(at))];
}

// Same closed form as the vertex shader.
function positionAt(p, v, drag, grav, t) {
  const e = (1 - Math.exp(-drag * t)) / drag;
  const q = madd(p, v, e);
  q[2] -= ((GRAVITY * grav) / drag) * (t - e);
  return q;
}

const BURSTS = {
  Peony(ps, at) {
    const c = pick(VIVID), core = pick(VIVID);
    for (const d of sphere(340)) ps.push(wild({ p: at, v: scale(d, 58), c, life: rnd(2.3, 1.7), trail: 0.35 }));
    for (const d of sphere(110)) ps.push(wild({ p: at, v: scale(d, 28), c: core, life: rnd(2, 1.5), trail: 0.3 }));
    return c;
  },
  Chrysanthemum(ps, at) {
    const c = pick(VIVID);
    for (const d of sphere(260)) ps.push(wild({ p: at, v: scale(d, 66), c: COLORS.gold, c2: c, life: rnd(2.9, 2.3), trail: 1, drag: 1.35 }));
    return COLORS.gold;
  },
  Willow(ps, at) {
    for (const d of sphere(190, 0.2)) {
      ps.push(wild({ p: at, v: madd(scale(d, 36), [0, 0, 1], 8), c: COLORS.gold, c2: [0.9, 0.35, 0.08],
        life: rnd(5, 3.8), drag: 1.05, grav: 0.85, trail: 2, size: 0.75, flicker: 0.5 }));
    }
    return COLORS.gold;
  },
  Ring(ps, at) {
    const c = pick(VIVID), c2 = pick(VIVID);
    const n = norm([rnd(1, -1), rnd(1, -1), rnd(1.4, 0.4)]);
    const u = norm(cross(n, [1, 0.01, 0])), w = cross(n, u);
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      const d = madd(scale(u, Math.cos(a)), w, Math.sin(a));
      ps.push(wild({ p: at, v: scale(d, 66), c, life: rnd(2.3, 2), trail: 0.4 }, 2));
    }
    for (const d of sphere(130)) ps.push(wild({ p: at, v: scale(d, 32), c: c2, life: rnd(2.2, 1.7), trail: 0.3 }));
    return c;
  },
  Heart(ps, at) {
    const c = pick([COLORS.red, COLORS.pink]);
    const [right, up] = facing(at);
    for (let i = 0; i < 130; i++) {
      const a = (i / 130) * Math.PI * 2;
      const x = 16 * Math.sin(a) ** 3;
      const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      ps.push(wild({ p: at, v: madd(scale(right, x * 3), up, y * 3 + 4), c, life: rnd(2.7, 2.4), trail: 0.25, size: 1.1 }, 1.5));
    }
    return c;
  },
  Crackle(ps, at, pops) {
    const c = pick([COLORS.red, COLORS.blue, COLORS.violet, COLORS.green]);
    for (const d of sphere(190)) {
      const star = wild({ p: at, v: scale(d, 54), c, c2: COLORS.gold, life: rnd(2.2, 1.3), drag: 1.3, trail: 0.4 });
      const { v, life, drag, grav } = star;
      ps.push(star);
      const q = positionAt(at, v, drag, grav, life);
      pops.push(life);
      for (let k = 0; k < 5; k++) {
        ps.push({ p: q, v: [rnd(16, -16), rnd(16, -16), rnd(16, -16)], c: COLORS.white, birth: life + rnd(0.12),
          life: rnd(0.35, 0.12), drag: 4, size: 0.85, flicker: 1 });
      }
    }
    return c;
  },
};

export const TYPES = Object.keys(BURSTS);

// The last shell of the finale, not offered as a type: about twice the usual size,
// a golden crown with two coloured hearts whose tips crackle as they fall.
export const GRAND = 'Grand';
BURSTS[GRAND] = (ps, at, pops) => {
  const outer = pick(VIVID), inner = pick(VIVID.filter((c) => c !== outer));
  sphere(420).forEach((d, i) => {
    const star = wild({ p: at, v: scale(d, 122), c: COLORS.gold, c2: [1, 0.5, 0.14], life: rnd(5.2, 3.8),
      drag: 1.15, grav: 0.7, trail: 1.5, size: 1.25, flicker: 0.3 });
    const { v, life, drag, grav } = star;
    ps.push(star);
    if (i % 3) return;
    const q = positionAt(at, v, drag, grav, life);
    pops.push(life);
    for (let k = 0; k < 5; k++) {
      ps.push({ p: q, v: [rnd(20, -20), rnd(20, -20), rnd(20, -20)], c: COLORS.white, birth: life + rnd(0.15),
        life: rnd(0.45, 0.15), drag: 4, size: 1.1, flicker: 1 });
    }
  });
  for (const d of sphere(260)) ps.push(wild({ p: at, v: scale(d, 84), c: outer, life: rnd(3.2, 2.5), trail: 0.5, size: 1.2 }));
  for (const d of sphere(130)) ps.push(wild({ p: at, v: scale(d, 44), c: inner, life: rnd(2.9, 2.2), trail: 0.4, size: 1.2 }));
  return COLORS.gold;
};

// The viewer's own drawing, not offered as a type. shape: strokes of world offsets from the centre, in metres.
export const DRAWING = 'Drawing';
BURSTS[DRAWING] = (ps, at, pops, shape) => {
  const c = pick(VIVID), drag = 3; // opens fast, then hangs in the air
  const reach = Math.max(...shape.flat().map((o) => Math.hypot(...o)));
  const dotsOnly = shape.every((s) => s.length === 1);
  const grow = drag * (dotsOnly ? 1 : Math.max(1, 22 / reach)); // small drawings would be unreadable
  const [stars, size] = shape.length === 1 ? [45, 9] : dotsOnly ? [12, 3] : [5, 1.8]; // per dot; the fewer dots, the bigger
  const loose = Math.max(0.8, reach * 0.03); // no star flies exactly where it should
  const star = (o) => ps.push({ p: at, v: scale(o.map((v) => v + rnd(loose, -loose)), grow), c, c2: COLORS.gold,
    life: rnd(4.4, 2.8), trail: rnd(0.4, 0.25), size: rnd(1.25, 0.85), drag, grav: rnd(1.7, 1.1), flicker: 0.25 });
  const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const lengths = shape.map((s) => s.reduce((sum, p, i) => (i ? sum + gap(p, s[i - 1]) : 0), 0));
  const total = lengths.reduce((a, b) => a + b);
  const spacing = total / Math.max(70, Math.min(420, total / 2.2));
  shape.forEach((s, k) => {
    if (s.length === 1) { // a dot
      for (const d of sphere(stars, 0.3)) star(madd(s[0], d, size * rnd(1, 0.4)));
      return;
    }
    const n = Math.max(2, Math.round(lengths[k] / spacing)); // even spacing, however fast the finger was
    let i = 1, before = 0;
    for (let j = 0; j <= n; j++) {
      const want = (j / n) * lengths[k];
      while (i < s.length - 1 && before + gap(s[i], s[i - 1]) < want) { before += gap(s[i], s[i - 1]); i++; }
      const f = Math.min(1, (want - before) / (gap(s[i], s[i - 1]) || 1));
      star(madd(scale(s[i - 1], 1 - f), s[i], f));
    }
  });
  return c;
};

// An emoji, not offered as a type. dots: see dotsOf() in emoji.js.
export const EMOJI = 'Emoji';
BURSTS[EMOJI] = (ps, at, pops, dots) => {
  const [right, up] = facing(at), drag = 3, light = [0, 0, 0];
  for (const { x, y, c } of dots) {
    const v = madd(scale(right, x * 42 + rnd(0.4, -0.4)), up, y * 42 + rnd(0.4, -0.4));
    ps.push({ p: at, v: scale(v, drag), c, life: rnd(4.4, 2.8), // glows out like a drawing, but in its own colours
      trail: rnd(0.4, 0.25), size: rnd(0.95, 0.75), drag, grav: rnd(1.7, 1.1), flicker: 0.25 });
    c.forEach((v, i) => { light[i] += v / dots.length; });
  }
  return light;
};

// A wireframe from shapes.js, turned at random. Not offered as a type; picture is its name.
// For depth, its far side is redder, dimmer and made of smaller stars.
export const SOLID = 'Solid';
const NEAR = ['green', 'blue', 'violet', 'cyan', 'white'].map((k) => COLORS[k]); // far from red
BURSTS[SOLID] = (ps, at, pops, name) => {
  const { corners, lines } = SHAPES[name], near = pick(NEAR), away = norm(at);
  const axis = () => norm([rnd(1, -1), rnd(1, -1), rnd(1, -1)]), x = axis(), z = norm(cross(x, axis())), y = cross(z, x);
  const radius = 90 / widthOf(name), drag = 3, step = 2.8 / radius; // about 90 m wide, 2.8 m between stars
  const mix = (a, b, k) => madd(scale(a, 1 - k), b, k);
  const star = (p, big = 1) => {
    const o = madd(madd(scale(x, p[0]), y, p[1]), z, p[2]);
    const far = 0.5 + 0.5 * (o[0] * away[0] + o[1] * away[1] + o[2] * away[2]), light = 1 - 0.65 * far;
    ps.push({ p: at, v: o.map((v) => (v * radius + rnd(0.7, -0.7)) * drag),
      c: scale(mix(near, COLORS.red, far * 0.8), light), c2: scale(mix(COLORS.gold, COLORS.red, far * 0.67), light),
      life: rnd(4.4, 2.8), trail: rnd(0.4, 0.25), size: rnd(1.1, 0.9) * (1.32 - 0.53 * far) * big, drag, grav: rnd(1.5, 1.1), flicker: 0.25 });
  };
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], n = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / step));
      for (let k = line.length > 2 ? 0 : 1; k < n; k++) star(mix(a, b, k / n)); // corners come below
    }
  }
  for (const p of corners) for (let i = 0; i < 3; i++) star(p, 1.3);
  return near;
};

// picture: the strokes of a drawing, the dots of an emoji or the name of a wireframe.
export function makeBurst(type, at, picture) {
  const ps = new Particles(), pops = [];
  const light = BURSTS[type](ps, at, pops, picture);
  ps.push({ p: at, c: COLORS.white, life: 0.28, size: type === GRAND ? 48 : 22, grav: 0 }); // flash
  return { ...ps.finish(), pops, light };
}

// How much of the way a rising shell has done after the share s of its flight.
const SLOWING = 0.75; // share of the launch speed lost by the burst; 1 would hover there
export const climb = (s) => (1 - (1 - SLOWING * s) ** 2) / (1 - (1 - SLOWING) ** 2);

// Rising shell: sparks left along the path, born as the shell passes.
export function makeRocket(from, to, flight) {
  const ps = new Particles(), n = 150;
  for (let i = 0; i < n; i++) {
    const s = i / n, h = climb(s);
    const p = madd(scale(from, 1 - h), to, h);
    ps.push({ p, v: [rnd(1.2, -1.2), rnd(1.2, -1.2), rnd(0, -4)], c: COLORS.white, c2: COLORS.gold,
      birth: s * flight, life: rnd(0.65, 0.2), size: 0.65, flicker: 0.6 });
  }
  return ps.finish();
}
