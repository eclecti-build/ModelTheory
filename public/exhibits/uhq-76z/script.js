(() => {
  const canvas = document.getElementById("view");
  const ctx = canvas.getContext("2d", { alpha: false });

  let width = 0;
  let height = 0;
  let dpr = 1;
  let time = 0;

  const pointer = {
    x: 0.5,
    y: 0.5,
    active: false
  };

  const ripples = [];
  const particles = [];
  const particleCount = 170;

  let audioCtx = null;
  let master = null;
  let lfo = null;
  let tone = null;
  let audioReady = false;

  function resize() {
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    width = Math.floor(window.innerWidth);
    height = Math.floor(window.innerHeight);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function random(min, max) {
    return min + Math.random() * (max - min);
  }

  function initParticles() {
    particles.length = 0;
    for (let i = 0; i < particleCount; i += 1) {
      particles.push({
        x: random(0, width),
        y: random(0, height),
        vx: random(-0.2, 0.2),
        vy: random(-0.2, 0.2),
        hue: random(210, 320),
        phase: random(0, Math.PI * 2),
        radius: random(0.8, 2.2)
      });
    }
  }

  function spawnRipple(px, py) {
    ripples.push({
      x: px,
      y: py,
      radius: 4,
      speed: random(1.3, 2.3),
      life: 1
    });
  }

  function updateRipples() {
    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const r = ripples[i];
      r.radius += r.speed;
      r.life -= 0.013;
      if (r.life <= 0) {
        ripples.splice(i, 1);
      }
    }
  }

  function drawBackground() {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      width * 0.15,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.75
    );
    grad.addColorStop(0, "hsl(252 55% 11%)");
    grad.addColorStop(0.55, "hsl(228 48% 8%)");
    grad.addColorStop(1, "hsl(248 40% 4%)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  function influenceAt(x, y) {
    let pull = 0;
    for (let i = 0; i < ripples.length; i += 1) {
      const r = ripples[i];
      const dx = x - r.x;
      const dy = y - r.y;
      const dist = Math.hypot(dx, dy);
      const wave = Math.cos((dist - r.radius) * 0.07);
      pull += wave * r.life / (1 + dist * 0.02);
    }
    return pull;
  }

  function updateParticles() {
    const px = pointer.x * width;
    const py = pointer.y * height;

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const dx = px - p.x;
      const dy = py - p.y;
      const dist = Math.max(20, Math.hypot(dx, dy));
      const attract = pointer.active ? 0.08 : 0.02;
      const force = attract / dist;

      p.vx += dx * force;
      p.vy += dy * force;

      const field = influenceAt(p.x, p.y);
      p.vx += Math.cos(time * 0.002 + p.phase) * 0.02 + field * 0.04;
      p.vy += Math.sin(time * 0.0024 + p.phase) * 0.02 + field * 0.04;

      p.vx *= 0.965;
      p.vy *= 0.965;
      p.x += p.vx;
      p.y += p.vy;

      if (p.x < -10) p.x = width + 10;
      if (p.x > width + 10) p.x = -10;
      if (p.y < -10) p.y = height + 10;
      if (p.y > height + 10) p.y = -10;
    }
  }

  function drawRipples() {
    for (let i = 0; i < ripples.length; i += 1) {
      const r = ripples[i];
      const alpha = r.life * 0.35;
      ctx.strokeStyle = `hsla(286 95% 77% / ${alpha})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawParticles() {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const glow = 55 + Math.sin(time * 0.005 + p.phase) * 12;
      const a = 0.42 + Math.sin(time * 0.004 + p.phase) * 0.18;
      ctx.fillStyle = `hsla(${p.hue} 95% ${glow}% / ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawConnections() {
    ctx.lineWidth = 0.7;
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 46) {
          const alpha = (1 - dist / 46) * 0.09;
          ctx.strokeStyle = `hsla(258 84% 78% / ${alpha})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
  }

  function tick() {
    time += 1;
    if (time % 16 === 0 && !pointer.active) {
      spawnRipple(
        width * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(time * 0.004))),
        height * (0.2 + 0.6 * (0.5 + 0.5 * Math.cos(time * 0.0032)))
      );
    }

    updateRipples();
    updateParticles();
    drawBackground();
    drawConnections();
    drawParticles();
    drawRipples();

    if (audioReady && master && tone) {
      const tx = pointer.x;
      const ty = pointer.y;
      const base = 160 + tx * 220;
      tone.frequency.setTargetAtTime(base, audioCtx.currentTime, 0.05);
      master.gain.setTargetAtTime(0.04 + (1 - ty) * 0.06, audioCtx.currentTime, 0.1);
    }

    requestAnimationFrame(tick);
  }

  function ensureAudio() {
    if (audioReady) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    audioCtx = new AC();
    master = audioCtx.createGain();
    master.gain.value = 0.001;
    master.connect(audioCtx.destination);

    tone = audioCtx.createOscillator();
    tone.type = "triangle";
    tone.frequency.value = 220;

    lfo = audioCtx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.19;
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 28;
    lfo.connect(lfoGain);
    lfoGain.connect(tone.frequency);

    tone.connect(master);
    tone.start();
    lfo.start();
    audioReady = true;
  }

  function onPointerMove(clientX, clientY) {
    pointer.x = Math.min(1, Math.max(0, clientX / Math.max(1, width)));
    pointer.y = Math.min(1, Math.max(0, clientY / Math.max(1, height)));
    pointer.active = true;
  }

  function onPointerLeave() {
    pointer.active = false;
  }

  window.addEventListener("resize", () => {
    resize();
    initParticles();
  });

  window.addEventListener("pointermove", (ev) => {
    onPointerMove(ev.clientX, ev.clientY);
  });

  window.addEventListener("pointerdown", (ev) => {
    onPointerMove(ev.clientX, ev.clientY);
    spawnRipple(ev.clientX, ev.clientY);
    ensureAudio();
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  });

  window.addEventListener("pointerup", () => {
    pointer.active = false;
  });

  window.addEventListener("pointerleave", onPointerLeave);
  window.addEventListener("blur", onPointerLeave);

  resize();
  initParticles();
  spawnRipple(width * 0.5, height * 0.5);
  tick();
})();
