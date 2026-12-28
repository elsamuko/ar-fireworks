import { TYPES, GRAND, DRAWING, EMOJI, SOLID, makeBurst, makeRocket, climb } from './shells.js';
import { createRenderer } from './render.js';
import { pose, look, requestMotion, updatePose, matrix } from './pose.js';
import { buildDock, wake, touchMark } from './ui.js';
import { buildEmojis, closeEmojis, dotsOf } from './emoji.js';
import { initPhoto, showPhoto } from './photo.js';
import { addSmoke, smokeAt } from './smoke.js';
import { createSketch } from './draw.js';
import * as sound from './sound.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view'), video = $('cam');
const SPEED_OF_SOUND = 343, EYE = 1.6;

// ---- settings, remembered between visits ----
const DEFAULTS = { dim: 0.55, fov: 66, lag: 100, headphones: false, smoke: true };
const settings = { ...DEFAULTS };
try { Object.assign(settings, JSON.parse(localStorage.getItem('fireworks') || '{}')); } catch { /* private mode */ }
const isSwitch = (key) => $(key).type === 'checkbox';
const show = (key, value) => { $(key)[isSwitch(key) ? 'checked' : 'value'] = value; };
for (const key of Object.keys(DEFAULTS)) {
  show(key, settings[key]);
  $(key).addEventListener('input', () => {
    settings[key] = isSwitch(key) ? $(key).checked : +$(key).value;
    if (key === 'headphones') sound.setHeadphones(settings.headphones);
    try { localStorage.setItem('fireworks', JSON.stringify(settings)); } catch { /* private mode */ }
  });
}
$('reset').addEventListener('click', () => {
  for (const key of Object.keys(DEFAULTS)) {
    show(key, DEFAULTS[key]);
    $(key).dispatchEvent(new Event('input')); // applies and saves it
  }
});

let msgTimer;
function say(text, ms = 6000) {
  $('msg').textContent = text;
  $('msg').hidden = false;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { $('msg').hidden = true; }, ms);
}

// ---- graphics, which the browser may take away at any time ----
let renderer = null, losses = [], giveUp;
function startRenderer() {
  try { renderer = createRenderer(canvas); } catch (e) { console.warn(e); renderer = null; }
  $('trouble').hidden = !!renderer;
  $('start').disabled = !renderer;
}
startRenderer();
$('retry').addEventListener('click', () => location.reload());

// No automatic reload: after repeated failures browsers block WebGL for the page until they are restarted.
canvas.addEventListener('webglcontextlost', (e) => {
  renderer = null; // pauses the show
  shells = [];
  losses = [...losses.filter((t) => t > performance.now() - 60000), performance.now()];
  clearTimeout(giveUp);
  if (losses.length < 3) {
    e.preventDefault(); // asks the browser to bring the graphics back
    giveUp = setTimeout(() => { $('trouble').hidden = false; }, 4000);
  } else $('trouble').hidden = false;
});
canvas.addEventListener('webglcontextrestored', () => {
  clearTimeout(giveUp);
  startRenderer();
});

// ---- simulation ----
let now = 0, started = false, choice = 'Random', picked = null; // which emoji or shape
let personal = null; // launches the last drawing, emoji or shape once more, for the finale
let shells = [], queue = [], cam = matrix([0, 0, 0, 1]);
const at = (t, fn) => queue.push({ t, fn });

function add(model, extra = {}) {
  shells.push({ mesh: renderer.upload(model), t0: now, end: model.end, ...extra });
}

function panOf(p) { // -1 left .. 1 right, relative to where the phone points
  const right = cam[0] * p[0] + cam[1] * p[1] + cam[2] * p[2];
  return Math.max(-0.8, Math.min(0.8, right / Math.hypot(...p)));
}

const fromHead = (p) => [p[0], p[1], p[2] - EYE];
const placeOf = (p) => ({ pan: panOf(p), pos: fromHead(p) });

// Shells burst neither at the horizon nor right overhead. Drawings may be lower, to stay where they were drawn.
const allowed = (el, type) => Math.max(type === DRAWING ? 0.06 : 0.24, Math.min(1.25, el));
const elevation = (dir) => Math.atan2(dir[2], Math.hypot(dir[0], dir[1]));

