(() => {
  const canvas = document.getElementById("c");
  const statusEl = document.getElementById("status");
  const pinsEl = document.getElementById("pins");
  const clearBtn = document.getElementById("clear");

  /** @type {CanvasRenderingContext2D | null} */
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  const state = {
    w: 1,
    h: 1,
    t0: performance.now(),
    pointer: { x: 0, y: 0, vx: 0, vy: 0, has: false },
    reduced: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
    pins: [],
    pinnedIds: new Set(),
  };

  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function soft(v) {
    return v / (1 + Math.abs(v));
  }

  const WORDS = [
    "almost",
    "still",
    "maybe",
    "quiet",
    "bright",
    "late",
    "near",
    "soft",
    "small",
    "open",
    "held",
    "loose",
    "true",
    "wrong",
    "real",
    "thin",
    "wide",
    "warm",
    "cold",
    "kind",
    "slow",
    "sharp",
    "plain",
    "honest",
    "fragile",
    "patient",
    "awkward",
    "gentle",
    "stubborn",
    "tender",
    "careful",
  ];

  const NOUNS = [
    "habit",
    "mirror",
    "promise",
    "signal",
    "scratch",
    "thread",
    "corner",
    "surface",
    "hour",
    "fever",
    "rule",
    "door",
    "map",
    "window",
    "secret",
    "mistake",
    "shadow",
    "receipt",
    "taste",
    "joke",
    "proof",
    "pattern",
    "friend",
    "distance",
    "memory",
    "apology",
    "question",
    "pause",
    "limit",
    "record",
  ];

  function makeLine(rng) {
    const a = WORDS[Math.floor(rng() * WORDS.length)];
    const b = NOUNS[Math.floor(rng() * NOUNS.length)];
    const c = WORDS[Math.floor(rng() * WORDS.length)];
    const d = NOUNS[Math.floor(rng() * NOUNS.length)];
    const forms = [
      `${a} ${b}`,
      `${a} ${b}, ${c}`,
      `a ${b} that stays ${a}`,
      `the ${b} is ${a}`,
      `${a} ${b}, not ${c} ${d}`,
      `keep the ${b} ${a}`,
    ];
    return forms[Math.floor(rng() * forms.length)];
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * DPR);
    canvas.height = Math.floor(state.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  const seed = (Date.now() ^ (performance.now() | 0)) >>> 0;
  const rng = mulberry32(seed);

  /** @type {{id:number,x:number,y:number,vx:number,vy:number,r:number,hue:number,label:string,life:number}[]} */
  let motes = [];

  function resetField() {
    state.pins = [];
    state.pinnedIds.clear();
    pinsEl.innerHTML = "";
    motes = [];

    const n = state.reduced ? 70 : 140;
    for (let i = 0; i < n; i++) {
      const x = rng() * state.w;
      const y = rng() * state.h;
      const a = rng() * Math.PI * 2;
      const sp = (state.reduced ? 0.2 : 0.45) + rng() * (state.reduced ? 0.7 : 1.4);
      motes.push({
        id: i + 1,
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 1.3 + rng() * 2.6,
        hue: 210 + rng() * 110,
        label: makeLine(rng),
        life: rng(),
      });
    }

    statusEl.textContent = "Reset.";
  }

  function setStatus(msg) {
    statusEl.textContent = msg;
  }

  function drawBackground(now) {
    const t = (now - state.t0) * 0.001;
    const g = ctx.createRadialGradient(
      state.w * 0.58,
      state.h * 0.42,
      Math.min(state.w, state.h) * 0.1,
      state.w * 0.5,
      state.h * 0.5,
      Math.max(state.w, state.h) * 0.75,
    );
    const a = 0.35 + 0.12 * Math.sin(t * 0.33);
    g.addColorStop(0, `rgba(30, 42, 95, ${a})`);
    g.addColorStop(0.55, `rgba(10, 12, 24, 1)`);
    g.addColorStop(1, `rgba(7, 10, 18, 1)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function drawMotes(now) {
    const t = (now - state.t0) * 0.001;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const m of motes) {
      const pulse = 0.55 + 0.35 * Math.sin(t * 1.2 + m.life * 10);
      ctx.fillStyle = `hsla(${m.hue}, 85%, ${55 + 18 * pulse}%, ${0.65})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r + pulse * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    ctx.textBaseline = "middle";
    for (const m of motes) {
      if (!state.pinnedIds.has(m.id)) continue;
      const pad = 7;
      const txt = m.label;
      const w = ctx.measureText(txt).width;
      const bx = clamp(m.x + 10, 10, state.w - w - pad * 2 - 10);
      const by = clamp(m.y - 10, 12, state.h - 12);

      ctx.fillStyle = "rgba(8, 12, 26, 0.78)";
      ctx.strokeStyle = "rgba(150, 170, 255, 0.2)";
      ctx.lineWidth = 1;
      roundRect(ctx, bx, by - 12, w + pad * 2, 24, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(233, 236, 255, 0.92)";
      ctx.fillText(txt, bx + pad, by);
    }
    ctx.restore();
  }

  function roundRect(context, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + rr, y);
    context.arcTo(x + w, y, x + w, y + h, rr);
    context.arcTo(x + w, y + h, x, y + h, rr);
    context.arcTo(x, y + h, x, y, rr);
    context.arcTo(x, y, x + w, y, rr);
    context.closePath();
  }

  function tick(now) {
    drawBackground(now);

    const dt = state.reduced ? 0.75 : 1;
    const px = state.pointer.x;
    const py = state.pointer.y;
    const hasP = state.pointer.has;

    for (const m of motes) {
      if (state.pinnedIds.has(m.id)) continue;

      // gentle drift
      const drift = 0.0009 * dt;
      m.vx += (rng() - 0.5) * drift;
      m.vy += (rng() - 0.5) * drift;

      // boundaries as soft pull
      const edge = 38;
      m.vx += soft((edge - m.x) * 0.002) * dt;
      m.vx -= soft((m.x - (state.w - edge)) * 0.002) * dt;
      m.vy += soft((edge - m.y) * 0.002) * dt;
      m.vy -= soft((m.y - (state.h - edge)) * 0.002) * dt;

      if (hasP) {
        const dx = px - m.x;
        const dy = py - m.y;
        const d2 = dx * dx + dy * dy;
        const d = Math.sqrt(d2) + 0.0001;
        const pull = clamp(2200 / (d2 + 800), 0, 2.8) * dt;
        m.vx += (dx / d) * pull * 0.16;
        m.vy += (dy / d) * pull * 0.16;
      }

      const sp = Math.hypot(m.vx, m.vy);
      const maxSp = state.reduced ? 1.2 : 2.1;
      if (sp > maxSp) {
        const s = maxSp / sp;
        m.vx *= s;
        m.vy *= s;
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;
    }

    // thread lines near pointer
    if (hasP) drawThreads(px, py);
    drawMotes(now);

    requestAnimationFrame(tick);
  }

  function drawThreads(px, py) {
    const near = [];
    for (const m of motes) {
      const dx = m.x - px;
      const dy = m.y - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < 220 * 220) near.push({ m, d2 });
    }
    near.sort((a, b) => a.d2 - b.d2);
    const k = Math.min(10, near.length);
    if (!k) return;

    ctx.save();
    ctx.lineWidth = 1;
    for (let i = 0; i < k; i++) {
      const { m, d2 } = near[i];
      if (state.pinnedIds.has(m.id)) continue;
      const a = clamp(1 - d2 / (220 * 220), 0, 1);
      ctx.strokeStyle = `rgba(140, 170, 255, ${0.12 + 0.18 * a})`;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function pinAt(x, y) {
    let best = null;
    let bestD2 = Infinity;
    for (const m of motes) {
      if (state.pinnedIds.has(m.id)) continue;
      const dx = m.x - x;
      const dy = m.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = m;
      }
    }
    if (!best || bestD2 > 42 * 42) {
      setStatus("Nothing close enough to pin.");
      return;
    }

    state.pinnedIds.add(best.id);
    state.pins.push({ id: best.id, label: best.label, t: Date.now() });
    addPinRow(best.label);
    setStatus("Pinned.");
  }

  function addPinRow(label) {
    const li = document.createElement("li");
    li.textContent = label;
    const meta = document.createElement("span");
    meta.className = "meta";
    meta.textContent = `${state.pins.length} pinned`;
    li.appendChild(meta);
    pinsEl.appendChild(li);
    pinsEl.scrollTop = pinsEl.scrollHeight;
  }

  function clearPins() {
    state.pins = [];
    state.pinnedIds.clear();
    pinsEl.innerHTML = "";
    setStatus("Cleared.");
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp(e.clientX - rect.left, 0, rect.width);
    const y = clamp(e.clientY - rect.top, 0, rect.height);
    state.pointer.vx = x - state.pointer.x;
    state.pointer.vy = y - state.pointer.y;
    state.pointer.x = x;
    state.pointer.y = y;
    state.pointer.has = true;
  }

  function onPointerLeave() {
    state.pointer.has = false;
  }

  function onClick(e) {
    if (e.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    pinAt(e.clientX - rect.left, e.clientY - rect.top);
  }

  function onKeyDown(e) {
    if (e.key === "r" || e.key === "R") resetField();
  }

  window.addEventListener("resize", () => {
    resize();
  });

  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });
  canvas.addEventListener("pointerdown", onClick);
  window.addEventListener("keydown", onKeyDown);
  clearBtn.addEventListener("click", clearPins);

  resize();
  resetField();
  requestAnimationFrame(tick);
})();
