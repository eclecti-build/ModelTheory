/* Satisfaction Field (cu7-e02). Self-contained, no external deps. */

(() => {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("c"));
  const statusPill = /** @type {HTMLDivElement} */ (
    document.getElementById("statusPill")
  );
  const hint = /** @type {HTMLParagraphElement} */ (document.getElementById("hint"));
  const btnMute = /** @type {HTMLButtonElement} */ (document.getElementById("btnMute"));
  const btnShuffle = /** @type {HTMLButtonElement} */ (
    document.getElementById("btnShuffle")
  );
  const btnClear = /** @type {HTMLButtonElement} */ (document.getElementById("btnClear"));

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  /** @type {{ id: string, x: number, y: number, kind: number, t0: number }[]} */
  let marks = [];
  let selectedId = null;
  let draggingId = null;
  let dragDx = 0;
  let dragDy = 0;
  let lastPointerDown = 0;

  let w = 0;
  let h = 0;
  let dpr = 1;

  const STORAGE_KEY = "cu7-e02.satisfactionField.v1";

  const COLORS = [
    { core: [155, 242, 255], glow: [10, 150, 255] }, // cyan
    { core: [184, 255, 155], glow: [20, 200, 90] }, // green
    { core: [255, 184, 242], glow: [255, 90, 200] }, // pink
  ];

  const BG = {
    a: [7, 10, 18],
    b: [11, 16, 32],
  };

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function mixRGB(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }

  function rgba(rgb, a) {
    return `rgba(${rgb[0] | 0}, ${rgb[1] | 0}, ${rgb[2] | 0}, ${a})`;
  }

  function now() {
    return performance.now();
  }

  function uid() {
    return Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2);
  }

  function toPx(mx, my) {
    return { x: mx * w, y: my * h };
  }

  function toNorm(px, py) {
    return { x: clamp01(px / w), y: clamp01(py / h) };
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function findMarkAt(px, py) {
    const hitR = 18 * dpr;
    let best = null;
    let bestD = hitR * hitR;
    for (const m of marks) {
      const p = toPx(m.x, m.y);
      const d = dist2(px, py, p.x, p.y);
      if (d <= bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  function save() {
    try {
      const payload = {
        marks: marks.map((m) => ({ id: m.id, x: m.x, y: m.y, kind: m.kind, t0: m.t0 })),
        muted: audio.muted,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.marks)) {
        marks = parsed.marks
          .slice(0, 48)
          .filter((m) => m && typeof m.x === "number" && typeof m.y === "number")
          .map((m) => ({
            id: typeof m.id === "string" ? m.id : uid(),
            x: clamp01(m.x),
            y: clamp01(m.y),
            kind: (m.kind | 0) % 3,
            t0: typeof m.t0 === "number" ? m.t0 : now(),
          }));
      }
      if (typeof parsed?.muted === "boolean") audio.setMuted(parsed.muted);
    } catch {
      // ignore
    }
  }

  function setStatus(text) {
    statusPill.textContent = text;
  }

  function setHint(text) {
    hint.textContent = text;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    w = Math.max(1, Math.floor(rect.width * dpr));
    h = Math.max(1, Math.floor(rect.height * dpr));
    canvas.width = w;
    canvas.height = h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }

  function bgFill(t) {
    const tt = 0.5 + 0.5 * Math.sin(t * 0.00015);
    const c = mixRGB(BG.a, BG.b, 0.22 + 0.12 * tt);
    ctx.fillStyle = rgba(c, 1);
    ctx.fillRect(0, 0, w, h);
  }

  function fieldValueAt(px, py, t) {
    let e = 0;
    let a = 0,
      b = 0,
      c = 0;

    for (const m of marks) {
      const p = toPx(m.x, m.y);
      const dx = px - p.x;
      const dy = py - p.y;
      const r2 = dx * dx + dy * dy + 80 * dpr;
      const wgt = 1 / r2;
      e += wgt;
      if (m.kind === 0) a += wgt;
      else if (m.kind === 1) b += wgt;
      else c += wgt;
    }

    const wobble = 0.03 * Math.sin((px + py) * 0.004 + t * 0.0012);
    e = Math.min(1, e * (2200 * dpr) + wobble);
    const s = a + b + c + 1e-9;
    return {
      e,
      mix: [a / s, b / s, c / s],
    };
  }

  function drawField(t) {
    const step = Math.max(10, Math.floor(Math.min(w, h) / 68));
    const pad = step * 2;

    for (let y = -pad; y <= h + pad; y += step) {
      for (let x = -pad; x <= w + pad; x += step) {
        const v = fieldValueAt(x, y, t);
        const e = v.e;
        if (e < 0.02) continue;

        const m = v.mix;
        const ra = COLORS[0].glow;
        const rb = COLORS[1].glow;
        const rc = COLORS[2].glow;
        const col = [
          ra[0] * m[0] + rb[0] * m[1] + rc[0] * m[2],
          ra[1] * m[0] + rb[1] * m[1] + rc[1] * m[2],
          ra[2] * m[0] + rb[2] * m[1] + rc[2] * m[2],
        ];

        const a = 0.22 * Math.pow(e, 1.25);
        ctx.fillStyle = rgba(col, a);
        ctx.fillRect(x, y, step + 1, step + 1);
      }
    }

    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = "rgba(255,255,255,0.02)";
    for (let i = 0; i < 2; i++) {
      const rx = (0.12 + 0.76 * Math.random()) * w;
      const ry = (0.12 + 0.76 * Math.random()) * h;
      ctx.beginPath();
      ctx.arc(rx, ry, (50 + 120 * Math.random()) * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function drawMarkShape(kind, x, y, r) {
    ctx.beginPath();
    if (kind === 0) {
      ctx.arc(x, y, r, 0, Math.PI * 2);
    } else if (kind === 1) {
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.92, y + r * 0.78);
      ctx.lineTo(x - r * 0.92, y + r * 0.78);
      ctx.closePath();
    } else {
      const rr = r * 0.95;
      const rad = r * 0.36;
      ctx.moveTo(x - rr + rad, y - rr);
      ctx.arcTo(x + rr, y - rr, x + rr, y + rr, rad);
      ctx.arcTo(x + rr, y + rr, x - rr, y + rr, rad);
      ctx.arcTo(x - rr, y + rr, x - rr, y - rr, rad);
      ctx.arcTo(x - rr, y - rr, x + rr, y - rr, rad);
      ctx.closePath();
    }
  }

  function drawMarks(t) {
    for (const m of marks) {
      const p = toPx(m.x, m.y);
      const k = COLORS[m.kind];
      const age = Math.min(1, (t - m.t0) / 900);
      const r = (9 + 7 * age) * dpr;
      const pulse = 1 + 0.08 * Math.sin(t * 0.004 + (m.kind + 1) * 1.7);

      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.shadowBlur = 22 * dpr;
      ctx.shadowColor = rgba(k.glow, 0.85);
      ctx.fillStyle = rgba(k.glow, 0.08);
      drawMarkShape(m.kind, p.x, p.y, r * 2.1 * pulse);
      ctx.fill();
      ctx.restore();

      const isSel = m.id === selectedId;
      ctx.lineWidth = (isSel ? 2.2 : 1.4) * dpr;
      ctx.strokeStyle = rgba(k.core, isSel ? 0.95 : 0.65);
      ctx.fillStyle = rgba(k.core, 0.16);
      drawMarkShape(m.kind, p.x, p.y, r * pulse);
      ctx.fill();
      ctx.stroke();

      if (isSel) {
        ctx.lineWidth = 1 * dpr;
        ctx.strokeStyle = "rgba(233,238,252,0.35)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 1.7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawVignette(t) {
    const g = ctx.createRadialGradient(
      w * 0.5,
      h * 0.55,
      0,
      w * 0.5,
      h * 0.55,
      Math.max(w, h) * 0.72
    );
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const shimmer = 0.014 + 0.008 * (0.5 + 0.5 * Math.sin(t * 0.0005));
    ctx.globalAlpha = shimmer;
    ctx.fillStyle = "rgba(255,255,255,1)";
    for (let i = 0; i < 120; i++) {
      const x = (Math.random() * w) | 0;
      const y = (Math.random() * h) | 0;
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  function step(t) {
    bgFill(t);
    drawField(t);
    drawMarks(t);
    drawVignette(t);

    audio.update(t, marks);

    requestAnimationFrame(step);
  }

  function addMark(nx, ny, kind) {
    if (marks.length >= 48) {
      setStatus("Too many marks");
      return;
    }
    const m = { id: uid(), x: clamp01(nx), y: clamp01(ny), kind: kind % 3, t0: now() };
    marks = marks.concat([m]);
    selectedId = m.id;
    setStatus("Placed");
    save();
  }

  function shuffle() {
    const t = now();
    const next = marks.map((m, i) => {
      const a = (i * 0.9 + 0.3) % (Math.PI * 2);
      const r = 0.18 + 0.22 * (i % 7) / 6;
      const nx = clamp01(0.5 + Math.cos(a) * r + (Math.random() - 0.5) * 0.08);
      const ny = clamp01(0.52 + Math.sin(a) * r + (Math.random() - 0.5) * 0.08);
      return { ...m, x: nx, y: ny, t0: t };
    });
    marks = next;
    setStatus("Shuffled");
    save();
  }

  function clearAll() {
    marks = [];
    selectedId = null;
    draggingId = null;
    setStatus("Cleared");
    save();
  }

  function deleteSelected() {
    if (!selectedId) return;
    const before = marks.length;
    marks = marks.filter((m) => m.id !== selectedId);
    if (marks.length !== before) {
      setStatus("Deleted");
      selectedId = marks.length ? marks[marks.length - 1].id : null;
      save();
    }
  }

  function kindName(k) {
    if (k === 0) return "Round";
    if (k === 1) return "Sharp";
    return "Square";
  }

  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) * dpr;
    const py = (e.clientY - rect.top) * dpr;
    return { px, py };
  }

  function onPointerDown(e) {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const { px, py } = pointerPos(e);
    const hit = findMarkAt(px, py);
    lastPointerDown = now();

    audio.ensureStarted();

    if (hit) {
      selectedId = hit.id;
      draggingId = hit.id;
      const p = toPx(hit.x, hit.y);
      dragDx = px - p.x;
      dragDy = py - p.y;
      setStatus("Selected");
      setHint(`Selected: ${kindName(hit.kind)} mark`);
      save();
      return;
    }

    const { x: nx, y: ny } = toNorm(px, py);
    const k = e.shiftKey ? 1 : 0;
    const kind = (k + (marks.length % 3)) % 3;
    addMark(nx, ny, kind);
    setHint("Click to place a mark. Drag to move. Press M to mute.");
  }

  function onPointerMove(e) {
    if (!draggingId) return;
    const { px, py } = pointerPos(e);
    const m = marks.find((mm) => mm.id === draggingId);
    if (!m) return;
    const n = toNorm(px - dragDx, py - dragDy);
    m.x = n.x;
    m.y = n.y;
    setStatus("Moving");
    save();
  }

  function onPointerUp(e) {
    if (draggingId) {
      setStatus("Set");
    }
    draggingId = null;

    const t = now();
    if (t - lastPointerDown < 280) {
      // tap, leave selection as is
    }
  }

  function onKeyDown(e) {
    if (e.key === "m" || e.key === "M") {
      audio.setMuted(!audio.muted);
      updateMuteLabel();
      setStatus(audio.muted ? "Muted" : "Unmuted");
      save();
      return;
    }
    if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      deleteSelected();
      return;
    }
    if (e.key === "Escape") {
      selectedId = null;
      draggingId = null;
      setStatus("Ready");
      save();
      return;
    }
    if (e.key === "1" || e.key === "2" || e.key === "3") {
      if (!selectedId) return;
      const m = marks.find((mm) => mm.id === selectedId);
      if (!m) return;
      m.kind = (parseInt(e.key, 10) - 1) % 3;
      m.t0 = now();
      setStatus("Changed");
      setHint(`Selected: ${kindName(m.kind)} mark`);
      save();
    }
  }

  function updateMuteLabel() {
    btnMute.textContent = audio.muted ? "Unmute" : "Mute";
  }

  function bindUI() {
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("pointercancel", onPointerUp, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", () => {
      resize();
      setStatus("Resized");
    });

    btnMute.addEventListener("click", () => {
      audio.ensureStarted();
      audio.setMuted(!audio.muted);
      updateMuteLabel();
      setStatus(audio.muted ? "Muted" : "Unmuted");
      save();
    });

    btnShuffle.addEventListener("click", () => {
      audio.ensureStarted();
      if (!marks.length) {
        // seed with a few marks
        const n = 9;
        const t = now();
        const seeded = [];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const r = 0.18 + 0.14 * Math.sin(i * 1.3);
          seeded.push({
            id: uid(),
            x: clamp01(0.5 + Math.cos(a) * r),
            y: clamp01(0.52 + Math.sin(a) * r),
            kind: i % 3,
            t0: t,
          });
        }
        marks = seeded;
      }
      shuffle();
      selectedId = marks.length ? marks[0].id : null;
    });

    btnClear.addEventListener("click", () => {
      clearAll();
      setHint("Click to place a mark. Drag to move. Press M to mute.");
    });
  }

  class AudioField {
    constructor() {
      /** @type {AudioContext | null} */
      this.ctx = null;
      /** @type {GainNode | null} */
      this.master = null;
      /** @type {DynamicsCompressorNode | null} */
      this.comp = null;
      /** @type {{ osc: OscillatorNode, gain: GainNode, kind: number, id: string }[]} */
      this.voices = [];
      this.muted = false;
      this.started = false;
      this.supported = !!window.AudioContext || !!window.webkitAudioContext;
    }

    ensureStarted() {
      if (this.started || !this.supported) return;
      this.started = true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC({ latencyHint: "interactive" });
        this.comp = this.ctx.createDynamicsCompressor();
        this.comp.threshold.value = -20;
        this.comp.knee.value = 14;
        this.comp.ratio.value = 4;
        this.comp.attack.value = 0.01;
        this.comp.release.value = 0.18;

        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.23;

        this.comp.connect(this.master);
        this.master.connect(this.ctx.destination);

        setStatus("Audio on");
      } catch {
        setStatus("Audio unavailable");
      }
    }

    setMuted(v) {
      this.muted = !!v;
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.23;
    }

    voiceFor(id, kind) {
      const v = this.voices.find((vv) => vv.id === id);
      if (v) return v;
      if (!this.ctx || !this.comp) return null;
      if (this.voices.length >= 10) return null;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      osc.type = kind === 2 ? "triangle" : kind === 1 ? "sine" : "sine";
      osc.frequency.value = 220;
      osc.connect(gain);
      gain.connect(this.comp);
      osc.start();

      const nv = { osc, gain, kind, id };
      this.voices.push(nv);
      return nv;
    }

    dropMissing(ids) {
      if (!this.ctx) return;
      const keep = new Set(ids);
      const next = [];
      for (const v of this.voices) {
        if (keep.has(v.id)) next.push(v);
        else {
          try {
            v.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
            v.osc.stop(this.ctx.currentTime + 0.06);
          } catch {
            // ignore
          }
        }
      }
      this.voices = next;
    }

    update(t, marksNow) {
      if (!this.ctx || !this.master || !this.comp) return;

      const ids = marksNow.slice(0, 10).map((m) => m.id);
      this.dropMissing(ids);

      const base = [174.61, 220.0, 261.63]; // F3, A3, C4
      const ct = this.ctx.currentTime;

      for (const m of marksNow.slice(0, 10)) {
        const v = this.voiceFor(m.id, m.kind);
        if (!v) continue;

        const x = m.x;
        const y = m.y;
        const drift = 1 + 0.008 * Math.sin(t * 0.003 + m.kind * 1.3);
        const f = base[m.kind] * (0.72 + x * 0.86) * (1.06 - y * 0.42) * drift;
        const amp = 0.018 + 0.028 * (1 - y) * (0.5 + 0.5 * Math.sin(t * 0.002 + x * 8));

        v.osc.frequency.setTargetAtTime(f, ct, 0.02);
        v.gain.gain.setTargetAtTime(this.muted ? 0 : amp, ct, 0.03);
      }
    }
  }

  const audio = new AudioField();

  function init() {
    resize();
    bindUI();
    load();
    updateMuteLabel();

    if (!audio.supported) {
      setStatus("No audio");
      setHint("Click to place a mark. Drag to move.");
      btnMute.disabled = true;
      btnMute.title = "Audio is not available here";
    } else {
      setStatus("Ready");
    }

    requestAnimationFrame(step);
  }

  init();
})();

