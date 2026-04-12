(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement|null} */ (document.querySelector(sel));

  const canvas = /** @type {HTMLCanvasElement} */ ($("#scene"));
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const infoEl = $("#info");
  const trayEl = $("#letterTray");
  const statusEl = $("#status");
  const soundBtn = /** @type {HTMLButtonElement} */ ($("#soundBtn"));
  const shuffleBtn = /** @type {HTMLButtonElement} */ ($("#shuffleBtn"));
  const resetBtn = /** @type {HTMLButtonElement} */ ($("#resetBtn"));
  const motionToggle = /** @type {HTMLInputElement} */ ($("#motionToggle"));

  /** @type {{name:string, upper:string, lower:string, say:string, note:string}[]} */
  const FALLBACK = [
    { name: "alpha", upper: "Α", lower: "α", say: "AL-fa", note: "Often used for angles and the first in a series." },
    { name: "beta", upper: "Β", lower: "β", say: "BAY-ta", note: "Used for coefficients and beta decay." },
    { name: "gamma", upper: "Γ", lower: "γ", say: "GAM-a", note: "Used for rays, functions, and a special constant." },
    { name: "delta", upper: "Δ", lower: "δ", say: "DEL-ta", note: "Used for change, difference, and tiny variations." },
    { name: "epsilon", upper: "Ε", lower: "ε", say: "EP-si-lon", note: "Used for small quantities and error terms." },
    { name: "zeta", upper: "Ζ", lower: "ζ", say: "ZAY-ta", note: "Appears in the zeta function." },
    { name: "eta", upper: "Η", lower: "η", say: "AY-ta", note: "Used for efficiency and viscosity." },
    { name: "theta", upper: "Θ", lower: "θ", say: "THAY-ta", note: "Common for angles." },
    { name: "iota", upper: "Ι", lower: "ι", say: "eye-O-ta", note: "Means a very small amount in everyday English." },
    { name: "kappa", upper: "Κ", lower: "κ", say: "KAP-a", note: "Used for curvature and constants." },
    { name: "lambda", upper: "Λ", lower: "λ", say: "LAM-da", note: "Used for wavelength and eigenvalues." },
    { name: "mu", upper: "Μ", lower: "μ", say: "MYOO", note: "Used for micro, friction, and a population mean." },
    { name: "nu", upper: "Ν", lower: "ν", say: "NEW", note: "Looks like v in many fonts, easy to mix up." },
    { name: "xi", upper: "Ξ", lower: "ξ", say: "KSEE", note: "Shows up in random variables and series." },
    { name: "omicron", upper: "Ο", lower: "ο", say: "OM-i-kron", note: "A small o. Not used as often in formulas." },
    { name: "pi", upper: "Π", lower: "π", say: "PIE", note: "The circle constant." },
    { name: "rho", upper: "Ρ", lower: "ρ", say: "ROH", note: "Used for density and correlation." },
    { name: "sigma", upper: "Σ", lower: "σ", say: "SIG-ma", note: "Used for sums and standard deviation." },
    { name: "tau", upper: "Τ", lower: "τ", say: "TAU", note: "Used for time constants and torque." },
    { name: "upsilon", upper: "Υ", lower: "υ", say: "OOP-si-lon", note: "Not as common, but it shows up in physics." },
    { name: "phi", upper: "Φ", lower: "φ", say: "FIE", note: "Used for angles, golden ratio, and fields." },
    { name: "chi", upper: "Χ", lower: "χ", say: "KAI", note: "Used in chi-squared tests." },
    { name: "psi", upper: "Ψ", lower: "ψ", say: "PSI", note: "Used for wave functions." },
    { name: "omega", upper: "Ω", lower: "ω", say: "oh-MAY-ga", note: "Often used for angular frequency and the last in a series." }
  ];

  const state = {
    w: 1,
    h: 1,
    dpr: 1,
    letters: /** @type {Letter[]} */ ([]),
    selectedId: "",
    draggingId: "",
    dragOffsetX: 0,
    dragOffsetY: 0,
    prevPointerX: 0,
    prevPointerY: 0,
    prevPointerT: 0,
    animate: true,
    reduceMotion: window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    soundOn: false
  };

  class AudioGarden {
    constructor() {
      /** @type {AudioContext|null} */
      this.ctx = null;
      /** @type {GainNode|null} */
      this.master = null;
      this.enabled = false;
    }

    async enable() {
      if (this.enabled) return true;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) throw new Error("AudioContext not supported");
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.12;
        this.master.connect(this.ctx.destination);
        if (this.ctx.state === "suspended") await this.ctx.resume();
        this.enabled = true;
        return true;
      } catch {
        this.enabled = false;
        return false;
      }
    }

    pluck(freq, hue) {
      if (!this.enabled || !this.ctx || !this.master) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((hue - 180) * 2.2, now);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1200, now);
      filter.Q.setValueAtTime(0.6, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.95, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);

      osc.start(now);
      osc.stop(now + 0.24);
    }
  }

  const audio = new AudioGarden();

  /** @typedef {{id:string, name:string, say:string, note:string, upper:string, lower:string, x:number, y:number, vx:number, vy:number, size:number, hue:number, mass:number}} Letter */

  function setStatus(text, timeoutMs = 2400) {
    if (!statusEl) return;
    statusEl.textContent = text;
    if (timeoutMs > 0) {
      window.clearTimeout(setStatus._t);
      setStatus._t = window.setTimeout(() => {
        if (statusEl.textContent === text) statusEl.textContent = "";
      }, timeoutMs);
    }
  }
  setStatus._t = 0;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function pickScale(i, n) {
    const base = 196; // G3
    const steps = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22]; // minor-ish
    const step = steps[i % steps.length];
    const oct = Math.floor(i / steps.length);
    return base * Math.pow(2, (step + 12 * oct) / 12);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  function layoutLetters(letters) {
    const padTop = 170;
    const padBottom = Math.min(170, Math.floor(state.h * 0.22));
    const padSide = 22;
    const left = padSide;
    const right = state.w - padSide;
    const top = padTop;
    const bottom = state.h - padBottom;

    for (const l of letters) {
      l.x = rand(left + 40, right - 40);
      l.y = rand(top + 30, bottom - 30);
      l.vx = rand(-22, 22);
      l.vy = rand(-18, 18);
      l.hue = rand(185, 320);
    }
  }

  function resetWorld() {
    layoutLetters(state.letters);
    state.selectedId = "";
    state.draggingId = "";
    renderInfo(null);
    setStatus("Reset.");
  }

  function shuffleColors() {
    for (const l of state.letters) {
      l.hue = rand(170, 330);
      l.vx += rand(-18, 18);
      l.vy += rand(-14, 14);
    }
    setStatus("Shuffled.");
  }

  function renderInfo(letter) {
    if (!infoEl) return;
    if (!letter) {
      infoEl.innerHTML = `<span class="muted">Pick a letter. Use your mouse, touch, or keyboard.</span>`;
      return;
    }

    const glyph = `${letter.upper} ${letter.lower}`;
    infoEl.innerHTML = `
      <div class="infoRow">
        <span class="glyph">${escapeHtml(glyph)}</span>
        <span class="name">${escapeHtml(cap(letter.name))}</span>
        <span class="say muted">${escapeHtml(letter.say)}</span>
      </div>
      <div class="muted">${escapeHtml(letter.note)}</div>
    `;
  }

  function cap(s) {
    return s ? s[0].toUpperCase() + s.slice(1) : s;
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function buildTray(letters) {
    if (!trayEl) return;
    trayEl.innerHTML = "";

    letters.forEach((l, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pill";
      btn.setAttribute("role", "listitem");
      btn.dataset.id = l.id;
      btn.innerHTML = `
        <div class="pill__glyph">${escapeHtml(`${l.upper}${l.lower}`)}</div>
        <div class="pill__name">${escapeHtml(l.name)}</div>
      `;

      btn.addEventListener("click", async () => {
        selectLetter(l.id, true);
        await maybePluck(l, i);
      });

      btn.addEventListener("keydown", async (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        selectLetter(l.id, true);
        await maybePluck(l, i);
      });

      trayEl.appendChild(btn);
    });
  }

  function selectLetter(id, fromUser = false) {
    state.selectedId = id;
    const l = state.letters.find((x) => x.id === id) || null;
    renderInfo(l);

    if (fromUser && l) {
      setStatus(`${cap(l.name)} selected.`);
    }
  }

  function pointerPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left),
      y: (ev.clientY - rect.top)
    };
  }

  function hitTest(x, y) {
    let best = null;
    let bestD = Infinity;
    for (let i = state.letters.length - 1; i >= 0; i--) {
      const l = state.letters[i];
      const r = l.size * 0.62;
      const dx = x - l.x;
      const dy = y - l.y;
      const d = Math.hypot(dx, dy);
      if (d <= r && d < bestD) {
        best = l;
        bestD = d;
      }
    }
    return best;
  }

  async function maybePluck(letter, i) {
    if (!state.soundOn) return;
    const ok = await audio.enable();
    if (!ok) {
      setStatus("Sound is not available in this browser.", 2800);
      return;
    }
    const f = pickScale(i, state.letters.length);
    audio.pluck(f, letter.hue);
  }

  function toggleSoundUI() {
    if (!soundBtn) return;
    soundBtn.textContent = state.soundOn ? "Sound on" : "Sound off";
    soundBtn.setAttribute("aria-pressed", state.soundOn ? "true" : "false");
  }

  function seedLetters(data) {
    const baseSize = clamp(Math.min(state.w, state.h) * 0.06, 28, 54);
    const letters = data.map((d, i) => {
      const t = i / Math.max(1, data.length - 1);
      return /** @type {Letter} */ ({
        id: d.name,
        name: d.name,
        say: d.say,
        note: d.note,
        upper: d.upper,
        lower: d.lower,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: baseSize * (0.92 + 0.22 * Math.sin(t * Math.PI)),
        hue: 200,
        mass: 1.0 + 0.45 * Math.cos(t * Math.PI)
      });
    });
    state.letters = letters;
    layoutLetters(state.letters);
    buildTray(state.letters);
  }

  function step(dt) {
    if (!state.animate) return;
    const top = 160;
    const bottom = state.h - Math.min(160, Math.floor(state.h * 0.22));
    const left = 14;
    const right = state.w - 14;

    for (const l of state.letters) {
      if (l.id === state.draggingId) continue;

      const cx = state.w * 0.5;
      const cy = state.h * 0.48;
      const ax = (cx - l.x) * 0.012;
      const ay = (cy - l.y) * 0.012;

      l.vx += ax * dt;
      l.vy += ay * dt;

      const damp = 1 - clamp(dt * 0.004, 0, 0.06);
      l.vx *= damp;
      l.vy *= damp;

      l.x += (l.vx * dt) / 16.67;
      l.y += (l.vy * dt) / 16.67;

      const r = l.size * 0.62;
      if (l.x < left + r) { l.x = left + r; l.vx *= -0.75; }
      if (l.x > right - r) { l.x = right - r; l.vx *= -0.75; }
      if (l.y < top + r) { l.y = top + r; l.vy *= -0.78; }
      if (l.y > bottom - r) { l.y = bottom - r; l.vy *= -0.78; }
    }
  }

  function drawBackground(t) {
    const g = ctx.createLinearGradient(0, 0, 0, state.h);
    g.addColorStop(0, "#0b1020");
    g.addColorStop(1, "#101a33");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);

    const tw = state.w;
    const th = state.h;
    const n = 90;
    ctx.save();
    ctx.globalAlpha = 0.14;
    for (let i = 0; i < n; i++) {
      const p = (i * 9973) % 104729;
      const x = (p % 1000) / 1000 * tw;
      const y = ((p / 1000) % 1000) / 1000 * th;
      const r = 0.7 + ((p % 7) * 0.18);
      const twinkle = 0.55 + 0.45 * Math.sin(t * 0.0012 + i);
      ctx.globalAlpha = 0.06 + twinkle * 0.12;
      ctx.fillStyle = i % 3 === 0 ? "#a78bfa" : "#6ee7ff";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLetters() {
    const selected = state.selectedId;
    const dragging = state.draggingId;

    for (const l of state.letters) {
      const isSelected = l.id === selected;
      const isDragging = l.id === dragging;
      const glow = isDragging ? 0.55 : isSelected ? 0.42 : 0.22;

      const shadowR = l.size * 0.95;
      const grad = ctx.createRadialGradient(l.x, l.y, l.size * 0.1, l.x, l.y, shadowR);
      grad.addColorStop(0, `hsla(${l.hue}, 90%, 70%, ${glow})`);
      grad.addColorStop(1, `hsla(${l.hue}, 90%, 50%, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(l.x, l.y, shadowR, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `700 ${l.size}px ui-serif, Georgia, "Times New Roman", serif`;
      ctx.shadowColor = "rgba(0,0,0,.35)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = "rgba(234,240,255,.97)";
      ctx.fillText(l.upper, l.x - l.size * 0.32, l.y);
      ctx.fillStyle = `hsla(${l.hue}, 90%, 70%, .98)`;
      ctx.shadowBlur = 0;
      ctx.fillText(l.lower, l.x + l.size * 0.32, l.y + l.size * 0.02);
      ctx.restore();
    }
  }

  function frame(t) {
    const now = performance.now();
    const dt = Math.min(42, Math.max(0, now - frame._last));
    frame._last = now;

    drawBackground(t);
    step(dt);
    drawLetters();
    requestAnimationFrame(frame);
  }
  frame._last = performance.now();

  function applyMotionPref() {
    const pref = state.reduceMotion ? false : true;
    state.animate = motionToggle ? motionToggle.checked : pref;
  }

  async function init() {
    resize();
    window.addEventListener("resize", () => {
      const before = { w: state.w, h: state.h };
      resize();
      if (Math.abs(state.w - before.w) + Math.abs(state.h - before.h) > 8) {
        layoutLetters(state.letters);
      }
    }, { passive: true });

    if (motionToggle) {
      motionToggle.checked = !state.reduceMotion;
      applyMotionPref();
      motionToggle.addEventListener("change", () => {
        applyMotionPref();
        setStatus(state.animate ? "Motion on." : "Motion off.");
      });
    }

    if (soundBtn) {
      toggleSoundUI();
      soundBtn.addEventListener("click", async () => {
        state.soundOn = !state.soundOn;
        toggleSoundUI();
        if (state.soundOn) {
          const ok = await audio.enable();
          setStatus(ok ? "Sound enabled. Tap letters to pluck notes." : "Sound is not available in this browser.", 2800);
        } else {
          setStatus("Sound off.");
        }
      });
    }

    shuffleBtn?.addEventListener("click", shuffleColors);
    resetBtn?.addEventListener("click", resetWorld);

    const media = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    media?.addEventListener?.("change", (e) => {
      state.reduceMotion = !!e.matches;
      if (motionToggle) motionToggle.checked = !state.reduceMotion;
      applyMotionPref();
    });

    let data = FALLBACK;
    try {
      const res = await fetch("./letters.json", { cache: "no-store" });
      if (res.ok) data = await res.json();
    } catch {
      setStatus("Loaded fallback letter list.");
    }

    seedLetters(data);
    renderInfo(null);

    canvas.addEventListener("pointerdown", async (ev) => {
      const p = pointerPos(ev);
      const hit = hitTest(p.x, p.y);
      if (!hit) return;
      canvas.setPointerCapture(ev.pointerId);
      state.draggingId = hit.id;
      state.dragOffsetX = hit.x - p.x;
      state.dragOffsetY = hit.y - p.y;
      state.prevPointerX = p.x;
      state.prevPointerY = p.y;
      state.prevPointerT = performance.now();

      selectLetter(hit.id, true);
      const i = state.letters.findIndex((x) => x.id === hit.id);
      await maybePluck(hit, Math.max(0, i));
    }, { passive: true });

    canvas.addEventListener("pointermove", (ev) => {
      if (!state.draggingId) return;
      const l = state.letters.find((x) => x.id === state.draggingId);
      if (!l) return;

      const p = pointerPos(ev);
      l.x = p.x + state.dragOffsetX;
      l.y = p.y + state.dragOffsetY;

      const now = performance.now();
      const dt = Math.max(8, now - state.prevPointerT);
      const vx = (p.x - state.prevPointerX) / dt;
      const vy = (p.y - state.prevPointerY) / dt;
      l.vx = clamp(vx * 1400, -520, 520);
      l.vy = clamp(vy * 1400, -520, 520);
      state.prevPointerX = p.x;
      state.prevPointerY = p.y;
      state.prevPointerT = now;
    }, { passive: true });

    function release(ev) {
      if (!state.draggingId) return;
      try { canvas.releasePointerCapture(ev.pointerId); } catch {}
      state.draggingId = "";
    }
    canvas.addEventListener("pointerup", release, { passive: true });
    canvas.addEventListener("pointercancel", release, { passive: true });

    canvas.addEventListener("click", async (ev) => {
      const p = pointerPos(ev);
      const hit = hitTest(p.x, p.y);
      if (!hit) return;
      selectLetter(hit.id, true);
      const i = state.letters.findIndex((x) => x.id === hit.id);
      await maybePluck(hit, Math.max(0, i));
    }, { passive: true });

    setStatus("Tip: turn Sound on, then pluck a few letters.", 3200);
    requestAnimationFrame(frame);
  }

  init();
})();
