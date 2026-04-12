(() => {
  const STORAGE_KEY = "a1v-lum:v2:lanterns";

  const sky = document.getElementById("sky");
  const gLanterns = document.getElementById("lanterns");
  const gLinks = document.getElementById("links");
  const statusEl = document.getElementById("status");
  const btnSound = document.getElementById("toggleSound");
  const btnReset = document.getElementById("reset");

  const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = {
    w: 0,
    h: 0,
    lastT: performance.now(),
    frame: 0,
    audio: null,
    muted: true,
    ready: false,
    slow: prefersReducedMotion,
    lanterns: [],
  };

  const scale = [
    261.63, // C4
    293.66, // D4
    329.63, // E4
    392.0, // G4
    440.0, // A4
    523.25, // C5
    587.33, // D5
    659.25, // E5
  ];

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function setStatus(t) {
    statusEl.textContent = t;
  }

  function svgEl(name) {
    return document.createElementNS("http://www.w3.org/2000/svg", name);
  }

  function resize() {
    state.w = Math.max(1, Math.floor(innerWidth));
    state.h = Math.max(1, Math.floor(innerHeight));
    sky.setAttribute("viewBox", `0 0 ${state.w} ${state.h}`);
  }

  function hashColor(n) {
    const hues = [186, 204, 222, 260, 310, 150, 40];
    const h = hues[n % hues.length];
    const s = 88;
    const l = 72;
    return `hsl(${h} ${s}% ${l}%)`;
  }

  function pickNote(x, y) {
    const nx = x / Math.max(1, state.w);
    const ny = y / Math.max(1, state.h);
    const a = (nx * 0.9 + (1 - ny) * 0.65) * (scale.length - 1);
    const i = clamp(Math.round(a), 0, scale.length - 1);
    const detune = (nx - 0.5) * 9 + (Math.random() - 0.5) * 6;
    return { freq: scale[i], detune };
  }

  function ensureAudio() {
    if (state.audio) return true;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      const ctx = new Ctx();
      const master = ctx.createGain();
      master.gain.value = 0.6;
      master.connect(ctx.destination);

      const bus = ctx.createGain();
      bus.gain.value = 1.0;
      bus.connect(master);

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 4200;
      filter.Q.value = 0.7;
      filter.connect(bus);

      state.audio = { ctx, master, bus, filter };
      return true;
    } catch {
      return false;
    }
  }

  function setMuted(m) {
    state.muted = m;
    btnSound.setAttribute("aria-pressed", String(!m));
    btnSound.textContent = m ? "Sound off" : "Sound on";
    setStatus(m ? "Muted." : "Sound on. Tap to place lanterns.");
  }

  async function toggleSound() {
    if (!ensureAudio()) {
      setStatus("Sound is not available here.");
      return;
    }
    const ctx = state.audio.ctx;
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        setStatus("Tap again to allow sound.");
        return;
      }
    }
    setMuted(!state.muted);
  }

  function playChime(x, y) {
    if (state.muted) return;
    if (!ensureAudio()) return;
    const { ctx, filter } = state.audio;

    const now = ctx.currentTime;
    const { freq, detune } = pickNote(x, y);
    const pan = clamp((x / Math.max(1, state.w)) * 2 - 1, -1, 1);
    const bright = clamp(0.35 + (1 - y / Math.max(1, state.h)) * 0.75, 0.2, 1);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.22 * bright, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = pan;
    }

    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.value = freq;
    o1.detune.value = detune;

    const o2 = ctx.createOscillator();
    o2.type = "triangle";
    o2.frequency.value = freq * 2;
    o2.detune.value = detune * 0.6;

    const oMix = ctx.createGain();
    oMix.gain.value = 0.55;

    o1.connect(oMix);
    o2.connect(oMix);

    const fb = ctx.createBiquadFilter();
    fb.type = "bandpass";
    fb.frequency.value = clamp(freq * 2.2, 420, 5200);
    fb.Q.value = 6.5 - bright * 4.5;

    oMix.connect(fb);

    const chainIn = panner ? panner : gain;
    if (panner) {
      fb.connect(panner);
      panner.connect(gain);
    } else {
      fb.connect(gain);
    }

    const toFilter = ctx.createGain();
    toFilter.gain.value = 1;
    gain.connect(toFilter);
    toFilter.connect(filter);

    o1.start(now);
    o2.start(now);
    o1.stop(now + 1.05);
    o2.stop(now + 1.05);
  }

  function makeLanternNode(color) {
    const group = svgEl("g");
    const halo = svgEl("circle");
    const core = svgEl("circle");
    const wick = svgEl("circle");
    const label = svgEl("text");

    halo.setAttribute("class", "halo");
    halo.setAttribute("fill", color);
    halo.setAttribute("opacity", "0.22");

    core.setAttribute("fill", color);
    core.setAttribute("opacity", "0.92");

    wick.setAttribute("fill", "rgba(255,255,255,0.9)");
    wick.setAttribute("opacity", "0.9");

    label.setAttribute("fill", "rgba(255,255,255,0.7)");
    label.setAttribute("font-size", "11");
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("dominant-baseline", "central");
    label.setAttribute("opacity", "0.0");

    group.appendChild(halo);
    group.appendChild(core);
    group.appendChild(wick);
    group.appendChild(label);

    return { group, halo, core, wick, label };
  }

  function makeSig(seed) {
    const alphabet = "AEFHIKLMNPRSTUVY";
    const a = alphabet[(seed * 7) % alphabet.length];
    const b = alphabet[(seed * 13 + 5) % alphabet.length];
    return `${a}${b}`;
  }

  function addLantern(x, y, fromLoad = false) {
    const id = Math.floor(Math.random() * 1e9);
    const c = hashColor(id);
    const node = makeLanternNode(c);
    const t0 = performance.now();
    const sig = makeSig((id ^ (x | 0) ^ ((y | 0) << 5)) >>> 0);

    const lantern = {
      id,
      x,
      y,
      vx: (Math.random() - 0.5) * 0.18,
      vy: -(0.14 + Math.random() * 0.22),
      wob: Math.random() * Math.PI * 2,
      r: 6 + Math.random() * 6,
      energy: 0,
      born: t0,
      node,
      sig,
    };

    node.label.textContent = sig;
    gLanterns.appendChild(node.group);
    state.lanterns.push(lantern);

    if (!fromLoad) {
      playChime(x, y);
      lantern.energy = 1;
      save();
    }
  }

  function reset() {
    state.lanterns.length = 0;
    gLanterns.replaceChildren();
    gLinks.replaceChildren();
    localStorage.removeItem(STORAGE_KEY);
    setStatus("Reset.");
  }

  function save() {
    const packed = state.lanterns.slice(0, 48).map((l) => ({
      x: l.x / state.w,
      y: l.y / state.h,
      r: l.r,
      vx: l.vx,
      vy: l.vy,
      wob: l.wob,
      sig: l.sig,
      c: l.node.core.getAttribute("fill"),
    }));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(packed));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return;
      const cap = prefersReducedMotion ? 18 : 36;
      for (const it of arr.slice(0, cap)) {
        if (!it || typeof it.x !== "number" || typeof it.y !== "number") continue;
        const x = clamp(it.x, 0.05, 0.95) * state.w;
        const y = clamp(it.y, 0.05, 0.95) * state.h;
        const id = Math.floor(Math.random() * 1e9);
        const c = typeof it.c === "string" ? it.c : hashColor(id);
        const node = makeLanternNode(c);
        node.label.textContent = typeof it.sig === "string" ? it.sig : makeSig(id);
        gLanterns.appendChild(node.group);
        state.lanterns.push({
          id,
          x,
          y,
          vx: typeof it.vx === "number" ? it.vx : (Math.random() - 0.5) * 0.18,
          vy: typeof it.vy === "number" ? it.vy : -(0.14 + Math.random() * 0.22),
          wob: typeof it.wob === "number" ? it.wob : Math.random() * Math.PI * 2,
          r: typeof it.r === "number" ? it.r : 7 + Math.random() * 5,
          energy: 0.35,
          born: performance.now() - 5000,
          node,
          sig: node.label.textContent,
        });
      }
      if (state.lanterns.length) setStatus("Loaded your last constellation.");
    } catch {
      // ignore
    }
  }

  function updateLinks() {
    gLinks.replaceChildren();
    if (state.slow) return;
    const max = clamp(state.lanterns.length, 0, 36);
    const maxDist = Math.min(state.w, state.h) * 0.22;

    let made = 0;
    for (let i = 0; i < max; i++) {
      const a = state.lanterns[i];
      for (let j = i + 1; j < max; j++) {
        const b = state.lanterns[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d > maxDist) continue;
        const t = 1 - d / maxDist;
        const line = svgEl("line");
        line.setAttribute("x1", a.x.toFixed(2));
        line.setAttribute("y1", a.y.toFixed(2));
        line.setAttribute("x2", b.x.toFixed(2));
        line.setAttribute("y2", b.y.toFixed(2));
        line.style.opacity = String(0.08 + t * 0.22);
        gLinks.appendChild(line);
        made++;
        if (made > 70) return;
      }
    }
  }

  function tick(t) {
    const rawDt = Math.min(48, Math.max(8, t - state.lastT));
    state.lastT = t;
    state.frame++;

    const dt = (rawDt / 16.6667) * (state.slow ? 0.7 : 1);

    const drift = state.slow ? 0.55 : 1.0;
    const wobbleAmp = state.slow ? 0.35 : 0.75;

    for (const l of state.lanterns) {
      l.wob += 0.016 * dt;
      l.x += (l.vx + Math.sin(l.wob) * 0.04) * dt * 60 * 0.002 * drift;
      l.y += l.vy * dt * 60 * 0.002 * drift;
      l.energy *= Math.pow(0.93, dt);

      if (l.x < -40) l.x = state.w + 40;
      if (l.x > state.w + 40) l.x = -40;
      if (l.y < -90) l.y = state.h + 90;

      const pulse = 0.55 + 0.45 * Math.sin(l.wob * 1.25 + l.id * 0.000001);
      const e = clamp(l.energy, 0, 1);
      const rHalo = l.r * (3.3 + e * 6.2) * (0.8 + pulse * wobbleAmp);
      const rCore = l.r * (0.75 + e * 0.55);

      l.node.halo.setAttribute("cx", l.x.toFixed(2));
      l.node.halo.setAttribute("cy", l.y.toFixed(2));
      l.node.halo.setAttribute("r", rHalo.toFixed(2));
      l.node.halo.setAttribute("opacity", (0.14 + e * 0.22).toFixed(3));

      l.node.core.setAttribute("cx", l.x.toFixed(2));
      l.node.core.setAttribute("cy", l.y.toFixed(2));
      l.node.core.setAttribute("r", rCore.toFixed(2));

      l.node.wick.setAttribute("cx", (l.x + 0.2).toFixed(2));
      l.node.wick.setAttribute("cy", (l.y - rCore * 0.15).toFixed(2));
      l.node.wick.setAttribute("r", Math.max(1.1, rCore * 0.22).toFixed(2));

      const age = (t - l.born) / 1000;
      const showLabel = age > 0.6 && age < 5.2;
      l.node.label.setAttribute("x", l.x.toFixed(2));
      l.node.label.setAttribute("y", (l.y + rHalo * 0.35).toFixed(2));
      l.node.label.setAttribute("opacity", showLabel ? String(clamp((age - 0.6) / 1.2, 0, 1) * 0.55) : "0");
    }

    if (state.frame % (state.slow ? 10 : 4) === 0) updateLinks();
    requestAnimationFrame(tick);
  }

  function placeAt(clientX, clientY) {
    const x = clamp(clientX, 8, state.w - 8);
    const y = clamp(clientY, 12, state.h - 12);
    addLantern(x, y);
    setStatus(state.muted ? "Placed. Turn sound on if you want chimes." : "Placed.");
  }

  function onPointerDown(e) {
    if (e.button !== 0) return;
    if (!state.ready) {
      state.ready = true;
      setStatus("Tap anywhere to place a lantern.");
    }
    placeAt(e.clientX, e.clientY);
  }

  function init() {
    resize();
    document.documentElement.style.background = "#05060a";
    document.body.style.background = "#05060a";
    setMuted(true);
    setStatus("Tap to place a lantern. Your constellation is saved locally.");
    load();
    requestAnimationFrame(tick);
  }

  addEventListener("resize", () => {
    const oldW = state.w || 1;
    const oldH = state.h || 1;
    resize();
    for (const l of state.lanterns) {
      l.x = (l.x / oldW) * state.w;
      l.y = (l.y / oldH) * state.h;
    }
    updateLinks();
    save();
  });

  addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "r") reset();
    if (k === "m") toggleSound();
  });

  sky.addEventListener("pointerdown", onPointerDown);
  btnSound.addEventListener("click", toggleSound);
  btnReset.addEventListener("click", reset);

  init();
})();
