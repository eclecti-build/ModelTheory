/* eslint-disable no-mixed-operators */
(() => {
  const canvas = document.getElementById("scene");
  const ctx = canvas.getContext("2d", { alpha: false });

  const soundBtn = document.getElementById("soundBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const resetBtn = document.getElementById("resetBtn");
  const helpBtn = document.getElementById("helpBtn");
  const help = document.getElementById("help");
  const closeHelpBtn = document.getElementById("closeHelpBtn");

  const BG = "#070914";

  let w = 0;
  let h = 0;
  let dpr = 1;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, w, h);
  }

  window.addEventListener("resize", resize, { passive: true });

  function niceScaleFreq(seed) {
    const scale = [0, 2, 3, 5, 7, 10];
    const root = 110;
    const octave = Math.floor(seed / scale.length);
    const step = scale[seed % scale.length];
    return root * Math.pow(2, (octave * 12 + step) / 12);
  }

  const nodes = [];
  const particles = [];

  function makeNode(x, y, seed) {
    const hue = (seed * 63 + Math.floor(rand(0, 40))) % 360;
    const wave = rand(0.75, 1.55);
    const spin = rand(-1, 1) * rand(0.85, 1.25);
    const strength = rand(0.8, 1.3);
    const r = rand(14, 24);
    const n = {
      id: crypto.getRandomValues(new Uint32Array(1))[0].toString(16),
      x,
      y,
      r,
      hue,
      phase: rand(0, Math.PI * 2),
      wave,
      spin,
      strength,
      energy: 0.15,
      baseFreq: niceScaleFreq(seed),
      voice: null,
    };
    return n;
  }

  function seedScene() {
    nodes.length = 0;
    particles.length = 0;

    const base = Math.max(700, Math.min(1400, Math.floor((w * h) / 1800)));
    const count = Math.floor(base);
    for (let i = 0; i < count; i += 1) {
      const x = rand(0, w);
      const y = rand(0, h);
      particles.push({
        x,
        y,
        px: x,
        py: y,
        vx: rand(-0.25, 0.25),
        vy: rand(-0.25, 0.25),
        hue: rand(0, 360),
        age: rand(0, 1),
      });
    }

    const cx = w * 0.5;
    const cy = h * 0.52;
    nodes.push(makeNode(cx - w * 0.18, cy - h * 0.08, 0));
    nodes.push(makeNode(cx + w * 0.14, cy - h * 0.03, 2));
    nodes.push(makeNode(cx, cy + h * 0.12, 4));
  }

  // Audio (optional). It must only start after an explicit user action.
  let audioCtx = null;
  let master = null;
  let delay = null;
  let soundEnabled = false;

  function setSoundUi() {
    soundBtn.textContent = `Sound: ${soundEnabled ? "on" : "off"}`;
    soundBtn.setAttribute("aria-pressed", soundEnabled ? "true" : "false");
  }

  function setPauseUi() {
    pauseBtn.textContent = paused ? "Resume" : "Pause";
    pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
  }

  function ensureAudio() {
    if (audioCtx) return true;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;

    audioCtx = new Ctx();
    master = audioCtx.createGain();
    master.gain.value = 0;
    master.connect(audioCtx.destination);

    delay = audioCtx.createDelay(1.0);
    delay.delayTime.value = 0.24;
    const fb = audioCtx.createGain();
    fb.gain.value = 0.22;
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(master);

    return true;
  }

  function makeVoice(node) {
    if (!audioCtx || node.voice) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    osc.type = "sine";
    osc.frequency.value = node.baseFreq;

    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.9;

    gain.gain.value = 0;

    osc.connect(gain);
    gain.connect(filter);
    filter.connect(master);
    filter.connect(delay);

    osc.start();
    node.voice = { osc, gain, filter };
  }

  function syncVoices() {
    if (!audioCtx) return;
    for (const n of nodes) makeVoice(n);
  }

  function setMasterGain(target) {
    if (!audioCtx || !master) return;
    const t = audioCtx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(target, t, 0.04);
  }

  function tearDownAudio() {
    if (!audioCtx) return;
    try {
      for (const n of nodes) {
        if (!n.voice) continue;
        n.voice.gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.03);
      }
      setTimeout(() => {
        try {
          audioCtx.close();
        } catch {
          // ignore
        }
      }, 120);
    } catch {
      // ignore
    }
    audioCtx = null;
    master = null;
    delay = null;
    for (const n of nodes) n.voice = null;
  }

  // Interaction
  const pointer = {
    down: false,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    activeNodeId: null,
  };

  function posFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left),
      y: (ev.clientY - rect.top),
    };
  }

  function hitNode(x, y) {
    for (let i = nodes.length - 1; i >= 0; i -= 1) {
      const n = nodes[i];
      const dx = x - n.x;
      const dy = y - n.y;
      if (dx * dx + dy * dy <= (n.r + 10) * (n.r + 10)) return n;
    }
    return null;
  }

  function excite(node, amt) {
    node.energy = clamp(node.energy + amt, 0, 1);
  }

  canvas.addEventListener(
    "pointerdown",
    (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      const p = posFromEvent(ev);
      pointer.down = true;
      pointer.x = pointer.px = p.x;
      pointer.y = pointer.py = p.y;

      const n = hitNode(p.x, p.y);
      if (n) {
        pointer.activeNodeId = n.id;
        excite(n, 0.35);
      } else {
        const seed = nodes.length + Math.floor(rand(0, 8));
        const nn = makeNode(p.x, p.y, seed);
        nodes.push(nn);
        if (nodes.length > 10) nodes.shift();
        excite(nn, 0.55);
      }

      if (soundEnabled && ensureAudio()) {
        audioCtx.resume?.().catch(() => {});
        syncVoices();
        setMasterGain(0.16);
      }
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointermove",
    (ev) => {
      const p = posFromEvent(ev);
      pointer.px = pointer.x;
      pointer.py = pointer.y;
      pointer.x = p.x;
      pointer.y = p.y;
      if (!pointer.down) return;
      if (!pointer.activeNodeId) return;
      const n = nodes.find((x) => x.id === pointer.activeNodeId);
      if (!n) return;
      n.x = p.x;
      n.y = p.y;
      excite(n, 0.04);
    },
    { passive: true },
  );

  function releasePointer() {
    pointer.down = false;
    pointer.activeNodeId = null;
  }

  canvas.addEventListener("pointerup", releasePointer, { passive: true });
  canvas.addEventListener("pointercancel", releasePointer, { passive: true });
  canvas.addEventListener("pointerleave", releasePointer, { passive: true });

  // UI
  let paused = false;
  setSoundUi();
  setPauseUi();

  soundBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    setSoundUi();
    if (soundEnabled) {
      if (ensureAudio()) {
        audioCtx.resume?.().catch(() => {});
        syncVoices();
        setMasterGain(0.16);
      }
    } else {
      setMasterGain(0);
      tearDownAudio();
    }
  });

  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    setPauseUi();
    if (!paused) {
      lastT = performance.now();
      requestAnimationFrame(tick);
    }
  });

  resetBtn.addEventListener("click", () => {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, w, h);
    seedScene();
    syncVoices();
  });

  function setHelp(open) {
    help.setAttribute("aria-hidden", open ? "false" : "true");
  }

  helpBtn.addEventListener("click", () => setHelp(true));
  closeHelpBtn.addEventListener("click", () => setHelp(false));
  help.addEventListener("click", (e) => {
    if (e.target === help) setHelp(false);
  });

  // Render
  let t = 0;
  let lastT = performance.now();

  function drawNodes() {
    for (const n of nodes) {
      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.globalCompositeOperation = "screen";
      const ring = n.r + 10 + Math.sin(t * 0.7 + n.phase) * 2;
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, ring);
      g.addColorStop(0, `hsla(${n.hue}, 90%, 65%, 0.55)`);
      g.addColorStop(0.35, `hsla(${n.hue}, 90%, 58%, 0.22)`);
      g.addColorStop(1, `hsla(${n.hue}, 90%, 50%, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, ring, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = `hsla(${n.hue}, 92%, 70%, 0.85)`;
      ctx.beginPath();
      ctx.arc(0, 0, n.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, n.r + 1.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function step(dt) {
    t += dt;

    // Fade to leave trails.
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(7, 9, 20, 0.07)";
    ctx.fillRect(0, 0, w, h);

    // Soft vignette.
    ctx.globalCompositeOperation = "multiply";
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
    vg.addColorStop(0, "rgba(255,255,255,1)");
    vg.addColorStop(1, "rgba(120,130,180,0.62)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;
    ctx.lineCap = "round";

    const dragK = pointer.down ? 1.15 : 1.0;
    for (const p of particles) {
      p.px = p.x;
      p.py = p.y;

      let ax = 0;
      let ay = 0;

      for (const n of nodes) {
        const dx = p.x - n.x;
        const dy = p.y - n.y;
        const d2 = dx * dx + dy * dy + 140;
        const inv = 1 / Math.sqrt(d2);
        const d = 1 / inv;

        const wave = Math.sin(d * 0.028 - t * n.wave + n.phase);
        const pull = -wave * (n.strength * 16.5) * inv;
        const swirl = (n.spin * 14.0) * wave * inv;

        ax += dx * pull * inv + (-dy) * swirl * inv;
        ay += dy * pull * inv + (dx) * swirl * inv;
      }

      if (pointer.down) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const d2 = dx * dx + dy * dy + 220;
        const inv = 1 / Math.sqrt(d2);
        const tug = -12 * inv * dragK;
        ax += dx * tug * inv;
        ay += dy * tug * inv;
      }

      p.vx = (p.vx + ax * dt) * 0.965;
      p.vy = (p.vy + ay * dt) * 0.965;

      const sp = Math.hypot(p.vx, p.vy);
      const lim = 3.3;
      if (sp > lim) {
        p.vx *= lim / sp;
        p.vy *= lim / sp;
      }

      p.x += p.vx;
      p.y += p.vy;

      if (p.x < -10) p.x = w + 10;
      if (p.x > w + 10) p.x = -10;
      if (p.y < -10) p.y = h + 10;
      if (p.y > h + 10) p.y = -10;

      const speed = Math.min(1, sp / 3.3);
      const hue = (p.hue + speed * 120 + t * 5) % 360;
      ctx.strokeStyle = `hsla(${hue}, 90%, ${55 + speed * 18}%, ${0.16 + speed * 0.22})`;
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = "source-over";
    drawNodes();

    for (const n of nodes) {
      n.energy *= 0.985;
      n.energy = Math.max(n.energy, 0.02);
    }

    if (audioCtx && soundEnabled) {
      const now = audioCtx.currentTime;
      for (const n of nodes) {
        if (!n.voice) continue;
        const wobble = Math.sin(t * 0.6 + n.phase) * 6.0;
        n.voice.osc.frequency.setTargetAtTime(n.baseFreq + wobble, now, 0.03);
        n.voice.filter.frequency.setTargetAtTime(600 + n.energy * 1600, now, 0.05);

        const g = 0.012 + n.energy * 0.08;
        n.voice.gain.gain.setTargetAtTime(g, now, 0.06);
      }
    }
  }

  function tick(nowMs) {
    if (paused) return;
    const dtMs = nowMs - lastT;
    lastT = nowMs;
    const dt = clamp(dtMs / 1000, 0.0, 0.035);
    step(dt);
    requestAnimationFrame(tick);
  }

  // Init
  resize();
  seedScene();
  requestAnimationFrame((ms) => {
    lastT = ms;
    requestAnimationFrame(tick);
  });
})();
