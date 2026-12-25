// Phone orientation -> camera rotation (camera-to-world quaternion, world z up).
// Without a motion sensor, dragging looks around instead.
const RAD = Math.PI / 180;

const mul = (a, b) => [ // [x, y, z, w]
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const rx = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
const ry = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const rz = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];

const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 0;

export function quatFromDevice(alpha, beta, gamma, screenDeg) {
  return mul(mul(mul(rz(alpha * RAD), rx(beta * RAD)), ry(gamma * RAD)), rz(-screenDeg * RAD));
}

export const pose = { hasSensor: false, q: null };
let yaw = 0, pitch = 24 * RAD, sensor = null;

export function look(dYaw, dPitch) {
  yaw += dYaw;
  pitch = Math.max(-0.3, Math.min(1.5, pitch + dPitch));
}

// iOS only shows its prompt if this is called directly from a tap.
export async function requestMotion() {
  const E = window.DeviceOrientationEvent;
  if (!E) return false;
  if (E.requestPermission && (await E.requestPermission()) !== 'granted') return false;
  window.addEventListener('deviceorientation', (e) => {
    if (e.beta === null || e.gamma === null) return;
    sensor = [e.alpha ?? 0, e.beta, e.gamma];
    pose.hasSensor = true;
  });
  return true;
}

export function updatePose(dt) {
  if (!sensor) {
    pose.q = mul(rz(yaw), rx(Math.PI / 2 + pitch));
    return;
  }
  const target = quatFromDevice(...sensor, screenAngle());
  const a = pose.q, k = 1 - Math.exp(-dt / 0.035); // light smoothing against jitter
  const s = a[0] * target[0] + a[1] * target[1] + a[2] * target[2] + a[3] * target[3] < 0 ? -1 : 1;
  const q = a.map((v, i) => v + (target[i] * s - v) * k);
  const l = Math.hypot(...q);
  pose.q = q.map((v) => v / l);
}

// Column-major camera-to-world matrix: columns are right, up, back.
export function matrix([x, y, z, w]) {
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w),
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w),
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y),
  ];
}
