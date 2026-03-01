(() => {
  "use strict";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;

  const el = {
    c: document.getElementById("c"),
    ui: document.getElementById("ui"),
    help: document.getElementById("help"),
    btnHelp: document.getElementById("btnHelp"),
    btnShuffle: document.getElementById("btnShuffle"),
    btnUndo: document.getElementById("btnUndo"),
    btnClear: document.getElementById("btnClear"),
    btnSound: document.getElementById("btnSound"),
    btnPalette: document.getElementById("btnPalette"),
    speed: document.getElementById("speed"),
    detail: document.getElementById("detail"),
    threads: document.getElementById("threads"),
    status: document.getElementById("status"),
  };

  /** @type {CanvasRenderingContext2D} */
  const ctx = el.c.getContext("2d", { alpha: false, desynchronized: true });

  const storeKey = "mt:q2r-iln:v1";

  const ratioSet = [
    1,
    9 / 8,
    5 / 4,
    4 / 3,
    3 / 2,
    5 / 3,
    15 / 8,
    2,
  ];

  const palettes = [
    {
      name: "Night",
      map: (a, b, g) => {
        const h = (220 + 70 * b + 25 * g) % 360;
        const s = 54 + 18 * g;
        const l = 14 + 54 * a;
        return hslToRgb(h, s, l);
      },
    },
    {
      name: "Ink",
      map: (a, b, g) => {
        const h = (290 + 120 * a - 40 * g) % 360;
        const s = 45 + 30 * b;
        const l = 10 + 58 * (a * 0.9 + 0.1 * g);
        return hslToRgb(h, s, l);
      },
    },
    {
      name: "Salt",
      map: (a, b, g) => {
        const h = (165 + 80 * g + 10 * b) % 360;
        const s = 20 + 30 * b;
        const l = 12 + 70 * (a * 0.85 + 0.15 * g);
        return hslToRgb(h, s, l);
      },
    },
  ];

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = clamp(s / 100, 0, 1);
    l = clamp(l / 100, 0, 1);
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0,
      g = 0,
      b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255),
    ];
  }

  /** @type {{x:number,y:number,ratio:number,phase:number}[]} */
  let points = [];
  /** @type {{points: any[], settings: any}[]} */
  let history = [];

  const settings = {
    speed: 0.35,
    detail: 0.55,
    threads: 0.65,
    palette: 0,
    sound: false,
  };

  const view = {
    w: 1,
    h: 1,
    dpr: 1,
    buf: document.createElement("canvas"),
    bufCtx: null,
    bufW: 1,
    bufH: 1,
    img: null,
  };
  view.bufCtx = view.buf.getContext("2d", { alpha: false, desynchronized: true });

  const drag = {
    active: false,
    id: -1,
    offsetX: 0,
    offsetY: 0,
  };

  const audio = {
    ctx: null,
    master: null,
    nodes: /** @type {{osc: OscillatorNode, gain: GainNode, pan: StereoPannerNode}[]} */ ([]),
    primed: false,
  };

  function status(msg) {
    el.status.textContent = msg;
    if (!msg) return;
    window.clearTimeout(status._t);
    status._t = window.setTimeout(() => {
      el.status.textContent = "";
    }, 2200);
  }

  function pushHistory() {
    history.push({
      points: points.map((p) => ({ ...p })),
      settings: { ...settings },
    });
    if (history.length > 40) history.shift();
  }

  function undo() {
    const prev = history.pop();
    if (!prev) {
      status("Nothing to undo.");
      return;
    }
    points = prev.points.map((p) => ({ ...p }));
    Object.assign(settings, prev.settings);
    syncUiFromSettings();
    save();
    syncAudioFromPoints();
    status("Undone.");
  }

  function clearAll() {
    pushHistory();
    points = [];
    save();
    syncAudioFromPoints();
    status("Cleared.");
  }

  function shuffle() {
    pushHistory();
    const n = clamp(points.length || 5, 3, 8);
    points = [];
    for (let i = 0; i < n; i++) {
      points.push(makePoint(Math.random(), Math.random(), i));
    }
    save();
    syncAudioFromPoints();
    status("Shuffled.");
  }

  function makePoint(nx, ny, i = 0) {
    const ratio = ratioSet[i % ratioSet.length];
    return {
      x: clamp(nx, 0.06, 0.94),
      y: clamp(ny, 0.06, 0.94),
      ratio,
      phase: Math.random() * TAU,
    };
  }

  function ensureSeed() {
    if (points.length) return;
    points = [
      makePoint(0.32, 0.52, 0),
      makePoint(0.62, 0.40, 3),
      makePoint(0.55, 0.70, 4),
      makePoint(0.78, 0.62, 6),
    ];
  }

  function resize() {
    const rect = el.c.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    view.w = Math.max(1, Math.floor(rect.width));
    view.h = Math.max(1, Math.floor(rect.height));
    view.dpr = dpr;
    el.c.width = Math.floor(view.w * dpr);
    el.c.height = Math.floor(view.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const detail = settings.detail;
    const quality = lerp(0.7, 2.2, detail);
    const targetW = clamp(Math.round((view.w * quality) / 4), 170, 560);
    const targetH = clamp(Math.round((view.h * quality) / 4), 120, 420);
    view.bufW = targetW;
    view.bufH = targetH;
    view.buf.width = targetW;
    view.buf.height = targetH;
    view.img = view.bufCtx.createImageData(targetW, targetH);
  }

  function pointToScreen(p) {
    return { x: p.x * view.w, y: p.y * view.h };
  }

  function screenToNorm(x, y) {
    return { x: x / view.w, y: y / view.h };
  }

  function pickPoint(px, py) {
    const r = 16;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < points.length; i++) {
      const s = pointToScreen(points[i]);
      const d = Math.hypot(px - s.x, py - s.y);
      if (d < r && d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function save() {
    try {
      localStorage.setItem(storeKey, JSON.stringify({ points, settings }));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(storeKey);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data && Array.isArray(data.points)) points = data.points;
      if (data && data.settings) Object.assign(settings, data.settings);
    } catch {
      // ignore
    }
  }

  function syncUiFromSettings() {
    el.speed.value = String(settings.speed);
    el.detail.value = String(settings.detail);
    el.threads.value = String(settings.threads);
    setSoundUi(settings.sound);
  }

  function setSoundUi(on) {
    el.btnSound.setAttribute("aria-pressed", on ? "true" : "false");
    el.btnSound.textContent = on ? "Sound: On" : "Sound: Off";
  }

  function toggleHelp() {
    const visible = el.help.style.display !== "none";
    el.help.style.display = visible ? "none" : "";
    el.btnHelp.setAttribute("aria-expanded", visible ? "false" : "true");
  }

  function cyclePalette() {
    settings.palette = (settings.palette + 1) % palettes.length;
    save();
    status(`Palette: ${palettes[settings.palette].name}`);
  }

  function initAudio() {
    if (audio.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      status("Sound is not available here.");
      return false;
    }
    audio.ctx = new AudioCtx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.0;
    audio.master.connect(audio.ctx.destination);
    audio.primed = true;
    return true;
  }

  function setSound(on) {
    settings.sound = on;
    setSoundUi(on);
    save();
    if (!on) {
      if (audio.master) audio.master.gain.value = 0.0;
      status("Sound off.");
      return;
    }

    if (!initAudio()) {
      settings.sound = false;
      setSoundUi(false);
      return;
    }

    audio.ctx.resume?.().catch(() => {});
    syncAudioFromPoints();
    audio.master.gain.value = 0.55;
    status("Sound on.");
  }

  function syncAudioFromPoints() {
    if (!audio.ctx || !audio.master) return;

    while (audio.nodes.length > points.length) {
      const n = audio.nodes.pop();
      try {
        n.osc.stop();
      } catch {
        // ignore
      }
      try {
        n.osc.disconnect();
        n.gain.disconnect();
        n.pan.disconnect();
      } catch {
        // ignore
      }
    }

    while (audio.nodes.length < points.length) {
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      const pan = audio.ctx.createStereoPanner();
      osc.type = "sine";
      gain.gain.value = 0.0;
      osc.connect(gain);
      gain.connect(pan);
      pan.connect(audio.master);
      osc.start();
      audio.nodes.push({ osc, gain, pan });
    }

    const base = 110;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const n = audio.nodes[i];
      const f = clamp(base * p.ratio, 55, 660);
      n.osc.frequency.setTargetAtTime(f, audio.ctx.currentTime, 0.03);
      const s = pointToScreen(p);
      const panVal = clamp((s.x / view.w) * 2 - 1, -1, 1);
      n.pan.pan.setTargetAtTime(panVal * 0.8, audio.ctx.currentTime, 0.05);
      const level = clamp(0.08 + 0.06 / Math.max(1, points.length - 2), 0.05, 0.11);
      n.gain.gain.setTargetAtTime(settings.sound ? level : 0.0, audio.ctx.currentTime, 0.08);
    }
  }

  function renderField(t) {
    const w = view.bufW;
    const h = view.bufH;
    const img = view.img;
    if (!img) return;
    const data = img.data;

    const n = points.length || 1;
    const palette = palettes[settings.palette];

    const sx = new Float32Array(points.length);
    const sy = new Float32Array(points.length);
    const sr = new Float32Array(points.length);
    const sp = new Float32Array(points.length);
    for (let i = 0; i < points.length; i++) {
      sx[i] = points[i].x * 2 - 1;
      sy[i] = points[i].y * 2 - 1;
      sr[i] = points[i].ratio;
      sp[i] = points[i].phase;
    }

    const speed = lerp(0.15, 1.3, settings.speed);
    const phaseT = t * speed;
    const space = lerp(6.0, 13.0, settings.detail);

    let k = 0;
    for (let y = 0; y < h; y++) {
      const ny = (y / (h - 1)) * 2 - 1;
      for (let x = 0; x < w; x++) {
        const nx = (x / (w - 1)) * 2 - 1;

        let s1 = 0;
        let s2 = 0;
        for (let i = 0; i < sx.length; i++) {
          const dx = nx - sx[i];
          const dy = ny - sy[i];
          const d = Math.sqrt(dx * dx + dy * dy) + 1e-4;
          const ph = phaseT * (0.9 + 0.35 * sr[i]) + space * d + sp[i];
          s1 += Math.sin(ph) / (1 + 0.85 * d);
          s2 += Math.cos(ph * 0.9 + 0.7 * sr[i]) / (1 + 0.9 * d);
        }

        const v = s1 / n;
        const u = s2 / n;
        const a = clamp(0.5 + 0.48 * v, 0, 1);
        const b = clamp(0.5 + 0.48 * u, 0, 1);
        const g = clamp(Math.abs(v - u), 0, 1);
        const [r, gg, bb] = palette.map(a, b, g);

        data[k++] = r;
        data[k++] = gg;
        data[k++] = bb;
        data[k++] = 255;
      }
    }

    view.bufCtx.putImageData(img, 0, 0);
  }

  function drawThreads() {
    const amt = settings.threads;
    if (amt <= 0.01) return;

    const alpha = lerp(0.0, 0.45, amt);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(185, 205, 255, ${alpha})`;

    for (let i = 0; i < points.length; i++) {
      const a = pointToScreen(points[i]);
      for (let j = i + 1; j < points.length; j++) {
        const b = pointToScreen(points[j]);
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.hypot(dx, dy);
        const w = clamp(1 - dist / Math.min(view.w, view.h), 0, 1);
        const r = ratioCloseness(points[i].ratio / points[j].ratio);
        const strength = w * (0.35 + 0.65 * r) * alpha;
        if (strength < 0.02) continue;
        ctx.globalAlpha = strength;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function ratioCloseness(x) {
    const y = x < 1 ? 1 / x : x;
    const candidates = [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3, 2];
    let best = 0;
    for (const c of candidates) {
      const d = Math.abs(Math.log(y / c));
      best = Math.max(best, Math.exp(-4.5 * d));
    }
    return best;
  }

  function drawPoints(t) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const s = pointToScreen(p);
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.9 + p.phase);
      const r = 7 + 3 * pulse;

      ctx.beginPath();
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.arc(s.x, s.y, r + 7, 0, TAU);
      ctx.fill();

      ctx.beginPath();
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.arc(s.x, s.y, r, 0, TAU);
      ctx.fill();

      ctx.fillStyle = "rgba(10,12,20,0.85)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = ratioLabel(p.ratio);
      ctx.fillText(label, s.x, s.y + 22);
    }
    ctx.restore();
  }

  function ratioLabel(r) {
    const known = [
      [1, "1/1"],
      [9 / 8, "9/8"],
      [5 / 4, "5/4"],
      [4 / 3, "4/3"],
      [3 / 2, "3/2"],
      [5 / 3, "5/3"],
      [15 / 8, "15/8"],
      [2, "2/1"],
    ];
    for (const [v, s] of known) if (Math.abs(r - v) < 1e-6) return s;
    return r.toFixed(2);
  }

  function draw(t) {
    ensureSeed();
    renderField(t);

    ctx.clearRect(0, 0, view.w, view.h);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(view.buf, 0, 0, view.w, view.h);

    drawThreads();
    drawPoints(t);

    if (audio.ctx && audio.master) {
      syncAudioFromPoints();
    }
  }

  let last = performance.now();
  let t = 0;
  let acc = 0;

  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    t += dt;
    acc += dt;

    const fpsCap = lerp(24, 60, settings.detail);
    const step = 1 / fpsCap;
    if (acc >= step) {
      draw(t);
      acc = 0;
    }
    requestAnimationFrame(frame);
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    el.c.setPointerCapture?.(e.pointerId);

    const rect = el.c.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const id = pickPoint(px, py);
    if (id >= 0) {
      const s = pointToScreen(points[id]);
      drag.active = true;
      drag.id = id;
      drag.offsetX = px - s.x;
      drag.offsetY = py - s.y;
      pushHistory();
      return;
    }

    if (points.length >= 10) {
      status("Point limit reached.");
      return;
    }
    pushHistory();
    const n = screenToNorm(px, py);
    const p = makePoint(n.x, n.y, points.length);
    points.push(p);
    save();
    syncAudioFromPoints();
  }

  function onPointerMove(e) {
    if (!drag.active) return;
    const rect = el.c.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const n = screenToNorm(px - drag.offsetX, py - drag.offsetY);
    const p = points[drag.id];
    if (!p) return;
    p.x = clamp(n.x, 0.04, 0.96);
    p.y = clamp(n.y, 0.04, 0.96);
    save();
  }

  function onPointerUp() {
    drag.active = false;
    drag.id = -1;
  }

  function bindUi() {
    el.btnHelp.addEventListener("click", toggleHelp);

    el.btnShuffle.addEventListener("click", shuffle);
    el.btnUndo.addEventListener("click", undo);
    el.btnClear.addEventListener("click", clearAll);

    el.btnPalette.addEventListener("click", cyclePalette);

    el.btnSound.addEventListener("click", () => setSound(!settings.sound));

    el.speed.addEventListener("input", () => {
      settings.speed = Number(el.speed.value);
      save();
    });
    el.detail.addEventListener("input", () => {
      settings.detail = Number(el.detail.value);
      resize();
      save();
    });
    el.threads.addEventListener("input", () => {
      settings.threads = Number(el.threads.value);
      save();
    });

    window.addEventListener("keydown", (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      const k = e.key.toLowerCase();
      if (k === "r") shuffle();
      if (k === "c") clearAll();
      if (k === "u") undo();
    });

    el.c.addEventListener("pointerdown", onPointerDown);
    el.c.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }

  function boot() {
    load();
    syncUiFromSettings();
    resize();
    bindUi();
    ensureSeed();
    syncAudioFromPoints();
    requestAnimationFrame(frame);
    status("Ready.");
  }

  window.addEventListener("resize", () => {
    resize();
    syncAudioFromPoints();
  });

  boot();
})();

