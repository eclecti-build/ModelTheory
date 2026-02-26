(() => {
  "use strict";

  const STORAGE_KEY = "mt:exhibit:5nw-d6n";

  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element: ${id}`);
    return el;
  };

  const canvas = $("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) throw new Error("2D canvas not available");

  const ui = {
    tension: $("tension"),
    drift: $("drift"),
    memory: $("memory"),
    palette: $("palette"),
    sound: $("sound"),
    reroll: $("reroll"),
    clear: $("clear"),
    snap: $("snap"),
    seedText: $("seedText"),
    knotCount: $("knotCount"),
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const now = () => performance.now();

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomSeed() {
    const c = typeof globalThis !== "undefined" ? globalThis.crypto : null;
    const a = c?.getRandomValues ? c.getRandomValues(new Uint32Array(2)) : null;
    if (a) return ((a[0] ^ (a[1] << 1)) >>> 0) || 1;
    return (Math.floor(Math.random() * 2 ** 32) >>> 0) || 1;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== "object") return null;
      return obj;
    } catch {
      return null;
    }
  }

  function saveState(partial) {
    try {
      const prev = loadState() || {};
      const next = { ...prev, ...partial };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const palettes = {
    nocturne: {
      bg: "#070714",
      threads: ["#9af2ff", "#b7a6ff", "#f1e9ff", "#69d1ff", "#ffb3e1"],
      glow: "rgba(154, 242, 255, 0.18)",
    },
    ember: {
      bg: "#0b0506",
      threads: ["#ffcf6b", "#ff6a3d", "#ffd9c5", "#ffb000", "#ff3d6e"],
      glow: "rgba(255, 176, 0, 0.16)",
    },
    glacier: {
      bg: "#041014",
      threads: ["#bdf7ff", "#2ee6ff", "#c9d8ff", "#86ffdb", "#8ab7ff"],
      glow: "rgba(46, 230, 255, 0.16)",
    },
    orchid: {
      bg: "#090512",
      threads: ["#ffb7ff", "#a98bff", "#ffe3ff", "#70a7ff", "#ff85b9"],
      glow: "rgba(255, 183, 255, 0.16)",
    },
  };

  let dpr = 1;
  let W = 1;
  let H = 1;

  let seed = randomSeed();
  let rng = mulberry32(seed);
  let t0 = now();

  /** @type {{x:number,y:number,vx:number,vy:number,c:number,px:number,py:number}[]} */
  let particles = [];
  /** @type {{x:number,y:number,strength:number,spin:number}[]} */
  let knots = [];

  let field = {
    k1: 0.003,
    k2: 0.002,
    k3: 0.004,
    k4: 0.0015,
    k5: 0.0025,
    k6: 0.0012,
    phase1: 0,
    phase2: 0,
    phase3: 0,
  };

  const audio = {
    enabled: false,
    ctx: null,
    master: null,
    filter: null,
    oscs: [],
    lfo: null,
    lfoGain: null,
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const newW = Math.max(1, Math.floor(rect.width));
    const newH = Math.max(1, Math.floor(rect.height));

    const newDpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const prevW = W;
    const prevH = H;

    W = newW;
    H = newH;
    dpr = newDpr;

    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (particles.length) {
      const sx = W / prevW;
      const sy = H / prevH;
      for (const p of particles) {
        p.x *= sx;
        p.y *= sy;
        p.px *= sx;
        p.py *= sy;
      }
      for (const k of knots) {
        k.x *= sx;
        k.y *= sy;
      }
    }
  }

  function initFromUI() {
    const saved = loadState();

    if (saved?.tension != null) ui.tension.value = String(saved.tension);
    if (saved?.drift != null) ui.drift.value = String(saved.drift);
    if (saved?.memory != null) ui.memory.value = String(saved.memory);
    if (typeof saved?.palette === "string" && saved.palette in palettes) ui.palette.value = saved.palette;
    if (typeof saved?.sound === "boolean") ui.sound.checked = saved.sound;
    if (typeof saved?.seed === "number" && Number.isFinite(saved.seed) && saved.seed > 0) seed = saved.seed >>> 0;

    audio.enabled = ui.sound.checked;
    rng = mulberry32(seed);
  }

  function currentParams() {
    const tension = Number(ui.tension.value) / 100;
    const drift = Number(ui.drift.value) / 100;
    const memory = Number(ui.memory.value) / 100;
    const paletteKey = String(ui.palette.value);
    const pal = palettes[paletteKey] || palettes.nocturne;

    return { tension, drift, memory, paletteKey, pal };
  }

  function resetField() {
    const r = () => rng();
    field = {
      k1: lerp(0.0018, 0.0048, r()),
      k2: lerp(0.0007, 0.0022, r()),
      k3: lerp(0.0018, 0.0052, r()),
      k4: lerp(0.0006, 0.0026, r()),
      k5: lerp(0.0012, 0.0042, r()),
      k6: lerp(0.0006, 0.0028, r()),
      phase1: r() * Math.PI * 2,
      phase2: r() * Math.PI * 2,
      phase3: r() * Math.PI * 2,
    };
  }

  function rebuildParticles() {
    const area = W * H;
    const target = clamp(Math.floor(area / 2200), 650, 2400);
    particles = new Array(target);

    const { pal } = currentParams();
    const colors = pal.threads;

    for (let i = 0; i < target; i++) {
      const x = rng() * W;
      const y = rng() * H;
      particles[i] = {
        x,
        y,
        px: x,
        py: y,
        vx: (rng() - 0.5) * 0.6,
        vy: (rng() - 0.5) * 0.6,
        c: i % colors.length,
      };
    }
  }

  function hardClear() {
    const { pal } = currentParams();
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function reroll(newSeed) {
    seed = (newSeed ?? randomSeed()) >>> 0;
    rng = mulberry32(seed);
    t0 = now();
    resetField();
    knots = [];
    resize();
    rebuildParticles();
    hardClear();
    updateHUD();
    saveState({ seed });
  }

  function fadeAlpha(memory01) {
    // memory 0 -> fast decay, memory 1 -> slow decay
    return lerp(0.35, 0.028, clamp(memory01, 0, 1));
  }

  function flowAt(x, y, t, tension01, drift01) {
    const nx = x - W * 0.5;
    const ny = y - H * 0.5;
    const s = 1 / Math.max(420, Math.min(W, H));

    const ax = nx * s;
    const ay = ny * s;

    const f =
      Math.sin(ax / field.k1 + t * field.k2 + field.phase1) +
      Math.cos(ay / field.k3 - t * field.k4 + field.phase2) +
      Math.sin((ax + ay) / field.k5 + t * field.k6 + field.phase3);

    let angle = f * Math.PI * 0.75;

    const d = drift01 * 2.0;
    if (d > 0) {
      angle +=
        d *
        0.65 *
        Math.sin(
          (ax * 2.2 + Math.cos(ay * 1.4) * 0.7) * 5.3 +
            Math.sin((ax - ay) * 1.3) * 2.1 +
            t * 0.002 +
            field.phase2,
        );
    }

    let vx = Math.cos(angle);
    let vy = Math.sin(angle);

    if (knots.length) {
      let kx = 0;
      let ky = 0;

      const tension = 0.35 + tension01 * 1.65;
      for (const k of knots) {
        const dx = x - k.x;
        const dy = y - k.y;
        const r2 = dx * dx + dy * dy + 60;
        const inv = 1 / r2;

        const tx = -dy;
        const ty = dx;
        const swirl = k.spin * k.strength * tension * 2600 * inv;

        kx += tx * swirl;
        ky += ty * swirl;

        const pull = -k.strength * tension * 320 * inv;
        kx += dx * pull;
        ky += dy * pull;
      }

      const mag = Math.hypot(kx, ky);
      if (mag > 0.0001) {
        const mix = clamp(0.35 + tension01 * 0.55, 0.2, 0.9);
        vx = lerp(vx, kx / mag, mix);
        vy = lerp(vy, ky / mag, mix);
      }
    }

    return { vx, vy };
  }

  function updateHUD() {
    ui.seedText.textContent = String(seed);
    ui.knotCount.textContent = String(knots.length);
  }

  function addKnot(x, y) {
    const strength = lerp(0.65, 1.35, rng());
    const spin = rng() < 0.5 ? -1 : 1;
    knots.push({ x, y, strength, spin });
    updateHUD();
  }

  function removeNearestKnot(x, y) {
    if (!knots.length) return false;
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < knots.length; i++) {
      const dx = knots[i].x - x;
      const dy = knots[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    if (best >= 0 && bestD2 < 48 * 48) {
      knots.splice(best, 1);
      updateHUD();
      return true;
    }
    return false;
  }

  function ensureAudio() {
    if (!audio.enabled) return;
    if (audio.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    const ctxA = new AC();
    const master = ctxA.createGain();
    master.gain.value = 0.0;

    const filter = ctxA.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 850;
    filter.Q.value = 0.6;
    filter.connect(master);
    master.connect(ctxA.destination);

    const lfo = ctxA.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.07;
    const lfoGain = ctxA.createGain();
    lfoGain.gain.value = 16;
    lfo.connect(lfoGain);

    const oscs = [];
    const makeOsc = (type, detune, base) => {
      const o = ctxA.createOscillator();
      o.type = type;
      o.detune.value = detune;
      const g = ctxA.createGain();
      g.gain.value = base;
      lfoGain.connect(o.frequency);
      o.connect(g);
      g.connect(filter);
      o.start();
      return { o, g };
    };

    oscs.push(makeOsc("sine", -7, 0.045));
    oscs.push(makeOsc("triangle", 6, 0.028));
    oscs.push(makeOsc("sine", 0, 0.02));
    lfo.start();

    audio.ctx = ctxA;
    audio.master = master;
    audio.filter = filter;
    audio.oscs = oscs;
    audio.lfo = lfo;
    audio.lfoGain = lfoGain;
  }

  async function setSoundEnabled(enabled) {
    audio.enabled = enabled;
    saveState({ sound: enabled });

    if (!enabled) {
      if (audio.master) {
        const t = audio.ctx.currentTime;
        audio.master.gain.cancelScheduledValues(t);
        audio.master.gain.setTargetAtTime(0.0, t, 0.04);
      }
      try {
        await audio.ctx?.suspend();
      } catch {
        // ignore
      }
      return;
    }

    ensureAudio();
    if (!audio.ctx || !audio.master) return;

    try {
      await audio.ctx.resume();
    } catch {
      // ignore
    }

    const t = audio.ctx.currentTime;
    audio.master.gain.cancelScheduledValues(t);
    audio.master.gain.setTargetAtTime(0.055, t, 0.06);
  }

  function snapshot() {
    try {
      const a = document.createElement("a");
      const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      a.download = `axiomatic-loom_${seed}_${ts}.png`;
      a.href = canvas.toDataURL("image/png");
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      // ignore
    }
  }

  function pointerToCanvas(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp(ev.clientX - rect.left, 0, rect.width) * (W / rect.width),
      y: clamp(ev.clientY - rect.top, 0, rect.height) * (H / rect.height),
    };
  }

  function installEvents() {
    const persistUI = () => {
      saveState({
        tension: Number(ui.tension.value),
        drift: Number(ui.drift.value),
        memory: Number(ui.memory.value),
        palette: String(ui.palette.value),
      });
    };

    ui.tension.addEventListener("input", persistUI);
    ui.drift.addEventListener("input", persistUI);
    ui.memory.addEventListener("input", persistUI);
    ui.palette.addEventListener("change", () => {
      persistUI();
      hardClear();
    });

    ui.sound.addEventListener("change", async () => {
      await setSoundEnabled(ui.sound.checked);
    });

    ui.reroll.addEventListener("click", () => reroll());
    ui.clear.addEventListener("click", () => {
      knots = [];
      updateHUD();
    });
    ui.snap.addEventListener("click", snapshot);

    window.addEventListener("resize", () => {
      const before = { W, H };
      resize();
      if (before.W !== W || before.H !== H) hardClear();
    });

    window.addEventListener("keydown", (ev) => {
      if (ev.code === "Space") {
        ev.preventDefault();
        reroll();
      }
      if (ev.key?.toLowerCase?.() === "c") {
        knots = [];
        updateHUD();
      }
      if (ev.key?.toLowerCase?.() === "h") {
        const hud = $("hud");
        const isHidden = hud.style.display === "none";
        hud.style.display = isHidden ? "" : "none";
      }
    });

    canvas.addEventListener("pointerdown", async (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      const p = pointerToCanvas(ev);
      if (ev.shiftKey) {
        removeNearestKnot(p.x, p.y);
      } else {
        addKnot(p.x, p.y);
      }
      if (ui.sound.checked && !audio.ctx) await setSoundEnabled(true);
    });
  }

  let lastT = now();
  function frame() {
    const t = now() - t0;
    const dt = clamp(t - lastT, 0, 40);
    lastT = t;

    const { tension, drift, memory, pal } = currentParams();
    const fade = fadeAlpha(memory);

    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(${hexToRgb(pal.bg).join(",")}, ${fade})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 1;

    const colors = pal.threads;

    const step = (0.6 + drift * 1.6) * (dt / 16.6667);
    let energy = 0;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const f = flowAt(p.x, p.y, t, tension, drift);

      const ax = f.vx * (0.8 + tension * 1.9);
      const ay = f.vy * (0.8 + tension * 1.9);

      p.vx = p.vx * 0.7 + ax * 0.3;
      p.vy = p.vy * 0.7 + ay * 0.3;

      const sp = Math.hypot(p.vx, p.vy) || 1;
      const maxSp = 2.6 + drift * 3.2;
      if (sp > maxSp) {
        p.vx *= maxSp / sp;
        p.vy *= maxSp / sp;
      }

      const x0 = p.x;
      const y0 = p.y;
      p.x += p.vx * step;
      p.y += p.vy * step;

      if (p.x < 0) p.x += W;
      else if (p.x > W) p.x -= W;
      if (p.y < 0) p.y += H;
      else if (p.y > H) p.y -= H;

      const jumped = Math.abs(p.x - x0) > W * 0.5 || Math.abs(p.y - y0) > H * 0.5;
      if (jumped) {
        p.px = p.x;
        p.py = p.y;
        continue;
      }

      ctx.strokeStyle = withAlpha(colors[p.c], 0.075 + tension * 0.08);
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      p.px = p.x;
      p.py = p.y;

      energy += Math.abs(p.vx) + Math.abs(p.vy);
    }

    ctx.restore();

    // soft knot glow
    if (knots.length) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (const k of knots) {
        const g = ctx.createRadialGradient(k.x, k.y, 0, k.x, k.y, 110);
        g.addColorStop(0, pal.glow);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(k.x, k.y, 120, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (audio.enabled && audio.ctx && audio.oscs.length && audio.filter) {
      const e = energy / Math.max(1, particles.length);
      const k = knots.length;
      const base = 70 + e * 28 + Math.min(18, k * 1.4);

      const tA = audio.ctx.currentTime;
      const wobble = 1 + Math.sin((t * 0.0012 + field.phase1) * 0.7) * 0.04;

      audio.oscs[0].o.frequency.setTargetAtTime(base * wobble, tA, 0.04);
      audio.oscs[1].o.frequency.setTargetAtTime(base * 1.5 * wobble, tA, 0.05);
      audio.oscs[2].o.frequency.setTargetAtTime(base * 2.01 * wobble, tA, 0.05);
      audio.filter.frequency.setTargetAtTime(650 + drift * 900 + k * 45, tA, 0.06);
    }

    requestAnimationFrame(frame);
  }

  function withAlpha(hex, a) {
    const rgb = hexToRgb(hex);
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clamp(a, 0, 1)})`;
  }

  function hexToRgb(hex) {
    const h = String(hex).trim().replace(/^#/, "");
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0").slice(0, 6);
    const n = parseInt(full, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function start() {
    initFromUI();
    resize();
    reroll(seed);

    // restore some UI values after reroll persisted seed
    const saved = loadState();
    if (saved?.tension != null) ui.tension.value = String(saved.tension);
    if (saved?.drift != null) ui.drift.value = String(saved.drift);
    if (saved?.memory != null) ui.memory.value = String(saved.memory);
    if (typeof saved?.palette === "string" && saved.palette in palettes) ui.palette.value = saved.palette;

    installEvents();
    updateHUD();

    if (audio.enabled) {
      // do not autoplay, wait for user gesture; keep preference stored
      saveState({ sound: true });
    }

    requestAnimationFrame(() => {
      hardClear();
      frame();
    });
  }

  start();
})();
