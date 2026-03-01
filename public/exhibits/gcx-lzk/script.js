(() => {
  const canvas = document.getElementById("c");
  const spawnBtn = document.getElementById("spawn");
  const resetBtn = document.getElementById("reset");
  const soundBtn = document.getElementById("sound");
  const helpBtn = document.getElementById("help");
  const helpPanel = document.getElementById("helpPanel");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  let w = 0;
  let h = 0;
  let dpr = 1;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const pointer = {
    x: 0,
    y: 0,
    down: false,
    id: null,
    t0: 0,
    x0: 0,
    y0: 0,
  };

  const keys = { shift: false };

  const palette = {
    bg: [7, 9, 19],
    ink: "rgba(233,233,242,0.92)",
    dim: "rgba(233,233,242,0.68)",
    glow: "rgba(140,190,255,0.35)",
    hot: "rgba(255,180,130,0.85)",
  };

  // --- Text generation (worker, with fallback)
  let worker = null;
  let workerReq = 1;
  const pendingGen = new Map();

  function makeFallbackStatement() {
    const a = [
      "For all x in X",
      "Assume toward a contradiction",
      "Let f be a map",
      "Fix parameters",
      "Take a type p",
      "Choose a witness",
      "Consider a structure M",
      "By compactness",
      "By induction on n",
      "Up to equivalence",
    ];
    const b = [
      "there exists y",
      "the set is definable",
      "the diagram is finite",
      "the extension is unique",
      "the type is consistent",
      "the map is elementary",
      "the orbit is dense",
      "the limit exists",
      "the argument is local",
      "the remainder is routine",
    ];
    const c = [
      "in the language L",
      "in a saturated model",
      "over a small set",
      "uniformly in i",
      "for almost all n",
      "by a back-and-forth",
      "after naming constants",
      "on a generic point",
      "in an elementary submodel",
      "without loss of generality",
    ];
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const glue = Math.random() < 0.5 ? ", " : "; ";
    const tail = Math.random() < 0.33 ? "." : "";
    return `${pick(a)}${glue}${pick(b)}${glue}${pick(c)}${tail}`.replace(/\s+/g, " ").trim();
  }

  function initWorker() {
    try {
      worker = new Worker("./worker.js", { type: "classic" });
      worker.onmessage = (e) => {
        const msg = e?.data;
        if (!msg || typeof msg !== "object") return;
        if (msg.type === "generated") {
          const id = msg.id;
          const resolve = pendingGen.get(id);
          if (resolve) {
            pendingGen.delete(id);
            resolve(Array.isArray(msg.out) ? msg.out : []);
          }
        }
      };
      worker.onerror = () => {
        worker?.terminate?.();
        worker = null;
        pendingGen.clear();
      };
    } catch {
      worker = null;
    }
  }

  async function generateStatements(count = 1) {
    if (!worker) {
      return Array.from({ length: count }, () => makeFallbackStatement());
    }
    return await new Promise((resolve) => {
      const id = workerReq++;
      const timeout = window.setTimeout(() => {
        pendingGen.delete(id);
        resolve(Array.from({ length: count }, () => makeFallbackStatement()));
      }, 300);
      pendingGen.set(id, (out) => {
        window.clearTimeout(timeout);
        if (!out.length) resolve(Array.from({ length: count }, () => makeFallbackStatement()));
        else resolve(out.slice(0, count));
      });
      worker.postMessage({ type: "generate", id, count });
    });
  }

  initWorker();

  // --- Audio
  let audio = {
    enabled: false,
    ctx: null,
    master: null,
    delay: null,
    t: 0,
  };

  function ensureAudio() {
    if (audio.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ac = new AC();
      const master = ac.createGain();
      master.gain.value = 0.18;
      master.connect(ac.destination);

      const delay = ac.createDelay(0.6);
      delay.delayTime.value = 0.21;
      const fb = ac.createGain();
      fb.gain.value = 0.35;
      const lp = ac.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1600;
      delay.connect(lp);
      lp.connect(fb);
      fb.connect(delay);
      delay.connect(master);

      audio.ctx = ac;
      audio.master = master;
      audio.delay = delay;
      return true;
    } catch {
      return false;
    }
  }

  function ping(kind, energy = 0.5) {
    if (!audio.enabled) return;
    if (!ensureAudio()) return;
    const ac = audio.ctx;
    if (!ac) return;
    const now = ac.currentTime;

    const base = kind === "merge" ? 270 : kind === "spawn" ? 330 : 210;
    const jitter = (Math.random() - 0.5) * 30;
    const freq = Math.max(60, base + jitter + energy * 90);

    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;

    osc.type = kind === "merge" ? "sine" : "triangle";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * (kind === "merge" ? 1.5 : 1.2), now + 0.08);

    const a = 0.001;
    const d = kind === "merge" ? 0.22 : 0.14;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.10 * Math.max(0.15, energy), now + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + d);

    const x = (pointer.x / Math.max(1, w)) * 2 - 1;
    if (pan) pan.pan.setValueAtTime(Math.max(-0.9, Math.min(0.9, x)), now);

    const dest = audio.master;
    if (!dest) return;
    if (pan) {
      osc.connect(gain);
      gain.connect(pan);
      pan.connect(dest);
      gain.connect(audio.delay);
    } else {
      osc.connect(gain);
      gain.connect(dest);
      gain.connect(audio.delay);
    }

    osc.start(now);
    osc.stop(now + d + 0.02);
  }

  function setSound(on) {
    audio.enabled = on;
    soundBtn.setAttribute("aria-pressed", String(on));
    soundBtn.textContent = on ? "Sound on" : "Sound off";
    if (on) ensureAudio();
  }

  // --- Particles
  const particles = [];
  const MAX = prefersReducedMotion ? 28 : 56;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function splitClauses(s) {
    return String(s)
      .replace(/\s+/g, " ")
      .split(/[.;,]/g)
      .map((x) => x.trim())
      .filter(Boolean);
  }

  function spliceStatements(a, b) {
    const A = splitClauses(a);
    const B = splitClauses(b);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const left = A.length ? pick(A) : String(a);
    const right = B.length ? pick(B) : String(b);
    const mid = Math.random() < 0.5 ? ", " : "; ";
    const out = `${left}${mid}${right}.`;
    return out[0].toUpperCase() + out.slice(1);
  }

  function measureText(text, sizePx) {
    ctx.save();
    ctx.font = `${sizePx}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
    const m = ctx.measureText(text);
    ctx.restore();
    return m.width;
  }

  function makeParticle(text, x, y) {
    const size = prefersReducedMotion ? 13 : 14 + Math.random() * 2.5;
    const tw = measureText(text, size);
    const vx = (Math.random() - 0.5) * (prefersReducedMotion ? 0.35 : 0.9);
    const vy = (Math.random() - 0.5) * (prefersReducedMotion ? 0.35 : 0.9);
    return {
      text,
      x: clamp(x, 20, w - 20),
      y: clamp(y, 24, h - 24),
      vx,
      vy,
      size,
      tw,
      rot: (Math.random() - 0.5) * 0.25,
      w: tw,
      h: size * 1.18,
      a: 0.0,
      born: performance.now(),
      hot: 0,
    };
  }

  async function seed(n) {
    const out = await generateStatements(n);
    for (let i = 0; i < out.length; i++) {
      const x = w * (0.2 + Math.random() * 0.6);
      const y = h * (0.2 + Math.random() * 0.6);
      particles.push(makeParticle(out[i], x, y));
    }
  }

  function clearAll() {
    particles.length = 0;
    paint(true);
  }

  async function spawnAt(x, y, count = 1) {
    const out = await generateStatements(count);
    for (const s of out) {
      if (particles.length >= MAX) particles.shift();
      particles.push(makeParticle(s, x, y));
    }
    ping("spawn", 0.6);
  }

  // --- Spatial hashing for merges
  const grid = new Map();
  const cellSize = 140;

  function cellKey(cx, cy) {
    return `${cx},${cy}`;
  }

  function gridClear() {
    grid.clear();
  }

  function gridInsert(i, p) {
    const cx = Math.floor(p.x / cellSize);
    const cy = Math.floor(p.y / cellSize);
    const k = cellKey(cx, cy);
    let arr = grid.get(k);
    if (!arr) {
      arr = [];
      grid.set(k, arr);
    }
    arr.push(i);
  }

  function gridNeighbors(p) {
    const cx = Math.floor(p.x / cellSize);
    const cy = Math.floor(p.y / cellSize);
    const out = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const arr = grid.get(cellKey(cx + dx, cy + dy));
        if (arr) out.push(arr);
      }
    }
    return out;
  }

  function mergeStep() {
    if (particles.length < 2) return;
    gridClear();
    for (let i = 0; i < particles.length; i++) gridInsert(i, particles[i]);

    const merged = new Set();
    const merges = [];

    for (let i = 0; i < particles.length; i++) {
      if (merged.has(i)) continue;
      const a = particles[i];
      const neighborLists = gridNeighbors(a);
      for (const list of neighborLists) {
        for (const j of list) {
          if (j <= i) continue;
          if (merged.has(j)) continue;
          const b = particles[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d2 = dx * dx + dy * dy;
          const r = 34 + (a.size + b.size) * 0.6;
          if (d2 > r * r) continue;
          const rel = Math.hypot(a.vx - b.vx, a.vy - b.vy);
          if (rel > 1.15) continue;
          if (Math.random() > 0.10) continue;
          merged.add(i);
          merged.add(j);
          merges.push([i, j]);
          break;
        }
        if (merged.has(i)) break;
      }
    }

    if (!merges.length) return;
    merges.sort((u, v) => Math.max(v[0], v[1]) - Math.max(u[0], u[1]));

    for (const [i, j] of merges) {
      const a = particles[i];
      const b = particles[j];
      if (!a || !b) continue;
      const text = spliceStatements(a.text, b.text);
      const x = (a.x + b.x) * 0.5;
      const y = (a.y + b.y) * 0.5;
      const p = makeParticle(text, x, y);
      p.vx = (a.vx + b.vx) * 0.45 + (Math.random() - 0.5) * 0.25;
      p.vy = (a.vy + b.vy) * 0.45 + (Math.random() - 0.5) * 0.25;
      p.hot = 1.0;

      const hi = Math.max(i, j);
      const lo = Math.min(i, j);
      particles.splice(hi, 1);
      particles.splice(lo, 1);
      particles.push(p);
      ping("merge", 0.75);
    }
  }

  // --- Animation
  function paint(hard = false) {
    if (hard || prefersReducedMotion) {
      ctx.fillStyle = `rgb(${palette.bg[0]},${palette.bg[1]},${palette.bg[2]})`;
      ctx.fillRect(0, 0, w, h);
      return;
    }
    ctx.fillStyle = "rgba(7,9,19,0.10)";
    ctx.fillRect(0, 0, w, h);
  }

  function step(dt) {
    const t = performance.now();
    const drag = prefersReducedMotion ? 0.998 : 0.992;
    const bound = 16;

    const pullBase = pointer.down ? 0.0019 : 0.0011;
    const pull = pullBase * (keys.shift ? 2.2 : 1.0);
    const px = pointer.x;
    const py = pointer.y;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const age = (t - p.born) * 0.001;
      p.a = clamp(age / 0.35, 0, 1);

      if (pointer.down) {
        const dx = px - p.x;
        const dy = py - p.y;
        const d2 = dx * dx + dy * dy;
        const k = 1 / (120 + d2);
        p.vx += dx * pull * k * 520;
        p.vy += dy * pull * k * 520;
      } else {
        const dx = px - p.x;
        const dy = py - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 140 * 140) {
          const k = 1 / (220 + d2);
          p.vx += dx * pull * k * 160;
          p.vy += dy * pull * k * 160;
        }
      }

      p.vx *= drag;
      p.vy *= drag;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < bound) {
        p.x = bound;
        p.vx = Math.abs(p.vx) * 0.82;
        p.hot = Math.max(p.hot, 0.35);
      }
      if (p.x > w - bound) {
        p.x = w - bound;
        p.vx = -Math.abs(p.vx) * 0.82;
        p.hot = Math.max(p.hot, 0.35);
      }
      if (p.y < bound) {
        p.y = bound;
        p.vy = Math.abs(p.vy) * 0.82;
        p.hot = Math.max(p.hot, 0.35);
      }
      if (p.y > h - bound) {
        p.y = h - bound;
        p.vy = -Math.abs(p.vy) * 0.82;
        p.hot = Math.max(p.hot, 0.35);
      }

      p.hot *= 0.94;
    }
  }

  function draw() {
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    for (const p of particles) {
      const alpha = p.a;
      const glowA = 0.12 + 0.22 * p.hot;
      const glow = p.hot > 0.35 ? palette.hot : palette.glow;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot * 0.35);

      ctx.font = `${p.size}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
      ctx.shadowColor = glow;
      ctx.shadowBlur = 18;
      ctx.fillStyle = `rgba(233,233,242,${0.10 * alpha + glowA})`;
      ctx.fillText(p.text, 0, 0);

      ctx.shadowBlur = 0;
      ctx.fillStyle = `rgba(233,233,242,${0.55 * alpha + 0.10})`;
      ctx.fillText(p.text, 0, 0);

      ctx.restore();
    }
    ctx.restore();
  }

  let last = performance.now();
  function frame() {
    const now = performance.now();
    const dt = clamp((now - last) / 16.6667, 0.25, 2.2);
    last = now;

    paint(false);
    step(dt);
    mergeStep();
    draw();

    requestAnimationFrame(frame);
  }

  // --- UI and input
  function toggleHelp(on) {
    const show = on ?? helpPanel.style.display !== "none";
    const next = !show;
    helpPanel.style.display = next ? "block" : "none";
    helpBtn.setAttribute("aria-pressed", String(next));
    helpBtn.textContent = next ? "Help on" : "Help off";
  }

  toggleHelp(true);
  setSound(false);

  spawnBtn.addEventListener("click", () => spawnAt(w * 0.5, h * 0.5, 1));
  resetBtn.addEventListener("click", async () => {
    clearAll();
    await seed(prefersReducedMotion ? 14 : 22);
  });
  soundBtn.addEventListener("click", () => setSound(!audio.enabled));
  helpBtn.addEventListener("click", () => toggleHelp());

  function setPointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = clamp(e.clientX - rect.left, 0, rect.width);
    pointer.y = clamp(e.clientY - rect.top, 0, rect.height);
  }

  canvas.addEventListener("pointerdown", (e) => {
    pointer.down = true;
    pointer.id = e.pointerId;
    pointer.t0 = performance.now();
    setPointerFromEvent(e);
    pointer.x0 = pointer.x;
    pointer.y0 = pointer.y;
    canvas.setPointerCapture?.(e.pointerId);
    if (audio.enabled) ensureAudio();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (pointer.id !== null && e.pointerId !== pointer.id) return;
    setPointerFromEvent(e);
  });

  canvas.addEventListener("pointerup", async (e) => {
    if (pointer.id !== null && e.pointerId !== pointer.id) return;
    setPointerFromEvent(e);
    const dt = performance.now() - pointer.t0;
    const moved = Math.hypot(pointer.x - pointer.x0, pointer.y - pointer.y0);
    pointer.down = false;
    pointer.id = null;
    if (dt < 240 && moved < 10) {
      await spawnAt(pointer.x, pointer.y, 1);
    }
  });

  canvas.addEventListener("pointercancel", () => {
    pointer.down = false;
    pointer.id = null;
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Shift") keys.shift = true;
    if (e.key === "m" || e.key === "M") setSound(!audio.enabled);
    if (e.key === "h" || e.key === "H") toggleHelp();
    if (e.key === "r" || e.key === "R") resetBtn.click();
    if (e.key === "a" || e.key === "A") spawnBtn.click();
    if (e.key === " ") {
      e.preventDefault();
      spawnBtn.click();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "Shift") keys.shift = false;
  });

  window.addEventListener("resize", () => {
    resize();
    paint(true);
  });

  resize();
  paint(true);

  seed(prefersReducedMotion ? 16 : 24).then(() => {
    requestAnimationFrame(frame);
  });
})();

