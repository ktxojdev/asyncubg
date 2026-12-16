/**
 * 🌠 Lightfall Background Engine (Clean WebGL2 Light Streak Tunnel)
 * Luminous streaks of falling light cascading through a cyber perspective field.
 */
(function() {
  const VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

  const FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uMouse;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform float uSpeed;
uniform float uDensity;
uniform float uGlow;
out vec4 fragColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;
  
  // Smooth interactive mouse parallax
  uv.x += (uMouse.x - 0.5) * 0.12 * (1.0 - uv.y);
  
  // Perspective warp for falling tunnel feel
  float z = 1.0 / max(0.1, uv.y + 1.35);
  vec2 p = vec2(uv.x * z * 2.4, z * 3.6 - uTime * uSpeed * 2.2);
  
  vec3 col = vec3(0.012, 0.016, 0.032);
  
  // Ambient top atmospheric haze
  float topGlow = exp(-uv.y * 1.6) * 0.14;
  col += uColor2 * topGlow;

  // 3 distinct depth layers of hypersonic light streaks
  for (float i = 0.0; i < 3.0; i += 1.0) {
    float layerScale = 12.0 + i * 8.0;
    vec2 st = p * vec2(layerScale, 1.0);
    vec2 id = floor(st);
    vec2 gv = fract(st) - 0.5;

    float rnd = hash(id);
    if (rnd > (1.0 - 0.42 * uDensity)) {
      float speedMult = 0.75 + rnd * 0.7;
      float streakY = fract(p.y * 0.22 * speedMult + rnd * 12.0);
      
      float distX = abs(gv.x);
      float streakTail = smoothstep(0.0, 0.3, streakY) * smoothstep(1.0, 0.3, streakY);
      
      // Radiant head glow
      float headDist = length(vec2(gv.x, streakY - 0.94));
      float headGlow = exp(-headDist * 28.0) * 1.7;
      
      // Luminous beam column
      float beam = (1.0 / (distX * 52.0 + 1.0)) * streakTail;
      
      // Subtle organic twinkle
      float twinkle = 0.85 + 0.15 * sin(uTime * 6.0 + rnd * 40.0);
      
      vec3 streakCol = mix(uColor1, uColor2, rnd);
      if (rnd > 0.75) streakCol = mix(streakCol, uColor3, 0.65);
      
      col += streakCol * (beam + headGlow) * twinkle * uGlow * (1.0 / (z * 0.25 + 1.0));
    }
  }

  // Soft filmic tonemapping
  col = col / (col + vec3(0.8));
  float vig = 1.0 - length(uv) * 0.3;
  col *= max(0.0, vig);

  fragColor = vec4(col, 1.0);
}`;

  const parseHexToRgb = (hex, fallback = [0.38, 0.65, 0.98]) => {
    if (!hex) return fallback;
    const clean = hex.replace('#', '');
    if (clean.length === 6) {
      const num = parseInt(clean, 16);
      return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
    }
    return fallback;
  };

  class LightfallEngine {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.opts = Object.assign({
        colors: ['#ffffff', '#60a5fa', '#38bdf8', '#818cf8'],
        speed: 0.35,
        density: 0.65,
        glow: 1.25
      }, opts);

      this.running = false;
      this.time = 0;
      this.mouse = { x: 0.5, y: 0.5, targetX: 0.5, targetY: 0.5 };
      this.init();
    }

    init() {
      if (!this.canvas) return;
      this.gl = this.canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false });
      if (!this.gl) return;

      const gl = this.gl;

      const vs = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(vs, VERTEX_SHADER);
      gl.compileShader(vs);

      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(fs, FRAGMENT_SHADER);
      gl.compileShader(fs);

      this.program = gl.createProgram();
      gl.attachShader(this.program, vs);
      gl.attachShader(this.program, fs);
      gl.linkProgram(this.program);

      if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
        console.warn('Lightfall compile error:', gl.getProgramInfoLog(this.program));
        return;
      }

      this.uniforms = {
        uResolution: gl.getUniformLocation(this.program, 'uResolution'),
        uTime: gl.getUniformLocation(this.program, 'uTime'),
        uMouse: gl.getUniformLocation(this.program, 'uMouse'),
        uColor1: gl.getUniformLocation(this.program, 'uColor1'),
        uColor2: gl.getUniformLocation(this.program, 'uColor2'),
        uColor3: gl.getUniformLocation(this.program, 'uColor3'),
        uSpeed: gl.getUniformLocation(this.program, 'uSpeed'),
        uDensity: gl.getUniformLocation(this.program, 'uDensity'),
        uGlow: gl.getUniformLocation(this.program, 'uGlow')
      };

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      const aPos = gl.getAttribLocation(this.program, 'aPosition');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      this.resize();
      this.bindEvents();
    }

    bindEvents() {
      this.onResize = () => this.resize();
      this.onPointerMove = (e) => {
        this.mouse.targetX = e.clientX / window.innerWidth;
        this.mouse.targetY = e.clientY / window.innerHeight;
      };
      window.addEventListener('resize', this.onResize);
      window.addEventListener('pointermove', this.onPointerMove);
    }

    resize() {
      if (!this.canvas || !this.gl) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }

    start() {
      this.running = true;
      let lastTime = performance.now();
      const loop = (t) => {
        if (!this.running) return;
        const dt = (t - lastTime) * 0.001;
        lastTime = t;
        this.time += dt;

        // Smooth mouse lerp
        this.mouse.x += (this.mouse.targetX - this.mouse.x) * 0.05;
        this.mouse.y += (this.mouse.targetY - this.mouse.y) * 0.05;

        this.render();
        this.animId = requestAnimationFrame(loop);
      };
      this.animId = requestAnimationFrame(loop);
    }

    render() {
      const gl = this.gl;
      if (!gl || !this.program) return;

      gl.useProgram(this.program);
      gl.bindVertexArray(this.vao);

      gl.uniform2f(this.uniforms.uResolution, this.canvas.width, this.canvas.height);
      gl.uniform1f(this.uniforms.uTime, this.time);
      gl.uniform2f(this.uniforms.uMouse, this.mouse.x, this.mouse.y);

      const c1 = parseHexToRgb(this.opts.colors?.[0] || '#ffffff', [1, 1, 1]);
      const c2 = parseHexToRgb(this.opts.colors?.[1] || '#38bdf8', [0.22, 0.74, 0.97]);
      const c3 = parseHexToRgb(this.opts.colors?.[2] || '#818cf8', [0.5, 0.55, 0.97]);

      gl.uniform3fv(this.uniforms.uColor1, c1);
      gl.uniform3fv(this.uniforms.uColor2, c2);
      gl.uniform3fv(this.uniforms.uColor3, c3);

      gl.uniform1f(this.uniforms.uSpeed, this.opts.speed || 0.35);
      gl.uniform1f(this.uniforms.uDensity, this.opts.density || 0.65);
      gl.uniform1f(this.uniforms.uGlow, this.opts.glow || 1.25);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    stop() {
      this.running = false;
      if (this.animId) cancelAnimationFrame(this.animId);
    }

    destroy() {
      this.stop();
      window.removeEventListener('resize', this.onResize);
      window.removeEventListener('pointermove', this.onPointerMove);
    }
  }

  window.LightfallEngine = LightfallEngine;
})();
