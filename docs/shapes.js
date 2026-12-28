// Wireframes with radius 1 around the centre: a globe and the five Platonic solids.
// Each has corners and lines; a line is a list of points.
const PHI = (1 + Math.sqrt(5)) / 2;
const signs = (n) => (n ? signs(n - 1).flatMap((s) => [[...s, 1], [...s, -1]]) : [[]]);
const CUBE = signs(3);
// All (0, ±a, ±b) and the same with the axes swapped round.
const swapped = (a, b) => signs(2).flatMap(([s, t]) => [[0, s * a, t * b], [s * a, t * b, 0], [t * b, 0, s * a]]);

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function solid(points) {
  const corners = points.map((p) => p.map((v) => v / Math.hypot(...p)));
  const pairs = corners.flatMap((a, i) => corners.slice(i + 1).map((b) => [a, b]));
  const edge = Math.min(...pairs.map(([a, b]) => distance(a, b)));
  return { corners, lines: pairs.filter(([a, b]) => distance(a, b) < edge * 1.01) }; // neighbours are the closest ones
}

function globe() {
  const circle = (at) => Array.from({ length: 49 }, (_, i) => at((i / 48) * 2 * Math.PI));
  const meridians = [0, 1, 2].map((k) => (k * Math.PI) / 3) // three full circles are six lines from pole to pole
    .map((l) => circle((a) => [Math.cos(a) * Math.cos(l), Math.cos(a) * Math.sin(l), Math.sin(a)]));
  return { corners: [[0, 0, 1], [0, 0, -1]], lines: [circle((a) => [Math.cos(a), Math.sin(a), 0]), ...meridians] };
}

export const SHAPES = {
  Globe: globe(),
  Tetrahedron: solid([[0, 0, 3], [Math.sqrt(8), 0, -1], [-Math.sqrt(2), Math.sqrt(6), -1], [-Math.sqrt(2), -Math.sqrt(6), -1]]),
  Cube: solid(CUBE),
  Octahedron: solid([0, 1, 2].flatMap((i) => [1, -1].map((s) => [0, 1, 2].map((k) => (k === i ? s : 0))))),
  Dodecahedron: solid([...CUBE, ...swapped(1 / PHI, PHI)]),
  Icosahedron: solid(swapped(1, PHI)),
};

// Mean width over all directions; 2 for the globe, less for pointed shapes.
export function widthOf(name) {
  const { corners } = SHAPES[name], n = 300;
  if (name === 'Globe') return 2;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const z = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - z * z), a = i * 2.399963;
    const along = corners.map((p) => dot(p, [r * Math.cos(a), r * Math.sin(a), z]));
    sum += Math.max(...along) - Math.min(...along);
  }
  return sum / n;
}

// The outward directions of the faces: planes through three corners with all others on one side.
function facesOf(corners) {
  const faces = [];
  corners.forEach((a, i) => corners.slice(0, i).forEach((b, j) => corners.slice(0, j).forEach((c) => {
    const [u, v] = [b, c].map((p) => p.map((w, k) => w - a[k]));
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const h = dot(n, a), sign = Math.sign(h);
    if (Math.abs(h) > 1e-6 && corners.every((p) => dot(n, p) * sign < h * sign + 1e-6)) faces.push({ n: n.map((w) => w * sign), h: h * sign });
  })));
  return faces;
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// A small drawing for the button, seen slightly from the side and above. Lines at the back are faint.
export function iconOf(name) {
  const { corners, lines } = SHAPES[name], round = name === 'Globe', turn = round ? 0.2 : 0.5, tilt = 0.42;
  const [ct, st, cp, sp] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
  const right = [ct, -st, 0], up = [st * sp, ct * sp, cp], away = [st * cp, ct * cp, -sp];
  const faces = round ? [] : facesOf(corners);
  const isHidden = (a, b) => (faces.length
    ? faces.filter(({ n, h }) => Math.abs(dot(n, a) - h) + Math.abs(dot(n, b) - h) < 1e-6).every(({ n }) => dot(n, away) > 0)
    : dot(a, away) + dot(b, away) > 0);
  // Same apparent size for all: pointed shapes fill less of their radius than round ones.
  const span = (axis) => { const v = corners.map((p) => dot(p, axis)); return [Math.min(...v), Math.max(...v)]; };
  const [[l, r], [b, t]] = round ? [[-1, 1], [-1, 1]] : [span(right), span(up)];
  const size = (round ? 50 : 54) / (r - l + t - b);
  const at = (p) => `${((dot(p, right) - (l + r) / 2) * size).toFixed(1)} ${(((b + t) / 2 - dot(p, up)) * size).toFixed(1)}`;
  const paths = ['', '']; // back, front
  for (const line of lines) {
    let last = null;
    for (let i = 1; i < line.length; i++) {
      const side = isHidden(line[i - 1], line[i]) ? 0 : 1;
      paths[side] += `${side === last ? '' : `M${at(line[i - 1])}`}L${at(line[i])}`;
      last = side;
    }
  }
  if (round) paths[0] = ''; // a plain outline is clearer
  return `<svg viewBox="-16 -16 32 32" aria-hidden="true" stroke="#ffc45e" stroke-linecap="round" stroke-linejoin="round">
    <path d="${paths[0]}" stroke-width="1.2" opacity=".4"/><path d="${paths[1]}" stroke-width="1.6"${
    round ? ' transform="rotate(23.4)"/><circle r="12.5" stroke-width="1.6"' : ''}/></svg>`; // tilted like the Earth
}
