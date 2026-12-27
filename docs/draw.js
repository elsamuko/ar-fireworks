// Drawing on the sky: collects strokes, shows them as a faint glow and decides when the drawing is done.
const TAP = 12; // px of movement that make a tap a stroke
const WAIT = 900, WAIT_CLOSED = 400, WAIT_MAX = 1500; // ms without a finger until the drawing is done

const ink = document.getElementById('ink');
const NS = 'http://www.w3.org/2000/svg';

const lengthOf = (s) => s.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 0), 0);

// A heart or star drawn in one go is complete. A round outline may be a face that still gets its eyes.
export function isComplete(strokes) {
  if (strokes.length !== 1) return false;
  const s = strokes[0], length = lengthOf(s), first = s[0], last = s[s.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 0.12 * length) return false;
  let area = 0;
  s.forEach((p, i) => { const q = s[(i + 1) % s.length]; area += (p[0] * q[1] - q[0] * p[1]) / 2; });
  const roundness = (4 * Math.PI * Math.abs(area)) / length ** 2; // 1 for a circle, about 0.7 for a heart
  return roundness < 0.83;
}

// onDone gets the strokes as lists of [x, y] in px, a dot being a list of one;
// onTap gets a tap that is not part of a drawing.
export function createSketch({ onDone, onTap }) {
  const active = new Map(); // finger -> stroke being drawn
  let strokes = [], group = null, timer, liftedAt = 0, longestPause = 0;

  function show(stroke) {
    if (!group) {
      group = document.createElementNS(NS, 'g');
      ink.append(group);
    }
    stroke.lines ??= [0, 1].map(() => group.appendChild(document.createElementNS(NS, 'path')));
    const d = `M${stroke.points.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}${stroke.points.length > 1 ? '' : 'h0'}`;
    for (const line of stroke.lines) line.setAttribute('d', d);
  }

  function finish() {
    const done = strokes, old = group;
    strokes = [];
    group = null;
    longestPause = 0;
    old.classList.add('gone');
    setTimeout(() => old.remove(), 600);
    onDone(done);
  }

  function lifted() {
    if (active.size || !strokes.length) return;
    liftedAt = performance.now();
    const wait = isComplete(strokes) ? WAIT_CLOSED : Math.min(WAIT_MAX, Math.max(WAIT, longestPause * 1.5));
    clearTimeout(timer);
    timer = setTimeout(finish, wait);
  }

  return {
    down(id, x, y) {
      clearTimeout(timer);
      if (strokes.length && !active.size) longestPause = Math.max(longestPause, performance.now() - liftedAt);
      active.set(id, { points: [[x, y]], moved: 0 });
    },
    move(id, x, y) {
      const s = active.get(id);
      if (!s) return;
      const [px, py] = s.points[s.points.length - 1], step = Math.hypot(x - px, y - py);
      if (step < 2) return;
      s.moved += step;
      s.points.push([x, y]);
      if (s.moved > TAP) show(s);
    },
    up(id) {
      const s = active.get(id);
      if (!s) return;
      active.delete(id);
      const isTap = s.moved <= TAP;
      if (isTap && !strokes.length && !active.size) { onTap(...s.points[0]); return; }
      if (isTap) s.points.length = 1; // the eye of a smiley
      show(s);
      strokes.push(s.points);
      lifted();
    },
    cancel(id) { // taken over by the system
      const s = active.get(id);
      if (!s) return;
      active.delete(id);
      s.lines?.forEach((line) => line.remove());
      lifted();
    },
  };
}
