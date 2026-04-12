(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const ui = {
    hud: document.querySelector(".hud"),
    clear: document.getElementById("clear"),
    undo: document.getElementById("undo"),
    pause: document.getElementById("pause"),
    sound: document.getElementById("sound"),
    theme: document.getElementById("theme"),
    reach: document.getElementById("reach"),
    motion: document.getElementById("motion"),
  };

  const STORAGE_KEY = "ke0-lda.signalGarden.v1";

  /** @type {{x:number,y:number,vx:number,vy:number,h:number,age:number,seed:number}[]} */
  let seeds = [];
  let paused = false;
  let hudHidden = false;

  let reachPx = Number(ui.reach.value);
  let motionAmt = Number(ui.motion.value) / 100;

  const DPR_MAX = 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const hypot2 = (dx, dy) => dx * dx + dy * dy;

  const themes = {
    dusk: {
      bg: [11, 12, 18],
      ink: [235, 243, 255],
      glow: [126, 192, 255],
      warm: [255, 178, 120],
    },
    paper: {
      bg: [246, 244, 238],
      ink: [30, 24, 18],
      glow: [20, 110, 185],
      warm: [165, 85, 35],
    },
    deep: {
      bg: [5, 8, 22],
      ink: [235, 241, 255],
      glow: [180, 150, 255],
      warm: [130, 255, 208],
    },
  };
  let themeName = "dusk";

  /** WebAudio (optional) */
  let audio = /** @type {{ctx:AudioContext, master:GainNode}|null} */ (null);
  let soundEnabled = false;

  function setTheme(name) {
    themeName = themes[name] ? name : "dusk";
    document.documentElement.dataset.theme = themeName;
  }

  function save() {
    try {
      const payload = seeds.map((s) => ({
        x: s.x,
        y: s.y,
        vx: s.vx,
        vy: s.vy,
        h: s.h,
        age: s.age,
        seed: s.seed,
      }));
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ v: 1, themeName, reachPx, motionAmt, seeds: payload })
      );
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || data.v !== 1) return;
      if (typeof data.themeName === "string") setTheme(data.themeName);
      if (typeof data.reachPx === "number") reachPx = clamp(data.reachPx, 40, 240);
      if (typeof data.motionAmt === "number") motionAmt = clamp(data.motionAmt, 0, 1);
      if (Array.isArray(data.seeds)) {
        seeds = data.seeds
          .filter((s) => s && typeof s.x === "number" && typeof s.y === "number")
          .slice(0, 500)
          .map((s) => ({
            x: s.x,
            y: s.y,
            vx: typeof s.vx === "number" ? s.vx : 0,
            vy: typeof s.vy === "number" ? s.vy : 0,
            h: typeof s.h === "number" ? s.h : rand(0, 360),
            age: typeof s.age === "number" ? s.age : 0,
            seed: typeof s.seed === "number" ? s.seed : Math.random(),
          }));
      }
    } catch {
      // ignore
    }
  }

  function resize() {
    const dpr = Math.min(DPR_MAX, window.devicePixelRatio || 1);
    const { width, height } = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(width * dpr));
    const h = Math.max(1, Math.floor(height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function toCanvasPos(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(DPR_MAX, window.devicePixelRatio || 1);
    const x = (clientX - r.left) * dpr;
    const y = (clientY - r.top) * dpr;
    return { x, y };
  }

  function ensureAudio() {
    if (audio) return audio;
    const ctxA = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctxA.createGain();
    master.gain.value = 0.15;
    master.connect(ctxA.destination);
    audio = { ctx: ctxA, master };
    return audio;
  }

  function blip(xNorm, hue) {
    if (!soundEnabled) return;
    try {
      const a = ensureAudio();
      if (a.ctx.state === "suspended") a.ctx.resume().catch(() => {});

      const t0 = a.ctx.currentTime;
      const base = 140 + xNorm * 420;
      const detune = (hue - 180) * 0.6;

      const o = a.ctx.createOscillator();
      const g = a.ctx.createGain();
      const f = a.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(1200, t0);
      f.Q.setValueAtTime(0.9, t0);

      o.type = "triangle";
      o.frequency.setValueAtTime(base, t0);
      o.detune.setValueAtTime(detune, t0);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.65, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);

      o.connect(f);
      f.connect(g);
      g.connect(a.master);

      o.start(t0);
      o.stop(t0 + 0.18);
    } catch {
      // ignore
    }
  }

  function plant(x, y, impetus = 1) {
    const s = {
      x,
      y,
      vx: rand(-0.4, 0.4) * impetus,
      vy: rand(-0.4, 0.4) * impetus,
      h: rand(0, 360),
      age: 0,
      seed: Math.random(),
    };
    seeds.push(s);
    if (seeds.length > 500) seeds.shift();

    const w = canvas.width || 1;
    blip(clamp(x / w, 0, 1), s.h);
    save();
  }

  function undo() {
    seeds.pop();
    save();
  }

  function clearAll() {
    seeds = [];
    save();
  }

  function togglePause(forced) {
    paused = typeof forced === "boolean" ? forced : !paused;
    ui.pause.setAttribute("aria-pressed", String(paused));
    ui.pause.textContent = paused ? "Resume" : "Pause";
  }

  function toggleHud(forced) {
    hudHidden = typeof forced === "boolean" ? forced : !hudHidden;
    ui.hud.classList.toggle("is-hidden", hudHidden);
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    ui.sound.setAttribute("aria-pressed", String(soundEnabled));
    ui.sound.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
    if (soundEnabled) {
      try {
        ensureAudio();
      } catch {
        soundEnabled = false;
        ui.sound.setAttribute("aria-pressed", "false");
        ui.sound.textContent = "Sound: Off";
      }
    }
    save();
  }

  function draw(timeMs) {
    resize();
    const t = timeMs * 0.001;

    const w = canvas.width;
    const h = canvas.height;

    const th = themes[themeName] || themes.dusk;
    ctx.fillStyle = `rgb(${th.bg[0]} ${th.bg[1]} ${th.bg[2]})`;
    ctx.fillRect(0, 0, w, h);

    const vel = 0.35 * motionAmt;
    const edge = 18;
    if (!paused) {
      for (const s of seeds) {
        s.age += 1 / 60;
        s.vx += Math.cos((t + s.seed * 20) * 0.7) * 0.002 * motionAmt;
        s.vy += Math.sin((t + s.seed * 20) * 0.8) * 0.002 * motionAmt;

        s.x += s.vx * vel * 60;
        s.y += s.vy * vel * 60;

        // soft bounds
        if (s.x < edge) s.vx += (edge - s.x) * 0.002;
        if (s.y < edge) s.vy += (edge - s.y) * 0.002;
        if (s.x > w - edge) s.vx -= (s.x - (w - edge)) * 0.002;
        if (s.y > h - edge) s.vy -= (s.y - (h - edge)) * 0.002;

        // gentle damping
        s.vx *= 0.985;
        s.vy *= 0.985;
      }
    }

    // grid haze
    ctx.save();
    ctx.globalAlpha = themeName === "paper" ? 0.06 : 0.05;
    ctx.strokeStyle = `rgb(${th.ink[0]} ${th.ink[1]} ${th.ink[2]})`;
    ctx.lineWidth = 1;
    const step = Math.round(40 * Math.min(DPR_MAX, window.devicePixelRatio || 1));
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
    }
    ctx.restore();

    // connections
    const reach2 = reachPx * reachPx;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let i = 0; i < seeds.length; i++) {
      const a = seeds[i];
      let links = 0;
      for (let j = i + 1; j < seeds.length; j++) {
        const b = seeds[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = hypot2(dx, dy);
        if (d2 > reach2) continue;

        links++;
        const d = Math.sqrt(d2);
        const k = 1 - d / reachPx;
        const pulse = 0.55 + 0.45 * Math.sin(t * 2 + a.seed * 9 + b.seed * 11);
        const alpha = clamp(0.05 + k * 0.22 * pulse, 0, 0.34);

        const hue = (a.h * 0.6 + b.h * 0.4 + t * 8) % 360;
        const col = themeName === "paper" ? th.ink : th.glow;
        ctx.strokeStyle =
          themeName === "paper"
            ? `rgba(${col[0]},${col[1]},${col[2]},${alpha})`
            : `hsla(${hue}, 85%, 70%, ${alpha})`;
        ctx.lineWidth = clamp(1.1 + k * 2.2, 1.05, 3.2);

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        if (links >= 8) break;
      }
    }
    ctx.restore();

    // seed nodes + rings
    for (const s of seeds) {
      const breath = 0.5 + 0.5 * Math.sin(t * 1.8 + s.seed * 18);
      const r = 2.2 + breath * 2.6;
      const hue = (s.h + t * 12) % 360;
      const ink = themeName === "paper" ? `rgb(${th.ink[0]} ${th.ink[1]} ${th.ink[2]})` : `hsl(${hue} 95% 72%)`;

      // ring
      const ringR = 10 + (t * 24 + s.seed * 120) % 120;
      const ringA = clamp(0.12 - ringR / 1200, 0, 0.12) * (themeName === "paper" ? 0.7 : 1);
      ctx.strokeStyle = themeName === "paper"
        ? `rgba(${th.warm[0]},${th.warm[1]},${th.warm[2]},${ringA})`
        : `hsla(${hue}, 90%, 72%, ${ringA})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, ringR, 0, Math.PI * 2);
      ctx.stroke();

      // core glow
      ctx.save();
      ctx.globalCompositeOperation = themeName === "paper" ? "source-over" : "lighter";
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // tiny dot
      ctx.fillStyle = themeName === "paper"
        ? `rgba(${th.ink[0]},${th.ink[1]},${th.ink[2]},0.9)`
        : `rgba(${th.ink[0]},${th.ink[1]},${th.ink[2]},0.92)`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    requestAnimationFrame(draw);
  }

  // Input
  let pointerDown = false;
  let lastPlant = 0;

  function onPointerDown(e) {
    pointerDown = true;
    canvas.setPointerCapture?.(e.pointerId);
    const p = toCanvasPos(e.clientX, e.clientY);
    plant(p.x, p.y, 1);
    lastPlant = performance.now();
  }

  function onPointerMove(e) {
    if (!pointerDown) return;
    const now = performance.now();
    if (now - lastPlant < 28) return;
    const p = toCanvasPos(e.clientX, e.clientY);
    const impetus = 0.7 + 0.8 * motionAmt;
    plant(p.x, p.y, impetus);
    lastPlant = now;
  }

  function onPointerUp(e) {
    pointerDown = false;
    canvas.releasePointerCapture?.(e.pointerId);
  }

  canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerup", onPointerUp, { passive: true });
  canvas.addEventListener("pointercancel", onPointerUp, { passive: true });

  // UI
  ui.clear.addEventListener("click", clearAll);
  ui.undo.addEventListener("click", undo);
  ui.pause.addEventListener("click", () => togglePause());
  ui.sound.addEventListener("click", toggleSound);

  ui.theme.addEventListener("change", () => {
    setTheme(ui.theme.value);
    save();
  });
  ui.reach.addEventListener("input", () => {
    reachPx = Number(ui.reach.value);
    save();
  });
  ui.motion.addEventListener("input", () => {
    motionAmt = Number(ui.motion.value) / 100;
    save();
  });

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === " " || k === "spacebar") {
      e.preventDefault();
      togglePause();
    } else if (k === "h") {
      toggleHud();
    } else if (k === "u") {
      undo();
    } else if (k === "c") {
      clearAll();
    }
  });

  // Boot
  load();
  ui.theme.value = themeName;
  ui.reach.value = String(reachPx);
  ui.motion.value = String(Math.round(motionAmt * 100));
  ui.pause.textContent = paused ? "Resume" : "Pause";
  ui.pause.setAttribute("aria-pressed", String(paused));
  ui.sound.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
  ui.sound.setAttribute("aria-pressed", String(soundEnabled));
  setTheme(themeName);

  requestAnimationFrame(draw);
})();
