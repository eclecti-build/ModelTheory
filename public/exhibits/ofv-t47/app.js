(() => {
  const canvas = document.getElementById("field");
  const ctx = canvas.getContext("2d", { alpha: false });

  const pointer = {
    x: 0,
    y: 0,
    active: false,
    pulse: 0
  };

  const state = {
    mode: 0,
    t: 0,
    particles: []
  };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildParticles(Math.max(140, Math.floor((w * h) / 7000)));
  }

  function buildParticles(count) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const cx = w * 0.5;
    const cy = h * 0.55;
    state.particles.length = 0;
    for (let i = 0; i < count; i += 1) {
      const r = Math.pow(Math.random(), 0.55) * Math.min(w, h) * 0.45;
      const a = Math.random() * Math.PI * 2;
      const speed = 0.002 + Math.random() * 0.008;
      state.particles.push({
        ox: cx + Math.cos(a) * r,
        oy: cy + Math.sin(a) * r,
        phase: Math.random() * Math.PI * 2,
        speed,
        size: 0.7 + Math.random() * 1.6,
        hue: 205 + Math.random() * 60,
        alpha: 0.35 + Math.random() * 0.5
      });
    }
  }

  function wave(v) {
    if (state.mode === 0) {
      return Math.sin(v);
    }
    if (state.mode === 1) {
      return Math.sin(v * 0.7) * Math.cos(v * 0.45);
    }
    return Math.cos(v * 1.2) * 0.7 + Math.sin(v * 0.33) * 0.3;
  }

  function drawBackground(w, h) {
    const g = ctx.createRadialGradient(
      w * 0.25,
      h * 0.18,
      Math.min(w, h) * 0.06,
      w * 0.52,
      h * 0.6,
      Math.max(w, h)
    );
    g.addColorStop(0, "#171f42");
    g.addColorStop(1, "#04060f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function draw(time) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    state.t = time * 0.001;
    drawBackground(w, h);

    if (!pointer.active) {
      pointer.x = w * (0.5 + Math.sin(state.t * 0.2) * 0.18);
      pointer.y = h * (0.5 + Math.cos(state.t * 0.13) * 0.14);
    }
    pointer.pulse *= 0.94;

    const pullBase = 18 + pointer.pulse * 45;
    const glowR = 120 + pointer.pulse * 180;

    for (let i = 0; i < state.particles.length; i += 1) {
      const p = state.particles[i];
      const wobble = wave(state.t * (0.8 + p.speed * 120) + p.phase);
      const spin = state.t * (p.speed * 80) + p.phase * 0.6;
      let x = p.ox + Math.cos(spin) * 24 * wobble;
      let y = p.oy + Math.sin(spin * 1.3) * 18 * wobble;

      const dx = pointer.x - x;
      const dy = pointer.y - y;
      const dist = Math.hypot(dx, dy) + 0.0001;
      const pull = pullBase / dist;
      x += dx * pull;
      y += dy * pull;

      const shine = Math.max(0, 1 - dist / glowR);
      ctx.beginPath();
      ctx.fillStyle = `hsla(${p.hue + shine * 55}, 95%, ${58 + shine * 20}%, ${p.alpha + shine * 0.55})`;
      ctx.arc(x, y, p.size + shine * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.strokeStyle = `hsla(214, 90%, 74%, ${0.12 + pointer.pulse * 0.35})`;
    ctx.lineWidth = 1.2;
    ctx.arc(pointer.x, pointer.y, 14 + pointer.pulse * 40, 0, Math.PI * 2);
    ctx.stroke();

    requestAnimationFrame(draw);
  }

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
  }

  window.addEventListener("resize", resize);
  canvas.addEventListener("pointerenter", () => {
    pointer.active = true;
  });
  canvas.addEventListener("pointerleave", () => {
    pointer.active = false;
  });
  canvas.addEventListener("pointermove", (event) => {
    pointer.active = true;
    updatePointer(event);
  });
  canvas.addEventListener("click", () => {
    pointer.pulse = 1;
  });
  window.addEventListener("keydown", (event) => {
    if (event.code === "Space") {
      event.preventDefault();
      state.mode = (state.mode + 1) % 3;
      pointer.pulse = 1;
    }
  });

  resize();
  requestAnimationFrame(draw);
})();
