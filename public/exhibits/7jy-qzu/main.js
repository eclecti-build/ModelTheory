(() => {
  "use strict";

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("main");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const elWorlds = document.getElementById("worlds");
  const elStrict = document.getElementById("strict");
  const elSpeed = document.getElementById("speed");
  const elBrush = document.getElementById("brush");
  const elMode = document.getElementById("mode");
  const elPause = document.getElementById("pause");
  const elMute = document.getElementById("mute");
  const elRandom = document.getElementById("random");
  const elClear = document.getElementById("clear");
  const elHint = document.getElementById("hint");

  const DPR = () => Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const RULES = [
    { name: "Life", code: "B3/S23", b: [3], s: [2, 3] },
    { name: "HighLife", code: "B36/S23", b: [3, 6], s: [2, 3] },
    { name: "Seeds", code: "B2/S", b: [2], s: [] },
    { name: "DayNight", code: "B3678/S34678", b: [3, 6, 7, 8], s: [3, 4, 6, 7, 8] },
    { name: "Maze", code: "B3/S12345", b: [3], s: [1, 2, 3, 4, 5] },
    { name: "Replicator", code: "B1357/S1357", b: [1, 3, 5, 7], s: [1, 3, 5, 7] },
    { name: "Morley", code: "B368/S245", b: [3, 6, 8], s: [2, 4, 5] },
  ];

  const ui = {
    principal: 0,
    strictness: 2.6,
    speed: 2.0,
    brush: 5,
    mode: "draw", // draw | erase | stir
    paused: false,
    muted: false,
  };

  const sim = {
    w: 0,
    h: 0,
    dpr: DPR(),
    cols: 0,
    rows: 0,
    cell: 9,
    worlds: /** @type {{a: Uint8Array, b: Uint8Array, rule: typeof RULES[number], preview: HTMLCanvasElement, pctx: CanvasRenderingContext2D}[]} */ (
      []
    ),
    frame: 0,
    time: 0,
    pointerDown: false,
    shift: false,
    lastPaint: 0,
  };

  // Audio (soft, data driven)
  /** @type {AudioContext | null} */
  let audio = null;
  let master = null;
  let tone = null;
  let noise = null;
  let lp = null;

  function setMuted(m) {
    ui.muted = m;
    elMute?.setAttribute("aria-pressed", m ? "true" : "false");
    if (master) master.gain.value = m ? 0 : 0.85;
    if (elHint) elHint.textContent = m ? "Muted." : "Audio starts on first interaction. Shift inverts the brush.";
  }

  function ensureAudio() {
    if (audio) return;
    try {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      master = audio.createGain();
      master.gain.value = ui.muted ? 0 : 0.85;
      master.connect(audio.destination);

      tone = audio.createOscillator();
      tone.type = "sine";
      const tGain = audio.createGain();
      tGain.gain.value = 0.06;
      lp = audio.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1100;
      tone.connect(tGain).connect(lp).connect(master);
      tone.frequency.value = 110;
      tone.start();

      // Noise bed
      const bufferSize = audio.sampleRate;
      const nb = audio.createBuffer(1, bufferSize, audio.sampleRate);
      const ch = nb.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) ch[i] = (Math.random() * 2 - 1) * 0.4;
      noise = audio.createBufferSource();
      noise.buffer = nb;
      noise.loop = true;
      const nGain = audio.createGain();
      nGain.gain.value = 0.018;
      noise.connect(nGain).connect(master);
      noise.start();

      if (elHint) elHint.textContent = "Audio is live. Draw into a few worlds.";
    } catch {
      audio = null;
    }
  }

  function weights() {
    const s = ui.strictness;
    const total = RULES.length;
    const w = new Float32Array(total);
    let sum = 0;
    for (let i = 0; i < total; i++) {
      const d = Math.abs(i - ui.principal);
      const dd = Math.min(d, total - d);
      const wi = Math.exp(-s * dd * 0.55);
      w[i] = wi;
      sum += wi;
    }
    return { w, sum };
  }

  function idx(x, y) {
    return y * sim.cols + x;
  }

  function stepWorld(world) {
    const a = world.a;
    const b = world.b;
    const cols = sim.cols;
    const rows = sim.rows;
    const rb = world.rule.b;
    const rs = world.rule.s;

    for (let y = 0; y < rows; y++) {
      const ym = (y - 1 + rows) % rows;
      const yp = (y + 1) % rows;
      for (let x = 0; x < cols; x++) {
        const xm = (x - 1 + cols) % cols;
        const xp = (x + 1) % cols;

        const n =
          a[idx(xm, ym)] +
          a[idx(x, ym)] +
          a[idx(xp, ym)] +
          a[idx(xm, y)] +
          a[idx(xp, y)] +
          a[idx(xm, yp)] +
          a[idx(x, yp)] +
          a[idx(xp, yp)];

        const alive = a[idx(x, y)] === 1;
        let next = 0;
        if (alive) {
          next = rs.includes(n) ? 1 : 0;
        } else {
          next = rb.includes(n) ? 1 : 0;
        }
        b[idx(x, y)] = next;
      }
    }

    world.a = b;
    world.b = a;
  }

  function compositeAt(cellI, wt) {
    let acc = 0;
    const w = wt.w;
    for (let i = 0; i < sim.worlds.length; i++) {
      acc += w[i] * sim.worlds[i].a[cellI];
    }
    const p = acc / wt.sum;
    const bit = p >= 0.5 ? 1 : 0;
    const disagreement = 4 * p * (1 - p); // 0..1
    return { p, bit, disagreement };
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = clamp(s, 0, 1);
    l = clamp(l, 0, 1);
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0,
      g = 0,
      b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255),
    ];
  }

  function resize() {
    sim.dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    sim.w = Math.max(1, Math.floor(rect.width));
    sim.h = Math.max(1, Math.floor(rect.height));

    // Choose cell size based on viewport. Keep it stable.
    const base = clamp(Math.floor(Math.min(sim.w, sim.h) / 86), 7, 13);
    sim.cell = base;
    sim.cols = clamp(Math.floor(sim.w / sim.cell), 60, 210);
    sim.rows = clamp(Math.floor(sim.h / sim.cell), 40, 160);

    canvas.width = Math.floor(sim.w * sim.dpr);
    canvas.height = Math.floor(sim.h * sim.dpr);
    ctx.setTransform(sim.dpr, 0, 0, sim.dpr, 0, 0);

    const need = sim.cols * sim.rows;
    for (let i = 0; i < sim.worlds.length; i++) {
      const w = sim.worlds[i];
      if (w.a.length !== need) {
        w.a = new Uint8Array(need);
        w.b = new Uint8Array(need);
      }
      const p = w.preview;
      p.width = 160;
      p.height = 100;
      w.pctx.setTransform(1, 0, 0, 1, 0, 0);
      w.pctx.imageSmoothingEnabled = false;
    }

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#06070b";
    ctx.fillRect(0, 0, sim.w, sim.h);
  }

  function randomize(density = 0.22) {
    const rand = mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);
    for (const w of sim.worlds) {
      const a = w.a;
      for (let i = 0; i < a.length; i++) a[i] = rand() < density ? 1 : 0;
    }
  }

  function clearAll() {
    for (const w of sim.worlds) w.a.fill(0);
  }

  function paintAt(px, py, invert) {
    const rect = canvas.getBoundingClientRect();
    const x = ((px - rect.left) / Math.max(1, rect.width)) * sim.w;
    const y = ((py - rect.top) / Math.max(1, rect.height)) * sim.h;
    const gx = Math.floor(x / sim.cell);
    const gy = Math.floor(y / sim.cell);
    const r = ui.brush;
    const w = sim.worlds[ui.principal];
    if (!w) return;

    const cols = sim.cols;
    const rows = sim.rows;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const xx = (gx + dx + cols) % cols;
        const yy = (gy + dy + rows) % rows;
        const i = idx(xx, yy);
        const cur = w.a[i];
        if (ui.mode === "stir") {
          w.a[i] = cur ^ (Math.random() < 0.5 ? 1 : 0);
        } else if (ui.mode === "erase") {
          w.a[i] = invert ? 1 : 0;
        } else {
          w.a[i] = invert ? 0 : 1;
        }
      }
    }
  }

  function draw() {
    const wt = weights();
    const cols = sim.cols;
    const rows = sim.rows;
    const cell = sim.cell;
    const ox = (sim.w - cols * cell) * 0.5;
    const oy = (sim.h - rows * cell) * 0.5;

    // Background
    ctx.fillStyle = "#06070b";
    ctx.fillRect(0, 0, sim.w, sim.h);

    // Main field
    const hueBase = 210 + ui.principal * 18;
    let density = 0;
    let disagreementAvg = 0;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = idx(x, y);
        const c = compositeAt(i, wt);
        density += c.bit;
        disagreementAvg += c.disagreement;

        const lit = c.bit ? lerp(0.18, 0.62, 1 - c.disagreement) : lerp(0.05, 0.14, 1 - c.disagreement);
        const sat = c.bit ? lerp(0.35, 0.95, 1 - c.disagreement) : 0.22;
        const hue = c.bit ? hueBase + 40 * (c.p - 0.5) : hueBase - 30;
        const rgb = hslToRgb(hue, sat, lit);
        ctx.fillStyle = `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;
        ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
    }

    density /= cols * rows;
    disagreementAvg /= cols * rows;

    // Soft vignette
    const g = ctx.createRadialGradient(sim.w * 0.5, sim.h * 0.45, 40, sim.w * 0.5, sim.h * 0.45, Math.max(sim.w, sim.h) * 0.7);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, sim.w, sim.h);

    // Audio mapping
    if (audio && tone && lp && !ui.muted) {
      const t = audio.currentTime;
      const base = 80 + 220 * density;
      const wobble = 12 * Math.sin(sim.time * 0.35) + 7 * Math.sin(sim.time * 0.11 + 1.2);
      tone.frequency.setTargetAtTime(base + wobble, t, 0.06);
      lp.frequency.setTargetAtTime(400 + 2200 * (1 - disagreementAvg), t, 0.08);
    }

    // Previews
    for (let k = 0; k < sim.worlds.length; k++) {
      const w = sim.worlds[k];
      const pctx = w.pctx;
      const pw = w.preview.width;
      const ph = w.preview.height;
      pctx.fillStyle = "rgb(7 8 12)";
      pctx.fillRect(0, 0, pw, ph);

      const sx = pw / cols;
      const sy = ph / rows;
      const hue = 210 + k * 18;
      pctx.fillStyle = `hsl(${hue} 70% 62%)`;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const alive = w.a[idx(x, y)];
          if (!alive) continue;
          pctx.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
        }
      }
    }
  }

  function tick() {
    if (!ui.paused) {
      const steps = ui.speed <= 0 ? 0 : Math.max(1, Math.floor(ui.speed));
      const frac = ui.speed - Math.floor(ui.speed);
      const extra = Math.random() < frac ? 1 : 0;
      const n = steps + extra;
      for (let s = 0; s < n; s++) for (const w of sim.worlds) stepWorld(w);
    }
    sim.time += 1 / 60;
    draw();
    requestAnimationFrame(tick);
  }

  function setMode(next) {
    ui.mode = next;
    if (elMode) elMode.textContent = `Mode: ${next}`;
  }

  function setPaused(p) {
    ui.paused = p;
    elPause?.setAttribute("aria-pressed", p ? "true" : "false");
    if (elPause) elPause.textContent = p ? "Resume" : "Pause";
  }

  function setPrincipal(i) {
    ui.principal = i;
    const nodes = elWorlds?.querySelectorAll("[data-world]");
    nodes?.forEach((n) => {
      const id = Number(n.getAttribute("data-world"));
      n.setAttribute("aria-checked", id === i ? "true" : "false");
    });
  }

  function setupWorldButtons() {
    if (!elWorlds) return;
    elWorlds.innerHTML = "";
    for (let i = 0; i < RULES.length; i++) {
      const b = document.createElement("div");
      b.className = "world";
      b.setAttribute("role", "radio");
      b.setAttribute("tabindex", "0");
      b.setAttribute("data-world", String(i));
      b.setAttribute("aria-checked", i === ui.principal ? "true" : "false");

      const pc = document.createElement("canvas");
      pc.width = 160;
      pc.height = 100;

      const name = document.createElement("div");
      name.className = "wname";
      name.textContent = `${i + 1}. ${RULES[i].name} (${RULES[i].code})`;

      b.appendChild(pc);
      b.appendChild(name);

      const activate = () => setPrincipal(i);
      b.addEventListener("click", activate);
      b.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          activate();
        }
      });

      elWorlds.appendChild(b);
    }
  }

  function initWorlds() {
    sim.worlds = [];
    const buttons = elWorlds?.querySelectorAll("canvas") || [];
    for (let i = 0; i < RULES.length; i++) {
      const preview = /** @type {HTMLCanvasElement} */ (buttons[i]);
      const pctx = preview.getContext("2d", { alpha: false });
      if (!pctx) continue;
      sim.worlds.push({
        a: new Uint8Array(1),
        b: new Uint8Array(1),
        rule: RULES[i],
        preview,
        pctx,
      });
    }
  }

  // Wire UI
  setupWorldButtons();
  initWorlds();

  elStrict?.addEventListener("input", () => {
    ui.strictness = Number(elStrict.value);
  });
  elSpeed?.addEventListener("input", () => {
    ui.speed = Number(elSpeed.value);
  });
  elBrush?.addEventListener("input", () => {
    ui.brush = Number(elBrush.value);
  });
  elMode?.addEventListener("click", () => {
    const order = ["draw", "erase", "stir"];
    const next = order[(order.indexOf(ui.mode) + 1) % order.length];
    setMode(next);
  });
  elPause?.addEventListener("click", () => setPaused(!ui.paused));
  elMute?.addEventListener("click", () => setMuted(!ui.muted));
  elRandom?.addEventListener("click", () => {
    ensureAudio();
    randomize(0.18 + Math.random() * 0.14);
  });
  elClear?.addEventListener("click", () => {
    ensureAudio();
    clearAll();
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Shift") sim.shift = true;
  });
  window.addEventListener("keyup", (ev) => {
    if (ev.key === "Shift") sim.shift = false;
  });

  function pointerToPaint(ev) {
    ensureAudio();
    const invert = sim.shift;
    paintAt(ev.clientX, ev.clientY, invert);
  }

  canvas.addEventListener("pointerdown", (ev) => {
    sim.pointerDown = true;
    try {
      canvas.setPointerCapture(ev.pointerId);
    } catch {
      // ignore
    }
    pointerToPaint(ev);
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (!sim.pointerDown) return;
    const now = performance.now();
    if (now - sim.lastPaint < 12) return;
    sim.lastPaint = now;
    pointerToPaint(ev);
  });
  canvas.addEventListener("pointerup", (ev) => {
    sim.pointerDown = false;
    try {
      canvas.releasePointerCapture(ev.pointerId);
    } catch {
      // ignore
    }
  });

  window.addEventListener("resize", () => resize(), { passive: true });

  // Init
  resize();
  setMode("draw");
  setPaused(false);
  setMuted(false);
  randomize(0.22);
  requestAnimationFrame(tick);
})();
