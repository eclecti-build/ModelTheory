(() => {
  const canvas = document.getElementById("c");
  const btnNew = document.getElementById("btn-new");
  const btnClear = document.getElementById("btn-clear");
  const modeSel = document.getElementById("mode");
  const densityInput = document.getElementById("density");

  const ctx = canvas.getContext("2d", { alpha: false });

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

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
      t += 0x6D2B79F5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  let W = 0, H = 0, dpr = DPR();
  function resize() {
    dpr = DPR();
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(r.width));
    H = Math.max(1, Math.floor(r.height));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize, { passive: true });

  const state = {
    paused: false,
    seedText: "",
    rand: mulberry32(1),
    t: 0,
    points: [],
    drag: null,
    density: 1,
    mode: "attract",
  };

  function newSeed() {
    const s = `${Date.now().toString(36)}:${Math.random().toString(16).slice(2)}`;
    state.seedText = s;
    state.rand = mulberry32(hash32(s));
    state.t = 0;
    state.points = [];
    for (let i = 0; i < 4; i++) {
      state.points.push({
        x: state.rand() * W,
        y: state.rand() * H,
        w: (state.rand() * 2 - 1) * (0.7 + 0.6 * state.rand()),
        r: 60 + 160 * state.rand(),
      });
    }
  }

  function clearAll() {
    state.points = [];
  }

  function field(x, y) {
    let vx = 0, vy = 0;
    const t = state.t;

    for (const p of state.points) {
      const dx = x - p.x;
      const dy = y - p.y;
      const d2 = dx * dx + dy * dy + 25;
      const inv = 1 / Math.sqrt(d2);
      const s = p.w * (p.r * inv) / (1 + 0.0025 * d2);
      vx += -dy * s;
      vy += dx * s;
    }

    const ax = Math.sin((x * 0.0042) + t * 0.0012);
    const ay = Math.cos((y * 0.0040) - t * 0.0013);
    vx += 0.65 * ax;
    vy += 0.65 * ay;

    return [vx, vy];
  }

  function draw() {
    if (!state.paused) state.t += 1;

    ctx.fillStyle = "#070A12";
    ctx.fillRect(0, 0, W, H);

    const den = state.density;
    const step = clamp(Math.round(10 / den), 4, 18);
    const trails = clamp(Math.round(42 + 40 * den), 30, 90);
    const len = clamp(48 + 26 * den, 44, 92);

    for (let i = 0; i < trails; i++) {
      const u = state.rand();
      const v = state.rand();
      let x = u * W;
      let y = v * H;

      const hue = 190 + 70 * Math.sin((u + v) * 7 + state.t * 0.003);
      const a = 0.10 + 0.10 * (0.5 + 0.5 * Math.sin(state.t * 0.01 + u * 9));
      ctx.strokeStyle = `hsla(${hue.toFixed(1)}, 90%, 70%, ${a.toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);

      for (let k = 0; k < len; k += 1) {
        const [vx, vy] = field(x, y);
        x += vx * step;
        y += vy * step;
        if (x < -40 || y < -40 || x > W + 40 || y > H + 40) break;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    for (const p of state.points) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(245,248,255,0.85)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(139,247,255,0.06)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    requestAnimationFrame(draw);
  }

  function getPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left),
      y: (e.clientY - r.top),
    };
  }

  function applyDrag(x, y, type) {
    const m = state.mode;
    const sign = (m === "repel") ? -1 : 1;
    const w = (m === "stir") ? (sign * 1.8) : (sign * 1.2);
    const r = (m === "stir") ? 180 : 240;
    const p = { x, y, w, r };
    if (type === "down") {
      state.drag = p;
      state.points.push(p);
    } else if (type === "move" && state.drag) {
      state.drag.x = x;
      state.drag.y = y;
    } else if (type === "up") {
      state.drag = null;
    }
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getPos(e);
    applyDrag(x, y, "down");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!state.drag) return;
    const { x, y } = getPos(e);
    applyDrag(x, y, "move");
  });
  canvas.addEventListener("pointerup", (e) => {
    const { x, y } = getPos(e);
    applyDrag(x, y, "up");
  });
  canvas.addEventListener("pointercancel", () => {
    state.drag = null;
  });

  btnNew.addEventListener("click", () => newSeed());
  btnClear.addEventListener("click", () => clearAll());
  modeSel.addEventListener("change", () => {
    state.mode = modeSel.value;
  });
  densityInput.addEventListener("input", () => {
    state.density = parseFloat(densityInput.value || "1") || 1;
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      state.paused = !state.paused;
    }
    if (e.key.toLowerCase() === "c") clearAll();
    if (e.key.toLowerCase() === "n") newSeed();
  });

  resize();
  state.mode = modeSel.value;
  state.density = parseFloat(densityInput.value || "1") || 1;
  newSeed();
  requestAnimationFrame(draw);
})();
