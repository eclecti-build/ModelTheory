(() => {
  "use strict";

  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element: ${id}`);
    return el;
  };

  const els = {
    msg: $("msg"),
    key: $("key"),
    rounds: $("rounds"),
    roundsOut: $("roundsOut"),
    flip: $("flip"),
    flipRand: $("flipRand"),
    reroll: $("reroll"),
    reset: $("reset"),
    msgHex: $("msgHex"),
    keyHash: $("keyHash"),
    plainBitsLabel: $("plainBitsLabel"),
    flipBitsLabel: $("flipBitsLabel"),
    plainBits: $("plainBits"),
    flipBits: $("flipBits"),
    chart: $("chart"),
    plainOut: $("plainOut"),
    flipOut: $("flipOut"),
    finalDist: $("finalDist"),
    chartMeta: $("chartMeta"),
  };

  const te = new TextEncoder();

  const S = [
    [0x6, 0x4, 0xc, 0x5, 0x0, 0x7, 0x2, 0xe, 0x1, 0xf, 0x3, 0xd, 0x8, 0xa, 0x9, 0xb],
    [0xb, 0x0, 0x8, 0xd, 0x2, 0xf, 0x7, 0xc, 0x9, 0x6, 0x1, 0xe, 0x4, 0xa, 0x5, 0x3],
    [0x7, 0x2, 0xb, 0xe, 0x0, 0x9, 0x4, 0xd, 0xa, 0x1, 0x6, 0xc, 0xf, 0x8, 0x3, 0x5],
    [0x1, 0xd, 0x0, 0xa, 0x6, 0x8, 0xf, 0x3, 0xe, 0x5, 0xb, 0x4, 0x2, 0xc, 0x9, 0x7],
    [0xc, 0x8, 0x2, 0x1, 0xd, 0x4, 0xf, 0x7, 0xa, 0x0, 0x6, 0x9, 0x3, 0xe, 0x5, 0xb],
    [0x5, 0xf, 0x9, 0x0, 0xb, 0x3, 0xe, 0x8, 0x2, 0xa, 0xc, 0x7, 0x1, 0xd, 0x6, 0x4],
    [0x8, 0x6, 0x1, 0x9, 0x0, 0xf, 0x4, 0xa, 0xb, 0x2, 0xe, 0x7, 0xd, 0x3, 0xc, 0x5],
    [0x3, 0xa, 0xd, 0x2, 0xf, 0x8, 0xb, 0x4, 0x1, 0x7, 0x0, 0xe, 0x9, 0x6, 0xc, 0x5],
  ];

  const rotl32 = (x, r) => ((x << r) | (x >>> (32 - r))) >>> 0;
  const u32hex = (x) => (x >>> 0).toString(16).padStart(8, "0");

  const bytesToU32BE = (b, off) =>
    (((b[off] << 24) | (b[off + 1] << 16) | (b[off + 2] << 8) | b[off + 3]) >>> 0);

  const u32ToBytesBE = (x) => new Uint8Array([(x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255]);

  const fnv1a32 = (bytes) => {
    let h = 0x811c9dc5 >>> 0;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  };

  const xorshift32 = (x) => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x >>> 0;
  };

  const deriveSubkeys = (keyText, rounds) => {
    const seed = fnv1a32(te.encode(keyText));
    let x = seed ^ 0xa5c31a31;
    const ks = new Uint32Array(rounds);
    for (let i = 0; i < rounds; i++) {
      x = xorshift32((x + (i + 1) * 0x9e3779b9) >>> 0);
      ks[i] = x >>> 0;
    }
    return { seed, ks };
  };

  const subst32 = (x) => {
    let y = 0;
    for (let i = 0; i < 8; i++) {
      const shift = 28 - i * 4;
      const nib = (x >>> shift) & 0xf;
      y = (y | (S[i][nib] << shift)) >>> 0;
    }
    return y >>> 0;
  };

  const F = (r, k) => {
    let x = (r ^ k) >>> 0;
    x = subst32(x);
    x = (x ^ rotl32(x, 7) ^ rotl32(x, 19) ^ (x >>> 3)) >>> 0;
    x = Math.imul(x ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
    return (x ^ (x >>> 16)) >>> 0;
  };

  const feistelEncrypt = (hi, lo, subkeys) => {
    let L = hi >>> 0;
    let R = lo >>> 0;
    const states = new Array(subkeys.length + 1);
    states[0] = [L, R];
    for (let i = 0; i < subkeys.length; i++) {
      const t = (L ^ F(R, subkeys[i])) >>> 0;
      L = R;
      R = t;
      states[i + 1] = [L, R];
    }
    return { outHi: R >>> 0, outLo: L >>> 0, states };
  };

  const popcnt32 = (x) => {
    x >>>= 0;
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    x = (x + (x >>> 4)) & 0x0f0f0f0f;
    x = x + (x >>> 8);
    x = x + (x >>> 16);
    return x & 0x3f;
  };

  const hamming64 = (aHi, aLo, bHi, bLo) => popcnt32((aHi ^ bHi) >>> 0) + popcnt32((aLo ^ bLo) >>> 0);

  const getBit64 = (hi, lo, idx) => {
    idx = idx | 0;
    if (idx < 32) return (hi >>> (31 - idx)) & 1;
    return (lo >>> (63 - idx)) & 1;
  };

  const flipBit64 = (hi, lo, idx) => {
    idx = idx | 0;
    if (idx < 32) return [hi ^ (1 << (31 - idx)), lo];
    return [hi, lo ^ (1 << (63 - idx))];
  };

  const textToBlock64 = (text) => {
    const b = te.encode(text);
    const p = new Uint8Array(8);
    p.set(b.slice(0, 8));
    const hi = bytesToU32BE(p, 0);
    const lo = bytesToU32BE(p, 4);
    return { hi, lo, bytes: p };
  };

  const block64ToHex = (hi, lo) => u32hex(hi) + u32hex(lo);
  const bytesToHex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

  const randInt = (n) => {
    if (globalThis.crypto && crypto.getRandomValues) {
      const u = new Uint32Array(1);
      crypto.getRandomValues(u);
      return u[0] % n;
    }
    return Math.floor(Math.random() * n);
  };

  const sampleText = () => {
    const pool = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const len = 8;
    let s = "";
    for (let i = 0; i < len; i++) s += pool[randInt(pool.length)];
    return s;
  };

  const sampleKey = () => {
    const pool = "abcdefghijklmnopqrstuvwxyz0123456789";
    const len = 18;
    let s = "";
    for (let i = 0; i < len; i++) s += pool[randInt(pool.length)];
    return s;
  };

  const fitCanvas = (canvas) => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.floor((window.devicePixelRatio || 1) * 100) / 100);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d", { alpha: true });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, cssW: rect.width, cssH: rect.height };
  };

  const drawBits = (canvas, hi, lo, opts) => {
    const { ctx, cssW, cssH } = fitCanvas(canvas);
    const w = cssW;
    const h = cssH;
    ctx.clearRect(0, 0, w, h);

    const pad = Math.max(10, Math.min(18, w * 0.04));
    const gx = 8;
    const gy = 8;
    const size = Math.min((w - pad * 2) / gx, (h - pad * 2) / gy);
    const ox = (w - size * gx) * 0.5;
    const oy = (h - size * gy) * 0.5;
    const gap = Math.max(1, Math.floor(size * 0.08));
    const cell = size - gap;

    const highlight = opts && typeof opts.highlight === "number" ? (opts.highlight | 0) : -1;
    const diffTo = opts && opts.diffTo ? opts.diffTo : null;

    ctx.lineWidth = 1;

    for (let i = 0; i < 64; i++) {
      const x = i % 8;
      const y = (i / 8) | 0;
      const px = ox + x * size + gap * 0.5;
      const py = oy + y * size + gap * 0.5;
      const bit = getBit64(hi, lo, i);
      const d = diffTo ? (bit ^ getBit64(diffTo[0], diffTo[1], i)) : 0;

      let a = bit ? 0.92 : 0.22;
      let hue = 190 + (i * 3) % 90;
      if (d) {
        hue = 62;
        a = 0.95;
      }

      const grad = ctx.createLinearGradient(px, py, px + cell, py + cell);
      grad.addColorStop(0, `hsla(${hue}, 90%, 62%, ${a})`);
      grad.addColorStop(1, `hsla(${hue + 35}, 88%, 50%, ${a * 0.75})`);
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, cell, cell);

      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);

      if (i === highlight) {
        ctx.strokeStyle = "rgba(255,184,107,0.95)";
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, cell - 2, cell - 2);
        ctx.lineWidth = 1;
      }
    }

    ctx.fillStyle = "rgba(245,246,255,0.18)";
    ctx.font = `12px ${getComputedStyle(document.body).fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("0", ox, oy - 16);
    ctx.textAlign = "right";
    ctx.fillText("63", ox + size * 8, oy + size * 8 + 4);
  };

  const drawChart = (canvas, values, rounds) => {
    const { ctx, cssW, cssH } = fitCanvas(canvas);
    const w = cssW;
    const h = cssH;
    ctx.clearRect(0, 0, w, h);

    const padX = Math.max(18, Math.min(30, w * 0.04));
    const padY = Math.max(16, Math.min(28, h * 0.12));
    const x0 = padX;
    const y0 = padY;
    const x1 = w - padX;
    const y1 = h - padY;
    const plotW = Math.max(1, x1 - x0);
    const plotH = Math.max(1, y1 - y0);

    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const yy = y0 + (plotH * i) / 4;
      ctx.moveTo(x0, yy);
      ctx.lineTo(x1, yy);
    }
    ctx.stroke();

    ctx.fillStyle = "rgba(245,246,255,0.42)";
    ctx.font = `12px ${getComputedStyle(document.body).fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText("0", x0, y1 + 14);
    ctx.textAlign = "right";
    ctx.fillText(String(rounds), x1, y1 + 14);

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("64", x0, y0 - 2);

    if (!values || values.length < 2) return;

    const toX = (i) => x0 + (plotW * i) / rounds;
    const toY = (v) => y1 - (plotH * v) / 64;

    const path = new Path2D();
    path.moveTo(toX(0), toY(values[0]));
    for (let i = 1; i < values.length; i++) path.lineTo(toX(i), toY(values[i]));

    ctx.strokeStyle = "rgba(132,247,255,0.88)";
    ctx.lineWidth = 2.25;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke(path);

    const lastX = toX(values.length - 1);
    const lastY = toY(values[values.length - 1]);
    ctx.fillStyle = "rgba(255,184,107,0.95)";
    ctx.beginPath();
    ctx.arc(lastX, lastY, 3.2, 0, Math.PI * 2);
    ctx.fill();
  };

  const clampInt = (x, a, b) => Math.max(a, Math.min(b, x | 0));

  let last = null;

  const recompute = () => {
    const msgText = String(els.msg.value || "");
    const keyText = String(els.key.value || "");
    const rounds = clampInt(Number(els.rounds.value || 16), 1, 24);
    const flipIdx = clampInt(Number(els.flip.value || 0), 0, 63);
    els.roundsOut.textContent = String(rounds);
    els.flip.value = String(flipIdx);
    els.flipBitsLabel.textContent = `bit ${flipIdx}`;

    const msgBlock = textToBlock64(msgText);
    const { seed, ks } = deriveSubkeys(keyText, rounds);
    els.msgHex.querySelector(".mono").textContent = bytesToHex(msgBlock.bytes);
    els.keyHash.querySelector(".mono").textContent = u32hex(seed);

    const encA = feistelEncrypt(msgBlock.hi, msgBlock.lo, ks);
    const flipped = flipBit64(msgBlock.hi, msgBlock.lo, flipIdx);
    const encB = feistelEncrypt(flipped[0], flipped[1], ks);

    const distByRound = new Array(rounds + 1);
    for (let i = 0; i <= rounds; i++) {
      const a = encA.states[i];
      const b = encB.states[i];
      distByRound[i] = hamming64(a[0], a[1], b[0], b[1]);
    }

    els.chartMeta.textContent = `max ${Math.max(...distByRound)} / 64`;
    els.plainOut.textContent = block64ToHex(encA.outHi, encA.outLo);
    els.flipOut.textContent = block64ToHex(encB.outHi, encB.outLo);
    els.finalDist.textContent = `${hamming64(encA.outHi, encA.outLo, encB.outHi, encB.outLo)} / 64`;

    els.plainBitsLabel.textContent = "cipher bits";
    drawBits(els.plainBits, encA.outHi, encA.outLo, { highlight: flipIdx });
    drawBits(els.flipBits, encB.outHi, encB.outLo, { highlight: flipIdx, diffTo: [encA.outHi, encA.outLo] });
    drawChart(els.chart, distByRound, rounds);

    last = { msgBlock, seed, ks, rounds, flipIdx, encA, encB };
  };

  const canvasPickBit = (canvas, ev) => {
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const gx = 8;
    const gy = 8;

    const pad = Math.max(10, Math.min(18, rect.width * 0.04));
    const size = Math.min((rect.width - pad * 2) / gx, (rect.height - pad * 2) / gy);
    const ox = (rect.width - size * gx) * 0.5;
    const oy = (rect.height - size * gy) * 0.5;

    const ix = Math.floor((x - ox) / size);
    const iy = Math.floor((y - oy) / size);
    if (ix < 0 || ix >= 8 || iy < 0 || iy >= 8) return null;
    return iy * 8 + ix;
  };

  const bind = () => {
    const onAny = () => recompute();
    els.msg.addEventListener("input", onAny);
    els.key.addEventListener("input", onAny);
    els.rounds.addEventListener("input", onAny);
    els.flip.addEventListener("input", onAny);

    els.flipRand.addEventListener("click", () => {
      els.flip.value = String(randInt(64));
      recompute();
    });

    els.reroll.addEventListener("click", () => {
      els.msg.value = sampleText();
      els.key.value = sampleKey();
      els.flip.value = String(randInt(64));
      recompute();
    });

    els.reset.addEventListener("click", () => {
      els.msg.value = "HELLODES";
      els.key.value = "salt and smoke";
      els.rounds.value = "16";
      els.flip.value = "0";
      recompute();
    });

    const onPick = (ev) => {
      const idx = canvasPickBit(ev.currentTarget, ev);
      if (idx == null) return;
      els.flip.value = String(idx);
      recompute();
    };
    els.plainBits.addEventListener("pointerdown", onPick);
    els.flipBits.addEventListener("pointerdown", onPick);

    const onResize = () => {
      if (!last) return;
      drawBits(els.plainBits, last.encA.outHi, last.encA.outLo, { highlight: last.flipIdx });
      drawBits(els.flipBits, last.encB.outHi, last.encB.outLo, {
        highlight: last.flipIdx,
        diffTo: [last.encA.outHi, last.encA.outLo],
      });
      const distByRound = new Array(last.rounds + 1);
      for (let i = 0; i <= last.rounds; i++) {
        const a = last.encA.states[i];
        const b = last.encB.states[i];
        distByRound[i] = hamming64(a[0], a[1], b[0], b[1]);
      }
      drawChart(els.chart, distByRound, last.rounds);
    };

    window.addEventListener("resize", () => {
      window.clearTimeout(onResize._t);
      onResize._t = window.setTimeout(onResize, 80);
    });
  };

  const init = () => {
    els.msg.value = "HELLODES";
    els.key.value = "salt and smoke";
    els.rounds.value = "16";
    els.flip.value = "0";
    bind();
    recompute();
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
