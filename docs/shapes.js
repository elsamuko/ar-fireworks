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
  Tetrahedron: solid(CUBE.filter(([x, y, z]) => x * y * z > 0)),
  Cube: solid(CUBE),
  Octahedron: solid([0, 1, 2].flatMap((i) => [1, -1].map((s) => [0, 1, 2].map((k) => (k === i ? s : 0))))),
  Dodecahedron: solid([...CUBE, ...swapped(1 / PHI, PHI)]),
  Icosahedron: solid(swapped(1, PHI)),
};

// A small drawing for the button, seen slightly from the side and above.
export function iconOf(name) {
  const [ca, sa, cb, sb] = [Math.cos(0.45), Math.sin(0.45), Math.cos(0.4), Math.sin(0.4)];
  const view = ([x, y, z]) => {
    const u = x * ca - y * sa, d = x * sa + y * ca;
    return [u * 13, -(z * cb - d * sb) * 13, d * cb + z * sb]; // right, down, away
  };
  const parts = SHAPES[name].lines.flatMap((l) => l.slice(1).map((p, i) => [view(l[i]), view(p)]));
  return `<svg viewBox="-16 -16 32 32" aria-hidden="true" stroke="#ffc45e" stroke-width="1.6" stroke-linecap="round">${
    parts.map(([a, b]) => `<path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}"${
      a[2] + b[2] > 0.1 ? ' opacity=".35"' : ''}/>`).join('')}</svg>`;
}
