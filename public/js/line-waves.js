/**
 * LineWaves WebGL2 Background Engine (React Bits)
 * https://reactbits.dev/backgrounds/line-waves
 */
(function() {
  'use strict';

  const PIXEL_BUDGET = 2.4e6;
  const MAX_RIPPLES = 4;

const VERTEX = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uPixel;
uniform float uTime;
uniform float uLines;
uniform float uWidth;
uniform float uGlow;
uniform float uBrightness;
uniform float uHighlight;
uniform float uHighlightWidth;
uniform float uWarp;
uniform float uScale;
uniform float uRotation;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform float uCycle;
uniform float uEdge;
uniform vec4 uMouse;
uniform vec4 uRipples[${MAX_RIPPLES}];
uniform float uReveal;
uniform float uLight;
uniform float uOpacity;
out vec4 fragColor;

vec2 rotate(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);
}

float smootherstep(float edge0, float edge1, float x) {
  float t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

float bend(vec2 p, float t) {
  vec2 q = p * 2.0 / uScale;
  float w = 0.6 * sin(q.x * 0.55 + t * 0.4 + 0.6 * sin(q.y * 0.9 - t * 0.28));
  w += 0.21 * sin(q.x * 1.3 - t * 0.33 + q.y * 0.8 + 1.3);
  w += 0.12 * sin(q.y * 2.3 + q.x * 0.9 - t * 0.37 + 0.4);
  return w * uWarp * uScale * 0.46;
}

float river(vec2 p, float y, float t) {
  float drift = 0.7 * (0.18 * sin(p.x * 1.6 - t * 0.33 + 0.7) + 0.1 * sin(p.x * 3.1 + t * 0.21));
  float center = 0.5 * (0.2 * sin(t * 0.17) + 0.08 * sin(t * 0.29 + 1.3));
  float width = 0.13 * uHighlightWidth;
  float near = (y - center - drift) / width;
  float far = (y + 0.22 * sin(t * 0.13 + 2.0) - drift * 0.6 + 0.3) / (width * 0.55);
  return max(exp(-near * near), exp(-far * far) * 0.7);
}

vec3 palette(float x) {
  x = fract(x) * 3.0;
  if (x < 1.0) return mix(uColor1, uColor2, smoothstep(0.0, 1.0, x));
  if (x < 2.0) return mix(uColor2, uColor3, smoothstep(1.0, 2.0, x));
  return mix(uColor3, uColor1, smoothstep(2.0, 3.0, x));
}

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 p = rotate((gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y, uRotation);
  float t = uTime;

  vec2 mouse = rotate(uMouse.xy, uRotation);
  vec2 toMouse = p - mouse;
  float lens = exp(-dot(toMouse, toMouse) / (uMouse.w * uMouse.w));
  p.y -= (p.y - mouse.y) * lens * uMouse.z;

  float ring = 0.0;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 ripple = uRipples[i];
    if (ripple.w <= 0.0) continue;
    float x = (length(p - rotate(ripple.xy, uRotation)) - ripple.z * 0.6) / 0.08;
    float fade = exp(-ripple.z * 1.3) * smoothstep(0.0, 0.12, ripple.z);
    float bump = exp(-x * x);
    p.y -= x * bump * 0.07 * fade;
    ring += bump * fade;
  }

  float w = bend(p, t);
  float y = p.y + w;
  float phi = y * uLines;
  float fw = max(fwidth(phi), 1e-5);
  float crowd = smoothstep(0.18, 0.5, fw);

  float fold = smoothstep(1.3, 2.2, fw * uResolution.y / uLines);
  float shimmer = mix(1.0, smoothstep(0.15, 0.85, noise(vec2(y * 1.6 + t * 0.07, p.x * 0.55 - t * 0.22))), 0.5);
  float lit = max(river(p, y, t), fold * 0.9) * shimmer;
  float light = mix(1.0, 0.07 + 0.93 * lit, uHighlight);
  light += (1.0 - light) * min(lens * step(0.0001, uMouse.z) * 0.9 + ring * 0.6, 1.0);

  float dist = abs(fract(phi + 0.5) - 0.5) / fw;
  float width = uWidth * uPixel * (1.0 + mix(1.5, 0.6, uLight) * lit * uHighlight);
  float cover = clamp(min(dist + width * 0.5, 0.5) - max(dist - width * 0.5, -0.5), 0.0, 1.0);
  cover = mix(cover, min(width * fw, 1.0), crowd);
  float halo = exp(-dist / (2.2 * uPixel)) * (1.0 - crowd) * uGlow;
  float thread = mix(1.0, 0.55 + 0.45 * hash(vec2(floor(phi + 0.5), 7.3)), 0.45 * (1.0 - crowd));

  float span = 0.5 * sqrt(aspect * aspect + 1.0);
  float sweep = -span + (2.0 * span + 0.6) * uReveal;
  float reveal = 1.0 - smoothstep(sweep - 0.6, sweep, p.x);

  float edge = 1.0;
  if (uEdge > 0.0) {
    float ex = min(uv.x, 1.0 - uv.x) * aspect;
    float ey = min(uv.y, 1.0 - uv.y);
    edge = smootherstep(0.0, uEdge * 0.5, ex) * smootherstep(0.0, uEdge * 0.5, ey);
  }

  vec3 tint = palette(y * 0.3 + p.x * 0.2 + uCycle);
  float grain = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;

  if (uLight > 0.5) {
    float low = min(tint.r, min(tint.g, tint.b));
    float chroma = max(tint.r, max(tint.g, tint.b)) - low;
    vec3 hue = (tint - low) / max(chroma, 1e-3);
    vec3 ink = mix(vec3(0.08), hue * 0.56 + 0.06, smoothstep(0.04, 0.2, chroma));
    float alpha = (cover + halo * 0.35) * thread * light * uBrightness * reveal * edge * 0.78 * uOpacity;
    alpha = clamp(alpha + grain, 0.0, 1.0);
    fragColor = vec4(ink * alpha, alpha);
    return;
  }

  float strength = (cover + halo) * thread * light * uBrightness * reveal * edge;
  vec3 color = clamp(tint * strength * uOpacity, 0.0, 1.0);
  float alpha = max(color.r, max(color.g, color.b));
  color = clamp(color + grain, 0.0, 1.0);
  fragColor = vec4(min(color, vec3(alpha)), alpha);
}`;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const parseColor = value => {
  const text = String(value || '').trim();
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const full = hex[1].length === 3 ? hex[1].replace(/./g, digit => digit + digit) : hex[1];
    return [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16) / 255);
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
  if (rgb) return [rgb[1], rgb[2], rgb[3]].map(channel => clamp(parseFloat(channel) / 255, 0, 1));
  return [1, 1, 1];
};

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

const link = gl => {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = vertex && fragment ? gl.createProgram() : null;
  if (!vertex || !fragment || !program) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let index = 0; index < count; index++) {
    const info = gl.getActiveUniform(program, index);
    if (info) uniforms[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
};



  class LineWavesEngine {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.running = false;
      this.opts = Object.assign({
        color1: '#2563eb',
        color2: '#1d4ed8',
        color3: '#0f172a',
        colorCycleSpeed: 0.5,
        speed: 0.35,
        lineCount: 72,
        lineWidth: 1.3,
        glow: 0.65,
        brightness: 1.0,
        highlight: 1,
        highlightWidth: 1.0,
        warpIntensity: 1,
        warpScale: 1,
        rotation: -33,
        edgeFade: 0,
        enableMouseInteraction: true,
        mouseInfluence: 2,
        clickRipple: true,
        intro: true,
        lightMode: false,
        opacity: 1,
        maxDevicePixelRatio: 2
      }, opts);

      this.init();
    }

    init() {
      const gl = this.canvas.getContext('webgl2', {
        alpha: true,
        antialias: true,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance'
      });
      if (!gl) return;
      this.gl = gl;
      this.shader = link(gl);
      if (!this.shader) return;

      this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.vao = gl.createVertexArray();
      this.size = { width: 1, height: 1, ratio: 1 };
      this.pointer = { x: 0, y: 0, inside: false };
      this.lens = { x: 0, y: 0, presence: 0, ready: false };
      this.ripples = [];
      this.rippleData = new Float32Array(MAX_RIPPLES * 4);
      this.time = Math.random() * 60;
      this.cycle = 0;
      this.reveal = this.opts.intro && !this.reduced ? 0 : 1;
      this.raf = 0;
      this.last = 0;
      this.visible = true;
      this.pageVisible = document.visibilityState !== 'hidden';
      this.lost = false;

      this.bindEvents();
      this.resize();
      this.start();
    }

    getSettings() {
      const s = this.opts;
      return {
        color1: parseColor(s.color1),
        color2: parseColor(s.color2),
        color3: parseColor(s.color3),
        cycleSpeed: s.colorCycleSpeed,
        speed: Math.max(0, s.speed),
        lines: clamp(s.lineCount, 2, 400),
        width: clamp(s.lineWidth, 0.25, 12),
        glow: Math.max(0, s.glow !== undefined ? s.glow : 0.6),
        brightness: Math.max(0, s.brightness),
        highlight: clamp(s.highlight, 0, 1),
        highlightWidth: clamp(s.highlightWidth, 0.2, 5),
        warp: clamp(s.warpIntensity, 0, 3),
        scale: clamp(s.warpScale, 0.2, 4),
        rotation: ((s.rotation || 0) * Math.PI) / 180,
        edge: clamp(s.edgeFade, 0, 1),
        mouse: s.enableMouseInteraction,
        influence: clamp(s.mouseInfluence, 0, 5),
        clickRipple: s.clickRipple,
        intro: s.intro,
        light: s.lightMode,
        opacity: clamp(s.opacity, 0, 1),
        maxRatio: clamp(s.maxDevicePixelRatio, 0.5, 3)
      };
    }

    resize() {
      if (!this.canvas || !this.gl) return;
      const s = this.getSettings();
      const cssWidth = Math.max(1, window.innerWidth);
      const cssHeight = Math.max(1, window.innerHeight);
      const ratio = Math.min(
        window.devicePixelRatio || 1,
        s.maxRatio,
        Math.sqrt(PIXEL_BUDGET / (cssWidth * cssHeight))
      );
      const width = Math.max(1, Math.round(cssWidth * ratio));
      const height = Math.max(1, Math.round(cssHeight * ratio));
      if (this.canvas.width !== width || this.canvas.height !== height) {
        this.canvas.width = width;
        this.canvas.height = height;
      }
      this.size.width = cssWidth;
      this.size.height = cssHeight;
      this.size.ratio = width / cssWidth;
    }

    toField(x, y) {
      return [(x - this.size.width / 2) / this.size.height, (this.size.height / 2 - y) / this.size.height];
    }

    bindEvents() {
      this.onResize = () => { this.resize(); this.wake(); };
      window.addEventListener('resize', this.onResize);

      this.onPointerMove = (e) => {
        this.pointer.x = e.clientX;
        this.pointer.y = e.clientY;
        this.pointer.inside = true;
        this.wake();
      };
      this.onPointerDown = (e) => {
        const s = this.getSettings();
        if (!s.clickRipple || this.reduced) return;
        const [x, y] = this.toField(e.clientX, e.clientY);
        this.ripples.push({ x, y, age: 0 });
        if (this.ripples.length > MAX_RIPPLES) this.ripples.shift();
        this.wake();
      };
      this.onVisibility = () => {
        this.pageVisible = document.visibilityState !== 'hidden';
        this.wake();
      };
      window.addEventListener('pointermove', this.onPointerMove, { passive: true });
      window.addEventListener('pointerdown', this.onPointerDown, { passive: true });
      document.addEventListener('visibilitychange', this.onVisibility);
    }

    wake() {
      if (this.raf || this.lost || !this.visible || !this.pageVisible || !this.running) return;
      this.last = performance.now();
      this.raf = requestAnimationFrame((now) => this.frame(now));
    }

    frame(now) {
      this.raf = 0;
      if (this.lost || !this.running || !this.gl || !this.shader) return;
      const s = this.getSettings();
      const dt = clamp((now - this.last) / 1000 || 0, 0, 0.05);
      this.last = Math.max(this.last, now);
      this.time += dt * s.speed * 2.5 * (this.reduced ? 0.25 : 1);
      this.cycle += dt * s.speed * s.cycleSpeed * 0.05;
      if (this.reveal < 1) this.reveal = Math.min(1, this.reveal + dt / 1.8);

      const tracking = s.mouse && this.pointer.inside && !this.reduced;
      if (tracking) {
        const [x, y] = this.toField(this.pointer.x, this.pointer.y);
        if (!this.lens.ready) {
          this.lens.x = x;
          this.lens.y = y;
          this.lens.ready = true;
        }
        const follow = 1 - Math.exp(-dt * 10);
        this.lens.x += (x - this.lens.x) * follow;
        this.lens.y += (y - this.lens.y) * follow;
      }
      const presence = tracking ? 1 : 0;
      this.lens.presence += (presence - this.lens.presence) * (1 - Math.exp(-dt * 5));
      if (this.lens.presence < 0.002 && !tracking) this.lens.ready = false;

      for (let index = this.ripples.length - 1; index >= 0; index--) {
        this.ripples[index].age += dt;
        if (this.ripples[index].age > 2.6) this.ripples.splice(index, 1);
      }
      this.rippleData.fill(0);
      this.ripples.forEach((ripple, index) => {
        this.rippleData[index * 4] = ripple.x;
        this.rippleData[index * 4 + 1] = ripple.y;
        this.rippleData[index * 4 + 2] = ripple.age;
        this.rippleData[index * 4 + 3] = 1;
      });

      const eased = 1 - Math.pow(1 - this.reveal, 3);
      const gl = this.gl;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.useProgram(this.shader.program);
      gl.bindVertexArray(this.vao);
      const u = this.shader.uniforms;
      gl.uniform2f(u.uResolution, this.canvas.width, this.canvas.height);
      gl.uniform1f(u.uPixel, this.size.ratio);
      gl.uniform1f(u.uTime, this.time);
      gl.uniform1f(u.uLines, s.lines);
      gl.uniform1f(u.uWidth, s.width);
      gl.uniform1f(u.uGlow, s.glow);
      gl.uniform1f(u.uBrightness, s.brightness);
      gl.uniform1f(u.uHighlight, s.highlight);
      gl.uniform1f(u.uHighlightWidth, s.highlightWidth);
      gl.uniform1f(u.uWarp, s.warp * (0.25 + 0.75 * eased));
      gl.uniform1f(u.uScale, s.scale);
      gl.uniform1f(u.uRotation, s.rotation);
      gl.uniform3f(u.uColor1, s.color1[0], s.color1[1], s.color1[2]);
      gl.uniform3f(u.uColor2, s.color2[0], s.color2[1], s.color2[2]);
      gl.uniform3f(u.uColor3, s.color3[0], s.color3[1], s.color3[2]);
      gl.uniform1f(u.uCycle, this.cycle);
      gl.uniform1f(u.uEdge, s.edge);
      gl.uniform4f(u.uMouse, this.lens.x, this.lens.y, this.lens.presence * s.influence * 0.16, 0.2);
      gl.uniform4fv(u.uRipples, this.rippleData);
      gl.uniform1f(u.uReveal, eased);
      gl.uniform1f(u.uLight, s.light ? 1 : 0);
      gl.uniform1f(u.uOpacity, s.opacity);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const settling = Math.abs(presence - this.lens.presence) > 0.002;
      const busy = (s.speed > 0 && !this.reduced) || this.reveal < 1 || settling || this.ripples.length > 0 || tracking;
      if (busy && this.visible && this.pageVisible && this.running) {
        this.raf = requestAnimationFrame((now) => this.frame(now));
      }
    }

    start() {
      this.running = true;
      this.wake();
    }

    stop() {
      this.running = false;
      if (this.raf) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
    }

    destroy() {
      this.stop();
      window.removeEventListener('resize', this.onResize);
      window.removeEventListener('pointermove', this.onPointerMove);
      window.removeEventListener('pointerdown', this.onPointerDown);
      document.removeEventListener('visibilitychange', this.onVisibility);
      if (this.gl && !this.gl.isContextLost()) {
        try {
          this.gl.deleteVertexArray(this.vao);
          this.gl.deleteProgram(this.shader.program);
        } catch (e) {}
      }
    }
  }

  if (typeof window !== 'undefined') {
    window.LineWavesEngine = LineWavesEngine;
  }
})();
