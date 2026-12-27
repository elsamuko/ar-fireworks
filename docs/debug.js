// Timing overlay, loaded only with ?debug in the address. It measures and changes nothing.
const WINDOW = 5000; // ms

const box = document.createElement('pre');
box.id = 'debug';
box.style.cssText = 'position:fixed;top:calc(70px + env(safe-area-inset-top));left:14px;margin:0;padding:10px 12px;'
  + 'border-radius:8px;background:#080a14d9;font:12px/1.5 ui-monospace,monospace;pointer-events:none;white-space:pre-wrap';
document.getElementById('hud').before(box); // behind the controls

let frames = [], events = [], pictures = [], lastQ = null, shown = 0;

window.addEventListener('deviceorientation', (e) => {
  if (e.beta !== null) events.push({ t: performance.now() });
});

const video = document.getElementById('cam');
const canCount = 'requestVideoFrameCallback' in video;
if (canCount) {
  video.requestVideoFrameCallback(function next(t) {
    pictures.push({ t });
    video.requestVideoFrameCallback(next);
  });
}

const angle = (a, b) => { // degrees between two orientations
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  return (4 * Math.asin(Math.min(1, Math.hypot(...a.map((v, i) => v - b[i] * s)) / 2)) * 180) / Math.PI;
};
const avg = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const max = (a) => a.reduce((m, v) => Math.max(m, v), 0);
const gapsOf = (a) => a.slice(1).map((v, i) => v.t - a[i].t);
const rate = (a) => (a.length > 1 ? (1000 * (a.length - 1)) / (a[a.length - 1].t - a[0].t) : 0);
const f = (v, d = 1) => v.toFixed(d);

// t: frame time; uploadMs: camera picture to GPU, null if none; workMs: whole frame, CPU side
export function onFrame({ t, q, uploadMs, workMs, lag, shells }) {
  frames.push({ t, uploadMs, workMs, step: lastQ ? angle(lastQ, q) : 0 });
  lastQ = q;
  if (t - shown < 1000) return;
  shown = t;
  const recent = (a, now) => a.filter((v) => v.t > now - WINDOW);
  frames = recent(frames, t);
  events = recent(events, performance.now());
  pictures = recent(pictures, performance.now());

  const gaps = gapsOf(frames), usual = [...gaps].sort((a, b) => a - b)[gaps.length >> 1] || 0;
  const late = gaps.filter((g) => g > usual * 1.5).length;
  const uploads = frames.filter((v) => v.uploadMs !== null);
  const steps = frames.map((v) => v.step), mean = avg(steps);
  const still = steps.filter((s) => s < mean * 0.05).length;
  const uneven = Math.sqrt(avg(steps.map((s) => (s - mean) ** 2)));
  const eventGaps = gapsOf(events).sort((a, b) => a - b), pictureGaps = gapsOf(pictures);
  const share = (p) => f(eventGaps[Math.floor(eventGaps.length * p)] || 0, 0);

  box.textContent = [
    `last ${WINDOW / 1000} s, lag ${lag} ms, ${shells} shells`,
    `screen  ${f(rate(frames))} fps, longest ${f(max(gaps), 0)} ms`,
    `        late frames ${late} of ${gaps.length}`,
    `work    avg ${f(avg(frames.map((v) => v.workMs)))} ms, max ${f(max(frames.map((v) => v.workMs)), 0)} ms`,
    `sensor  ${f(rate(events))} Hz, longest gap ${f(max(eventGaps), 0)} ms`,
    `        gaps 50% ${share(0.5)}, 90% ${share(0.9)}, 98% ${share(0.98)} ms`,
    `camera  ${canCount ? `${f(rate(pictures))} fps, longest gap ${f(max(pictureGaps), 0)} ms` : 'rate unknown'}`,
    `        ${video.videoWidth}x${video.videoHeight}`,
    `upload  ${f(uploads.length / (WINDOW / 1000))}/s, avg ${f(avg(uploads.map((v) => v.uploadMs)))} ms, max ${f(max(uploads.map((v) => v.uploadMs)), 0)} ms`,
    `turning ${f(mean * rate(frames))} deg/s`,
    mean * rate(frames) > 0.5
      ? `        uneven ${f((100 * uneven) / mean, 0)}%, frozen ${f((100 * still) / steps.length, 0)}%`
      : '        turn slowly to measure',
    `canvas  ${innerWidth}x${innerHeight} @${f(devicePixelRatio, 2)}`,
  ].join('\n');
}
