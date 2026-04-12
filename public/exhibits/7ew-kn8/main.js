(function () {
  const canvas = document.getElementById('field');
  const ctx = canvas.getContext('2d');

  let W, H;
  let mouse = { x: -9999, y: -9999, active: false };
  let particles = [];
  let time = 0;

  const PARTICLE_COUNT_BASE = 180;
  const CONNECTION_DIST = 120;
  const MOUSE_RADIUS = 200;
  const DRIFT_SPEED = 0.3;

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function hsl(h, s, l, a) {
    return 'hsla(' + h + ',' + s + '%,' + l + '%,' + a + ')';
  }

  function createParticle() {
    const angle = Math.random() * Math.PI * 2;
    const speed = DRIFT_SPEED * (0.3 + Math.random() * 0.7);
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 1 + Math.random() * 1.5,
      hue: 210 + Math.random() * 40,
      brightness: 0.4 + Math.random() * 0.4,
      phase: Math.random() * Math.PI * 2
    };
  }

  function initParticles() {
    const area = W * H;
    const count = Math.min(PARTICLE_COUNT_BASE, Math.floor(area / 5000));
    particles = [];
    for (let i = 0; i < count; i++) {
      particles.push(createParticle());
    }
  }

  function updateParticle(p, dt) {
    // Gentle sine-wave drift
    const drift = Math.sin(time * 0.0005 + p.phase) * 0.02;
    p.vx += drift;
    p.vy += Math.cos(time * 0.0004 + p.phase) * 0.02;

    // Damping
    p.vx *= 0.995;
    p.vy *= 0.995;

    // Mouse attraction
    if (mouse.active) {
      const dx = mouse.x - p.x;
      const dy = mouse.y - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < MOUSE_RADIUS && dist > 1) {
        const force = (1 - dist / MOUSE_RADIUS) * 0.4;
        p.vx += (dx / dist) * force;
        p.vy += (dy / dist) * force;
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Wrap around edges with padding
    const pad = 20;
    if (p.x < -pad) p.x = W + pad;
    if (p.x > W + pad) p.x = -pad;
    if (p.y < -pad) p.y = H + pad;
    if (p.y > H + pad) p.y = -pad;
  }

  function drawConnections() {
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < CONNECTION_DIST) {
          const alpha = (1 - dist / CONNECTION_DIST) * 0.25;
          const midHue = (a.hue + b.hue) / 2;

          // Brighten connections near mouse
          let boost = 0;
          if (mouse.active) {
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            const md = Math.sqrt((mouse.x - mx) ** 2 + (mouse.y - my) ** 2);
            if (md < MOUSE_RADIUS) {
              boost = (1 - md / MOUSE_RADIUS) * 0.4;
            }
          }

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = hsl(midHue, 60, 55 + boost * 30, alpha + boost);
          ctx.lineWidth = 0.5 + boost;
          ctx.stroke();
        }
      }
    }
  }

  function drawParticles() {
    for (const p of particles) {
      let glow = p.brightness;
      let hue = p.hue;
      let size = p.radius;

      // Twinkle
      glow += Math.sin(time * 0.002 + p.phase) * 0.15;

      // React to mouse
      if (mouse.active) {
        const dx = mouse.x - p.x;
        const dy = mouse.y - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < MOUSE_RADIUS) {
          const proximity = 1 - dist / MOUSE_RADIUS;
          hue = hue - 30 * proximity;
          glow += proximity * 0.5;
          size += proximity * 2;
        }
      }

      // Outer glow
      const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size * 4);
      gradient.addColorStop(0, hsl(hue, 70, 70, glow * 0.6));
      gradient.addColorStop(0.5, hsl(hue, 60, 50, glow * 0.15));
      gradient.addColorStop(1, hsl(hue, 50, 40, 0));
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 4, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();

      // Core
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fillStyle = hsl(hue, 50, 80, glow);
      ctx.fill();
    }
  }

  function drawMouseField() {
    if (!mouse.active) return;
    const gradient = ctx.createRadialGradient(
      mouse.x, mouse.y, 0,
      mouse.x, mouse.y, MOUSE_RADIUS
    );
    gradient.addColorStop(0, 'rgba(140, 170, 255, 0.04)');
    gradient.addColorStop(0.6, 'rgba(100, 130, 220, 0.015)');
    gradient.addColorStop(1, 'rgba(80, 100, 180, 0)');
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, MOUSE_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
  }

  function frame(ts) {
    time = ts;
    const dt = 1;

    ctx.clearRect(0, 0, W, H);

    // Subtle background gradient from center
    const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
    bgGrad.addColorStop(0, '#0e0e1a');
    bgGrad.addColorStop(1, '#0a0a12');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    for (const p of particles) {
      updateParticle(p, dt);
    }

    drawConnections();
    drawMouseField();
    drawParticles();

    requestAnimationFrame(frame);
  }

  // Events
  window.addEventListener('resize', function () {
    resize();
    initParticles();
  });

  canvas.addEventListener('mousemove', function (e) {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
  });

  canvas.addEventListener('mouseleave', function () {
    mouse.active = false;
  });

  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    const t = e.touches[0];
    mouse.x = t.clientX;
    mouse.y = t.clientY;
    mouse.active = true;
  }, { passive: false });

  canvas.addEventListener('touchend', function () {
    mouse.active = false;
  });

  // Boot
  resize();
  initParticles();
  requestAnimationFrame(frame);
})();
