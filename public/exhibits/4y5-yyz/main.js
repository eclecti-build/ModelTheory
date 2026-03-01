(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: true }));

  const btnHelp = /** @type {HTMLButtonElement} */ ($("#btn-help"));
  const btnCloseHelp = /** @type {HTMLButtonElement} */ ($("#btn-close-help"));
  const btnSound = /** @type {HTMLButtonElement} */ ($("#btn-sound"));
  const btnClear = /** @type {HTMLButtonElement} */ ($("#btn-clear"));
  const help = /** @type {HTMLDialogElement} */ ($("#help"));

  const pillMode = $("#pill-mode");
  const pillKnots = $("#pill-knots");
  const pillThreads = $("#pill-threads");

  /** @typedef {{x:number,y:number, kind:"attract"|"repel", strength:number, id:number, born:number, tone:number}} Knot */
  /** @typedef {{x:number,y:number, px:number,py:number, vx:number, vy:number, hue:number, life:number}} Thread */

  const state = {
    w: 1,
    h: 1,
    dpr: 1,
    t: 0,
    paused: false,
    nextKind: /** @type {"attract"|"repel"} */ ("attract"),
    knots: /** @type {Knot[]} */ ([]),
    threads: /** @type {Thread[]} */ ([]),
    lastSoundAt: 0,
    density: 0.00011,
  };

  const STORAGE_KEY = "mt:4y5-yyz:knots:v1";

  const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  };

  function cssSizeToCanvas() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));

    state.dpr = dpr;
    state.w = Math.max(1, Math.floor(r.width * dpr));
    state.h = Math.max(1, Math.floor(r.height * dpr));

    canvas.width = state.w;
    canvas.height = state.h;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }

  function threadCountForArea() {
    const r = canvas.getBoundingClientRect();
    const count = Math.floor(r.width * r.height * state.density);
    return clamp(count, 220, 1400);
  }

  function resetThreads() {
    const r = canvas.getBoundingClientRect();
    const n = threadCountForArea();
    state.threads = [];
    for (let i = 0; i < n; i++) {
      const x = rnd(r.width);
      const y = rnd(r.height);
      const a = rnd(Math.PI * 2);
      const sp = rnd(0.2, 1.4);
      state.threads.push({
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        hue: (i * 360) / Math.max(1, n) + rnd(12),
        life: rnd(0.25, 1),
      });
    }
    pillThreads.textContent = `Threads: ${state.threads.length}`;
  }

  function openHelp() {
    if (typeof help.showModal === "function") help.showModal();
    else help.setAttribute("open", "");
  }

  function closeHelp() {
    if (typeof help.close === "function") help.close();
    else help.removeAttribute("open");
  }

  function updateHUD() {
    pillMode.textContent = `Knot: ${state.nextKind}`;
    pillKnots.textContent = `Knots: ${state.knots.length}`;
    pillThreads.textContent = `Threads: ${state.threads.length}`;
  }

  function kindToStrength(kind) {
    return kind === "attract" ? 1 : -1;
  }

  function quantizeTone(v) {
    const scale = [0, 2, 3, 5, 7, 10];
    const step = scale[Math.floor(Math.abs(v)) % scale.length];
    return 48 + step + 12 * (Math.floor(Math.abs(v) / scale.length) % 3);
  }

  function addKnot(x, y) {
    const born = performance.now();
    const id = (state.knots.at(-1)?.id ?? 0) + 1;
    const kind = state.nextKind;
    const strength = kindToStrength(kind);
    const tone = quantizeTone(id);

    state.knots.push({
      x,
      y,
      kind,
      strength,
      id,
      born,
      tone,
    });
    persistKnots();
    updateHUD();
  }

  function clearKnots() {
    state.knots = [];
    persistKnots();
    updateHUD();
  }

  function persistKnots() {
    try {
      const payload = state.knots.map((k) => ({
        x: k.x,
        y: k.y,
        kind: k.kind,
        id: k.id,
        born: k.born,
        tone: k.tone,
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function loadKnots() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return;
      state.knots = arr
        .filter((k) => k && typeof k.x === "number" && typeof k.y === "number" && (k.kind === "attract" || k.kind === "repel"))
        .slice(0, 48)
        .map((k) => ({
          x: k.x,
          y: k.y,
          kind: k.kind,
          strength: kindToStrength(k.kind),
          id: typeof k.id === "number" ? k.id : Math.floor(rnd(1e6)),
          born: typeof k.born === "number" ? k.born : performance.now(),
          tone: typeof k.tone === "number" ? k.tone : 52,
        }));
    } catch {
      // ignore
    }
  }

  let audio = /** @type {AudioContext | null} */ (null);
  let master = /** @type {GainNode | null} */ (null);
  let soundOn = false;

  async function setSound(on) {
    soundOn = on;
    btnSound.setAttribute("aria-pressed", String(soundOn));
    btnSound.textContent = soundOn ? "Sound: on" : "Sound: off";
    if (!soundOn) return;

    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") await audio.resume();
      master ??= audio.createGain();
      master.gain.value = 0.35;
      master.connect(audio.destination);
    } catch {
      soundOn = false;
      btnSound.setAttribute("aria-pressed", "false");
      btnSound.textContent = "Sound: off";
    }
  }

  function midiToHz(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function pluck(midi, intensity) {
    if (!soundOn || !audio || !master) return;

    const now = audio.currentTime;
    const freq = midiToHz(midi);
    const dur = 0.11 + 0.22 * clamp(intensity, 0, 1);

    const o1 = audio.createOscillator();
    const o2 = audio.createOscillator();
    const g = audio.createGain();
    const f = audio.createBiquadFilter();

    o1.type = "sine";
    o2.type = "triangle";
    o1.frequency.setValueAtTime(freq, now);
    o2.frequency.setValueAtTime(freq * 2.01, now);

    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.16 * clamp(intensity, 0.1, 1), now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    f.type = "lowpass";
    f.frequency.setValueAtTime(850 + 1400 * intensity, now);
    f.Q.value = 0.6;

    o1.connect(f);
    o2.connect(f);
    f.connect(g);
    g.connect(master);

    o1.start(now);
    o2.start(now);
    o1.stop(now + dur + 0.02);
    o2.stop(now + dur + 0.02);
  }

  function setMode(kind) {
    state.nextKind = kind;
    updateHUD();
  }

  function resizeAndRebalance() {
    cssSizeToCanvas();
    const want = threadCountForArea();
    const have = state.threads.length;
    if (Math.abs(want - have) > 120) resetThreads();
    else pillThreads.textContent = `Threads: ${have}`;
  }

  function clearFrameSoft() {
    const r = canvas.getBoundingClientRect();
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(7, 8, 12, 0.08)";
    ctx.fillRect(0, 0, r.width, r.height);
    ctx.restore();
  }

  function drawKnots() {
    const r = canvas.getBoundingClientRect();
    const now = performance.now();

    for (const k of state.knots) {
      const age = clamp((now - k.born) / 1600, 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin((now - k.born) / 420);

      const baseR = 9 + 10 * age;
      const ring = baseR + 7 * pulse;
      const hue = k.kind === "attract" ? 190 : 330;

      ctx.save();
      ctx.translate(k.x, k.y);
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `hsla(${hue}, 95%, 62%, ${0.28 + 0.14 * age})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(0, 0, ring, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `hsla(${hue}, 85%, 58%, ${0.36 + 0.18 * age})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, baseR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `hsla(${hue}, 90%, 70%, ${0.06 + 0.05 * age})`;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (k.x < -80 || k.y < -80 || k.x > r.width + 80 || k.y > r.height + 80) {
        // If something odd happens (resize weirdness), nudge back toward view.
        k.x = clamp(k.x, 0, r.width);
        k.y = clamp(k.y, 0, r.height);
      }
    }
  }

  function step(dt) {
    const r = canvas.getBoundingClientRect();

    const w = r.width;
    const h = r.height;

    const knots = state.knots;
    const threads = state.threads;

    const soft = 60;
    const soft2 = soft * soft;
    const kBase = 920 * dt;

    for (let i = 0; i < threads.length; i++) {
      const p = threads[i];
      p.px = p.x;
      p.py = p.y;

      let ax = 0;
      let ay = 0;

      for (let j = 0; j < knots.length; j++) {
        const k = knots[j];
        const dx = k.x - p.x;
        const dy = k.y - p.y;
        const d2 = dx * dx + dy * dy + soft2;
        const inv = 1 / d2;
        const f = k.strength * kBase * inv;
        ax += dx * f;
        ay += dy * f;
      }

      const swirl = 0.22 * dt;
      const wx = -p.vy * swirl;
      const wy = p.vx * swirl;
      ax += wx;
      ay += wy;

      p.vx += ax;
      p.vy += ay;

      const sp = Math.hypot(p.vx, p.vy);
      const maxSp = 3.6;
      if (sp > maxSp) {
        p.vx = (p.vx / sp) * maxSp;
        p.vy = (p.vy / sp) * maxSp;
      }

      const jitter = 0.08 * dt;
      p.vx += rnd(jitter, -jitter);
      p.vy += rnd(jitter, -jitter);

      p.x += p.vx;
      p.y += p.vy;

      if (p.x < -30) p.x = w + 30;
      else if (p.x > w + 30) p.x = -30;
      if (p.y < -30) p.y = h + 30;
      else if (p.y > h + 30) p.y = -30;

      p.life += (rnd(0.012) - 0.006) * dt;
      p.life = clamp(p.life, 0.18, 1);
    }
  }

  function drawThreads() {
    const threads = state.threads;
    const knots = state.knots;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (let i = 0; i < threads.length; i++) {
      const p = threads[i];
      const dx = p.x - p.px;
      const dy = p.y - p.py;
      const v = Math.hypot(dx, dy);

      const near = knots.length ? nearestInfluence(p.x, p.y) : null;
      const tint = near ? (near.kind === "attract" ? 190 : 330) : p.hue;
      const a = 0.16 + 0.22 * clamp(v / 2.2, 0, 1) * p.life;

      ctx.strokeStyle = `hsla(${tint}, 92%, 64%, ${a})`;
      ctx.lineWidth = 0.9 + 0.9 * clamp(v / 2.8, 0, 1);
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }

    ctx.restore();
  }

  function nearestInfluence(x, y) {
    let best = null;
    let bestD2 = Infinity;
    for (const k of state.knots) {
      const d2 = dist2(x, y, k.x, k.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = k;
      }
    }
    return best;
  }

  function soundFromClumps() {
    if (!soundOn || !state.knots.length) return;
    const now = performance.now();
    if (now - state.lastSoundAt < 210) return;

    const r = canvas.getBoundingClientRect();
    const w = r.width;
    const h = r.height;
    const radius = clamp(Math.min(w, h) * 0.06, 36, 78);
    const r2 = radius * radius;

    for (const k of state.knots) {
      let hits = 0;
      let energy = 0;
      for (const p of state.threads) {
        const d2 = dist2(p.x, p.y, k.x, k.y);
        if (d2 < r2) {
          hits++;
          energy += clamp(1 - d2 / r2, 0, 1) * (0.35 + 0.65 * p.life);
          if (hits > 26) break;
        }
      }
      if (hits >= 10) {
        const intensity = clamp(energy / hits, 0, 1);
        const midi = k.tone + (k.kind === "repel" ? 7 : 0);
        pluck(midi, intensity);
        state.lastSoundAt = now;
        break;
      }
    }
  }

  function frame(ts) {
    const dt = clamp((ts - state.t) / 16.6667, 0.2, 2.2);
    state.t = ts;

    if (!state.paused) {
      step(dt);
      soundFromClumps();
    }

    clearFrameSoft();
    drawThreads();
    drawKnots();

    requestAnimationFrame(frame);
  }

  function canvasPointFromEvent(ev) {
    const r = canvas.getBoundingClientRect();
    const x = clamp(ev.clientX - r.left, 0, r.width);
    const y = clamp(ev.clientY - r.top, 0, r.height);
    return { x, y };
  }

  function flashClear() {
    const r = canvas.getBoundingClientRect();
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(7, 8, 12, 0.65)";
    ctx.fillRect(0, 0, r.width, r.height);
    ctx.restore();
  }

  function init() {
    resizeAndRebalance();
    loadKnots();
    updateHUD();

    flashClear();

    btnHelp.addEventListener("click", () => openHelp());
    btnCloseHelp.addEventListener("click", () => closeHelp());
    help.addEventListener("click", (ev) => {
      const t = /** @type {HTMLElement} */ (ev.target);
      if (t === help) closeHelp();
    });

    btnSound.addEventListener("click", async () => {
      await setSound(!soundOn);
    });

    btnClear.addEventListener("click", () => {
      clearKnots();
      resetThreads();
      flashClear();
    });

    canvas.addEventListener("pointerdown", async (ev) => {
      if (help.hasAttribute("open")) return;
      if (!soundOn && ev.isPrimary) {
        // If they later toggle sound, it needs a user gesture.
        // Doing nothing here keeps it permissive.
      }
      const p = canvasPointFromEvent(ev);
      addKnot(p.x, p.y);
    });

    window.addEventListener("keydown", async (ev) => {
      const key = ev.key.toLowerCase();
      if (key === "a") setMode("attract");
      else if (key === "r") setMode("repel");
      else if (key === " ") {
        ev.preventDefault();
        state.paused = !state.paused;
      } else if (key === "h") {
        if (help.hasAttribute("open")) closeHelp();
        else openHelp();
      } else if (key === "s") {
        await setSound(!soundOn);
      } else if (key === "c") {
        clearKnots();
        resetThreads();
        flashClear();
      } else if (key === "escape") {
        if (help.hasAttribute("open")) closeHelp();
      }
    });

    window.addEventListener("resize", () => {
      resizeAndRebalance();
      flashClear();
    });

    resetThreads();
    requestAnimationFrame((ts) => {
      state.t = ts;
      requestAnimationFrame(frame);
    });
  }

  init();
})();
