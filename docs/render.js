import { STRIDE, GRAVITY } from './shells.js';

const TRAIL = 28; // ghost copies per particle

const BG_VS = `#version 300 es
out vec2 p;
void main() { p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, 0, 1); }`;

// Camera picture, dimmed and lit by the bursts; a plain night sky if there is no camera.
const BG_FS = `#version 300 es
precision highp float;
in vec2 p; out vec4 o;
uniform sampler2D u_video; uniform bool u_hasVideo; uniform vec2 u_cover, u_focal;
uniform mat3 u_cam; uniform float u_dim; uniform vec3 u_light;
void main() {
  vec3 c;
  if (u_hasVideo) {
    vec2 uv = .5 + .5 * p * u_cover;
    c = texture(u_video, vec2(uv.x, 1. - uv.y)).rgb;
    c = c * u_dim + c * u_light * .5;
  } else {
    float h = normalize(u_cam * vec3(p / u_focal, -1.)).z;
    c = h > 0. ? mix(vec3(.075, .07, .13), vec3(.012, .016, .045), sqrt(h)) : vec3(.012, .013, .018);
    c += u_light * (h > 0. ? .035 : .02);
  }
  o = vec4(c, 1);
}`;

const FW_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 a_pos; layout(location=1) in vec3 a_vel;
layout(location=2) in vec3 a_c1; layout(location=3) in vec3 a_c2;
layout(location=4) in vec4 a_t;  // birth, life, size, drag
layout(location=5) in vec3 a_m;  // gravity, flicker, trail
uniform mat3 u_cam; uniform vec2 u_focal; uniform float u_time, u_px;
out vec3 v_col;
void main() {
  float k = float(gl_InstanceID) / ${TRAIL}.;
  float now = u_time - a_t.x;
  float age = now - k * .6 * a_m.z;
  gl_Position = vec4(2, 2, 2, 1); gl_PointSize = 1.; v_col = vec3(0);
  if (age < 0. || now > a_t.y || (gl_InstanceID > 0 && a_m.z == 0.)) return;

  float e = (1. - exp(-a_t.w * age)) / a_t.w;
  vec3 p = a_pos + a_vel * e;
  p.z -= ${GRAVITY} * a_m.x / a_t.w * (age - e);
  vec3 c = (p - vec3(0, 0, 1.6)) * u_cam;  // world to camera
  float d = -c.z;
  if (d < 1.) return;
  gl_Position = vec4(c.xy * u_focal, 0, d);
  gl_PointSize = clamp(a_t.z * (1. - .6 * k) * u_px / d, 2., 500.);

  float s = now / a_t.y;
  float seed = fract(sin(float(gl_VertexID) * 12.9898) * 43758.5453);
  float glow = (1. - s * s * s) * pow(1. - k, 1.5) * (gl_InstanceID > 0 ? .45 : 1.);
  glow *= mix(1., step(.45, fract(seed + u_time * (9. + 7. * seed))) * 1.6, a_m.y);
  v_col = mix(mix(a_c1, a_c2, smoothstep(.25, .7, s)), vec3(1, .95, .85), .8 * exp(-now * 7.)) * glow;
}`;

const FW_FS = `#version 300 es
precision mediump float;
in vec3 v_col; out vec4 o;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float f = max(0., 1. - r);
  float core = smoothstep(.45, .1, r);
  o = vec4(v_col * (f * f * .7 + core) + core * .3 * dot(v_col, vec3(.33)), 1);
}`;

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl || gl.isContextLost()) return null;

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return { p, u: (n) => gl.getUniformLocation(p, n) };
  };
  const uniforms = (prog, names) => Object.fromEntries(names.map((n) => [n, prog.u('u_' + n)]));

  const bg = program(BG_VS, BG_FS), fw = program(FW_VS, FW_FS);
  const ub = uniforms(bg, ['hasVideo', 'cover', 'focal', 'cam', 'dim', 'light']);
  const uf = uniforms(fw, ['cam', 'focal', 'time', 'px']);
  const emptyVao = gl.createVertexArray();

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3));
  let lastFrame = -1;

  return {
    upload({ data, count }) {
      const vao = gl.createVertexArray(), buf = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      let off = 0;
      [3, 3, 3, 3, 4, 3].forEach((n, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, off * 4);
        off += n;
      });
      return { vao, buf, count };
    },
    free(m) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.buf); },

    // focalPx: focal length in CSS pixels. Returns the ms spent on a new camera picture, or null.
    draw({ width, height, cam, focalPx, video, dim, light, shells, time }) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = Math.round(width * dpr), H = Math.round(height * dpr);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      let uploadMs = null;
      gl.viewport(0, 0, W, H);
      const focal = [(2 * focalPx) / width, (2 * focalPx) / height];

      gl.disable(gl.BLEND);
      gl.useProgram(bg.p);
      gl.bindVertexArray(emptyVao);
      if (video) {
        if (video.currentTime !== lastFrame) {
          const start = performance.now();
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
          uploadMs = performance.now() - start;
          lastFrame = video.currentTime;
        }
        const s = Math.max(width / video.videoWidth, height / video.videoHeight);
        gl.uniform2f(ub.cover, width / (video.videoWidth * s), height / (video.videoHeight * s));
      }
      gl.uniform1i(ub.hasVideo, video ? 1 : 0);
      gl.uniform2fv(ub.focal, focal);
      gl.uniformMatrix3fv(ub.cam, false, cam);
      gl.uniform1f(ub.dim, dim);
      gl.uniform3fv(ub.light, light);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(fw.p);
      gl.uniformMatrix3fv(uf.cam, false, cam);
      gl.uniform2fv(uf.focal, focal);
      gl.uniform1f(uf.px, focalPx * dpr * 3);
      for (const s of shells) {
        gl.uniform1f(uf.time, time - s.t0);
        gl.bindVertexArray(s.mesh.vao);
        gl.drawArraysInstanced(gl.POINTS, 0, s.mesh.count, TRAIL);
      }
      return uploadMs;
    },
  };
}
