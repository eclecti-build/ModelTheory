(() => {
  const canvas = document.getElementById("field");
  const ctx = canvas.getContext("2d");

  const mouse = { x: 0, y: 0, active: false };
  const pulses = [];
  const particles = [];
  const count = 260;

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seedParticles() {
    particles.length = 0;
    for (let i = 0; i < count; i += 1) {
      particles.push({
        x: Math.random() * canvas.clientWidth,
        y: Math.random() * canvas.clientHeight,
        vx: (Math.random() - 0.5) * 0.5,
        vy: 0.3 + Math.random() * 1.2,
        hue: 190 + Math.random() * 100,
        life: Math.random() * 1
      });
    }
  }

  function addPulse(x, y) {
    pulses.push({ x, y, r: 2, strength: 2.4, age: 0 });
  }

  function noiseField(x, y, t) {
    return (
      Math.sin(x * 0.008 + t * 0.7) * 0.5 +
      Math.cos(y * 0.007 - t * 0.55) * 0.5 +
      Math.sin((x + y) * 0.004 + t * 0.45) * 0.45
    );
  }

  function draw(t) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.fillStyle = "rgba(4, 8, 18, 0.15)";
    ctx.fillRect(0, 0, w, h);

    for (let i = pulses.length - 1; i >= 0; i -= 1) {
      const pulse = pulses[i];
      pulse.r += 1.5;
      pulse.age += 1;
      if (pulse.age > 120) {
        pulses.splice(i, 1);
      }
    }

    for (const p of particles) {
      const n = noiseField(p.x, p.y, t * 0.0012);
      const driftX = n * 0.8;
      const driftY = 0.08 + Math.abs(n) * 0.55;
      p.vx = p.vx * 0.96 + driftX * 0.06;
      p.vy = p.vy * 0.97 + driftY * 0.04;

      if (mouse.active) {
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const d2 = dx * dx + dy * dy + 0.0001;
        const pull = Math.min(1400 / d2, 0.2);
        p.vx += dx * pull * 0.02;
        p.vy += dy * pull * 0.02;
      }

      for (const pulse of pulses) {
        const dx = p.x - pulse.x;
        const dy = p.y - pulse.y;
        const d = Math.hypot(dx, dy) + 0.001;
        if (d < pulse.r + 50 && d > pulse.r - 16) {
          const push = (1 - Math.abs(d - pulse.r) / 66) * pulse.strength;
          p.vx += (dx / d) * push * 0.024;
          p.vy += (dy / d) * push * 0.024;
        }
      }

      p.x += p.vx;
      p.y += p.vy;
      p.life += 0.01;

      if (p.x < -20) p.x = w + 20;
      if (p.x > w + 20) p.x = -20;
      if (p.y > h + 20) {
        p.y = -20;
        p.x = Math.random() * w;
      }
      if (p.y < -30) p.y = h + 10;

      const alpha = 0.16 + (Math.sin(p.life) * 0.5 + 0.5) * 0.45;
      const radius = 0.8 + (Math.sin(p.life * 1.8) * 0.5 + 0.5) * 1.4;
      ctx.beginPath();
      ctx.fillStyle = `hsla(${p.hue}, 92%, 74%, ${alpha})`;
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pulse of pulses) {
      const a = Math.max(0, 0.2 - pulse.age / 700);
      ctx.strokeStyle = `rgba(160, 210, 255, ${a})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, pulse.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    requestAnimationFrame(draw);
  }

  canvas.addEventListener("mousemove", (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
    mouse.active = true;
  });

  canvas.addEventListener("mouseleave", () => {
    mouse.active = false;
  });

  canvas.addEventListener("click", (event) => {
    const rect = canvas.getBoundingClientRect();
    addPulse(event.clientX - rect.left, event.clientY - rect.top);
  });

  window.addEventListener("resize", () => {
    fit();
    seedParticles();
  });

  fit();
  seedParticles();
  ctx.fillStyle = "#05070f";
  ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  requestAnimationFrame(draw);
})();
