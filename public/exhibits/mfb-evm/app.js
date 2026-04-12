/* global requestAnimationFrame */

(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  const hud = $("#hud");
  const btnClear = $("#btnClear");
  const btnHelp = $("#btnHelp");
  const help = $("#help");
  const btnHelpClose = $("#btnHelpClose");

  const flowEl = $("#flow");
  const dragEl = $("#drag");
  const glowEl = $("#glow");
  const trailsEl = $("#trails");
  const flowOut = $("#flowOut");
  const dragOut = $("#dragOut");
  const glowOut = $("#glowOut");
  const trailsOut = $("#trailsOut");

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  let W = 1;
  let H = 1;
  let DPR = 1;
  let VW = 1;
  let VH = 1;

  const state = {
    paused: false,
    slow: false,
    t: 0,
    last: performance.now(),
    pointerDown: false,
    pointerId: null,
    spawnCarry: 0,
    seed: (Math.random() * 1e9) | 0,
    flow: 0.55,
    drag: 0.35,
    glow: 0.65,
    trails: 0.78,
  };

  const storeKey = "mfb-evm/v1";

  function loadSettings() {
    try {
      const raw = localStorage.getItem(storeKey);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== "object") return;
      if (typeof obj.flow === "number") state.flow = clamp(obj.flow, 0, 1);
      if (typeof obj.drag === "number") state.drag = clamp(obj.drag, 0, 1);
      if (typeof obj.glow === "number") state.glow = clamp(obj.glow, 0, 1);
      if (typeof obj.trails === "number") state.trails = clamp(obj.trails, 0, 1);
      if (typeof obj.seed === "number") state.seed = obj.seed | 0;
    } catch {
      // ignore
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(
        storeKey,
        JSON.stringify({
          flow: state.flow,
          drag: state.drag,
          glow: state.glow,
          trails: state.trails,
          seed: state.seed,
        }),
      );
    } catch {
      // ignore
    }
  }

  function syncUI() {
    flowEl.value = String(Math.round(state.flow * 100));
    dragEl.value = String(Math.round(state.drag * 100));
    glowEl.value = String(Math.round(state.glow * 100));
    trailsEl.value = String(Math.round(state.trails * 100));

    flowOut.textContent = flowEl.value;
    dragOut.textContent = dragEl.value;
    glowOut.textContent = glowEl.value;
    trailsOut.textContent = trailsEl.value;
  }

  function uiToState() {
    state.flow = clamp(parseInt(flowEl.value, 10) / 100, 0, 1);
    state.drag = clamp(parseInt(dragEl.value, 10) / 100, 0, 1);
    state.glow = clamp(parseInt(glowEl.value, 10) / 100, 0, 1);
    state.trails = clamp(parseInt(trailsEl.value, 10) / 100, 0, 1);
    flowOut.textContent = flowEl.value;
    dragOut.textContent = dragEl.value;
    glowOut.textContent = glowEl.value;
    trailsOut.textContent = trailsEl.value;
    saveSettings();
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    DPR = clamp(window.devicePixelRatio || 1, 1, 2.5);
    VW = Math.max(1, r.width);
    VH = Math.max(1, r.height);
    W = Math.max(1, Math.floor(r.width * DPR));
    H = Math.max(1, Math.floor(r.height * DPR));
    canvas.width = W;
    canvas.height = H;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(DPR, DPR);
  }

  function hash2(x, y) {
    let n = x * 374761393 + y * 668265263 + state.seed * 362437;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function valueNoise(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const v00 = hash2(xi, yi);
    const v10 = hash2(xi + 1, yi);
    const v01 = hash2(xi, yi + 1);
    const v11 = hash2(xi + 1, yi + 1);

    const u = smoothstep(xf);
    const v = smoothstep(yf);
    const x1 = lerp(v00, v10, u);
    const x2 = lerp(v01, v11, u);
    return lerp(x1, x2, v);
  }

  function fbm(x, y) {
    let f = 0;
    let amp = 0.55;
    let freq = 1;
    for (let i = 0; i < 4; i++) {
      f += amp * (valueNoise(x * freq, y * freq) * 2 - 1);
      freq *= 2;
      amp *= 0.5;
    }
    return f;
  }

  function fieldAngle(x, y, t) {
    const s = 0.0036;
    const nx = x * s + t * 0.06;
    const ny = y * s - t * 0.04;
    const a = fbm(nx, ny);
    const b = fbm(nx + 3.1, ny - 2.3);
    return (a + b * 0.8) * Math.PI * 1.7;
  }

  function fieldVec(x, y, t) {
    const a = fieldAngle(x, y, t);
    return { x: Math.cos(a), y: Math.sin(a) };
  }

  function hsla(h, s, l, a) {
    return `hsla(${h.toFixed(1)}, ${(s * 100).toFixed(1)}%, ${(l * 100).toFixed(
      1,
    )}%, ${a.toFixed(3)})`;
  }

  const points = [];
  const ripples = [];

  function addPoint(x, y, force = 0.6) {
    const hue = (200 + ((hash2((x * 10) | 0, (y * 10) | 0) * 140) | 0)) % 360;
    points.push({
      x,
      y,
      vx: (hash2((x * 3) | 0, (y * 3) | 0) - 0.5) * 0.9,
      vy: (hash2((y * 3) | 0, (x * 3) | 0) - 0.5) * 0.9,
      life: 1,
      hue,
      w: clamp(force, 0.1, 1.2),
    });
    if (ripples.length < 64) {
      ripples.push({ x, y, r: 0, a: 0.95, hue });
    }
  }

  function clearAll() {
    points.length = 0;
    ripples.length = 0;
    state.spawnCarry = 0;
    hud.textContent = "Cleared.";
  }

  function drawBackgroundFade() {
    const fade = lerp(0.05, 0.24, 1 - state.trails);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgba(7, 10, 20, ${fade.toFixed(3)})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  function step(dt) {
    const speed = lerp(0.25, 1.75, state.flow);
    const d = lerp(0.86, 0.985, 1 - state.drag);

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rr = ripples[i];
      rr.r += (90 + 120 * speed) * dt;
      rr.a -= (0.55 + 0.4 * speed) * dt;
      if (rr.a <= 0) ripples.splice(i, 1);
    }

    for (let i = points.length - 1; i >= 0; i--) {
      const p = points[i];
      const v = fieldVec(p.x, p.y, state.t);

      let pushX = 0;
      let pushY = 0;
      for (let j = 0; j < ripples.length; j++) {
        const rr = ripples[j];
        const dx = p.x - rr.x;
        const dy = p.y - rr.y;
        const dist = Math.hypot(dx, dy) + 1e-6;
        const band = Math.abs(dist - rr.r);
        if (band < 28) {
          const k = (1 - band / 28) * rr.a * 0.9;
          pushX += (dx / dist) * k;
          pushY += (dy / dist) * k;
        }
      }

      const kField = 90 * speed * p.w;
      p.vx += (v.x + pushX * 0.8) * kField * dt;
      p.vy += (v.y + pushY * 0.8) * kField * dt;
      p.vx *= d;
      p.vy *= d;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      p.life -= (0.08 + 0.1 * speed) * dt;
      if (p.life <= 0 || p.x < -80 || p.y < -80 || p.x > VW + 80 || p.y > VH + 80) {
        points.splice(i, 1);
      }
    }
  }

  function render() {
    drawBackgroundFade();

    const glow = lerp(0.4, 1.6, state.glow);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (let i = 0; i < ripples.length; i++) {
      const rr = ripples[i];
      const a = clamp(rr.a, 0, 1) * 0.35 * glow;
      ctx.strokeStyle = hsla(rr.hue, 0.92, 0.62, a);
      ctx.lineWidth = lerp(0.9, 2.4, glow) * (1 + rr.a);
      ctx.beginPath();
      ctx.arc(rr.x, rr.y, rr.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const a = clamp(p.life, 0, 1);
      const lw = lerp(0.6, 2.2, a) * glow;
      ctx.lineWidth = lw;
      ctx.strokeStyle = hsla(p.hue, 0.95, 0.6, 0.14 * a * glow);
      ctx.beginPath();
      ctx.arc(p.x, p.y, lerp(4, 14, a) * glow, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = hsla(p.hue, 0.95, 0.62, 0.18 * a * glow);
      ctx.beginPath();
      ctx.arc(p.x, p.y, lerp(1.5, 4.5, a) * glow, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    if (state.paused) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "rgba(7, 10, 20, 0.25)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
  }

  function updateHud() {
    const slowTxt = state.slow ? "Slow mode on." : "Slow mode off.";
    const pauseTxt = state.paused ? "Paused." : "Running.";
    hud.textContent = `${pauseTxt} ${slowTxt} Points: ${points.length}.`;
  }

  function tick(now) {
    const rawDt = (now - state.last) / 1000;
    state.last = now;
    const dt = clamp(rawDt, 0, 0.05) * (state.slow ? 0.35 : 1);

    if (!state.paused) {
      state.t += dt;
      step(dt);
    }
    render();
    if ((now | 0) % 250 < 16) updateHud();
    requestAnimationFrame(tick);
  }

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    return { x, y };
  }

  function spawnAlong(from, to, intensity = 1) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    const spacing = lerp(22, 8, clamp(intensity, 0, 1));
    const n = dist / spacing;
    state.spawnCarry += n;
    const count = Math.floor(state.spawnCarry);
    state.spawnCarry -= count;

    const force = clamp(dist / 160, 0.2, 1.1);
    for (let i = 0; i < count; i++) {
      const t = (i + 1) / (count + 1);
      addPoint(from.x + dx * t, from.y + dy * t, force);
    }
  }

  let lastMove = null;

  function onPointerDown(e) {
    if (state.pointerId !== null) return;
    state.pointerDown = true;
    state.pointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    const p = canvasPos(e);
    lastMove = p;
    addPoint(p.x, p.y, 0.9);
  }

  function onPointerMove(e) {
    if (!state.pointerDown || e.pointerId !== state.pointerId) return;
    const p = canvasPos(e);
    if (lastMove) spawnAlong(lastMove, p, 1);
    lastMove = p;
  }

  function onPointerUp(e) {
    if (e.pointerId !== state.pointerId) return;
    state.pointerDown = false;
    state.pointerId = null;
    lastMove = null;
  }

  function setPaused(next) {
    state.paused = next;
    updateHud();
  }

  function toggleHelp(open) {
    const shouldOpen = typeof open === "boolean" ? open : help.hidden;
    btnHelp.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
    help.hidden = !shouldOpen;
    if (shouldOpen) btnHelpClose?.focus?.();
  }

  function bind() {
    window.addEventListener("resize", resize, { passive: true });

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);

    btnClear.addEventListener("click", clearAll);
    btnHelp.addEventListener("click", () => toggleHelp());
    btnHelpClose?.addEventListener("click", () => toggleHelp(false));
    help.addEventListener("click", (e) => {
      if (e.target === help) toggleHelp(false);
    });

    const onChange = () => uiToState();
    flowEl.addEventListener("input", onChange);
    dragEl.addEventListener("input", onChange);
    glowEl.addEventListener("input", onChange);
    trailsEl.addEventListener("input", onChange);

    window.addEventListener("keydown", (e) => {
      if (e.key === " " && !(e.ctrlKey || e.metaKey || e.altKey)) {
        e.preventDefault();
        setPaused(!state.paused);
      } else if (e.key.toLowerCase() === "c") {
        clearAll();
      } else if (e.key.toLowerCase() === "s") {
        state.slow = !state.slow;
        updateHud();
      } else if (e.key === "Escape" && !help.hidden) {
        toggleHelp(false);
      } else if (e.key.toLowerCase() === "h") {
        toggleHelp();
      }
    });
  }

  function prime() {
    const r = canvas.getBoundingClientRect();
    const cx = r.width * 0.5;
    const cy = r.height * 0.52;
    const ring = Math.min(r.width, r.height) * 0.22;
    for (let i = 0; i < 38; i++) {
      const a = (i / 38) * Math.PI * 2;
      const x = cx + Math.cos(a) * ring;
      const y = cy + Math.sin(a) * ring;
      addPoint(x, y, 0.45);
    }
    hud.textContent = "Draw to seed the flow.";
  }

  loadSettings();
  syncUI();
  bind();
  resize();
  prime();
  updateHud();
  requestAnimationFrame((t) => {
    state.last = t;
    requestAnimationFrame(tick);
  });
})();
