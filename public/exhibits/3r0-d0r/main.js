(() => {
  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const els = {
    field: document.getElementById("field"),
    note: document.getElementById("note"),
    soundToggle: document.getElementById("soundToggle"),
    breezeToggle: document.getElementById("breezeToggle"),
    reset: document.getElementById("reset"),
  };

  if (!els.field || !els.note || !els.soundToggle || !els.breezeToggle || !els.reset) return;

  const state = {
    cols: 12,
    rows: 8,
    pointer: { x: 0, y: 0, active: false, id: null },
    breeze: !prefersReducedMotion,
    time: 0,
    lastNow: performance.now(),
    raf: 0,
    doors: [],
    lastHitIdx: -1,
  };

  const clamp01 = (n) => Math.max(0, Math.min(1, n));
  const smoothstep = (t) => t * t * (3 - 2 * t);

  function showNote(text, ms = 1800) {
    els.note.textContent = text;
    els.note.classList.add("is-on");
    window.clearTimeout(showNote._t);
    showNote._t = window.setTimeout(() => els.note.classList.remove("is-on"), ms);
  }

  function doorCountForSize() {
    const rect = els.field.getBoundingClientRect();
    const cell = Math.max(48, Math.min(78, Math.floor(Math.min(rect.width, rect.height) / 8)));

    const cols = Math.max(7, Math.min(18, Math.floor((rect.width - 20) / (cell + 10))));
    const rows = Math.max(6, Math.min(14, Math.floor((rect.height - 20) / (cell + 10))));
    return { cols, rows, cell };
  }

  function buildField() {
    const { cols, rows, cell } = doorCountForSize();
    if (cols === state.cols && rows === state.rows) {
      els.field.style.setProperty("--cell", `${cell}px`);
      return;
    }

    state.cols = cols;
    state.rows = rows;

    els.field.style.setProperty("--cols", String(cols));
    els.field.style.setProperty("--cell", `${cell}px`);

    els.field.innerHTML = "";
    state.doors = [];

    const total = cols * rows;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < total; i++) {
      const b = document.createElement("button");
      b.className = "door";
      b.type = "button";
      b.dataset.i = String(i);
      b.style.setProperty("--open", "0");
      b.setAttribute("aria-label", "Door");

      const panel = document.createElement("span");
      panel.className = "door__panel";
      const knob = document.createElement("span");
      knob.className = "door__knob";
      b.append(panel, knob);

      frag.appendChild(b);
      state.doors.push(b);
    }

    els.field.appendChild(frag);
  }

  const audio = (() => {
    const VOICES = 8;
    const voices = [];
    let ctx = null;
    let master = null;
    let enabled = false;

    const scale = [0, 2, 3, 5, 7, 10]; // minor-ish, open intervals
    const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

    function ensure() {
      if (ctx) return ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;

      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);

      for (let i = 0; i < VOICES; i++) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        const sh = ctx.createWaveShaper();

        o.type = "triangle";
        o.frequency.value = 220;

        sh.curve = makeSoftClipCurve(0.75);
        sh.oversample = "2x";

        g.gain.value = 0.0;

        o.connect(sh);
        sh.connect(g);
        g.connect(master);
        o.start();
        voices.push({ o, g, targetHz: 0, targetGain: 0 });
      }

      return ctx;
    }

    function makeSoftClipCurve(amount) {
      const n = 1024;
      const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        curve[i] = Math.tanh(x * (1 + amount * 8));
      }
      return curve;
    }

    function toggle() {
      const c = ensure();
      if (!c) {
        showNote("No Web Audio support in this browser.");
        return;
      }

      enabled = !enabled;
      els.soundToggle.setAttribute("aria-pressed", enabled ? "true" : "false");
      els.soundToggle.textContent = enabled ? "Sound: on" : "Sound: off";

      if (enabled && c.state === "suspended") {
        c.resume().catch(() => {});
      }

      if (!enabled) {
        master.gain.setTargetAtTime(0.0, c.currentTime, 0.04);
      } else {
        master.gain.setTargetAtTime(0.55, c.currentTime, 0.06);
      }
    }

    function noteForDoor(i) {
      const col = i % state.cols;
      const row = Math.floor(i / state.cols);

      const degree = scale[col % scale.length];
      const base = 48 + (row % 3) * 12; // C-ish across a few octaves
      const color = (Math.floor(col / scale.length) % 2) * 7;
      return base + degree + color;
    }

    function update(top) {
      if (!enabled || !ctx) return;

      const t = ctx.currentTime;
      for (let i = 0; i < voices.length; i++) {
        const v = voices[i];
        const item = top[i];
        if (!item) {
          v.g.gain.setTargetAtTime(0.0, t, 0.05);
          continue;
        }

        const hz = midiToHz(noteForDoor(item.idx));
        const g = item.open;

        v.o.frequency.setTargetAtTime(hz, t, 0.02);
        v.g.gain.setTargetAtTime(0.18 * g, t, 0.05);
      }
    }

    return { toggle, update };
  })();

  function setBreeze(on) {
    state.breeze = !!on && !prefersReducedMotion;
    els.breezeToggle.setAttribute("aria-pressed", state.breeze ? "true" : "false");
    els.breezeToggle.textContent = state.breeze ? "Breeze: on" : "Breeze: off";
  }

  function reset() {
    state.pointer.active = false;
    state.lastHitIdx = -1;
    for (const d of state.doors) d.style.setProperty("--open", "0");
    showNote("Reset.");
  }

  function updatePointerFromEvent(e) {
    const rect = els.field.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    state.pointer.x = x;
    state.pointer.y = y;
  }

  function onPointerDown(e) {
    if (!e.isPrimary) return;
    els.field.setPointerCapture?.(e.pointerId);
    state.pointer.active = true;
    state.pointer.id = e.pointerId;
    updatePointerFromEvent(e);
  }

  function onPointerMove(e) {
    if (!e.isPrimary) return;
    updatePointerFromEvent(e);
    if (e.pointerType === "mouse") state.pointer.active = true;
  }

  function onPointerUp(e) {
    if (state.pointer.id === e.pointerId) {
      state.pointer.active = e.pointerType === "mouse";
      state.pointer.id = null;
    }
  }

  function onPointerLeave(e) {
    if (e.pointerType === "mouse") state.pointer.active = false;
  }

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastNow) / 1000));
    state.lastNow = now;
    state.time += dt;

    const rect = els.field.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    const cols = state.cols;
    const rows = state.rows;
    const total = cols * rows;

    const cellW = w / cols;
    const cellH = h / rows;
    const radius = Math.max(cellW, cellH) * 2.15;

    const px = state.pointer.x;
    const py = state.pointer.y;

    const top = [];
    function consider(idx, open) {
      if (open <= 0.08) return;
      const item = { idx, open };
      if (top.length < 8) {
        top.push(item);
        top.sort((a, b) => b.open - a.open);
        return;
      }
      if (open <= top[top.length - 1].open) return;
      top[top.length - 1] = item;
      top.sort((a, b) => b.open - a.open);
    }

    let hitIdx = -1;
    if (state.pointer.active) {
      const c = Math.floor(px / cellW);
      const r = Math.floor(py / cellH);
      if (c >= 0 && c < cols && r >= 0 && r < rows) hitIdx = r * cols + c;
    }

    for (let i = 0; i < total; i++) {
      const el = state.doors[i];
      if (!el) continue;

      const col = i % cols;
      const row = (i / cols) | 0;
      const cx = (col + 0.5) * cellW;
      const cy = (row + 0.5) * cellH;

      let near = 0;
      if (state.pointer.active) {
        const dx = cx - px;
        const dy = cy - py;
        const d = Math.hypot(dx, dy);
        const t = clamp01(1 - d / radius);
        near = smoothstep(t);
      }

      let wave = 0;
      if (state.breeze) {
        const phase = state.time * 1.25 + col * 0.32 + row * 0.21;
        const a = 0.5 + 0.5 * Math.sin(phase);
        wave = Math.pow(a, 2.2) * 0.56;
      }

      const open = clamp01(Math.max(near, wave));
      el.style.setProperty("--open", open.toFixed(4));

      if (hitIdx === i) {
        el.dataset.hit = "1";
      } else if (el.dataset.hit) {
        el.dataset.hit = "";
      }

      consider(i, open);
    }

    audio.update(top);
    state.raf = requestAnimationFrame(tick);
  }

  function init() {
    buildField();

    const ro = new ResizeObserver(() => buildField());
    ro.observe(els.field);

    els.field.addEventListener("pointerdown", onPointerDown, { passive: true });
    els.field.addEventListener("pointermove", onPointerMove, { passive: true });
    els.field.addEventListener("pointerup", onPointerUp, { passive: true });
    els.field.addEventListener("pointercancel", onPointerUp, { passive: true });
    els.field.addEventListener("pointerleave", onPointerLeave, { passive: true });
    els.field.addEventListener("pointerout", onPointerLeave, { passive: true });
    window.addEventListener("blur", () => (state.pointer.active = false), { passive: true });

    els.soundToggle.addEventListener("click", () => audio.toggle());
    els.breezeToggle.addEventListener("click", () => setBreeze(!state.breeze));
    els.reset.addEventListener("click", () => reset());

    setBreeze(state.breeze);
    if (prefersReducedMotion) showNote("Reduced motion is on. Breeze is off.", 2200);

    cancelAnimationFrame(state.raf);
    state.lastNow = performance.now();
    state.raf = requestAnimationFrame(tick);
  }

  init();
})();