// Fire a shell that bursts in the given world direction.
// picture: for drawings, strokes of offsets from the centre at a distance of 1; for emojis and shapes, which one.
function fire(dir, type = choice, picture = picked) {
  if (!renderer) return;
  if (type === 'Random') type = TYPES[Math.floor(Math.random() * TYPES.length)];
  const az = Math.atan2(dir[1], dir[0]);
  const el = allowed(elevation(dir), type);
  const range = 290 + Math.random() * 80;
  const g = range * Math.cos(el);
  const burst = [g * Math.cos(az), g * Math.sin(az), range * Math.sin(el) + EYE];
  const base = [burst[0] + Math.random() * 24 - 12, burst[1] + Math.random() * 24 - 12, 0];
  const flight = 1.1 + burst[2] / 300;

  const silent = !started; // the rockets behind the intro, even if they burst after the start
  add(makeRocket(base, burst, flight));
  const rise = [0, 0.25, 0.5, 0.75, 1].map((s) => fromHead(base.map((v, i) => v + (burst[i] - v) * climb(s))));
  sound.launch(Math.hypot(...base) / SPEED_OF_SOUND, placeOf(base), flight, rise);
  at(now + flight, () => {
    const shape = type === EMOJI ? dotsOf(picture)
      : type === DRAWING ? picture.map((s) => s.map((o) => o.map((v) => v * range))) : picture;
    const model = makeBurst(type, burst, shape), delay = Math.hypot(...burst) / SPEED_OF_SOUND;
    add(model, { light: model.light, at: burst });
    addSmoke(burst, now, type === GRAND);
    if (silent) return;
    sound.boom(delay, placeOf(burst), type === GRAND);
    if (model.pops.length) sound.crackle(delay, placeOf(burst), model.pops);
  });
}

function focalPx() {
  // The lens angle spans the long side of the camera picture, which is scaled to cover the screen.
  const w = innerWidth, h = innerHeight, t = Math.tan((settings.fov * Math.PI) / 360);
  if (!videoReady()) return Math.max(w, h) / 2 / t;
  const s = Math.max(w / video.videoWidth, h / video.videoHeight);
  return (Math.max(video.videoWidth, video.videoHeight) * s) / 2 / t;
}
const videoReady = () => video.srcObject?.active && video.readyState >= 2 && video.videoWidth > 0;

function rayAt(x, y) {
  const f = focalPx(), c = [(x - innerWidth / 2) / f, (innerHeight / 2 - y) / f, -1];
  return [0, 1, 2].map((i) => cam[i] * c[0] + cam[i + 3] * c[1] + cam[i + 6] * c[2]);
}

// Fire a shell that bursts into the drawn strokes, given in px, where and as large as they were drawn.
function fireDrawing(strokes) {
  const all = strokes.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const mid = rayAt((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
  const dist = Math.hypot(...mid), az = Math.atan2(mid[1], mid[0]), el = elevation(mid);
  const axes = (a, e) => [direction(a, e), direction(a, e + Math.PI / 2), [Math.sin(a), -Math.cos(a), 0]]; // away, up, right
  const from = axes(az, el);
  const flat = strokes.map((s) => s.map((p) => {
    const o = rayAt(...p).map((v, i) => (v - mid[i]) / dist);
    return from.map((a) => a[0] * o[0] + a[1] * o[1] + a[2] * o[2]);
  }));
  // Wherever it bursts, the drawing turns along and faces the viewer.
  const launch = (a, e) => {
    const to = axes(a, allowed(e, DRAWING));
    fire(direction(a, e), DRAWING, flat.map((s) => s.map((o) => [0, 1, 2].map((i) => to[0][i] * o[0] + to[1][i] * o[1] + to[2][i] * o[2]))));
  };
  launch(az, el);
  personal = launch;
  navigator.vibrate?.(12);
}

let finaleEnd = 0;
// Where the phone points, high enough for a shell.
function heading() {
  const el = Math.max(0.35, Math.asin(Math.max(-1, Math.min(1, -cam[8]))));
  // Straight up or down has no heading; the top edge of the phone gives one.
  const level = Math.hypot(cam[6], cam[7]) > 0.3, s = cam[8] < 0 ? -1 : 1;
  const az = level ? Math.atan2(-cam[7], -cam[6]) : Math.atan2(cam[4] * s, cam[3] * s);
  return { az, el };
}
const direction = (az, el) => [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)];

function finale() {
  if (now < finaleEnd) return;
  const { az, el } = heading();
  let t = 0;
  for (let i = 0; i < 30; i++) {
    t += i < 18 ? 0.35 + Math.random() * 0.4 : 0.1 + Math.random() * 0.12;
    const a = az + (Math.random() - 0.5) * 0.9, e = el + (Math.random() - 0.5) * 0.45;
    at(now + t, () => fire(direction(a, e), 'Random'));
  }
  if (personal) { // your own drawing or emoji gets the sky to itself
    const launch = personal;
    t += 1.5;
    at(now + t, () => { const h = heading(); launch(h.az, h.el); });
  }
  t += 3; // a deep breath while the sky darkens, then one giant shell where the phone points by then
  at(now + t, () => { const h = heading(); fire(direction(h.az, h.el), GRAND); });
  finaleEnd = now + t + 3;
}

let debug = null; // timing overlay, open the page with ?debug
if (new URLSearchParams(location.search).has('debug')) import('./debug.js').then((m) => { debug = m; });

let photoWanted = false;
initPhoto(() => { photoWanted = true; });

let last = performance.now();
function frame(ms) {
  const began = performance.now();
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (ms - last) / 1000));
  last = ms;
  if (!renderer) return;
  now += dt;
  const lag = videoReady() ? settings.lag : 50; // without a picture, just enough to bridge gaps
  updatePose(lag);
  cam = matrix(pose.q);
  sound.listen(cam);

  const due = queue.filter((e) => e.t <= now);
  if (due.length) {
    queue = queue.filter((e) => e.t > now);
    due.forEach((e) => e.fn());
  }
  shells = shells.filter((s) => {
    if (now - s.t0 < s.end) return true;
    renderer.free(s.mesh);
    return false;
  });

  const light = [0, 0, 0], lamps = [];
  for (const s of shells) {
    if (!s.light) continue;
    const a = now - s.t0, k = 0.9 * Math.exp(-a * 9) + 0.3 * Math.exp(-a * 1.6);
    const c = s.light.map((v) => (0.35 + 0.65 * v) * k);
    for (let i = 0; i < 3; i++) light[i] += c[i];
    if (k > 0.01) lamps.push({ p: s.at, c });
  }
  const uploadMs = renderer.draw({
    width: innerWidth, height: innerHeight, cam, focalPx: focalPx(), video: videoReady() ? video : null,
    dim: settings.dim, light: light.map((v) => Math.min(v, 1.6)), shells, time: now,
    smoke: settings.smoke ? smokeAt(now, lamps) : null,
  });
  if (photoWanted) { // right after drawing, later the picture is gone
    photoWanted = false;
    canvas.toBlob((blob) => { if (blob) showPhoto(blob); else say('The photo did not work. Please try again.'); }, 'image/jpeg', 0.92);
  }
  debug?.onFrame({ t: ms, q: pose.q, uploadMs, workMs: performance.now() - began, lag, shells: shells.length });
}
requestAnimationFrame(frame);

