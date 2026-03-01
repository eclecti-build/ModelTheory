(() => {
  const $ = (sel) => /** @type {HTMLElement|null} */ (document.querySelector(sel));

  const canvas = /** @type {HTMLCanvasElement|null} */ ($("#c"));
  const fallback = $("#fallback");
  if (!canvas) return;
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) {
    if (fallback) fallback.hidden = false;
    return;
  }

  /** @typedef {{x:number,y:number,vx:number,vy:number,h:number}} Particle */
  /** @typedef {{x:number,y:number,r:number}} Anchor */

  const ui = {
    seq: /** @type {HTMLInputElement} */ ($("#seq")),
    count: /** @type {HTMLInputElement} */ ($("#count")),
    anchors: /** @type {HTMLInputElement} */ ($("#anchors")),
    wind: /** @type {HTMLInputElement} */ ($("#wind")),
    trails: /** @type {HTMLInputElement} */ ($("#trails")),
    countVal: $("#countVal"),
    anchorsVal: $("#anchorsVal"),
    windVal: $("#windVal"),
    trailsVal: $("#trailsVal"),
    btnPause: /** @type {HTMLButtonElement} */ ($("#btnPause")),
    btnReseed: /** @type {HTMLButtonElement} */ ($("#btnReseed")),
    btnAudio: /** @type {HTMLButtonElement} */ ($("#btnAudio")),
    btnHelp: /** @type {HTMLButtonElement} */ ($("#btnHelp")),
    help: $("#help"),
  };

  const SETTINGS_KEY = "lu8-vu7:settings";

  /** @type {{seq:string,count:number,anchors:number,wind:number,trails:number,seed:number}} */
  let settings = {
    seq: "∀∃∀¬∃",
    count: 720,
    anchors: 7,
    wind: 42,
    trails: 78,
    seed: Date.now() >>> 0,
  };

  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        settings = {
          ...settings,
          ...parsed,
          seed: Number.isFinite(parsed.seed) ? (parsed.seed >>> 0) : settings.seed,
        };
      }
    }
  } catch {
    // ignore
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pickHue(rng) {
    // bias into cool colors with occasional warm flare
    const u = rng();
    if (u < 0.85) return 185 + 80 * rng();
    return 320 + 40 * rng();
  }

  function parseSequence(raw) {
    const s = String(raw || "");
    /** @type {Array<{op:"forall"|"exists", invert:boolean}>} */
    const ops = [];
    let invertNext = false;
    for (const ch of s) {
      if (ch === " " || ch === "\n" || ch === "\t") continue;
      if (ch === "¬") {
        invertNext = !invertNext;
        continue;
      }
      if (ch !== "∀" && ch !== "∃") continue;
      ops.push({ op: ch === "∀" ? "forall" : "exists", invert: invertNext });
      invertNext = false;
      if (ops.length >= 64) break;
    }
    return ops.length ? ops : [{ op: "forall", invert: false }];
  }

  let ops = parseSequence(settings.seq);

  /** @type {Particle[]} */
  let particles = [];
  /** @type {Anchor[]} */
  let anchors = [];
  let rng = mulberry32(settings.seed ^ hash32(settings.seq));

  let w = 1;
  let h = 1;
  let dpr = 1;

  const pointer = {
    down: false,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    t: 0,
  };

  let paused = false;

  /** @type {AudioContext|null} */
  let audioCtx = null;
  /** @type {{master:GainNode, osc1:OscillatorNode, osc2:OscillatorNode, filt:BiquadFilterNode, lfo:OscillatorNode, lfoGain:GainNode}|null} */
  let audio = null;
  let audioOn = false;

  function setValueText(el, v) {
    if (!el) return;
    el.textContent = String(v);
  }

  function syncUIFromSettings() {
    if (ui.seq) ui.seq.value = settings.seq;
    if (ui.count) ui.count.value = String(settings.count);
    if (ui.anchors) ui.anchors.value = String(settings.anchors);
    if (ui.wind) ui.wind.value = String(settings.wind);
    if (ui.trails) ui.trails.value = String(settings.trails);

    setValueText(ui.countVal, settings.count);
    setValueText(ui.anchorsVal, settings.anchors);
    setValueText(ui.windVal, settings.wind);
    setValueText(ui.trailsVal, settings.trails);
  }

  let saveTimer = 0;
  function scheduleSave() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      } catch {
        // ignore
      }
    }, 200);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function reseed(explicitSeed) {
    settings.seed = Number.isFinite(explicitSeed) ? (explicitSeed >>> 0) : ((Date.now() >>> 0) ^ (Math.random() * 1e9) >>> 0);
    rng = mulberry32(settings.seed ^ hash32(settings.seq));
    buildAnchors();
    buildParticles();
    scheduleSave();
  }

  function buildAnchors() {
    anchors = [];
    const n = clamp(settings.anchors | 0, 2, 64);
    const cx = w * 0.52;
    const cy = h * 0.55;
    const rad = Math.min(w, h) * (0.16 + 0.12 * rng());
    const jitter = Math.min(w, h) * 0.06;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = rad * (0.7 + 0.6 * rng());
      anchors.push({
        x: cx + Math.cos(a) * r + (rng() - 0.5) * jitter,
        y: cy + Math.sin(a) * r + (rng() - 0.5) * jitter,
        r: 3 + 9 * rng(),
      });
    }
  }

  function buildParticles() {
    const n = clamp(settings.count | 0, 60, 4000);
    particles = new Array(n);
    const cx = w * 0.5;
    const cy = h * 0.55;
    const spread = Math.min(w, h) * 0.42;
    for (let i = 0; i < n; i++) {
      const ang = rng() * Math.PI * 2;
      const rr = spread * Math.sqrt(rng());
      particles[i] = {
        x: cx + Math.cos(ang) * rr,
        y: cy + Math.sin(ang) * rr,
        vx: (rng() - 0.5) * 0.9,
        vy: (rng() - 0.5) * 0.9,
        h: pickHue(rng),
      };
    }
  }

  function globalCenter() {
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < anchors.length; i++) {
      sx += anchors[i].x;
      sy += anchors[i].y;
    }
    const inv = anchors.length ? 1 / anchors.length : 1;
    return { x: sx * inv, y: sy * inv };
  }

  function nearestAnchor(px, py) {
    let best = anchors[0];
    let bestD = Infinity;
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const dx = a.x - px;
      const dy = a.y - py;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    return best;
  }

  function ensureAudio() {
    if (audioCtx && audio) return true;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      audioCtx = null;
      audio = null;
      return false;
    }

    const master = audioCtx.createGain();
    master.gain.value = 0;
    master.connect(audioCtx.destination);

    const filt = audioCtx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.value = 240;
    filt.Q.value = 4;
    filt.connect(master);

    const osc1 = audioCtx.createOscillator();
    osc1.type = "triangle";
    osc1.frequency.value = 180;
    osc1.connect(filt);

    const osc2 = audioCtx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.value = 90;
    osc2.connect(filt);

    const lfo = audioCtx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.18;
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 30;
    lfo.connect(lfoGain);
    lfoGain.connect(filt.frequency);

    osc1.start();
    osc2.start();
    lfo.start();

    audio = { master, osc1, osc2, filt, lfo, lfoGain };
    return true;
  }

  function setAudio(on) {
    audioOn = !!on;
    if (!ui.btnAudio) return;
    ui.btnAudio.setAttribute("aria-pressed", audioOn ? "true" : "false");
    ui.btnAudio.textContent = audioOn ? "Audio on" : "Audio off";

    if (!audioOn) {
      if (audioCtx && audio) {
        audio.master.gain.setTargetAtTime(0, audioCtx.currentTime, 0.03);
      }
      return;
    }

    if (!ensureAudio()) {
      audioOn = false;
      ui.btnAudio.setAttribute("aria-pressed", "false");
      ui.btnAudio.textContent = "Audio off";
      return;
    }

    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  }

  function setPaused(next) {
    paused = !!next;
    if (ui.btnPause) {
      ui.btnPause.setAttribute("aria-pressed", paused ? "true" : "false");
      ui.btnPause.textContent = paused ? "Resume" : "Pause";
    }
  }

  function toggleHelp() {
    if (!ui.help || !ui.btnHelp) return;
    const open = ui.help.hidden;
    ui.help.hidden = !open;
    ui.btnHelp.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function applyForces(p, t) {
    const base = (settings.wind / 100) * 0.9;
    let fx = 0;
    let fy = 0;

    // pointer stirring
    if (pointer.down) {
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const d2 = dx * dx + dy * dy + 20;
      const s = (1200 / d2) * base;
      const vx = pointer.x - pointer.px;
      const vy = pointer.y - pointer.py;
      fx += (-dx * s) + vx * 0.02;
      fy += (-dy * s) + vy * 0.02;
    }

    // gentle curl noise (no deps)
    const n1 = Math.sin((p.y * 0.006) + t * 0.0007) + Math.cos((p.x * 0.004) - t * 0.0005);
    const n2 = Math.cos((p.y * 0.005) - t * 0.0006) - Math.sin((p.x * 0.006) + t * 0.0008);
    fx += n1 * 0.12 * base;
    fy += n2 * 0.12 * base;

    const center = globalCenter();

    for (let i = 0; i < ops.length; i++) {
      const rule = ops[i];
      const k = base * (0.55 + 0.18 * i);
      let tx = 0;
      let ty = 0;

      if (rule.op === "forall") {
        tx = center.x;
        ty = center.y;
      } else {
        const a = nearestAnchor(p.x, p.y);
        tx = a.x;
        ty = a.y;
      }

      let dx = tx - p.x;
      let dy = ty - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      dx /= dist;
      dy /= dist;

      const falloff = 1 / (1 + dist * 0.012);
      const s = k * falloff;

      const dir = rule.invert ? -1 : 1;
      fx += dx * s * dir;
      fy += dy * s * dir;
    }

    return { fx, fy };
  }

  function step(t) {
    if (paused) return;

    const trails = clamp(settings.trails / 100, 0, 1);
    const fade = 0.08 + (1 - trails) * 0.6;
    ctx.fillStyle = `rgba(7, 7, 10, ${fade})`;
    ctx.fillRect(0, 0, w, h);

    // anchors
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const r = a.r;
      const g = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, r * 3.4);
      g.addColorStop(0, "rgba(154, 252, 255, 0.22)");
      g.addColorStop(0.35, "rgba(202, 166, 255, 0.10)");
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(a.x, a.y, r * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    let energy = 0;
    const maxSpeed = 5.4;
    const drag = 0.985 - (settings.wind / 100) * 0.02;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const f = applyForces(p, t);
      p.vx = (p.vx + f.fx) * drag;
      p.vy = (p.vy + f.fy) * drag;

      // cap speed softly
      const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy) + 1e-6;
      if (sp > maxSpeed) {
        const m = maxSpeed / sp;
        p.vx *= m;
        p.vy *= m;
      }

      p.x += p.vx;
      p.y += p.vy;

      // soft bounds
      if (p.x < -30) p.x = w + 30;
      if (p.x > w + 30) p.x = -30;
      if (p.y < -30) p.y = h + 30;
      if (p.y > h + 30) p.y = -30;

      energy += sp;

      // draw
      const alpha = 0.06 + 0.16 * (sp / maxSpeed);
      ctx.fillStyle = `hsla(${p.h}, 95%, 70%, ${alpha})`;
      ctx.fillRect(p.x, p.y, 1.2, 1.2);
    }

    energy /= Math.max(1, particles.length);

    if (audioOn && audioCtx && audio) {
      const now = audioCtx.currentTime;
      const forallCount = ops.reduce((acc, r) => acc + (r.op === "forall" ? 1 : 0), 0);
      const existsCount = ops.length - forallCount;
      const bias = ops.length ? (existsCount - forallCount) / ops.length : 0;
      const e = clamp(energy / maxSpeed, 0, 1);
      const targetFreq = 110 + 820 * (0.2 + 0.8 * e) + 60 * bias;
      const targetQ = 2.5 + 10 * Math.abs(bias);
      const targetGain = clamp(e * 0.12, 0, 0.22);
      const detune = 0.997 + 0.012 * Math.sin(t * 0.0006);

      audio.filt.frequency.setTargetAtTime(targetFreq, now, 0.05);
      audio.filt.Q.setTargetAtTime(targetQ, now, 0.1);
      audio.osc1.frequency.setTargetAtTime(targetFreq * detune, now, 0.08);
      audio.osc2.frequency.setTargetAtTime(targetFreq * 0.5, now, 0.12);
      audio.master.gain.setTargetAtTime(targetGain, now, 0.08);
      audio.lfo.frequency.setTargetAtTime(0.12 + 0.35 * e, now, 0.2);
      audio.lfoGain.gain.setTargetAtTime(20 + 70 * e, now, 0.2);
    }
  }

  function frame(t) {
    step(t);
    requestAnimationFrame(frame);
  }

  function initBackground() {
    ctx.fillStyle = "rgb(7,7,10)";
    ctx.fillRect(0, 0, w, h);
  }

  function applySettingsFromUI() {
    if (ui.seq) settings.seq = ui.seq.value;
    if (ui.count) settings.count = clamp(parseInt(ui.count.value, 10) || settings.count, 60, 4000);
    if (ui.anchors) settings.anchors = clamp(parseInt(ui.anchors.value, 10) || settings.anchors, 2, 64);
    if (ui.wind) settings.wind = clamp(parseInt(ui.wind.value, 10) || settings.wind, 0, 100);
    if (ui.trails) settings.trails = clamp(parseInt(ui.trails.value, 10) || settings.trails, 0, 100);

    ops = parseSequence(settings.seq);
    setValueText(ui.countVal, settings.count);
    setValueText(ui.anchorsVal, settings.anchors);
    setValueText(ui.windVal, settings.wind);
    setValueText(ui.trailsVal, settings.trails);

    // rebuild counts only when needed
    if (anchors.length !== settings.anchors) buildAnchors();
    if (particles.length !== settings.count) buildParticles();

    scheduleSave();
  }

  function bindUI() {
    const onInput = () => applySettingsFromUI();
    ui.seq?.addEventListener("input", onInput);
    ui.count?.addEventListener("input", onInput);
    ui.anchors?.addEventListener("input", onInput);
    ui.wind?.addEventListener("input", onInput);
    ui.trails?.addEventListener("input", onInput);

    ui.btnPause?.addEventListener("click", () => setPaused(!paused));
    ui.btnReseed?.addEventListener("click", () => reseed());
    ui.btnAudio?.addEventListener("click", () => setAudio(!audioOn));
    ui.btnHelp?.addEventListener("click", () => toggleHelp());

    window.addEventListener("keydown", (e) => {
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        setPaused(!paused);
        return;
      }
      if (e.key === "r" || e.key === "R") {
        reseed();
        return;
      }
      if (e.key === "a" || e.key === "A") {
        setAudio(!audioOn);
        return;
      }
      if (e.key === "h" || e.key === "H" || e.key === "?") {
        toggleHelp();
      }
    });

    const pos = (ev) => {
      const rect = canvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    };

    canvas.addEventListener("pointerdown", (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      const p = pos(ev);
      pointer.down = true;
      pointer.px = pointer.x = p.x;
      pointer.py = pointer.y = p.y;
      pointer.t = performance.now();
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    });

    canvas.addEventListener("pointermove", (ev) => {
      const p = pos(ev);
      pointer.px = pointer.x;
      pointer.py = pointer.y;
      pointer.x = p.x;
      pointer.y = p.y;
      pointer.t = performance.now();
    });

    const end = () => {
      pointer.down = false;
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("pointerleave", end);
  }

  function boot() {
    syncUIFromSettings();
    resize();
    buildAnchors();
    buildParticles();
    initBackground();
    bindUI();
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", () => {
    resize();
    initBackground();
  });

  // first paint
  boot();
})();
