// The emoji button: emojis and shapes to pick from, and turning an emoji into coloured dots for the shell.
import { press } from './ui.js';
import { SHAPES, iconOf } from './shapes.js';

const $ = (id) => document.getElementById(id);
// Mostly bright ones: a firework cannot show black.
const EMOJIS = ('😀 😂 😍 😘 😎 🤩 🥳 😜 😇 🤗 😱 🥶 😈 👻 🤖 👽 💩 🎃 ❤️ 💛 💚 💙 💋 ⭐ 🔥 🌈 ☀️ 🌸 🌻 🍀 🍄 🐱 🐶 🐻 🦊 🦦 🐸 🐷 🦄 🐥 🦩 '
  + '🦋 🐙 🐳 🍕 🍓 🥂 🍾 🎂 🎁 🎄 🚀 👑 👍').split(' ');
const GRID = 40; // dots along the longer side
const known = new Map();

// Returns [{ x, y, c }]: x right and y up, -1..1 along the longer side, c as r, g, b in 0..1.
export function dotsOf(emoji) {
  if (known.has(emoji)) return known.get(emoji);
  const size = 200, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.font = `${size * 0.7}px "Apple Color Emoji", "Noto Color Emoji", "Segoe UI Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(emoji, size / 2, size / 2);
  const px = ctx.getImageData(0, 0, size, size).data;

  let x0 = size, x1 = 0, y0 = size, y1 = 0; // the part that is painted
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (px[(y * size + x) * 4 + 3] < 128) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
    }
  }
  const long = Math.max(x1 - x0, y1 - y0), cell = long / GRID, dots = [];
  for (let y = y0 + cell / 2; y < y1; y += cell) {
    for (let x = x0 + cell / 2; x < x1; x += cell) {
      const sum = [0, 0, 0, 0];
      let n = 0;
      for (let v = Math.floor(y - cell / 2); v < y + cell / 2; v++) {
        for (let u = Math.floor(x - cell / 2); u < x + cell / 2; u++) {
          const i = (v * size + u) * 4, a = (px[i + 3] ?? 0) / 255;
          for (let k = 0; k < 3; k++) sum[k] += (px[i + k] ?? 0) * a;
          sum[3] += a;
          n++;
        }
      }
      if (sum[3] < n / 2) continue;
      const c = sum.slice(0, 3).map((v) => v / sum[3] / 255);
      const top = Math.max(...c);
      if (top < 0.3) continue; // dark parts stay dark sky
      const vivid = c.map((v) => v * (v / top) ** 1.6); // glowing dots look paler than paint
      dots.push({ x: (2 * x - x0 - x1) / long, y: (y0 + y1 - 2 * y) / long, c: vivid });
    }
  }
  known.set(emoji, dots);
  return dots;
}

export function closeEmojis() {
  $('emojis').hidden = true;
  $('emoji').setAttribute('aria-expanded', false);
}

// onPickShape gets the name of a shape, onPickEmoji the emoji.
export function buildEmojis(onPickShape, onPickEmoji) {
  const add = (face, label, onPick) => {
    const b = document.createElement('button');
    b.innerHTML = face;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => {
      $('emoji').innerHTML = face;
      press($('emoji'));
      closeEmojis();
      onPick(label);
    });
    $('emojis').append(b);
  };
  for (const emoji of EMOJIS) add(emoji, emoji, onPickEmoji);
  for (const name of Object.keys(SHAPES)) add(iconOf(name), name, onPickShape);
  $('emojis').children[EMOJIS.length].style.gridColumnStart = 1; // the shapes begin a new row
  $('emoji').addEventListener('click', () => {
    $('emojis').hidden = !$('emojis').hidden;
    $('emoji').setAttribute('aria-expanded', !$('emojis').hidden);
  });
  $('gear').addEventListener('click', closeEmojis);
}
