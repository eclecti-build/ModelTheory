(function () {
  'use strict';

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');

  let W, H, dpr;
  let particles = [];
  let mouse = { x: -9999, y: -9999, active: false };
  let time = 0;
  let hintDismissed = false;

  const PARTICLE_COUNT = 4000;
  const TRAIL_ALPHA = 0.012;
  const FLOW_SCALE = 0.0015;
  const FLOW_SPEED = 0.3;
  const MOUSE_RADIUS = 180;
  const MOUSE_STRENGTH = 0.8;
  const PARTICLE_SPEED = 1.2;
  const COLOR_CYCLE_SPEED = 0.00003;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Simplex-style noise (2D). A compact implementation.
  const GRAD = [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
  const PERM = new Uint8Array(512);
  (function initPerm() {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const t = p[i]; p[i] = p[j]; p[j] = t;
    }
    for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  })();

  function noise2D(x, y) {
    const F2 = 0.5 * (Math.sqrt(3) - 1);
    const G2 = (3 - Math.sqrt(3)) / 6;
    const s = (x + y) * F2;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const t = (i + j) * G2;
    const X0 = i - t, Y0 = j - t;
    const x0 = x - X0, y0 = y - Y0;

    let i1, j1;
    if (x0 > y0) { i1 = 1; j1 = 0; }
    else { i1 = 0; j1 = 1; }

    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;

    const ii = i & 255, jj = j & 255;

    let n0 = 0, n1 = 0, n2 = 0;

    let t0 = 0.5 - x0*x0 - y0*y0;
    if (t0 > 0) {
      t0 *= t0;
      const gi = PERM[ii + PERM[jj]] & 7;
      n0 = t0 * t0 * (GRAD[gi][0]*x0 + GRAD[gi][1]*y0);
    }

    let t1 = 0.5 - x1*x1 - y1*y1;
    if (t1 > 0) {
      t1 *= t1;
      const gi = PERM[ii + i1 + PERM[jj + j1]] & 7;
      n1 = t1 * t1 * (GRAD[gi][0]*x1 + GRAD[gi][1]*y1);
    }

    let t2 = 0.5 - x2*x2 - y2*y2;
    if (t2 > 0) {
      t2 *= t2;
      const gi = PERM[ii + 1 + PERM[jj + 1]] & 7;
      n2 = t2 * t2 * (GRAD[gi][0]*x2 + GRAD[gi][1]*y2);
    }

    return 70 * (n0 + n1 + n2);
  }

  // Curl noise: rotate gradient of noise by 90 degrees to get divergence-free field
  function curlNoise(x, y, t) {
    const eps = 0.5;
    const n1 = noise2D(x, y + eps + t);
    const n2 = noise2D(x, y - eps + t);
    const n3 = noise2D(x + eps, y + t);
    const n4 = noise2D(x - eps, y + t);

    const dx = (n1 - n2) / (2 * eps);
    const dy = (n3 - n4) / (2 * eps);

    // Curl: (dN/dy, -dN/dx) rotated for flow
    return { x: dx, y: -dy };
  }

  function hslToRgb(h, s, l) {
    h = h % 360;
    if (h < 0) h += 360;
    s /= 100; l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = l - c / 2;
    let r, g, b;
    if (h < 60)       { r = c; g = x; b = 0; }
    else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; }
    else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; }
    else              { r = c; g = 0; b = x; }
    return {
      r: Math.round((r + m) * 255),
      g: Math.round((g + m) * 255),
      b: Math.round((b + m) * 255)
    };
  }

  class Particle {
    constructor() {
      this.reset();
    }

    reset() {
      this.x = Math.random() * W;
      this.y = Math.random() * H;
      this.vx = 0;
      this.vy = 0;
      this.life = Math.random() * 600 + 200;
      this.age = 0;
      this.hueOffset = Math.random() * 40 - 20;
      this.size = Math.random() * 1.2 + 0.4;
    }

    update() {
      const nx = this.x * FLOW_SCALE;
      const ny = this.y * FLOW_SCALE;
      const flow = curlNoise(nx, ny, time * FLOW_SPEED);

      this.vx += flow.x * PARTICLE_SPEED * 0.3;
      this.vy += flow.y * PARTICLE_SPEED * 0.3;

      // Mouse attraction/orbit
      if (mouse.active) {
        const dx = mouse.x - this.x;
        const dy = mouse.y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < MOUSE_RADIUS && dist > 1) {
          const force = (1 - dist / MOUSE_RADIUS) * MOUSE_STRENGTH;
          // Tangential + slight radial pull for orbiting effect
          const angle = Math.atan2(dy, dx);
          this.vx += (Math.cos(angle + 1.2) * force + dx / dist * force * 0.15);
          this.vy += (Math.sin(angle + 1.2) * force + dy / dist * force * 0.15);
        }
      }

      // Damping
      this.vx *= 0.96;
      this.vy *= 0.96;

      this.x += this.vx;
      this.y += this.vy;
      this.age++;

      if (this.age > this.life || this.x < -20 || this.x > W + 20 || this.y < -20 || this.y > H + 20) {
        this.reset();
      }
    }
  }

  function init() {
    resize();
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push(new Particle());
    }
    ctx.fillStyle = '#040812';
    ctx.fillRect(0, 0, W, H);
  }

  function draw() {
    // Fade the previous frame slightly for trail effect
    ctx.fillStyle = `rgba(4, 8, 18, ${TRAIL_ALPHA})`;
    ctx.fillRect(0, 0, W, H);

    time++;

    // Base hue shifts slowly over time
    const baseHue = (time * COLOR_CYCLE_SPEED * 360 + 200) % 360;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.update();

      // Life curve: fade in and out
      const lifeFrac = p.age / p.life;
      let alpha;
      if (lifeFrac < 0.05) alpha = lifeFrac / 0.05;
      else if (lifeFrac > 0.85) alpha = (1 - lifeFrac) / 0.15;
      else alpha = 1;
      alpha *= 0.6;

      // Speed affects brightness
      const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      const brightness = Math.min(speed * 15 + 30, 80);

      const hue = (baseHue + p.hueOffset + speed * 8) % 360;
      const { r, g, b } = hslToRgb(hue, 50 + speed * 10, brightness);

      ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    requestAnimationFrame(draw);
  }

  // Events
  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    mouse.active = true;

    if (!hintDismissed) {
      hintDismissed = true;
      hint.classList.add('hidden');
    }
  }

  function onPointerLeave() {
    mouse.active = false;
  }

  // Touch support
  function onTouchMove(e) {
    if (e.touches.length > 0) {
      const touch = e.touches[0];
      const rect = canvas.getBoundingClientRect();
      mouse.x = touch.clientX - rect.left;
      mouse.y = touch.clientY - rect.top;
      mouse.active = true;

      if (!hintDismissed) {
        hintDismissed = true;
        hint.classList.add('hidden');
      }
    }
  }

  function onTouchEnd() {
    mouse.active = false;
  }

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('touchmove', onTouchMove, { passive: true });
  canvas.addEventListener('touchend', onTouchEnd);

  window.addEventListener('resize', function () {
    const oldW = W, oldH = H;
    resize();
    // Rescale particle positions
    for (let i = 0; i < particles.length; i++) {
      particles[i].x *= W / oldW;
      particles[i].y *= H / oldH;
    }
    ctx.fillStyle = '#040812';
    ctx.fillRect(0, 0, W, H);
  });

  init();
  draw();
})();