// Something to look at behind the intro.
(function idle() {
  if (started) return;
  if (!document.hidden) {
    const a = Math.PI / 2 + (Math.random() - 0.5) * 0.35, e = 0.42 + Math.random() * 0.25;
    fire([Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)]);
  }
  setTimeout(idle, 2600);
})();

// ---- camera, start ----
async function openCamera() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('insecure');
  video.srcObject = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  await video.play();
}

async function keepAwake() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* optional */ }
}

$('start').addEventListener('click', async () => {
  if (started) return;
  started = true;
  sound.initSound();
  sound.setHeadphones(settings.headphones);
  const motion = requestMotion().catch(() => false); // before any await, or iOS rejects it
  $('intro').hidden = true;
  $('hud').hidden = false;
  wake();
  const motionOk = await motion;
  let cameraError = null;
  try { await openCamera(); } catch (e) { cameraError = e; }
  keepAwake();

  if (!window.isSecureContext) say('Camera and motion sensors need an https:// address. Drag to look around.', 9000);
  else if (cameraError) say('No camera picture, so here is a night sky instead. Allow the camera in the browser settings to change that.', 9000);
  else if (!motionOk) say('Motion access is off. Drag to look around. To allow it, reload the page and tap Start again.', 9000);
  else say('Tap the sky to launch.');
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden || !started) return;
  sound.resumeSound();
  keepAwake();
  if (!video.srcObject) return;
  if (video.srcObject.active) video.play().catch(() => {});
  else openCamera().catch(() => say('The camera stopped. Reload the page to start it again.'));
});

// ---- input ----
const DRAW = 'Draw';
function tapSky(x, y) {
  fire(rayAt(x, y));
  touchMark(x, y);
  wake();
}
const sketch = createSketch(fireDrawing);

const touches = new Map();
canvas.addEventListener('pointerdown', (e) => {
  if (started && choice === DRAW) sketch.down(e.pointerId, e.clientX, e.clientY);
  else touches.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: 0 });
  canvas.setPointerCapture(e.pointerId);
  closeEmojis();
  sound.resumeSound(); // iOS suspends audio after calls and alarms
});
canvas.addEventListener('pointermove', (e) => {
  const steps = e.getCoalescedEvents?.() ?? []; // all points of a fast stroke, not one per frame
  for (const s of steps.length ? steps : [e]) sketch.move(e.pointerId, s.clientX, s.clientY);
  const t = touches.get(e.pointerId);
  if (!t) return;
  const dx = e.clientX - t.x, dy = e.clientY - t.y;
  t.moved += Math.hypot(dx, dy);
  if (!pose.hasSensor && t.moved > 12) look(dx / focalPx(), dy / focalPx());
  t.x = e.clientX;
  t.y = e.clientY;
});
canvas.addEventListener('pointerup', (e) => {
  sketch.up(e.pointerId);
  const t = touches.get(e.pointerId);
  touches.delete(e.pointerId);
  if (t && started && (pose.hasSensor || t.moved <= 12)) tapSky(e.clientX, e.clientY);
});
canvas.addEventListener('pointercancel', (e) => {
  sketch.cancel(e.pointerId);
  touches.delete(e.pointerId);
});

buildDock(['Random', ...TYPES, DRAW], choice, (name) => {
  choice = name;
  if (name === DRAW) say('Draw on the sky, then lift your finger.', 4000);
});
const pickAs = (type) => (which) => {
  choice = type;
  picked = which;
  personal = (az, el) => fire(direction(az, el), type, which);
};
buildEmojis(pickAs(SOLID), pickAs(EMOJI));
$('finale').addEventListener('click', finale);
