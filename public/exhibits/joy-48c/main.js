(() => {
  const SVG_NS = "http://www.w3.org/2000/svg";

  const svg = document.getElementById("field");
  const blobsG = document.getElementById("blobs");
  const trailsG = document.getElementById("trails");
  const sparksG = document.getElementById("sparks");
  const turb = document.getElementById("turb");
  const soundBtn = document.getElementById("soundBtn");
  const clearBtn = document.getElementById("clearBtn");
  const hintEl = document.querySelector(".hint");

  if (!svg || !blobsG || !trailsG || !sparksG) return;

  const prefersReducedMotion = (() => {
    try {
      return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  })();

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const lerp = (a, b, t) => a + (b - a) * t;
  const now = () => performance.now();

  function el(name, attrs = {}) {
    const node = document.createElementNS(SVG_NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function clearGroup(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function viewboxPointFromClient(clientX, clientY) {
    const r = svg.getBoundingClientRect();
    const x = ((clientX - r.left) / Math.max(1, r.width)) * 1000;
    const y = ((clientY - r.top) / Math.max(1, r.height)) * 700;
    return { x: clamp(x, 0, 1000), y: clamp(y, 0, 700) };
  }

  function pathFromPoints(pts) {
    if (pts.length < 2) return "";
    let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mx = ((a.x + b.x) / 2).toFixed(2);
      const my = ((a.y + b.y) / 2).toFixed(2);
      d += ` Q ${a.x.toFixed(2)} ${a.y.toFixed(2)} ${mx} ${my}`;
    }
    const last = pts[pts.length - 1];
    d += ` T ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
    return d;
  }

  class AudioChimes {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.delay = null;
      this.delayGain = null;
      this.enabled = false;
    }

    async enable() {
      if (this.enabled) return true;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;

      const ctx = new Ctx();
      const master = ctx.createGain();
      master.gain.value = 0.55;

      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.22;
      const delayGain = ctx.createGain();
      delayGain.gain.value = 0.18;

      master.connect(ctx.destination);
      master.connect(delay);
      delay.connect(delayGain);
      delayGain.connect(delay);
      delay.connect(ctx.destination);

      this.ctx = ctx;
      this.master = master;
      this.delay = delay;
      this.delayGain = delayGain;
      this.enabled = true;
      return true;
    }

    disable() {
      this.enabled = false;
      const ctx = this.ctx;
      this.ctx = null;
      this.master = null;
      this.delay = null;
      this.delayGain = null;
      if (ctx) ctx.close().catch(() => {});
    }

    chime(freq, amp = 0.25) {
      if (!this.enabled || !this.ctx || !this.master) return;
      const ctx = this.ctx;

      const t0 = ctx.currentTime;
      const t1 = t0 + 0.015;
      const t2 = t0 + 0.16;
      const t3 = t0 + 0.55;

      const o1 = ctx.createOscillator();
      o1.type = "triangle";
      o1.frequency.setValueAtTime(freq, t0);
      o1.frequency.exponentialRampToValueAtTime(freq * 1.12, t2);

      const o2 = ctx.createOscillator();
      o2.type = "sine";
      o2.frequency.setValueAtTime(freq * 2.01, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, amp), t1);
      g.gain.exponentialRampToValueAtTime(0.0002, t3);

      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(1300, t0);
      f.frequency.exponentialRampToValueAtTime(700, t3);
      f.Q.value = 0.7;

      o1.connect(f);
      o2.connect(f);
      f.connect(g);
      g.connect(this.master);

      o1.start(t0);
      o2.start(t0);
      o1.stop(t3 + 0.03);
      o2.stop(t3 + 0.03);
    }
  }

  const audio = new AudioChimes();

  const state = {
    down: false,
    last: { x: 500, y: 350, t: now() },
    pos: { x: 500, y: 350 },
    vel: { x: 0, y: 0 },
    speed: 0,
    hintHidden: false,
    lastChimeAt: 0,
    activeTrail: null,
  };

  const blobs = [];
  const sparks = [];
  const trails = [];

  const MAX_BLOBS = prefersReducedMotion ? 70 : 140;
  const MAX_SPARKS = prefersReducedMotion ? 120 : 240;
  const MAX_TRAILS = 20;

  function hideHint() {
    if (state.hintHidden || !hintEl) return;
    state.hintHidden = true;
    hintEl.style.transition = "opacity 220ms ease";
    hintEl.style.opacity = "0";
  }

  function spawnBlob(x, y, intensity) {
    const hue = (220 + intensity * 120 + (Math.random() * 40 - 20) + (x / 1000) * 80) % 360;
    const r = lerp(10, prefersReducedMotion ? 28 : 44, clamp(intensity, 0, 1));
    const c = el("circle", { cx: x, cy: y, r });
    c.setAttribute("fill", `hsla(${hue.toFixed(1)}, 95%, 66%, 0.85)`);
    c.setAttribute("style", "mix-blend-mode: multiply;");
    blobsG.appendChild(c);
    blobs.push({
      el: c,
      x,
      y,
      vx: (Math.random() - 0.5) * lerp(18, 55, intensity),
      vy: (Math.random() - 0.5) * lerp(18, 55, intensity),
      r,
      life: lerp(700, 1400, 1 - intensity),
      hue,
    });
    while (blobs.length > MAX_BLOBS) {
      const b = blobs.shift();
      if (b?.el?.parentNode) b.el.parentNode.removeChild(b.el);
    }
  }

  function spawnSpark(x, y, intensity) {
    const count = prefersReducedMotion ? 1 : Math.round(lerp(1, 3, intensity));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = lerp(120, 460, intensity) * (0.75 + Math.random() * 0.5);
      const vx = Math.cos(a) * sp;
      const vy = Math.sin(a) * sp;
      const r = lerp(1.2, 3.1, intensity) * (0.7 + Math.random() * 0.6);
      const hue = (40 + intensity * 140 + Math.random() * 40) % 360;
      const s = el("circle", { cx: x, cy: y, r });
      s.setAttribute("fill", `hsla(${hue.toFixed(1)}, 98%, 62%, 0.95)`);
      s.setAttribute("style", "mix-blend-mode: screen;");
      sparksG.appendChild(s);
      sparks.push({
        el: s,
        x,
        y,
        vx,
        vy,
        r,
        life: lerp(280, 520, 1 - intensity),
      });
    }
    while (sparks.length > MAX_SPARKS) {
      const s = sparks.shift();
      if (s?.el?.parentNode) s.el.parentNode.removeChild(s.el);
    }
  }

  function startTrail(x, y, width) {
    const p = el("path", {
      d: "",
      fill: "none",
      stroke: "url(#trail)",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "stroke-width": width,
      opacity: "0.92",
    });
    p.setAttribute("style", "mix-blend-mode: multiply;");
    trailsG.appendChild(p);

    const t = {
      el: p,
      pts: [{ x, y }],
      width,
      life: 2400,
      fadeAfter: 720,
      age: 0,
    };
    state.activeTrail = t;
    trails.push(t);
    while (trails.length > MAX_TRAILS) {
      const old = trails.shift();
      if (old?.el?.parentNode) old.el.parentNode.removeChild(old.el);
    }
  }

  function addTrailPoint(x, y) {
    const t = state.activeTrail;
    if (!t) return;
    const pts = t.pts;
    const last = pts[pts.length - 1];
    const dx = x - last.x;
    const dy = y - last.y;
    const d = Math.hypot(dx, dy);
    if (d < 3.2) return;
    pts.push({ x, y });
    if (pts.length > (prefersReducedMotion ? 26 : 46)) pts.shift();
    t.el.setAttribute("d", pathFromPoints(pts));
  }

  function stopTrail() {
    state.activeTrail = null;
  }

  function maybeChime(x, y, intensity) {
    const t = now();
    if (!audio.enabled) return;
    const minGap = prefersReducedMotion ? 300 : 180;
    if (t - state.lastChimeAt < minGap) return;
    state.lastChimeAt = t;

    const scale = [0, 2, 4, 7, 9]; // pentatonic steps
    const idx = clamp(Math.floor((x / 1000) * scale.length), 0, scale.length - 1);
    const octave = 3 + (y < 260 ? 1 : 0) + (y < 140 ? 1 : 0);
    const semis = scale[idx] + octave * 12;
    const base = 110; // A2
    const freq = base * Math.pow(2, semis / 12);
    audio.chime(freq, lerp(0.12, 0.32, intensity));
  }

  function onPointerDown(ev) {
    hideHint();
    state.down = true;
    try {
      svg.setPointerCapture(ev.pointerId);
    } catch {}
    const p = viewboxPointFromClient(ev.clientX, ev.clientY);
    state.pos = p;
    state.last = { x: p.x, y: p.y, t: now() };
    startTrail(p.x, p.y, prefersReducedMotion ? 9 : 12);
    spawnBlob(p.x, p.y, 0.85);
    spawnSpark(p.x, p.y, 0.65);
    maybeChime(p.x, p.y, 0.7);
  }

  function onPointerMove(ev) {
    const p = viewboxPointFromClient(ev.clientX, ev.clientY);
    const t = now();
    const dt = Math.max(8, t - state.last.t);
    const vx = (p.x - state.last.x) / dt;
    const vy = (p.y - state.last.y) / dt;
    const speed = Math.hypot(vx, vy);

    state.vel = { x: vx, y: vy };
    state.speed = speed;
    state.pos = p;
    state.last = { x: p.x, y: p.y, t };

    const intensity = clamp(speed * 2.2, 0, 1);
    if (state.down) addTrailPoint(p.x, p.y);

    const wantsTrace = state.down || intensity > 0.22;
    if (!wantsTrace) return;

    const blobChance = prefersReducedMotion ? 0.55 : 0.78;
    if (Math.random() < blobChance) spawnBlob(p.x, p.y, intensity);

    const sparkChance = prefersReducedMotion ? 0.16 : 0.32;
    if (Math.random() < sparkChance) spawnSpark(p.x, p.y, intensity);

    if (intensity > 0.55) maybeChime(p.x, p.y, intensity);
  }

  function onPointerUp() {
    state.down = false;
    stopTrail();
  }

  svg.addEventListener("pointerdown", onPointerDown, { passive: true });
  svg.addEventListener("pointermove", onPointerMove, { passive: true });
  svg.addEventListener("pointerup", onPointerUp, { passive: true });
  svg.addEventListener("pointercancel", onPointerUp, { passive: true });
  svg.addEventListener("pointerleave", () => {
    if (!state.down) stopTrail();
  });

  function setSoundButtonUI(on) {
    if (!soundBtn) return;
    soundBtn.setAttribute("aria-pressed", on ? "true" : "false");
    soundBtn.textContent = on ? "Sound on" : "Enable sound";
  }

  setSoundButtonUI(false);

  if (soundBtn) {
    soundBtn.addEventListener("click", async () => {
      hideHint();
      if (audio.enabled) {
        audio.disable();
        setSoundButtonUI(false);
        return;
      }
      const ok = await audio.enable();
      setSoundButtonUI(ok);
      if (ok) {
        const p = state.pos;
        maybeChime(p.x, p.y, 0.7);
      }
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      hideHint();
      clearGroup(blobsG);
      clearGroup(trailsG);
      clearGroup(sparksG);
      blobs.length = 0;
      sparks.length = 0;
      trails.length = 0;
      state.activeTrail = null;
    });
  }

  let lastFrame = now();
  function tick() {
    const t = now();
    const dt = Math.min(34, Math.max(8, t - lastFrame));
    lastFrame = t;

    if (turb) {
      const s = prefersReducedMotion ? 0.35 : 1.0;
      const a = t * 0.00055 * s;
      const bf1 = (0.010 + 0.004 * Math.sin(a)).toFixed(4);
      const bf2 = (0.012 + 0.004 * Math.cos(a * 0.92)).toFixed(4);
      turb.setAttribute("baseFrequency", `${bf1} ${bf2}`);
      turb.setAttribute("seed", String(2 + Math.floor((t / 1200) % 6)));
    }

    for (let i = blobs.length - 1; i >= 0; i--) {
      const b = blobs[i];
      b.life -= dt;
      b.x += b.vx * (dt / 1000);
      b.y += b.vy * (dt / 1000);
      b.vx *= 0.985;
      b.vy *= 0.985;
      const k = clamp(b.life / 1400, 0, 1);
      const rr = b.r * (0.8 + 0.55 * k);
      b.el.setAttribute("cx", b.x.toFixed(2));
      b.el.setAttribute("cy", b.y.toFixed(2));
      b.el.setAttribute("r", rr.toFixed(2));
      b.el.setAttribute("opacity", (0.18 + 0.82 * k).toFixed(3));
      if (b.life <= 0) {
        if (b.el.parentNode) b.el.parentNode.removeChild(b.el);
        blobs.splice(i, 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      s.x += s.vx * (dt / 1000);
      s.y += s.vy * (dt / 1000);
      s.vx *= 0.93;
      s.vy *= 0.93;
      const k = clamp(s.life / 520, 0, 1);
      s.el.setAttribute("cx", s.x.toFixed(2));
      s.el.setAttribute("cy", s.y.toFixed(2));
      s.el.setAttribute("opacity", (0.08 + 0.92 * k).toFixed(3));
      if (s.life <= 0) {
        if (s.el.parentNode) s.el.parentNode.removeChild(s.el);
        sparks.splice(i, 1);
      }
    }

    for (let i = trails.length - 1; i >= 0; i--) {
      const tr = trails[i];
      tr.age += dt;
      const k = tr.age < tr.fadeAfter ? 1 : clamp(1 - (tr.age - tr.fadeAfter) / tr.life, 0, 1);
      tr.el.setAttribute("opacity", (0.06 + 0.86 * k).toFixed(3));
      if (tr.age > tr.fadeAfter + tr.life) {
        if (tr.el.parentNode) tr.el.parentNode.removeChild(tr.el);
        trails.splice(i, 1);
      }
    }

    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();

