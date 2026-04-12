(function () {
  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d");
  const info = document.getElementById("info");

  let W, H, dpr;
  let particles = [];
  let mouse = { x: -9999, y: -9999, active: false };
  let time = 0;
  let infoVisible = true;

  const PARTICLE_COUNT_BASE = 260;
  const CONNECTION_DIST = 130;
  const MOUSE_RADIUS = 180;
  const MOUSE_FORCE = 0.035;
  const SCATTER_FORCE = 12;
  const FRICTION = 0.97;
  const DRIFT_SPEED = 0.15;

  const COLORS = [
    [120, 160, 255],
    [180, 130, 255],
    [100, 200, 240],
    [220, 180, 255],
    [160, 220, 255],
    [255, 180, 200],
  ];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function particleCount() {
    const area = W * H;
    const scale = Math.min(area / (1920 * 1080), 1.4);
    return Math.floor(PARTICLE_COUNT_BASE * scale);
  }

  function createParticle(x, y) {
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    const brightness = 0.4 + Math.random() * 0.6;
    const size = 0.8 + Math.random() * 2.2;
    const twinkleSpeed = 0.5 + Math.random() * 2;
    const twinkleOffset = Math.random() * Math.PI * 2;
    const angle = Math.random() * Math.PI * 2;
    const speed = DRIFT_SPEED * (0.3 + Math.random() * 0.7);

    return {
      x: x !== undefined ? x : Math.random() * W,
      y: y !== undefined ? y : Math.random() * H,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      baseSize: size,
      color,
      brightness,
      twinkleSpeed,
      twinkleOffset,
    };
  }

  function init() {
    resize();
    particles = [];
    const count = particleCount();
    for (let i = 0; i < count; i++) {
      particles.push(createParticle());
    }
  }

  function updateParticles(dt) {
    const connDist2 = CONNECTION_DIST * CONNECTION_DIST;
    const mouseR2 = MOUSE_RADIUS * MOUSE_RADIUS;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      if (mouse.active) {
        const dx = mouse.x - p.x;
        const dy = mouse.y - p.y;
        const dist2 = dx * dx + dy * dy;

        if (dist2 < mouseR2 && dist2 > 1) {
          const dist = Math.sqrt(dist2);
          const force = MOUSE_FORCE * (1 - dist / MOUSE_RADIUS);
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force;
        }
      }

      p.vx *= FRICTION;
      p.vy *= FRICTION;

      p.x += p.vx;
      p.y += p.vy;

      // Wrap around edges with a margin
      const margin = 20;
      if (p.x < -margin) p.x = W + margin;
      if (p.x > W + margin) p.x = -margin;
      if (p.y < -margin) p.y = H + margin;
      if (p.y > H + margin) p.y = -margin;
    }
  }

  function drawConnections() {
    const connDist2 = CONNECTION_DIST * CONNECTION_DIST;

    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist2 = dx * dx + dy * dy;

        if (dist2 < connDist2) {
          const dist = Math.sqrt(dist2);
          const alpha = (1 - dist / CONNECTION_DIST) * 0.18;

          const r = Math.round((a.color[0] + b.color[0]) / 2);
          const g = Math.round((a.color[1] + b.color[1]) / 2);
          const bl = Math.round((a.color[2] + b.color[2]) / 2);

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = `rgba(${r},${g},${bl},${alpha})`;
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      }
    }
  }

  function drawParticles() {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const twinkle =
        0.5 + 0.5 * Math.sin(time * p.twinkleSpeed + p.twinkleOffset);
      const alpha = p.brightness * (0.4 + 0.6 * twinkle);
      const size = p.baseSize * (0.7 + 0.3 * twinkle);

      const r = p.color[0];
      const g = p.color[1];
      const b = p.color[2];

      // Glow
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size * 4);
      grad.addColorStop(0, `rgba(${r},${g},${b},${alpha * 0.5})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 4, 0, Math.PI * 2);
      ctx.fill();

      // Core
      ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function scatter(cx, cy) {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const falloff = Math.max(0, 1 - dist / (MOUSE_RADIUS * 2.5));
      p.vx += (dx / dist) * SCATTER_FORCE * falloff;
      p.vy += (dy / dist) * SCATTER_FORCE * falloff;
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Subtle background gradient
    const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
    bg.addColorStop(0, "#0f0f20");
    bg.addColorStop(1, "#0a0a14");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    drawConnections();
    drawParticles();
  }

  function loop() {
    time += 0.016;
    updateParticles(0.016);
    draw();

    if (infoVisible && time > 6) {
      info.style.opacity = "0";
      infoVisible = false;
    }

    requestAnimationFrame(loop);
  }

  // Events
  window.addEventListener("resize", () => {
    resize();
    // Adjust particle count on resize
    const target = particleCount();
    while (particles.length < target) {
      particles.push(createParticle());
    }
    while (particles.length > target + 30) {
      particles.pop();
    }
  });

  canvas.addEventListener("mousemove", (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
  });

  canvas.addEventListener("mouseleave", () => {
    mouse.active = false;
  });

  canvas.addEventListener("mousedown", (e) => {
    scatter(e.clientX, e.clientY);
  });

  canvas.addEventListener("touchstart", (e) => {
    e.preventDefault();
    const t = e.touches[0];
    mouse.x = t.clientX;
    mouse.y = t.clientY;
    mouse.active = true;
    scatter(t.clientX, t.clientY);
  }, { passive: false });

  canvas.addEventListener("touchmove", (e) => {
    e.preventDefault();
    const t = e.touches[0];
    mouse.x = t.clientX;
    mouse.y = t.clientY;
  }, { passive: false });

  canvas.addEventListener("touchend", () => {
    mouse.active = false;
  });

  init();
  loop();
})();
