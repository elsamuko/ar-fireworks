// The controls over the sky: shell icons, dimming, touch feedback.
const $ = (id) => document.getElementById(id);
const hud = $('hud'), dock = $('types');
const DIM_AFTER = 4000; // ms without a tap

// ---- shell icons, drawn in a 32 x 32 box around the centre ----
const GOLD = '#ffc45e', PINK = '#ff6f9c', BLUE = '#7cc8ff', PALE = '#fff3dc';
const around = (n, draw, turn = 0) => Array.from({ length: n }, (_, i) => {
  const a = ((i + turn) / n) * Math.PI * 2;
  return draw(Math.sin(a), -Math.cos(a));
}).join('');
const dot = (x, y, r, c) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${c}"/>`;
const line = (x1, y1, x2, y2, c, w = 1.7) => `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${c}" stroke-width="${w}"/>`;
const rays = (n, from, to, c, cx = 0, cy = 0, w) => around(n, (x, y) => line(cx + x * from, cy + y * from, cx + x * to, cy + y * to, c, w));
const HEART = 'M0 11C-15 1-12-10-6-10C-2.500-10-.5-7.500 0-5C.5-7.500 2.500-10 6-10C12-10 15 1 0 11Z';

const ICONS = {
  Random: rays(7, 2, 6, GOLD, -6, -5, 1.6) + rays(7, 1.8, 5, PINK, 7, -3, 1.6) + rays(7, 1.8, 5, BLUE, 0, 8, 1.6),
  Peony: around(12, (x, y) => dot(x * 12.5, y * 12.5, 1.6, PINK)) + around(7, (x, y) => dot(x * 6.5, y * 6.5, 1.5, GOLD)),
  Chrysanthemum: rays(14, 4, 13.5, GOLD),
  Willow: [-12, -8, -4, 4, 8, 12].map((x) => `<path d="M0-9Q${x}-14 ${x} ${12 - Math.abs(x) * 0.6}" stroke="${GOLD}" stroke-width="1.6"/>`).join('')
    + line(0, -8, 0, 13, GOLD, 1.6),
  Ring: `<ellipse rx="13.500" ry="5.500" transform="rotate(-28)" stroke="${BLUE}" stroke-width="2" stroke-dasharray="0 3.150"/>`
    + around(6, (x, y) => dot(x * 4, y * 4, 1.4, GOLD)),
  Heart: `<path d="${HEART}" stroke="${PINK}" stroke-width="2.400" stroke-dasharray="0 3.700"/>`,
  Crackle: rays(8, 3, 7.5, BLUE) + around(8, (x, y) => {
    const cx = x * 12, cy = y * 12;
    return line(cx - 1.5, cy, cx + 1.5, cy, PALE, 1.2) + line(cx, cy - 1.5, cx, cy + 1.5, PALE, 1.2);
  }),
  Draw: `<path d="M-9 9L-7 3L6-10L10-6L-3 7ZM3-7L7-3" stroke="${GOLD}" stroke-width="1.8" stroke-linejoin="round"/>`
    + `<path d="M1 11Q4 7 7 10T13 9" stroke="${PINK}" stroke-width="1.8"/>`,
};

// Marks one button as the chosen shell.
export function press(button) {
  for (const o of [...dock.children, $('emoji')]) o.setAttribute('aria-pressed', o === button);
}

let nameTimer;
export function buildDock(names, chosen, onPick) {
  for (const name of names) {
    const b = document.createElement('button');
    b.setAttribute('aria-label', name);
    b.setAttribute('aria-pressed', name === chosen);
    b.innerHTML = `<svg viewBox="-16 -16 32 32" aria-hidden="true" fill="none" stroke-linecap="round">${ICONS[name] ?? ICONS.Random}</svg>`;
    b.addEventListener('click', () => {
      press(b);
      $('name').textContent = name;
      $('name').classList.add('on');
      clearTimeout(nameTimer);
      nameTimer = setTimeout(() => $('name').classList.remove('on'), 1600);
      onPick(name);
    });
    dock.append(b);
  }
}

// ---- controls turn faint when not in use ----
let dimTimer;
export function wake() {
  hud.classList.remove('dim');
  clearTimeout(dimTimer);
  dimTimer = setTimeout(() => {
    if (!$('settings').hidden || !$('emojis').hidden || !$('shot').hidden || hud.querySelector(':focus-visible')) wake(); // still in use
    else hud.classList.add('dim');
  }, DIM_AFTER);
}
hud.addEventListener('pointerdown', wake);
document.addEventListener('keydown', () => { if (!hud.hidden) wake(); });

$('gear').addEventListener('click', () => {
  $('settings').hidden = !$('settings').hidden;
  $('gear').setAttribute('aria-expanded', !$('settings').hidden);
});

// ---- where a tap landed ----
export function touchMark(x, y) {
  const m = document.createElement('i');
  m.className = 'mark';
  m.style.left = `${x}px`;
  m.style.top = `${y}px`;
  m.addEventListener('animationend', () => m.remove());
  document.body.append(m);
  navigator.vibrate?.(12);
}
