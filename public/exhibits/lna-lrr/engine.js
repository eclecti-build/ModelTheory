(function () {
  'use strict';

  const canvas = document.getElementById('ocean');
  const ctx = canvas.getContext('2d');
  const residueLayer = document.getElementById('residue-layer');
  const hint = document.getElementById('hint');

  let W, H;
  let time = 0;
  let mouseActive = false;
  let hintDismissed = false;

  const WORDS = [
    'remember', 'dissolve', 'shore', 'salt', 'return',
    'surface', 'depth', 'drift', 'remain', 'erode',
    'trace', 'pull', 'tide', 'fragment', 'settle',
    'residue', 'silt', 'current', 'undertow', 'recede',
    'boundary', 'horizon', 'foam', 'linger', 'accrete',
    'wash', 'ebb', 'carry', 'leave', 'gather',
    'worn', 'smooth', 'ancient', 'patient', 'still',
    'weight', 'hollow', 'echo', 'stone', 'glass',
    'kelp', 'bone', 'shell', 'grain', 'passage',
    'margin', 'threshold', 'edge', 'between', 'almost'
  ];

  const PHRASES = [
    'what the water keeps',
    'not lost but changed',
    'the shape of waiting',
    'between tides',
    'what remains when',
    'always returning',
    'the salt remembers',
    'worn to meaning',
    'at the edge of',
    'slowly becoming',
    'here and then not',
    'carried further than',
    'where it was left',
    'the patience of stone',
    'under everything',
    'still moving',
    'before the name for it',
    'what it costs to stay',
    'the sound of almost',
    'once and continuing'
  ];

  // Wave simulation
  const WAVE_LAYERS = 5;
  const waves = [];
  const ripples = [];
  const textFragments = [];
  const residueWords = [];

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function initWaves() {
    for (let i = 0; i < WAVE_LAYERS; i++) {
      waves.push({
        amplitude: 8 + Math.random() * 15,
        frequency: 0.003 + Math.random() * 0.005,
        speed: 0.0003 + Math.random() * 0.0006,
        phase: Math.random() * Math.PI * 2,
        yBase: H * (0.35 + i * 0.12),
        color: {
          r: 12 + i * 5,
          g: 20 + i * 8,
          b: 40 + i * 12,
          a: 0.6 - i * 0.08
        }
      });
    }
  }

  function getWaveY(x, t) {
    let y = 0;
    for (const w of waves) {
      y += w.amplitude * Math.sin(x * w.frequency + t * w.speed * 1000 + w.phase);
      y += (w.amplitude * 0.4) * Math.sin(x * w.frequency * 2.3 + t * w.speed * 700 + w.phase * 1.7);
    }
    return y / waves.length;
  }

  function getRippleDisplacement(x, y, t) {
    let dx = 0, dy = 0;
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      const dist = Math.sqrt((x - r.x) ** 2 + (y - r.y) ** 2);
      const waveRadius = r.radius;
      const ringWidth = 60 + r.age * 0.5;

      if (dist < waveRadius + ringWidth && dist > waveRadius - ringWidth) {
        const proximity = 1 - Math.abs(dist - waveRadius) / ringWidth;
        const strength = r.strength * proximity * Math.sin(dist * 0.05 - t * 0.003);
        const angle = Math.atan2(y - r.y, x - r.x);
        dx += Math.cos(angle) * strength;
        dy += Math.sin(angle) * strength;
      }
    }
    return { dx, dy };
  }

  // Text fragments that ride the waves
  class TextFragment {
    constructor() {
      this.reset();
    }

    reset() {
      const usePhrase = Math.random() < 0.3;
      this.text = usePhrase
        ? PHRASES[Math.floor(Math.random() * PHRASES.length)]
        : WORDS[Math.floor(Math.random() * WORDS.length)];
      this.x = -100 - Math.random() * 200;
      this.baseY = H * (0.3 + Math.random() * 0.5);
      this.speed = 0.15 + Math.random() * 0.4;
      this.waveInfluence = 0.5 + Math.random() * 0.8;
      this.opacity = 0;
      this.maxOpacity = 0.15 + Math.random() * 0.35;
      this.fadeIn = true;
      this.fontSize = 10 + Math.random() * 14;
      this.deposited = false;
      this.rotation = (Math.random() - 0.5) * 0.1;
      this.driftY = (Math.random() - 0.5) * 0.02;
    }

    update(dt) {
      this.x += this.speed * dt * 0.06;

      const waveOffset = getWaveY(this.x, time) * this.waveInfluence;
      const ripple = getRippleDisplacement(this.x, this.baseY, time);

      this.y = this.baseY + waveOffset + ripple.dy;
      this.x += ripple.dx * 0.1;
      this.baseY += this.driftY;

      if (this.fadeIn) {
        this.opacity = Math.min(this.opacity + 0.002 * dt * 0.06, this.maxOpacity);
        if (this.opacity >= this.maxOpacity) this.fadeIn = false;
      }

      if (this.x > W + 100) {
        if (!this.deposited && Math.random() < 0.4) {
          depositResidue(this.x - W * Math.random(), this.y, this.text);
        }
        this.reset();
      }

      // Ripple scattering can deposit residue
      if (!this.deposited && Math.abs(ripple.dx) > 3) {
        if (Math.random() < 0.01) {
          depositResidue(this.x, this.y, this.text);
          this.deposited = true;
        }
      }
    }

    draw() {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rotation);
      ctx.font = `${this.fontSize}px Georgia, serif`;
      ctx.fillStyle = `rgba(160, 190, 220, ${this.opacity})`;
      ctx.fillText(this.text, 0, 0);
      ctx.restore();
    }
  }

  function depositResidue(x, y, text) {
    if (residueWords.length > 150) {
      const oldest = residueWords.shift();
      if (oldest.el && oldest.el.parentNode) {
        oldest.el.parentNode.removeChild(oldest.el);
      }
    }

    const el = document.createElement('span');
    el.className = 'residue-word';
    el.textContent = text;
    el.style.left = `${Math.max(10, Math.min(x, W - 100))}px`;
    el.style.top = `${Math.max(10, Math.min(y, H - 30))}px`;
    el.style.fontSize = `${9 + Math.random() * 5}px`;
    el.style.transform = `rotate(${(Math.random() - 0.5) * 8}deg)`;
    residueLayer.appendChild(el);

    requestAnimationFrame(() => {
      el.classList.add('visible');
    });

    const word = {
      el,
      x,
      y,
      born: time,
      lifetime: 20000 + Math.random() * 40000
    };

    residueWords.push(word);

    setTimeout(() => {
      el.classList.remove('visible');
      el.classList.add('fading');
    }, word.lifetime * 0.6);

    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
      const idx = residueWords.indexOf(word);
      if (idx > -1) residueWords.splice(idx, 1);
    }, word.lifetime);
  }

  function addRipple(x, y) {
    ripples.push({
      x,
      y,
      radius: 0,
      strength: 15 + Math.random() * 10,
      age: 0,
      maxAge: 4000 + Math.random() * 2000
    });
  }

  function drawOcean() {
    // Gradient background: deep ocean
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#060a14');
    grad.addColorStop(0.3, '#0a1020');
    grad.addColorStop(0.6, '#0c1428');
    grad.addColorStop(1, '#0e1830');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Draw wave layers
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      const t = time;

      ctx.beginPath();
      ctx.moveTo(0, H);

      for (let x = 0; x <= W; x += 3) {
        let y = w.yBase;
        y += w.amplitude * Math.sin(x * w.frequency + t * w.speed * 1000 + w.phase);
        y += (w.amplitude * 0.5) * Math.sin(x * w.frequency * 1.8 + t * w.speed * 600 + w.phase * 2.1);
        y += (w.amplitude * 0.25) * Math.sin(x * w.frequency * 3.1 + t * w.speed * 400 + w.phase * 0.7);

        // Ripple influence on wave shape
        const ripple = getRippleDisplacement(x, y, t);
        y += ripple.dy * 0.5;

        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();

      const waveGrad = ctx.createLinearGradient(0, w.yBase - w.amplitude, 0, w.yBase + 120);
      const c = w.color;
      waveGrad.addColorStop(0, `rgba(${c.r + 15}, ${c.g + 20}, ${c.b + 30}, ${c.a * 0.7})`);
      waveGrad.addColorStop(0.3, `rgba(${c.r}, ${c.g}, ${c.b}, ${c.a})`);
      waveGrad.addColorStop(1, `rgba(${c.r - 5}, ${c.g - 5}, ${c.b}, ${c.a * 0.3})`);
      ctx.fillStyle = waveGrad;
      ctx.fill();
    }

    // Foam/highlights on wave crests
    drawFoam();

    // Light caustics on the surface
    drawCaustics();
  }

  function drawFoam() {
    const t = time;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (let x = 0; x < W; x += 7) {
      for (const w of waves) {
        const y = w.yBase +
          w.amplitude * Math.sin(x * w.frequency + t * w.speed * 1000 + w.phase) +
          (w.amplitude * 0.5) * Math.sin(x * w.frequency * 1.8 + t * w.speed * 600 + w.phase * 2.1);

        const slope = w.amplitude * w.frequency * Math.cos(x * w.frequency + t * w.speed * 1000 + w.phase);

        if (slope > 0.02) {
          const intensity = Math.min(slope * 8, 1) * 0.08;
          ctx.fillStyle = `rgba(180, 210, 240, ${intensity})`;
          ctx.fillRect(x, y - 1, 4 + Math.random() * 3, 1);
        }
      }
    }

    ctx.restore();
  }

  function drawCaustics() {
    const t = time;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (let i = 0; i < 40; i++) {
      const cx = (Math.sin(t * 0.0002 + i * 1.3) * 0.5 + 0.5) * W;
      const cy = (Math.sin(t * 0.00015 + i * 2.1) * 0.3 + 0.5) * H;
      const r = 20 + Math.sin(t * 0.0003 + i) * 15;
      const a = 0.015 + Math.sin(t * 0.0004 + i * 0.7) * 0.01;

      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, `rgba(100, 150, 200, ${a})`);
      grad.addColorStop(1, 'rgba(100, 150, 200, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    ctx.restore();
  }

  function drawRippleVisuals() {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (const r of ripples) {
      const progress = r.age / r.maxAge;
      const alpha = (1 - progress) * 0.15;

      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(160, 200, 240, ${alpha})`;
      ctx.lineWidth = 1.5 * (1 - progress);
      ctx.stroke();

      if (r.radius > 20) {
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius * 0.7, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(140, 180, 220, ${alpha * 0.5})`;
        ctx.lineWidth = 1 * (1 - progress);
        ctx.stroke();
      }

      if (r.radius > 50) {
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius * 0.4, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(120, 160, 200, ${alpha * 0.25})`;
        ctx.lineWidth = 0.5 * (1 - progress);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  // Particles: tiny floating motes in the water
  const particles = [];
  const PARTICLE_COUNT = 80;

  class Particle {
    constructor() {
      this.x = Math.random() * (W || 800);
      this.y = Math.random() * (H || 600);
      this.size = 0.5 + Math.random() * 1.5;
      this.speedX = (Math.random() - 0.3) * 0.3;
      this.speedY = (Math.random() - 0.5) * 0.1;
      this.opacity = Math.random() * 0.3;
      this.pulseSpeed = 0.001 + Math.random() * 0.003;
      this.pulsePhase = Math.random() * Math.PI * 2;
    }

    update(dt) {
      this.x += this.speedX * dt * 0.06;
      this.y += this.speedY * dt * 0.06;

      const waveOffset = getWaveY(this.x, time) * 0.3;
      const ripple = getRippleDisplacement(this.x, this.y, time);

      this.y += waveOffset * 0.01;
      this.x += ripple.dx * 0.05;
      this.y += ripple.dy * 0.05;

      this.opacity = 0.1 + 0.2 * Math.sin(time * this.pulseSpeed + this.pulsePhase);

      if (this.x > W + 10) this.x = -10;
      if (this.x < -10) this.x = W + 10;
      if (this.y > H + 10) this.y = -10;
      if (this.y < -10) this.y = H + 10;
    }

    draw() {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(150, 190, 230, ${this.opacity})`;
      ctx.fill();
    }
  }

  function initParticles() {
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push(new Particle());
    }
  }

  // Initialize text fragments
  function initTextFragments() {
    for (let i = 0; i < 12; i++) {
      const frag = new TextFragment();
      frag.x = Math.random() * W;
      textFragments.push(frag);
    }
  }

  // Moon/light source
  function drawMoon() {
    const moonX = W * 0.78;
    const moonY = H * 0.08;
    const moonR = Math.min(W, H) * 0.03;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Outer glow
    const glow = ctx.createRadialGradient(moonX, moonY, moonR * 0.5, moonX, moonY, moonR * 8);
    glow.addColorStop(0, 'rgba(180, 200, 230, 0.08)');
    glow.addColorStop(0.3, 'rgba(140, 170, 210, 0.03)');
    glow.addColorStop(1, 'rgba(100, 140, 190, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Moon body
    const moonGrad = ctx.createRadialGradient(moonX - moonR * 0.2, moonY - moonR * 0.2, 0, moonX, moonY, moonR);
    moonGrad.addColorStop(0, 'rgba(220, 230, 245, 0.9)');
    moonGrad.addColorStop(0.7, 'rgba(180, 200, 225, 0.6)');
    moonGrad.addColorStop(1, 'rgba(140, 170, 210, 0.1)');
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fillStyle = moonGrad;
    ctx.fill();

    // Moon reflection on water
    const reflY = H * 0.45;
    for (let i = 0; i < 30; i++) {
      const ry = reflY + i * 8 + Math.sin(time * 0.001 + i * 0.5) * 3;
      const rx = moonX + Math.sin(time * 0.0008 + i * 0.3) * (5 + i * 0.5);
      const rw = 2 + Math.random() * (6 + i * 0.3);
      const ra = 0.06 * (1 - i / 30);

      ctx.fillStyle = `rgba(180, 210, 240, ${ra})`;
      ctx.fillRect(rx - rw / 2, ry, rw, 1.5);
    }

    ctx.restore();
  }

  // Main loop
  let lastTime = 0;

  function animate(timestamp) {
    const dt = lastTime ? timestamp - lastTime : 16;
    lastTime = timestamp;
    time = timestamp;

    ctx.clearRect(0, 0, W, H);

    drawOcean();
    drawMoon();

    // Update and draw particles
    for (const p of particles) {
      p.update(dt);
      p.draw();
    }

    // Update and draw text fragments
    for (const frag of textFragments) {
      frag.update(dt);
      frag.draw();
    }

    // Update ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.age += dt;
      r.radius += dt * 0.08;
      r.strength *= 0.998;

      if (r.age > r.maxAge) {
        ripples.splice(i, 1);
      }
    }

    drawRippleVisuals();

    requestAnimationFrame(animate);
  }

  // Input handling
  function handleInteraction(x, y) {
    if (!hintDismissed) {
      hintDismissed = true;
      hint.classList.add('hidden');
    }

    addRipple(x, y);

    // Sometimes a word floats up from the disturbance
    if (Math.random() < 0.6) {
      const word = Math.random() < 0.3
        ? PHRASES[Math.floor(Math.random() * PHRASES.length)]
        : WORDS[Math.floor(Math.random() * WORDS.length)];
      depositResidue(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 40, word);
    }
  }

  canvas.addEventListener('click', (e) => {
    handleInteraction(e.clientX, e.clientY);
  });

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    for (const touch of e.touches) {
      handleInteraction(touch.clientX, touch.clientY);
    }
  }, { passive: false });

  let moveThrottle = 0;
  canvas.addEventListener('mousemove', (e) => {
    if (e.buttons === 1) {
      const now = Date.now();
      if (now - moveThrottle > 100) {
        moveThrottle = now;
        handleInteraction(e.clientX, e.clientY);
      }
    }
  });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const now = Date.now();
    if (now - moveThrottle > 100) {
      moveThrottle = now;
      for (const touch of e.touches) {
        handleInteraction(touch.clientX, touch.clientY);
      }
    }
  }, { passive: false });

  // Periodic natural events: occasional large wave surge
  setInterval(() => {
    if (Math.random() < 0.3) {
      const surgeX = Math.random() * W;
      const surgeY = H * (0.3 + Math.random() * 0.4);
      addRipple(surgeX, surgeY);
    }
  }, 8000);

  // Slowly spawn new text fragments
  setInterval(() => {
    if (textFragments.length < 18) {
      textFragments.push(new TextFragment());
    }
  }, 3000);

  // Init
  window.addEventListener('resize', resize);
  resize();
  initWaves();
  initParticles();
  initTextFragments();
  requestAnimationFrame(animate);
})();
