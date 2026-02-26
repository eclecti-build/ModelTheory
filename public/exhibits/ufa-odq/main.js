(() => {
  "use strict";

  const els = {
    canvas: document.getElementById("c"),
    pop: document.getElementById("pop"),
    popOut: document.getElementById("popOut"),
    temp: document.getElementById("temp"),
    tempOut: document.getElementById("tempOut"),
    fade: document.getElementById("fade"),
    fadeOut: document.getElementById("fadeOut"),
    newAxiom: document.getElementById("newAxiom"),
    pause: document.getElementById("pause"),
    reset: document.getElementById("reset"),
    chip0: document.getElementById("chip0"),
    chip1: document.getElementById("chip1"),
    chip2: document.getElementById("chip2"),
    help: document.getElementById("help"),
    closeHelp: document.getElementById("closeHelp"),
    toast: document.getElementById("toast"),
  };

  const ctx = els.canvas?.getContext?.("2d", { alpha: true });
  if (!els.canvas || !ctx) {
    const fallback = document.createElement("div");
    fallback.style.padding = "18px";
    fallback.style.color = "rgba(232,232,237,0.9)";
    fallback.textContent = "Your browser does not support canvas.";
    document.body.appendChild(fallback);
    return;
  }

  const STORAGE_KEY = "ufa-odq:cfg:v1";
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const TYPES = [
    { name: "A", rgb: [102, 227, 255], css: "#66e3ff" },
    { name: "B", rgb: [198, 255, 106], css: "#c6ff6a" },
    { name: "C", rgb: [255, 106, 214], css: "#ff6ad6" },
  ];

  const defaultCfg = {
    pop: 420,
    temp: 46,
    fade: 82,
    selectedType: 0,
  };

  const loadCfg = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...defaultCfg };
      const parsed = JSON.parse(raw);
      return {
        pop: clamp(Number(parsed.pop ?? defaultCfg.pop), 80, 900),
        temp: clamp(Number(parsed.temp ?? defaultCfg.temp), 0, 100),
        fade: clamp(Number(parsed.fade ?? defaultCfg.fade), 0, 100),
        selectedType: clamp(Number(parsed.selectedType ?? defaultCfg.selectedType), 0, 2),
      };
    } catch {
      return { ...defaultCfg };
    }
  };

  const saveCfg = (cfg) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    } catch {
      // ignore
    }
  };

  const cfg = loadCfg();

  const state = {
    w: 1,
    h: 1,
    dpr: 1,
    t: 0,
    running: true,
    particles: [],
    axioms: [],
    toastTimer: 0,
  };

  const rand = (a = 1) => Math.random() * a;
  const randRange = (a, b) => a + Math.random() * (b - a);

  function toast(msg, ms = 1400) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.classList.add("is-on");
    state.toastTimer = performance.now() + ms;
  }

  function setType(nextType) {
    cfg.selectedType = clamp(nextType | 0, 0, 2);
    const pressed = [els.chip0, els.chip1, els.chip2];
    pressed.forEach((el, i) => {
      if (!el) return;
      el.setAttribute("aria-pressed", i === cfg.selectedType ? "true" : "false");
    });
    saveCfg(cfg);
    toast(`Selected ${TYPES[cfg.selectedType].name}`);
  }

  function syncUi() {
    if (els.pop) els.pop.value = String(cfg.pop);
    if (els.popOut) els.popOut.textContent = String(cfg.pop);
    if (els.temp) els.temp.value = String(cfg.temp);
    if (els.tempOut) els.tempOut.textContent = String(cfg.temp);
    if (els.fade) els.fade.value = String(cfg.fade);
    if (els.fadeOut) els.fadeOut.textContent = String(cfg.fade);
    setType(cfg.selectedType);
    if (els.pause) els.pause.textContent = state.running ? "Pause" : "Resume";
  }

  function resize() {
    const rect = els.canvas.getBoundingClientRect();
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    els.canvas.width = Math.max(1, Math.floor(state.w * state.dpr));
    els.canvas.height = Math.max(1, Math.floor(state.h * state.dpr));
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  function makeParticle(i) {
    const type = i % 3;
    return {
      x: rand(state.w),
      y: rand(state.h),
      vx: randRange(-15, 15),
      vy: randRange(-15, 15),
      type,
      jitter: rand(1000),
    };
  }

  function setPopulation(n) {
    cfg.pop = clamp(n | 0, 80, 900);
    saveCfg(cfg);
    if (els.popOut) els.popOut.textContent = String(cfg.pop);

    const cur = state.particles.length;
    if (cur === cfg.pop) return;
    if (cur < cfg.pop) {
      for (let i = cur; i < cfg.pop; i++) state.particles.push(makeParticle(i));
    } else {
      state.particles.length = cfg.pop;
    }
  }

  function addAxiom(x, y, type, polarity) {
    const radius = randRange(110, 220);
    const strength = randRange(0.8, 1.35);
    state.axioms.push({
      x: clamp(x, 0, state.w),
      y: clamp(y, 0, state.h),
      type: clamp(type | 0, 0, 2),
      polarity: polarity >= 0 ? 1 : -1,
      radius,
      strength,
      phase: rand(10),
    });
  }

  function removeNearestAxiom(x, y) {
    if (!state.axioms.length) return false;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < state.axioms.length; i++) {
      const a = state.axioms[i];
      const dx = a.x - x;
      const dy = a.y - y;
      const d = Math.hypot(dx, dy);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (bestD > 70 || best < 0) return false;
    state.axioms.splice(best, 1);
    return true;
  }

  function resetWorld() {
    state.t = 0;
    state.particles = [];
    state.axioms = [];
    for (let i = 0; i < cfg.pop; i++) state.particles.push(makeParticle(i));

    const pad = 0.18;
    const pts = [
      [state.w * (pad + 0.1), state.h * (pad + 0.18), 0],
      [state.w * (1 - pad), state.h * (pad + 0.12), 1],
      [state.w * (0.52), state.h * (1 - pad), 2],
    ];
    for (const [x, y, type] of pts) addAxiom(x, y, type, 1);
  }

  function torusDelta(dx, span) {
    if (dx > span * 0.5) return dx - span;
    if (dx < -span * 0.5) return dx + span;
    return dx;
  }

  function fieldAt(x, y, t) {
    const s1 = Math.sin(y * 0.004 + t * 0.85);
    const c1 = Math.cos(x * 0.003 - t * 0.62);
    const s2 = Math.sin((x + y) * 0.002 + t * 0.43);
    const c2 = Math.cos((x - y) * 0.0024 - t * 0.51);
    return {
      fx: s1 + c1 * 0.7 + s2 * 0.55,
      fy: c2 - s1 * 0.7 + c1 * 0.35,
    };
  }

  function tick(dt) {
    const w = state.w;
    const h = state.h;
    const temp = cfg.temp / 100;
    const swirl = 140 * lerp(0.25, 1.4, temp);
    const push = 240 * lerp(0.2, 1.3, temp);
    const friction = lerp(0.92, 0.985, 1 - temp);
    const maxV = lerp(230, 520, temp);

    state.t += dt;

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      let ax = 0;
      let ay = 0;

      const f = fieldAt(p.x, p.y, state.t);
      ax += f.fx * swirl;
      ay += f.fy * swirl;

      for (let k = 0; k < state.axioms.length; k++) {
        const a = state.axioms[k];
        let dx = a.x - p.x;
        let dy = a.y - p.y;
        dx = torusDelta(dx, w);
        dy = torusDelta(dy, h);

        const d = Math.hypot(dx, dy) + 1e-6;
        if (d > a.radius) continue;

        const t0 = 1 - d / a.radius;
        const falloff = t0 * t0;
        const dirx = dx / d;
        const diry = dy / d;

        const match = p.type === a.type ? 1 : -0.44;
        const sgn = a.polarity;
        const amp = (a.strength * push * falloff * match * sgn) / (1 + 0.4 * d / a.radius);

        ax += dirx * amp;
        ay += diry * amp;
      }

      const j = Math.sin((p.jitter + state.t * 60) * 0.03) * Math.cos((p.jitter - state.t * 30) * 0.04);
      ax += j * 48 * (0.25 + temp);
      ay -= j * 42 * (0.25 + temp);

      p.vx = (p.vx + ax * dt) * friction;
      p.vy = (p.vy + ay * dt) * friction;

      const v = Math.hypot(p.vx, p.vy);
      if (v > maxV) {
        const s = maxV / (v + 1e-6);
        p.vx *= s;
        p.vy *= s;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < 0) p.x += w;
      if (p.x >= w) p.x -= w;
      if (p.y < 0) p.y += h;
      if (p.y >= h) p.y -= h;
    }
  }

  function draw() {
    const trail = cfg.fade / 100;
    const clearAlpha = clamp(0.35 - 0.28 * trail, 0.04, 0.55);

    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(5, 5, 16, ${clearAlpha})`;
    ctx.fillRect(0, 0, state.w, state.h);

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.lineWidth = 1;
    for (let i = 0; i < state.axioms.length; i++) {
      const a = state.axioms[i];
      const col = TYPES[a.type].rgb;
      const pulse = 0.5 + 0.5 * Math.sin(state.t * 0.9 + a.phase);
      const alpha = (a.polarity > 0 ? 0.10 : 0.08) + pulse * 0.05;
      ctx.strokeStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.radius * (0.22 + 0.16 * pulse), 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${alpha * 0.55})`;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.radius * (0.62 + 0.06 * Math.cos(state.t * 0.6 + a.phase)), 0, Math.PI * 2);
      ctx.stroke();

      if (a.polarity < 0) {
        ctx.strokeStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${alpha * 0.7})`;
        ctx.beginPath();
        ctx.moveTo(a.x - 10, a.y);
        ctx.lineTo(a.x + 10, a.y);
        ctx.stroke();
      }
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      const col = TYPES[p.type].rgb;
      const v = Math.hypot(p.vx, p.vy);
      const a = clamp(0.06 + v / 900, 0.05, 0.28);
      ctx.fillStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${a})`;
      ctx.fillRect(p.x, p.y, 1.4, 1.4);
    }

    ctx.restore();

    if (els.toast && els.toast.classList.contains("is-on") && performance.now() > state.toastTimer) {
      els.toast.classList.remove("is-on");
    }
  }

  function pointerPos(ev) {
    const rect = els.canvas.getBoundingClientRect();
    return {
      x: clamp(ev.clientX - rect.left, 0, rect.width),
      y: clamp(ev.clientY - rect.top, 0, rect.height),
    };
  }

  function installUi() {
    syncUi();

    els.pop?.addEventListener("input", () => {
      setPopulation(Number(els.pop.value));
      if (els.popOut) els.popOut.textContent = String(cfg.pop);
    });
    els.pop?.addEventListener("change", () => saveCfg(cfg));

    els.temp?.addEventListener("input", () => {
      cfg.temp = clamp(Number(els.temp.value), 0, 100);
      if (els.tempOut) els.tempOut.textContent = String(cfg.temp);
      saveCfg(cfg);
    });

    els.fade?.addEventListener("input", () => {
      cfg.fade = clamp(Number(els.fade.value), 0, 100);
      if (els.fadeOut) els.fadeOut.textContent = String(cfg.fade);
      saveCfg(cfg);
    });

    els.chip0?.addEventListener("click", () => setType(0));
    els.chip1?.addEventListener("click", () => setType(1));
    els.chip2?.addEventListener("click", () => setType(2));

    els.newAxiom?.addEventListener("click", () => {
      addAxiom(rand(state.w), rand(state.h), cfg.selectedType, 1);
      toast(`Axiom ${TYPES[cfg.selectedType].name} placed`);
    });

    els.reset?.addEventListener("click", () => {
      resetWorld();
      toast("Reset");
    });

    els.pause?.addEventListener("click", () => {
      state.running = !state.running;
      if (els.pause) els.pause.textContent = state.running ? "Pause" : "Resume";
      toast(state.running ? "Running" : "Paused");
    });

    const toggleHelp = (on) => {
      if (!els.help) return;
      const next = typeof on === "boolean" ? on : els.help.hasAttribute("hidden");
      if (next) els.help.removeAttribute("hidden");
      else els.help.setAttribute("hidden", "");
    };

    els.closeHelp?.addEventListener("click", () => toggleHelp(false));
    document.querySelector(".hud__sub")?.addEventListener("click", () => toggleHelp());

    window.addEventListener("keydown", (ev) => {
      if (ev.key === " " || ev.code === "Space") {
        ev.preventDefault();
        state.running = !state.running;
        if (els.pause) els.pause.textContent = state.running ? "Pause" : "Resume";
        toast(state.running ? "Running" : "Paused");
        return;
      }
      if (ev.key === "h" || ev.key === "H") {
        toggleHelp();
        return;
      }
      if (ev.key === "r" || ev.key === "R") {
        resetWorld();
        toast("Reset");
        return;
      }
      if (ev.key === "1") return setType(0);
      if (ev.key === "2") return setType(1);
      if (ev.key === "3") return setType(2);
    });

    els.canvas.addEventListener("pointerdown", (ev) => {
      els.canvas.setPointerCapture?.(ev.pointerId);
      const p = pointerPos(ev);

      if (ev.altKey) {
        const ok = removeNearestAxiom(p.x, p.y);
        toast(ok ? "Axiom removed" : "No axiom nearby");
        return;
      }

      const polarity = ev.shiftKey ? -1 : 1;
      addAxiom(p.x, p.y, cfg.selectedType, polarity);
      toast(`${polarity > 0 ? "Attract" : "Repel"} ${TYPES[cfg.selectedType].name}`);
    });

    window.addEventListener("resize", () => {
      resize();
      // keep particles inside the new torus size
      for (const p of state.particles) {
        p.x = ((p.x % state.w) + state.w) % state.w;
        p.y = ((p.y % state.h) + state.h) % state.h;
      }
      for (const a of state.axioms) {
        a.x = clamp(a.x, 0, state.w);
        a.y = clamp(a.y, 0, state.h);
      }
    });
  }

  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;

    if (state.running) tick(dt);
    draw();

    requestAnimationFrame(frame);
  }

  function start() {
    resize();
    setPopulation(cfg.pop);
    resetWorld();
    installUi();

    ctx.fillStyle = "rgba(5, 5, 16, 1)";
    ctx.fillRect(0, 0, state.w, state.h);
    toast("Click to place an axiom");
    requestAnimationFrame(frame);
  }

  start();
})();
