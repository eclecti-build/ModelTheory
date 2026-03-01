(() => {
  "use strict";

  const app = document.getElementById("app");
  const svg = document.getElementById("scene");
  const strandsG = document.getElementById("strands");
  const pingsG = document.getElementById("pings");
  const mistLayer = document.getElementById("mistLayer");

  const wobbleNoise = document.getElementById("wobbleNoise");
  const mistNoise = document.getElementById("mistNoise");

  const soundBtn = document.getElementById("sound");
  const resetBtn = document.getElementById("reset");

  if (!app || !svg || !strandsG || !pingsG || !mistLayer || !wobbleNoise || !mistNoise) {
    return;
  }

  const NS = "http://www.w3.org/2000/svg";
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  let viewW = 1000;
  let viewH = 700;

  const config = {
    strandCount: 22,
    pointsPerStrand: 11,
    stiffness: 0.018,
    damping: 0.86,
    coupling: 0.12,
    baseJitter: 0.012,
  };

  const palette = [
    { stroke: "#d06a5e", glow: "#f2b6aa" },
    { stroke: "#5a89a6", glow: "#b6d7ea" },
    { stroke: "#7b6aa6", glow: "#d3c7f0" },
    { stroke: "#3c9c85", glow: "#b7eadf" },
    { stroke: "#c08b2c", glow: "#f0d7a7" },
  ];

  const state = {
    t0: performance.now(),
    lastT: performance.now(),
    energy: 0,
    pointerDown: false,
    pointerId: null,
    pointer: { x: 0.5, y: 0.5, vx: 0, vy: 0 },
    strands: [],
    pings: [],
    mistDots: [],
  };

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function resize() {
    const r = app.getBoundingClientRect();
    viewW = Math.max(320, Math.floor(r.width));
    viewH = Math.max(420, Math.floor(r.height));
    svg.setAttribute("viewBox", `0 0 ${viewW} ${viewH}`);
    build();
  }

  function buildMist() {
    mistLayer.replaceChildren();
    state.mistDots = [];

    const count = 22;
    for (let i = 0; i < count; i++) {
      const dot = svgEl("circle", {
        cx: Math.random() * viewW,
        cy: Math.random() * viewH,
        r: lerp(viewW, viewH, Math.random()) * lerp(0.03, 0.08, Math.random()),
        fill: "#ffffff",
        opacity: lerp(0.22, 0.6, Math.random()).toFixed(3),
      });
      mistLayer.appendChild(dot);
      state.mistDots.push({
        el: dot,
        x0: Number(dot.getAttribute("cx")),
        y0: Number(dot.getAttribute("cy")),
        r0: Number(dot.getAttribute("r")),
        s1: lerp(0.2, 0.7, Math.random()),
        s2: lerp(0.2, 0.7, Math.random()),
        a1: Math.random() * Math.PI * 2,
        a2: Math.random() * Math.PI * 2,
      });
    }
  }

  function buildStrands() {
    strandsG.replaceChildren();
    state.strands = [];

    for (let i = 0; i < config.strandCount; i++) {
      const y = (i + 1) / (config.strandCount + 1);
      const pal = palette[i % palette.length];

      const path = svgEl("path", {
        d: "",
        fill: "none",
        stroke: pal.stroke,
        "stroke-width": (i % 5 === 0 ? 2.2 : 1.7).toFixed(2),
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: (0.78 + 0.18 * Math.sin(i * 1.1)).toFixed(3),
      });

      const glow = svgEl("path", {
        d: "",
        fill: "none",
        stroke: pal.glow,
        "stroke-width": (i % 5 === 0 ? 7.2 : 5.8).toFixed(2),
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: "0.16",
      });

      const group = svgEl("g");
      group.appendChild(glow);
      group.appendChild(path);
      strandsG.appendChild(group);

      const pts = [];
      for (let j = 0; j < config.pointsPerStrand; j++) {
        const x = j / (config.pointsPerStrand - 1);
        const jitter = (Math.random() - 0.5) * config.baseJitter;
        pts.push({
          x,
          y: clamp(y + jitter, 0.02, 0.98),
          dy: 0,
          vy: 0,
        });
      }

      state.strands.push({
        i,
        y,
        pts,
        path,
        glow,
        phase: Math.random() * Math.PI * 2,
        drift: lerp(0.25, 0.85, Math.random()),
      });
    }
  }

  function build() {
    buildMist();
    buildStrands();
  }

  function catmullRomToBezier(points) {
    if (points.length < 2) return "";

    const segs = [];
    segs.push(`M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`);

    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(points.length - 1, i + 2)];

      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;

      segs.push(
        `C ${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
      );
    }

    return segs.join(" ");
  }

  function pluck(nx, ny, strength) {
    const sigma = 0.08;
    const sigma2 = sigma * sigma;

    let localEnergy = 0;
    for (const s of state.strands) {
      for (let j = 0; j < s.pts.length; j++) {
        const p = s.pts[j];
        const dx = p.x - nx;
        const dy = p.y - ny;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.22) continue;

        const w = Math.exp(-d2 / sigma2);
        const push = (p.y - ny) * 0.9 + (Math.random() - 0.5) * 0.06;
        const impulse = strength * w * push;
        p.vy += impulse;
        localEnergy += Math.abs(impulse);
      }
    }

    state.energy = clamp(state.energy + localEnergy * 0.55, 0, 1.6);
    spawnPing(nx, ny, clamp(localEnergy * 0.9, 0.1, 1.3));
    if (audio.enabled) audio.pluck(ny, clamp(localEnergy, 0.06, 0.9));
  }

  function spawnPing(nx, ny, power) {
    const x = nx * viewW;
    const y = ny * viewH;

    const pal = palette[Math.floor(Math.random() * palette.length)];
    const c = svgEl("circle", {
      cx: x.toFixed(2),
      cy: y.toFixed(2),
      r: "2.0",
      fill: pal.stroke,
      opacity: "0.9",
    });
    pingsG.appendChild(c);
    state.pings.push({
      el: c,
      t0: performance.now(),
      life: lerp(650, 1100, Math.random()),
      r0: lerp(3, 8, power),
      r1: lerp(18, 52, power),
    });
  }

  const audio = (() => {
    const out = {
      enabled: false,
      ctx: null,
      master: null,
      delay: null,
      fb: null,
      lp: null,
      unlock: async () => {},
      pluck: () => {},
      setEnabled: async (v) => {},
    };

    function pickFreq(ny) {
      const scale = [0, 2, 3, 5, 7, 10];
      const base = 110;
      const oct = 1 + Math.floor((1 - ny) * 3);
      const degree = scale[Math.floor(clamp((1 - ny) * scale.length, 0, scale.length - 1))];
      return base * Math.pow(2, oct + degree / 12);
    }

    async function ensure() {
      if (out.ctx) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;

      out.ctx = new Ctx();
      out.master = out.ctx.createGain();
      out.master.gain.value = 0.55;
      out.master.connect(out.ctx.destination);

      out.delay = out.ctx.createDelay(1.2);
      out.delay.delayTime.value = 0.18;
      out.fb = out.ctx.createGain();
      out.fb.gain.value = 0.34;
      out.lp = out.ctx.createBiquadFilter();
      out.lp.type = "lowpass";
      out.lp.frequency.value = 1800;
      out.lp.Q.value = 0.7;

      out.delay.connect(out.fb);
      out.fb.connect(out.lp);
      out.lp.connect(out.delay);
      out.delay.connect(out.master);
    }

    out.unlock = async () => {
      await ensure();
      if (!out.ctx) return;
      if (out.ctx.state !== "running") {
        try {
          await out.ctx.resume();
        } catch {
          // ignore
        }
      }
    };

    out.pluck = (ny, amp) => {
      if (!out.enabled || !out.ctx || out.ctx.state !== "running") return;

      const now = out.ctx.currentTime;
      const freq = pickFreq(ny);
      const osc = out.ctx.createOscillator();
      const gain = out.ctx.createGain();

      osc.type = Math.random() < 0.7 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.18);

      const a = clamp(amp, 0.04, 0.9);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.12 * a, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

      osc.connect(gain);
      gain.connect(out.master);
      gain.connect(out.delay);

      osc.start(now);
      osc.stop(now + 0.75);
    };

    out.setEnabled = async (v) => {
      out.enabled = Boolean(v);
      if (out.enabled) await out.unlock();
    };

    return out;
  })();

  function setSoundUI(on) {
    if (!soundBtn) return;
    soundBtn.setAttribute("aria-pressed", on ? "true" : "false");
    soundBtn.textContent = on ? "Sound: on" : "Sound: off";
  }

  function resetDynamics() {
    state.energy = 0;
    for (const s of state.strands) {
      for (const p of s.pts) {
        p.dy = 0;
        p.vy = 0;
      }
    }
    pingsG.replaceChildren();
    state.pings = [];
  }

  function onPointerPos(e) {
    const r = app.getBoundingClientRect();
    const nx = clamp((e.clientX - r.left) / r.width, 0, 1);
    const ny = clamp((e.clientY - r.top) / r.height, 0, 1);

    const px = state.pointer.x;
    const py = state.pointer.y;
    state.pointer.vx = nx - px;
    state.pointer.vy = ny - py;
    state.pointer.x = nx;
    state.pointer.y = ny;
  }

  function wireInput() {
    app.addEventListener(
      "pointerdown",
      async (e) => {
        state.pointerDown = true;
        state.pointerId = e.pointerId;
        app.setPointerCapture?.(e.pointerId);
        onPointerPos(e);

        if (audio.enabled) await audio.unlock();
        pluck(state.pointer.x, state.pointer.y, 0.9);
      },
      { passive: true }
    );

    app.addEventListener(
      "pointermove",
      (e) => {
        onPointerPos(e);
        if (!state.pointerDown) return;
        const speed = Math.hypot(state.pointer.vx, state.pointer.vy);
        if (speed < 0.002) return;
        pluck(state.pointer.x, state.pointer.y, clamp(speed * 38, 0.35, 1.2));
      },
      { passive: true }
    );

    const up = () => {
      state.pointerDown = false;
      state.pointerId = null;
    };
    app.addEventListener("pointerup", up, { passive: true });
    app.addEventListener("pointercancel", up, { passive: true });
    app.addEventListener("pointerleave", up, { passive: true });

    soundBtn?.addEventListener("click", async () => {
      const next = !audio.enabled;
      await audio.setEnabled(next);
      setSoundUI(audio.enabled);
    });

    resetBtn?.addEventListener("click", () => {
      resetDynamics();
    });

    window.addEventListener("keydown", async (e) => {
      if (e.key === "m" || e.key === "M") {
        const next = !audio.enabled;
        await audio.setEnabled(next);
        setSoundUI(audio.enabled);
      }
      if (e.key === "r" || e.key === "R") resetDynamics();
    });
  }

  function tick(now) {
    const dtMs = clamp(now - state.lastT, 5, 34);
    state.lastT = now;
    const dt = dtMs / 16.6667;

    state.energy = lerp(state.energy, 0, 0.04 * dt);

    const t = (now - state.t0) / 1000;
    const shimmer = 0.25 + 0.75 * Math.min(1, state.energy);

    if (!prefersReducedMotion) {
      const wobbleBF = 0.0027 + 0.0016 * shimmer;
      wobbleNoise.setAttribute("baseFrequency", wobbleBF.toFixed(4));
      const mistBF = 0.010 + 0.010 * (0.35 + 0.65 * Math.sin(t * 0.15 + 0.3) * 0.5 + 0.5);
      mistNoise.setAttribute("baseFrequency", mistBF.toFixed(4));
    }

    for (let i = 0; i < state.mistDots.length; i++) {
      const d = state.mistDots[i];
      const dx = Math.cos(t * d.s1 + d.a1) * (12 + 18 * (i % 3));
      const dy = Math.sin(t * d.s2 + d.a2) * (10 + 16 * ((i + 1) % 4));
      const pulse = 0.92 + 0.08 * Math.sin(t * (0.3 + 0.15 * d.s2) + d.a2);
      d.el.setAttribute("cx", (d.x0 + dx).toFixed(2));
      d.el.setAttribute("cy", (d.y0 + dy).toFixed(2));
      d.el.setAttribute("r", (d.r0 * pulse).toFixed(2));
    }

    for (const s of state.strands) {
      const pts = s.pts;

      for (let j = 1; j < pts.length - 1; j++) {
        const p = pts[j];
        const pPrev = pts[j - 1];
        const pNext = pts[j + 1];

        const spring = -p.dy * config.stiffness;
        const smooth = (pPrev.dy + pNext.dy - 2 * p.dy) * config.coupling;
        const drift = Math.sin(t * s.drift + s.phase + j * 0.4) * 0.00085;

        p.vy += (spring + smooth + drift) * dt;
        p.vy *= Math.pow(config.damping, dt);
        p.dy += p.vy * dt;
        p.dy = clamp(p.dy, -0.14, 0.14);
      }

      const absPts = pts.map((p, idx) => {
        const edge = idx === 0 || idx === pts.length - 1;
        const lock = edge ? 0 : 1;
        return {
          x: p.x * viewW,
          y: (p.y + p.dy * lock) * viewH,
        };
      });

      const d = catmullRomToBezier(absPts);
      s.path.setAttribute("d", d);
      s.glow.setAttribute("d", d);
      s.glow.setAttribute("opacity", (0.10 + 0.10 * shimmer).toFixed(3));
    }

    if (state.pings.length) {
      const keep = [];
      for (const p of state.pings) {
        const age = now - p.t0;
        const u = clamp(age / p.life, 0, 1);
        const k = easeOutCubic(u);
        const r = lerp(p.r0, p.r1, k);
        const a = lerp(0.9, 0.0, u);
        p.el.setAttribute("r", r.toFixed(2));
        p.el.setAttribute("opacity", a.toFixed(3));
        if (u < 1) keep.push(p);
        else p.el.remove();
      }
      state.pings = keep;
    }

    requestAnimationFrame(tick);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(app);

  resize();
  wireInput();
  setSoundUI(false);
  requestAnimationFrame(tick);
})();

