/* Function Garden. No network, no popups, no navigation. */
(() => {
  const $ = (sel) => document.querySelector(sel);

  const els = {
    input: $("#ddlInput"),
    pillStatus: $("#pillStatus"),
    pillSeed: $("#pillSeed"),
    outName: $("#outName"),
    outArgs: $("#outArgs"),
    outReturns: $("#outReturns"),
    outTraits: $("#outTraits"),
    stage: $("#stage"),
    canvas: $("#canvas"),
    hud1: $("#hudLine1"),
    hud2: $("#hudLine2"),
    btnExample: $("#btnExample"),
    btnRandom: $("#btnRandom"),
    btnResetView: $("#btnResetView"),
    btnPause: $("#btnPause"),
    btnCopy: $("#btnCopy"),
  };

  const EXAMPLE = `CREATE OR REPLACE FUNCTION public.add_tax(amount numeric, rate numeric DEFAULT 0.07)
RETURNS numeric
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN amount + (amount * rate);
END;
$$;`;

  const STORAGE_KEY = "ddl-fcn:text:v1";

  function safeStorageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  function safeStorageSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* ignore */
    }
  }

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  // xfnv1a 32-bit hash
  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // mulberry32 rng
  function rngFromSeed(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function parseDDL(text) {
    const t = text.replace(/\r\n/g, "\n");
    const trimmed = t.trim();
    const upper = trimmed.toUpperCase();

    const isLikely = upper.includes("CREATE") && upper.includes("FUNCTION");
    let name = "-";
    let args = [];
    let returns = "-";
    let language = "";
    let traits = [];

    const mName = trimmed.match(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([a-zA-Z0-9_."$]+)\s*\(/i);
    if (mName) name = mName[1].replace(/^"+|"+$/g, "");

    const mArgs = trimmed.match(/FUNCTION\s+[a-zA-Z0-9_."$]+\s*\(([\s\S]*?)\)\s*RETURNS/i);
    if (mArgs) {
      const inside = mArgs[1].trim();
      if (inside.length) {
        args = splitArgs(inside).map((s) => s.trim()).filter(Boolean);
      }
    } else {
      const mArgs2 = trimmed.match(/FUNCTION\s+[a-zA-Z0-9_."$]+\s*\(([\s\S]*?)\)/i);
      if (mArgs2) {
        const inside = mArgs2[1].trim();
        if (inside.length) args = splitArgs(inside).map((s) => s.trim()).filter(Boolean);
      }
    }

    const mReturns = trimmed.match(/RETURNS\s+([a-zA-Z0-9_."$]+(?:\s*\[[\s\S]*?\])?)/i);
    if (mReturns) returns = mReturns[1].replace(/\s+/g, " ").trim();

    const mLang = trimmed.match(/LANGUAGE\s+([a-zA-Z0-9_]+)/i);
    if (mLang) language = mLang[1];

    const traitWords = ["IMMUTABLE", "STABLE", "VOLATILE", "SECURITY DEFINER", "SECURITY INVOKER", "LEAKPROOF", "STRICT"];
    for (const w of traitWords) {
      if (upper.includes(w)) traits.push(w.toLowerCase());
    }
    if (language) traits.unshift(`lang=${language.toLowerCase()}`);

    const signature = `${name}(${args.length}) -> ${returns}`;
    return {
      ok: Boolean(isLikely && trimmed.length),
      signature,
      name,
      args,
      returns,
      traits,
    };
  }

  // Split argument list by commas, ignoring commas inside parentheses.
  function splitArgs(s) {
    const out = [];
    let cur = "";
    let depth = 0;
    let inStr = false;
    let strCh = "";

    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inStr) {
        cur += ch;
        if (ch === strCh && s[i - 1] !== "\\") inStr = false;
        continue;
      }
      if (ch === "'" || ch === '"') {
        inStr = true;
        strCh = ch;
        cur += ch;
        continue;
      }
      if (ch === "(") depth++;
      if (ch === ")") depth = Math.max(0, depth - 1);
      if (ch === "," && depth === 0) {
        out.push(cur);
        cur = "";
        continue;
      }
      cur += ch;
    }
    if (cur.trim().length) out.push(cur);
    return out;
  }

  function seedFromText(text) {
    const h = hash32(text);
    // avoid 0 seed for nicer rng variety
    return (h ^ 0x9E3779B9) >>> 0;
  }

  function paletteFromSeed(seed) {
    const r = rngFromSeed(seed);
    const base = Math.floor(r() * 360);
    const accent = (base + 140 + Math.floor(r() * 50)) % 360;
    const warm = (base + 35 + Math.floor(r() * 60)) % 360;
    return {
      base,
      accent,
      warm,
      ink: `hsl(${base} 35% 92%)`,
      stroke: `hsla(${accent} 85% 70% / 0.72)`,
      stroke2: `hsla(${warm} 88% 66% / 0.70)`,
      glow: `hsla(${accent} 95% 65% / 0.12)`,
      leaf: `hsla(${(accent + 70) % 360} 90% 68% / 0.58)`,
      bud: `hsla(${warm} 95% 70% / 0.62)`,
    };
  }

  const view = {
    panX: 0,
    panY: 0,
    zoom: 1,
    isPanning: false,
    lastX: 0,
    lastY: 0,
  };

  function recenter() {
    view.panX = 0;
    view.panY = 0;
    view.zoom = 1;
  }

  function attachPanZoom() {
    const el = els.stage;
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      view.isPanning = true;
      view.lastX = e.clientX;
      view.lastY = e.clientY;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointermove", (e) => {
      if (!view.isPanning) return;
      const dx = e.clientX - view.lastX;
      const dy = e.clientY - view.lastY;
      view.lastX = e.clientX;
      view.lastY = e.clientY;
      view.panX += dx;
      view.panY += dy;
    });
    el.addEventListener("pointerup", () => {
      view.isPanning = false;
    });
    el.addEventListener("pointercancel", () => {
      view.isPanning = false;
    });
    el.addEventListener("wheel", (e) => {
      e.preventDefault();
      const delta = Math.sign(e.deltaY);
      const factor = delta > 0 ? 0.92 : 1.09;
      view.zoom = clamp(view.zoom * factor, 0.55, 2.2);
    }, { passive: false });
  }

  const state = {
    text: "",
    parsed: parseDDL(""),
    seed: 1,
    paused: false,
    dpi: Math.max(1, Math.min(2, window.devicePixelRatio || 1)),
    size: { w: 300, h: 300 },
    palette: paletteFromSeed(1),
    frame: 0,
  };

  function resizeCanvas() {
    const rect = els.stage.getBoundingClientRect();
    const w = Math.max(260, Math.floor(rect.width));
    const h = Math.max(240, Math.floor(rect.height));
    state.size.w = w;
    state.size.h = h;
    const cw = Math.floor(w * state.dpi);
    const ch = Math.floor(h * state.dpi);
    if (els.canvas.width !== cw) els.canvas.width = cw;
    if (els.canvas.height !== ch) els.canvas.height = ch;
  }

  function setStatus(kind, text) {
    const el = els.pillStatus;
    el.textContent = text;
    el.style.borderColor =
      kind === "good" ? "rgba(94,240,183,.55)"
        : kind === "warn" ? "rgba(255,211,106,.55)"
        : kind === "bad" ? "rgba(255,122,144,.60)"
        : "rgba(255,255,255,.12)";
    el.style.color =
      kind === "good" ? "rgba(226,255,244,.95)"
        : kind === "warn" ? "rgba(255,241,206,.95)"
        : kind === "bad" ? "rgba(255,214,222,.95)"
        : "rgba(233,238,255,.92)";
    el.style.background =
      kind === "good" ? "rgba(94,240,183,.10)"
        : kind === "warn" ? "rgba(255,211,106,.10)"
        : kind === "bad" ? "rgba(255,122,144,.10)"
        : "rgba(0,0,0,.18)";
  }

  function updateOutputs() {
    const p = state.parsed;
    els.outName.textContent = p.name || "-";
    els.outArgs.textContent = p.args.length ? `${p.args.length}` : "0";
    els.outReturns.textContent = p.returns || "-";
    els.outTraits.textContent = p.traits.length ? p.traits.join(", ") : "-";

    els.pillSeed.textContent = `seed: ${state.seed >>> 0}`;
    els.hud1.textContent = p.ok ? p.signature : "Waiting for CREATE FUNCTION";
    els.hud2.textContent = p.ok ? "Drag to pan. Scroll to zoom." : "Load the example to start.";
  }

  function applyText(text) {
    state.text = text;
    state.parsed = parseDDL(text);
    state.seed = seedFromText(text);
    state.palette = paletteFromSeed(state.seed);

    if (state.parsed.ok) setStatus("good", "Parsed");
    else if (text.trim().length) setStatus("warn", "Not sure yet");
    else setStatus("base", "Ready");

    updateOutputs();
    safeStorageSet(STORAGE_KEY, text);
  }

  function shuffledTextFromCurrent() {
    const base = (state.text || EXAMPLE).trim();
    const lines = base.split("\n");
    const r = rngFromSeed((state.seed ^ 0xA341316C) >>> 0);
    for (let i = lines.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const tmp = lines[i];
      lines[i] = lines[j];
      lines[j] = tmp;
    }
    return lines.join("\n");
  }

  function draw() {
    const ctx = els.canvas.getContext("2d");
    if (!ctx) return;

    const { w, h } = state.size;
    const dpi = state.dpi;
    const cw = w * dpi;
    const ch = h * dpi;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    // backdrop glow
    const pal = state.palette;
    const g = ctx.createRadialGradient(cw * 0.18, ch * 0.18, 0, cw * 0.4, ch * 0.4, Math.max(cw, ch));
    g.addColorStop(0, pal.glow);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);

    // transform for pan/zoom
    ctx.translate(cw * 0.5 + view.panX * dpi, ch * 0.58 + view.panY * dpi);
    ctx.scale(view.zoom * dpi, view.zoom * dpi);

    const time = state.frame / 60;
    const p = state.parsed;
    const seed = state.seed;
    const r = rngFromSeed(seed);

    const argCount = clamp(p.args.length || 0, 0, 12);
    const traitScore =
      (p.traits.includes("immutable") ? 2 : 0) +
      (p.traits.includes("stable") ? 1 : 0) +
      (p.traits.includes("volatile") ? -1 : 0) +
      (p.traits.includes("security definer") ? 1 : 0) +
      (p.traits.includes("strict") ? 1 : 0);

    const baseLen = 95 + argCount * 8 + Math.max(0, traitScore) * 12;
    const wiggle = (Math.sin(time * 0.8 + (seed % 1000) / 1000) * 0.5 + 0.5);
    const lean = (r() - 0.5) * 0.4 + (wiggle - 0.5) * 0.15;

    // ground
    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.beginPath();
    ctx.ellipse(0, 54, 160, 28, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // stem
    const complexity = 3 + Math.floor(argCount / 2);
    const maxDepth = clamp(5 + complexity, 5, 11);
    const splitBias = clamp(0.45 + argCount * 0.03, 0.45, 0.72);

    const rootAngle = (-Math.PI / 2) + lean;
    const baseWidth = 8.8 + Math.max(0, traitScore) * 1.3;

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const buds = [];

    function branch(x, y, len, ang, depth, width, hueShift) {
      const sway = Math.sin(time * (0.8 + depth * 0.12) + hueShift) * (0.03 + depth * 0.004);
      const a = ang + sway;
      const nx = x + Math.cos(a) * len;
      const ny = y + Math.sin(a) * len;

      const t = depth / maxDepth;
      const col = t < 0.35 ? pal.stroke : pal.stroke2;
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(0.8, width);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.stroke();

      if (depth >= maxDepth) {
        buds.push({ x: nx, y: ny, a: a, t: r() });
        return;
      }

      const childCount = (depth < 2) ? 1 : (r() < splitBias ? 2 : 1);
      for (let i = 0; i < childCount; i++) {
        const dir = i === 0 ? 1 : -1;
        const turn = (0.25 + r() * 0.35) * dir;
        const newLen = len * (0.72 + r() * 0.10);
        const newWidth = width * (0.70 + r() * 0.06);
        branch(nx, ny, newLen, a + turn, depth + 1, newWidth, hueShift + dir * 0.7);
      }
      if (r() < 0.18 && depth > 3) {
        buds.push({ x: nx, y: ny, a: a + (r() - 0.5) * 0.8, t: r() });
      }
    }

    branch(0, 50, baseLen, rootAngle, 0, baseWidth, (seed % 100) / 13);

    // leaves and buds
    ctx.save();
    for (const b of buds) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.6 + b.t * 7.1);
      const size = 3.2 + pulse * 4.6;

      ctx.fillStyle = pal.leaf;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, size * 1.05, size * 0.6, b.a + Math.PI / 2, 0, Math.PI * 2);
      ctx.fill();

      if (b.t < 0.46) {
        ctx.fillStyle = pal.bud;
        ctx.beginPath();
        ctx.arc(b.x + Math.cos(b.a) * 2, b.y + Math.sin(b.a) * 2, 1.6 + pulse * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // little "catalog" stones
    ctx.save();
    const stones = Math.min(12, 3 + argCount + (p.ok ? 3 : 0));
    const ringR = 150;
    for (let i = 0; i < stones; i++) {
      const a = (i / stones) * Math.PI * 2 + (time * 0.12);
      const rx = Math.cos(a) * ringR;
      const ry = Math.sin(a) * 28 + 56;
      const s = 7 + r() * 10;
      ctx.fillStyle = `hsla(${pal.base} 40% ${55 + r() * 15}% / ${0.10 + r() * 0.10})`;
      ctx.strokeStyle = "rgba(255,255,255,.10)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(rx - s, ry - s * 0.65, s * 2, s * 1.3, 6);
      } else {
        const x = rx - s;
        const y = ry - s * 0.65;
        const w = s * 2;
        const h = s * 1.3;
        const r2 = Math.min(6, w / 2, h / 2);
        ctx.moveTo(x + r2, y);
        ctx.arcTo(x + w, y, x + w, y + h, r2);
        ctx.arcTo(x + w, y + h, x, y + h, r2);
        ctx.arcTo(x, y + h, x, y, r2);
        ctx.arcTo(x, y, x + w, y, r2);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function tick() {
    if (!state.paused) state.frame++;
    draw();
    requestAnimationFrame(tick);
  }

  async function copySeed() {
    const text = String(state.seed >>> 0);
    try {
      await navigator.clipboard.writeText(text);
      setStatus("good", "Copied");
      setTimeout(() => {
        if (state.parsed.ok) setStatus("good", "Parsed");
        else if (state.text.trim().length) setStatus("warn", "Not sure yet");
        else setStatus("base", "Ready");
      }, 900);
    } catch {
      setStatus("warn", "Clipboard blocked");
      setTimeout(() => {
        if (state.parsed.ok) setStatus("good", "Parsed");
        else if (state.text.trim().length) setStatus("warn", "Not sure yet");
        else setStatus("base", "Ready");
      }, 1100);
    }
  }

  function init() {
    attachPanZoom();
    resizeCanvas();
    recenter();

    const saved = safeStorageGet(STORAGE_KEY);
    const start = saved && saved.trim().length ? saved : EXAMPLE;
    els.input.value = start;
    applyText(start);

    let pending = null;
    els.input.addEventListener("input", () => {
      if (pending) clearTimeout(pending);
      pending = setTimeout(() => applyText(els.input.value), 80);
    });

    els.btnExample.addEventListener("click", () => {
      els.input.value = EXAMPLE;
      applyText(EXAMPLE);
    });

    els.btnRandom.addEventListener("click", () => {
      const t = shuffledTextFromCurrent();
      els.input.value = t;
      applyText(t);
    });

    els.btnResetView.addEventListener("click", () => recenter());

    els.btnPause.addEventListener("click", () => {
      state.paused = !state.paused;
      els.btnPause.setAttribute("aria-pressed", state.paused ? "true" : "false");
      els.btnPause.textContent = state.paused ? "Resume" : "Pause";
    });

    els.btnCopy.addEventListener("click", () => copySeed());

    const ro = new ResizeObserver(() => resizeCanvas());
    ro.observe(els.stage);

    tick();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();

