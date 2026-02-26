(() => {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  const prefersReducedMotion = (() => {
    try {
      return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  })();

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  const el = {
    nRange: document.getElementById("nRange"),
    nLabel: document.getElementById("nLabel"),
    modeFinite: document.getElementById("modeFinite"),
    modeGrow: document.getElementById("modeGrow"),
    modeAll: document.getElementById("modeAll"),
    nonstandard: document.getElementById("nonstandard"),
    sound: document.getElementById("sound"),
    setCandidateWitness: document.getElementById("setCandidateWitness"),
    setCandidateOmega: document.getElementById("setCandidateOmega"),
    reset: document.getElementById("reset"),
    status: document.getElementById("status"),
  };

  const state = {
    mode: "finite",
    N: 25,
    allowNonstandard: false,
    sound: false,
    candidate: { kind: "finite", x: 10 },
    dragging: false,
    lastPointerId: null,
    lastNInt: 25,
    lastCandidateOk: null,
    t: 0,
  };

  const audio = {
    ctx: null,
    master: null,
    enabled: false,
    lastBlipAt: -1e9,
    init() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        const master = this.ctx.createGain();
        master.gain.value = 0.12;
        master.connect(this.ctx.destination);
        this.master = master;
        return true;
      } catch {
        this.ctx = null;
        return false;
      }
    },
    async ensureRunning() {
      if (!this.ctx) return false;
      if (this.ctx.state === "running") return true;
      try {
        await this.ctx.resume();
        return this.ctx.state === "running";
      } catch {
        return false;
      }
    },
    blip({ f = 440, t = 0.06, type = "sine", gain = 0.7 } = {}) {
      if (!state.sound) return;
      if (!this.ctx || !this.master) return;
      const now = this.ctx.currentTime;
      if (now - this.lastBlipAt < 0.03) return;
      this.lastBlipAt = now;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(gain, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + t + 0.01);
    },
  };

  const stars = (() => {
    const count = prefersReducedMotion ? 60 : 140;
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.5 + Math.random() * 1.8,
        a: 0.2 + Math.random() * 0.7,
        s: (Math.random() * 0.45 + 0.12) * (prefersReducedMotion ? 0.3 : 1),
        p: Math.random() * Math.PI * 2,
      });
    }
    return arr;
  })();

  function setMode(mode) {
    state.mode = mode;
    el.modeFinite.setAttribute("aria-selected", mode === "finite" ? "true" : "false");
    el.modeGrow.setAttribute("aria-selected", mode === "grow" ? "true" : "false");
    el.modeAll.setAttribute("aria-selected", mode === "all" ? "true" : "false");

    const lockN = mode !== "finite";
    el.nRange.disabled = lockN;
    if (!lockN) {
      el.nRange.value = String(clamp(Math.round(state.N), 0, 400));
    } else {
      el.nRange.value = String(clamp(Number(el.nRange.value), 0, 400));
    }
    updateStatus();
  }

  function setN(n) {
    state.N = clamp(n, 0, 1e9);
    if (state.mode === "finite") {
      el.nRange.value = String(clamp(Math.round(state.N), 0, 400));
    }
    updateStatus();
  }

  function candidateIsOk(nInt) {
    if (state.candidate.kind === "omega") return state.allowNonstandard;
    return state.candidate.x > nInt;
  }

  function setCandidateFinite(x) {
    state.candidate = { kind: "finite", x: clamp(Math.round(x), 0, 1e9) };
    updateStatus();
  }

  function setCandidateOmega() {
    if (!state.allowNonstandard) return;
    state.candidate = { kind: "omega" };
    updateStatus();
  }

  function updateStatus() {
    const nInt = Math.max(0, Math.floor(state.N));
    const witnessX = nInt + 1;
    const ok = candidateIsOk(nInt);

    const candidateText =
      state.candidate.kind === "omega"
        ? "Ω"
        : `<span class="mono">${String(state.candidate.x)}</span>`;

    const okText = ok ? `<strong style="color: var(--ok)">satisfies</strong>` : `<strong style="color: var(--warn)">fails</strong>`;

    let line2 = "";
    if (state.mode === "finite") {
      line2 = `You are looking at a finite set. The witness can be <span class="mono">${witnessX}</span>.`;
    } else if (state.mode === "grow") {
      line2 =
        "The set is growing. A fixed candidate eventually fails, even though each finite slice has a witness.";
    } else {
      line2 =
        "This is a test. Try to keep one fixed candidate while the constraints keep arriving.";
    }

    const omegaHint =
      state.allowNonstandard && state.mode !== "finite"
        ? " If you allow Ω, you can pick an element that stays beyond every named bound."
        : "";

    el.nLabel.textContent = state.mode === "finite" ? String(nInt) : nInt >= 1000000 ? "1000000+" : String(nInt);
    el.status.innerHTML = `Constraints: <span class="mono">x &gt; 0</span>, <span class="mono">x &gt; 1</span>, …, <span class="mono">x &gt; ${nInt}</span>.<br />
Candidate <span class="mono">x*</span> = ${candidateText} ${okText} this finite set. The witness is <span class="mono">x</span> = <span class="mono">${witnessX}</span>.<br />
${line2}${omegaHint}`;

    const last = state.lastCandidateOk;
    if (last !== null && last !== ok) {
      audio.blip({ f: ok ? 660 : 220, type: "triangle", gain: 0.75, t: 0.08 });
    }
    state.lastCandidateOk = ok;
  }

  function resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const { width, height } = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(width * dpr));
    const h = Math.max(1, Math.floor(height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function axisLayout() {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const left = Math.max(18, Math.min(28, w * 0.06));
    const right = Math.max(18, Math.min(28, w * 0.06));
    const axisW = Math.max(1, w - left - right);
    const axisY = Math.min(h * 0.70, h - 110);
    return { w, h, left, right, axisW, axisY };
  }

  function worldMax(nInt, witnessX) {
    let m = witnessX + 8;
    if (state.candidate.kind === "finite") m = Math.max(m, state.candidate.x + 8);
    if (state.allowNonstandard) m = Math.max(m, nInt + 14);
    if (state.mode !== "finite") m = Math.max(m, nInt + 20);
    return clamp(m, 24, 1e12);
  }

  function worldToScreen(x, maxWorld, layout) {
    const u = Math.log1p(Math.max(0, x)) / Math.log1p(maxWorld);
    return layout.left + u * layout.axisW;
  }

  function screenToWorld(px, maxWorld, layout) {
    const u = clamp((px - layout.left) / layout.axisW, 0, 1);
    return Math.expm1(u * Math.log1p(maxWorld));
  }

  function tickSet(nInt) {
    if (nInt <= 80) {
      const out = [];
      for (let i = 0; i <= nInt; i++) out.push(i);
      return out;
    }

    const chosen = new Set();
    for (let i = 0; i <= 12; i++) chosen.add(i);

    const targetCount = 56;
    const step = Math.max(1, Math.ceil(nInt / targetCount));
    for (let v = 0; v <= nInt; v += step) chosen.add(v);

    let p = 1;
    while (p <= nInt) {
      chosen.add(p);
      p *= 2;
    }

    chosen.add(nInt);
    return Array.from(chosen).sort((a, b) => a - b);
  }

  function draw() {
    resize();
    const layout = axisLayout();
    const nInt = Math.max(0, Math.floor(state.N));
    const witnessX = nInt + 1;
    const maxWorld = worldMax(nInt, witnessX);

    ctx.clearRect(0, 0, layout.w, layout.h);

    const g = ctx.createRadialGradient(layout.w * 0.35, layout.h * 0.25, 0, layout.w * 0.35, layout.h * 0.25, layout.w);
    g.addColorStop(0, "rgba(123, 247, 255, 0.06)");
    g.addColorStop(0.45, "rgba(123, 247, 255, 0.02)");
    g.addColorStop(1, "rgba(123, 247, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, layout.w, layout.h);

    for (const s of stars) {
      const drift = prefersReducedMotion ? 0 : Math.sin(state.t * 0.18 + s.p) * s.s;
      let x = (s.x + drift * 0.004) % 1;
      if (x < 0) x += 1;
      const y = s.y;
      const px = x * layout.w;
      const py = y * layout.h;
      ctx.fillStyle = `rgba(240, 240, 250, ${0.08 + 0.22 * s.a})`;
      ctx.beginPath();
      ctx.arc(px, py, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const axisX0 = layout.left;
    const axisX1 = layout.left + layout.axisW;
    const y = layout.axisY;

    const satX = worldToScreen(nInt + 0.0001, maxWorld, layout);
    ctx.fillStyle = "rgba(116, 255, 171, 0.06)";
    ctx.fillRect(satX, y - 30, Math.max(0, axisX1 - satX), 80);

    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(240, 240, 250, 0.18)";
    ctx.beginPath();
    ctx.moveTo(axisX0, y);
    ctx.lineTo(axisX1, y);
    ctx.stroke();

    ctx.strokeStyle = "rgba(123, 247, 255, 0.14)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(axisX0, y);
    ctx.lineTo(axisX1, y);
    ctx.stroke();

    const ticks = tickSet(nInt);
    for (const v of ticks) {
      const x = worldToScreen(v, maxWorld, layout);
      const major = v === 0 || v === 1 || v === 2 || v === 5 || v === 10 || (v > 0 && (v & (v - 1)) === 0) || v === nInt;
      const h = major ? 26 : 14;
      ctx.strokeStyle = major ? "rgba(240, 240, 250, 0.24)" : "rgba(240, 240, 250, 0.14)";
      ctx.lineWidth = major ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - h);
      ctx.stroke();

      if (major) {
        ctx.fillStyle = "rgba(240, 240, 250, 0.55)";
        ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(String(v), x, y + 10);
      }
    }

    const omegaX = axisX1 - 8;
    if (state.allowNonstandard) {
      const pulse = prefersReducedMotion ? 0.25 : 0.25 + 0.18 * (0.5 + 0.5 * Math.sin(state.t * 1.1));
      ctx.strokeStyle = `rgba(123, 247, 255, ${pulse})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(omegaX, y - 34);
      ctx.lineTo(omegaX, y + 34);
      ctx.stroke();

      ctx.fillStyle = "rgba(123, 247, 255, 0.58)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText("Ω", omegaX - 6, y - 40);
    }

    const wx = worldToScreen(witnessX, maxWorld, layout);
    const wy = y;
    const wGlow = ctx.createRadialGradient(wx, wy, 0, wx, wy, 20);
    wGlow.addColorStop(0, "rgba(123, 247, 255, 0.35)");
    wGlow.addColorStop(1, "rgba(123, 247, 255, 0)");
    ctx.fillStyle = wGlow;
    ctx.beginPath();
    ctx.arc(wx, wy, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(123, 247, 255, 0.95)";
    ctx.beginPath();
    ctx.arc(wx, wy, 6.5, 0, Math.PI * 2);
    ctx.fill();

    let cx;
    let cy = y;
    const ok = candidateIsOk(nInt);
    const col = ok ? "rgba(116, 255, 171, 0.95)" : "rgba(255, 123, 154, 0.92)";

    if (state.candidate.kind === "omega") {
      cx = omegaX;
      const r = 11;
      const spin = prefersReducedMotion ? 0 : state.t * 0.9;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = spin + (i / 10) * Math.PI * 2;
        const rr = i % 2 === 0 ? r : r * 0.45;
        const px = cx + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    } else {
      cx = worldToScreen(state.candidate.x, maxWorld, layout);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 10.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
      ctx.beginPath();
      ctx.arc(cx, cy, 8.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(240, 240, 250, 0.56)";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText("witness x", layout.left, y - 38);
    ctx.fillStyle = "rgba(123, 247, 255, 0.85)";
    ctx.fillText(`= ${witnessX}`, layout.left + 92, y - 38);

    ctx.fillStyle = "rgba(240, 240, 250, 0.56)";
    ctx.fillText("candidate x*", layout.left, y - 18);
    ctx.fillStyle = ok ? "rgba(116, 255, 171, 0.85)" : "rgba(255, 123, 154, 0.85)";
    const cVal = state.candidate.kind === "omega" ? "Ω" : String(state.candidate.x);
    ctx.fillText(`= ${cVal}`, layout.left + 116, y - 18);

    if (state.allowNonstandard) {
      ctx.fillStyle = "rgba(240, 240, 250, 0.34)";
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillText("click Ω or use the button", axisX1, y + 10);
    }
  }

  function step(dt) {
    const speed = prefersReducedMotion ? 0.35 : 1;
    state.t += dt * speed;

    if (state.mode === "grow" || state.mode === "all") {
      const base = state.mode === "grow" ? 10 : 16;
      const accel = state.mode === "grow" ? 0.015 : 0.02;
      const growth = (base + accel * state.N) * (prefersReducedMotion ? 0.5 : 1);
      state.N = clamp(state.N + growth * dt, 0, 1e9);
    }

    const nInt = Math.max(0, Math.floor(state.N));
    if (nInt !== state.lastNInt) {
      state.lastNInt = nInt;
      if (state.sound) {
        const f = 220 + 220 * (0.2 + 0.8 * Math.sin(Math.log2(nInt + 2) * 2.0));
        audio.blip({ f: clamp(f, 180, 820), type: "sine", gain: 0.25, t: 0.03 });
      }
      updateStatus();
    }
  }

  function pointerPos(ev) {
    const r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  function candidateScreenPos(layout) {
    const nInt = Math.max(0, Math.floor(state.N));
    const witnessX = nInt + 1;
    const maxWorld = worldMax(nInt, witnessX);
    const y = layout.axisY;
    const axisX1 = layout.left + layout.axisW;
    if (state.candidate.kind === "omega") return { x: axisX1 - 8, y, maxWorld };
    return { x: worldToScreen(state.candidate.x, maxWorld, layout), y, maxWorld };
  }

  function omegaHit(px, py, layout) {
    const axisX1 = layout.left + layout.axisW;
    const ox = axisX1 - 8;
    const oy = layout.axisY;
    const dx = px - ox;
    const dy = py - oy;
    return dx * dx + dy * dy < 20 * 20;
  }

  canvas.addEventListener("pointerdown", async (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    state.lastPointerId = ev.pointerId;
    const { x, y } = pointerPos(ev);
    const layout = axisLayout();

    if (state.allowNonstandard && omegaHit(x, y, layout)) {
      setCandidateOmega();
      audio.blip({ f: 880, type: "sine", gain: 0.6, t: 0.08 });
      return;
    }

    const cpos = candidateScreenPos(layout);
    const dx = x - cpos.x;
    const dy = y - cpos.y;
    if (dx * dx + dy * dy < 22 * 22) {
      state.dragging = true;
      return;
    }

    const nearAxis = Math.abs(y - layout.axisY) < 34;
    if (nearAxis) {
      const nInt = Math.max(0, Math.floor(state.N));
      const witnessX = nInt + 1;
      const maxWorld = worldMax(nInt, witnessX);
      const w = screenToWorld(x, maxWorld, layout);
      setCandidateFinite(w);
      if (state.sound) {
        audio.init();
        await audio.ensureRunning();
        audio.blip({ f: 520, type: "triangle", gain: 0.35, t: 0.05 });
      }
    }
  });

  canvas.addEventListener("pointermove", async (ev) => {
    if (!state.dragging) return;
    if (state.lastPointerId !== ev.pointerId) return;
    const { x } = pointerPos(ev);
    const layout = axisLayout();
    const nInt = Math.max(0, Math.floor(state.N));
    const witnessX = nInt + 1;
    const maxWorld = worldMax(nInt, witnessX);
    const w = screenToWorld(x, maxWorld, layout);
    setCandidateFinite(w);
    if (state.sound) {
      audio.init();
      await audio.ensureRunning();
    }
  });

  canvas.addEventListener("pointerup", (ev) => {
    if (state.lastPointerId !== ev.pointerId) return;
    state.dragging = false;
    state.lastPointerId = null;
  });

  el.nRange.addEventListener("input", () => {
    setN(Number(el.nRange.value));
  });

  el.modeFinite.addEventListener("click", () => setMode("finite"));
  el.modeGrow.addEventListener("click", () => setMode("grow"));
  el.modeAll.addEventListener("click", () => setMode("all"));

  el.nonstandard.addEventListener("change", () => {
    state.allowNonstandard = !!el.nonstandard.checked;
    if (!state.allowNonstandard && state.candidate.kind === "omega") {
      state.candidate = { kind: "finite", x: Math.max(0, Math.floor(state.N) + 1) };
    }
    updateStatus();
  });

  el.sound.addEventListener("change", async () => {
    state.sound = !!el.sound.checked;
    if (state.sound) {
      audio.init();
      await audio.ensureRunning();
      audio.blip({ f: 440, type: "sine", gain: 0.35, t: 0.06 });
    }
  });

  el.setCandidateWitness.addEventListener("click", () => {
    const nInt = Math.max(0, Math.floor(state.N));
    setCandidateFinite(nInt + 1);
    audio.blip({ f: 640, type: "triangle", gain: 0.35, t: 0.05 });
  });

  el.setCandidateOmega.addEventListener("click", () => {
    setCandidateOmega();
    audio.blip({ f: 920, type: "sine", gain: 0.6, t: 0.08 });
  });

  el.reset.addEventListener("click", () => {
    state.mode = "finite";
    state.N = 25;
    state.allowNonstandard = false;
    state.candidate = { kind: "finite", x: 10 };
    state.lastNInt = 25;
    el.nonstandard.checked = false;
    el.nRange.disabled = false;
    el.nRange.value = "25";
    setMode("finite");
    updateStatus();
    audio.blip({ f: 330, type: "sine", gain: 0.3, t: 0.06 });
  });

  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    step(dt);
    draw();
    requestAnimationFrame(frame);
  }

  setMode("finite");
  updateStatus();
  requestAnimationFrame(frame);

  window.addEventListener("resize", () => {
    resize();
  });
})();
