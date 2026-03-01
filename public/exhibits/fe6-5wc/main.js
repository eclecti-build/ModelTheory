/* eslint-disable no-unused-vars */
(() => {
  const $ = (sel) => document.querySelector(sel);

  const canvas = $("#c");
  const statusEl = $("#status");
  const logEl = $("#log");

  const seedInput = $("#seed");
  const applySeedBtn = $("#applySeed");
  const densityEl = $("#density");
  const densityOut = $("#densityOut");
  const driftEl = $("#drift");
  const driftOut = $("#driftOut");
  const inkEl = $("#ink");
  const inkOut = $("#inkOut");
  const audioEl = $("#audio");
  const labelsEl = $("#labels");
  const clearBtn = $("#clear");

  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  const trail = document.createElement("canvas");
  const tctx = trail.getContext("2d", { alpha: true, desynchronized: true });

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);

  function readHashSeed() {
    const h = (location.hash || "").replace(/^#/, "").trim();
    if (!h) return null;
    const n = Number(h);
    if (!Number.isFinite(n)) return null;
    return Math.floor(n);
  }

  function writeHashSeed(n) {
    try {
      location.hash = String(n);
    } catch {
      // ignore
    }
  }

  function nowSeed() {
    const t = Date.now() >>> 0;
    const a = (t ^ (t >>> 16)) >>> 0;
    return a;
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  let seed = readHashSeed() ?? nowSeed();
  let rng = mulberry32(seed);

  function hash2i(xi, yi) {
    let x = (xi | 0) >>> 0;
    let y = (yi | 0) >>> 0;
    let s = seed >>> 0;
    let h = x * 374761393 + y * 668265263 + s * 1442695041;
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
  }

  function noise2(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = smooth(xf);
    const v = smooth(yf);
    const a = hash2i(xi, yi);
    const b = hash2i(xi + 1, yi);
    const c = hash2i(xi, yi + 1);
    const d = hash2i(xi + 1, yi + 1);
    const ab = mix(a, b, u);
    const cd = mix(c, d, u);
    return mix(ab, cd, v);
  }

  function fbm2(x, y) {
    let f = 0;
    let amp = 0.5;
    let freq = 1;
    for (let i = 0; i < 5; i++) {
      f += amp * (noise2(x * freq, y * freq) * 2 - 1);
      freq *= 2;
      amp *= 0.5;
    }
    return f * 0.5 + 0.5;
  }

  let W = 1;
  let H = 1;
  let DPR = 1;

  function resize() {
    DPR = clamp(window.devicePixelRatio || 1, 1, 2);
    W = Math.max(1, Math.floor(window.innerWidth));
    H = Math.max(1, Math.floor(window.innerHeight));
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    trail.width = Math.floor(W * DPR);
    trail.height = Math.floor(H * DPR);
    tctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    clearTrails(true);
  }

  function clearTrails(hard) {
    if (hard) {
      tctx.save();
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      tctx.clearRect(0, 0, trail.width, trail.height);
      tctx.restore();
    }
    tctx.fillStyle = "rgba(7, 9, 17, 1)";
    tctx.fillRect(0, 0, W, H);
  }

  window.addEventListener("resize", resize, { passive: true });

  function setUiDefaults() {
    seedInput.value = String(seed);
    densityEl.value = String(520);
    driftEl.value = String(42);
    inkEl.value = String(64);
    densityOut.value = densityEl.value;
    driftOut.value = driftEl.value;
    inkOut.value = inkEl.value;
  }

  function uiToParams() {
    return {
      targetAgents: clamp(parseInt(densityEl.value, 10) || 520, 64, 1800),
      drift: clamp((parseInt(driftEl.value, 10) || 42) / 100, 0, 1),
      ink: clamp((parseInt(inkEl.value, 10) || 64) / 100, 0, 1),
    };
  }

  densityEl.addEventListener("input", () => (densityOut.value = densityEl.value));
  driftEl.addEventListener("input", () => (driftOut.value = driftEl.value));
  inkEl.addEventListener("input", () => (inkOut.value = inkEl.value));

  function applySeedFromUi() {
    const n = Number(seedInput.value.trim());
    if (!Number.isFinite(n)) return;
    seed = (Math.floor(n) >>> 0) || 1;
    rng = mulberry32(seed);
    writeHashSeed(seed);
    resetWorld(true);
  }

  applySeedBtn.addEventListener("click", () => applySeedFromUi());
  seedInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") applySeedFromUi();
  });

  clearBtn.addEventListener("click", () => {
    clearTrails(true);
    resetNotes();
  });

  let audio = null;
  function makeAudio() {
    if (audio) return audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = 0.07;
    master.connect(ac.destination);
    audio = { ac, master };
    return audio;
  }

  function ping(freq, amp, dur) {
    if (!audioEl.checked) return;
    const a = makeAudio();
    if (!a) return;
    const { ac, master } = a;
    if (ac.state === "suspended") ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(amp, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  const agents = [];
  function spawnAgent(x, y, bonusHue) {
    const h = bonusHue ?? Math.floor(rng() * 360);
    agents.push({
      x,
      y,
      px: x,
      py: y,
      vx: (rng() * 2 - 1) * 0.6,
      vy: (rng() * 2 - 1) * 0.6,
      hue: h,
      life: 0,
      id: (rng() * 1e9) | 0,
    });
  }

  function resetWorld(hard) {
    agents.length = 0;
    const { targetAgents } = uiToParams();
    for (let i = 0; i < targetAgents; i++) {
      spawnAgent(rng() * W, rng() * H);
    }
    if (hard) {
      clearTrails(true);
      resetNotes();
      note(`Seed set to ${seed}.`);
    }
  }

  const templates = [
    (r) => `Take a finite structure. Name two points. Draw a relation between them.`,
    (r) => `A seed claims: ∀x, x = x. It is not wrong.`,
    (r) => `Pick a symbol. Let it mean nothing, then let it mean too much.`,
    (r) => `Two colors meet. They agree on a rule, then drift apart.`,
    (r) => `A small theory fits this world. A larger one almost fits.`,
    (r) => `You can add a constant. You can forget why you added it.`,
    (r) => `A relation is a shadow. It depends on where you stand.`,
  ];

  function note(text) {
    if (!labelsEl.checked) return;
    const line = document.createElement("div");
    line.className = "line";
    line.textContent = text;
    logEl.appendChild(line);
    while (logEl.childNodes.length > 80) logEl.removeChild(logEl.firstChild);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function resetNotes() {
    logEl.textContent = "";
    if (!labelsEl.checked) return;
    note("Click to place a seed. Drag to paint.");
    note("Press Space to pause.");
  }

  function makeStatement(x, y) {
    const r = rng;
    const t = templates[(r() * templates.length) | 0];
    const s = t(r);
    const tag = `(${Math.floor(x)}, ${Math.floor(y)})`;
    return `${s} ${tag}`;
  }

  labelsEl.addEventListener("change", () => {
    const show = labelsEl.checked;
    const wrap = document.querySelector(".logWrap");
    const foot = document.querySelector(".foot");
    if (wrap) wrap.style.display = show ? "" : "none";
    if (foot) foot.style.display = show ? "" : "none";
    resetNotes();
  });

  let paused = false;
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      paused = !paused;
    }
  });

  let painting = false;
  let lastPaintHue = 0;
  function placeSeed(x, y) {
    const hue = (lastPaintHue + 27 + rng() * 30) % 360;
    lastPaintHue = hue;
    for (let i = 0; i < 14; i++) spawnAgent(x, y, hue);
    note(makeStatement(x, y));
    const freq = 160 + hue * 1.9;
    ping(freq, 0.16, 0.18 + rng() * 0.1);
  }

  function canvasPoint(e) {
    const r = canvas.getBoundingClientRect();
    const x = clamp(e.clientX - r.left, 0, r.width);
    const y = clamp(e.clientY - r.top, 0, r.height);
    return { x, y };
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    painting = true;
    const p = canvasPoint(e);
    placeSeed(p.x, p.y);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!painting) return;
    const p = canvasPoint(e);
    if ((e.buttons & 1) === 0) return;
    if (rng() < 0.55) return;
    placeSeed(p.x, p.y);
  });
  canvas.addEventListener("pointerup", (e) => {
    painting = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  });
  canvas.addEventListener("pointercancel", () => (painting = false));

  function fieldAngle(x, y, t, drift) {
    const s = 0.0022;
    const tx = x * s + t * (0.00005 + drift * 0.00025);
    const ty = y * s - t * (0.00004 + drift * 0.0002);
    const n = fbm2(tx, ty);
    return n * TAU * 2;
  }

  let lastT = performance.now();
  let fps = 60;
  let fpsAcc = 0;
  let fpsN = 0;
  let statAcc = 0;

  function step(t) {
    const dt = clamp(t - lastT, 0, 50);
    lastT = t;

    const p = uiToParams();
    const desired = p.targetAgents;
    if (agents.length < desired) {
      const add = Math.min(desired - agents.length, 24);
      for (let i = 0; i < add; i++) spawnAgent(rng() * W, rng() * H);
    } else if (agents.length > desired) {
      agents.length = desired;
    }

    const fade = mix(0.26, 0.03, p.ink);
    tctx.fillStyle = `rgba(7, 9, 17, ${fade})`;
    tctx.fillRect(0, 0, W, H);

    if (!paused) {
      const f = mix(0.7, 2.1, p.drift);
      const force = 0.22 * f;
      const damp = mix(0.86, 0.93, 1 - p.drift);
      const w = W;
      const h = H;

      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        a.life++;
        a.px = a.x;
        a.py = a.y;

        const ang = fieldAngle(a.x, a.y, t, p.drift);
        a.vx += Math.cos(ang) * force;
        a.vy += Math.sin(ang) * force;

        a.vx *= damp;
        a.vy *= damp;
        a.x += a.vx * (dt / 16.7);
        a.y += a.vy * (dt / 16.7);

        if (a.x < 0) a.x += w;
        if (a.x >= w) a.x -= w;
        if (a.y < 0) a.y += h;
        if (a.y >= h) a.y -= h;

        const sp = Math.hypot(a.vx, a.vy);
        const alpha = mix(0.04, 0.18, clamp(sp / 3.2, 0, 1));
        const lw = mix(0.7, 1.6, clamp(sp / 3.0, 0, 1));

        tctx.lineWidth = lw;
        tctx.strokeStyle = `hsla(${a.hue}, 92%, 70%, ${alpha})`;
        tctx.beginPath();
        tctx.moveTo(a.px, a.py);
        tctx.lineTo(a.x, a.y);
        tctx.stroke();
      }
    }

    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(trail, 0, 0, W, H);

    fpsAcc += 1000 / Math.max(1, dt);
    fpsN++;
    statAcc += dt;
    if (statAcc >= 500) {
      fps = fpsAcc / Math.max(1, fpsN);
      fpsAcc = 0;
      fpsN = 0;
      statAcc = 0;
      statusEl.textContent = `agents ${agents.length} • fps ${Math.round(fps)}${paused ? " • paused" : ""}`;
    }

    requestAnimationFrame(step);
  }

  setUiDefaults();
  resize();
  resetNotes();
  resetWorld(false);

  note(`Seed is ${seed}.`);
  note("Turn on sound if you want it. It starts after a click.");

  requestAnimationFrame(step);
})();

