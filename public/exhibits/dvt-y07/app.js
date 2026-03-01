(() => {
  "use strict";

  const el = (id) => {
    const node = document.getElementById(id);
    if (!node) throw new Error(`Missing element: ${id}`);
    return node;
  };

  const ui = {
    size: el("sizeSelect"),

    ax: {
      reflexive: el("axReflexive"),
      irreflexive: el("axIrreflexive"),
      symmetric: el("axSymmetric"),
      antisymmetric: el("axAntisymmetric"),
      transitive: el("axTransitive"),
      total: el("axTotal"),
      tournament: el("axTournament"),
      noLoops: el("axNoLoops"),

      pNonempty: el("axPNonempty"),
      pEmpty: el("axPEmpty"),
      pAll: el("axPAll"),
      pExactlyOne: el("axPExactlyOne"),
      pUpwardClosed: el("axPUpwardClosed"),
      pDownwardClosed: el("axPDownwardClosed"),
    },

    btnRecount: el("btnRecount"),
    btnStop: el("btnStop"),
    btnExample: el("btnExample"),

    statusPill: el("statusPill"),
    statusMeta: el("statusMeta"),
    progressFill: el("progressFill"),

    outCount: el("outCount"),
    outTotal: el("outTotal"),
    outFrac: el("outFrac"),
    outLog2: el("outLog2"),

    witnessHint: el("witnessHint"),
    matrix: el("matrix"),

    canvas: el("canvas"),
  };

  const ctx = ui.canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas context not available");

  const state = {
    runId: 0,
    running: false,
    lastResult: null,
    witnessMasks: [],
    witnessPick: null,
  };

  function setStatus(kind, text, meta) {
    ui.statusPill.classList.remove("good", "bad");
    if (kind === "good") ui.statusPill.classList.add("good");
    if (kind === "bad") ui.statusPill.classList.add("bad");
    ui.statusPill.textContent = text;
    ui.statusMeta.textContent = meta;
  }

  function setProgress(frac) {
    const pct = Math.max(0, Math.min(1, frac)) * 100;
    ui.progressFill.style.width = `${pct.toFixed(1)}%`;
  }

  function fmtInt(n) {
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(n);
  }

  function fmtFrac(num, den) {
    if (den === 0) return "0";
    const f = num / den;
    if (!Number.isFinite(f)) return "0";
    if (f === 0) return "0";
    if (f === 1) return "1";
    if (f < 0.0001) return f.toExponential(2);
    if (f < 0.01) return f.toFixed(4);
    if (f < 0.1) return f.toFixed(3);
    return f.toFixed(2);
  }

  function popcount32(x) {
    x >>>= 0;
    x -= (x >>> 1) & 0x55555555;
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function bitAt(rBits, n, i, j) {
    const k = i * n + j;
    return (rBits >>> k) & 1;
  }

  function computeRowMasks(rBits, n) {
    const rows = new Array(n);
    for (let i = 0; i < n; i++) {
      let row = 0;
      const base = i * n;
      for (let j = 0; j < n; j++) {
        const k = base + j;
        if ((rBits >>> k) & 1) row |= 1 << j;
      }
      rows[i] = row;
    }
    return rows;
  }

  function computeColMasks(rBits, n) {
    const cols = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      const base = i * n;
      for (let j = 0; j < n; j++) {
        const k = base + j;
        if ((rBits >>> k) & 1) cols[j] |= 1 << i;
      }
    }
    return cols;
  }

  function checkAxioms({ n, rBits, pBits, ax }) {
    if (ax.noLoops || ax.irreflexive) {
      for (let i = 0; i < n; i++) {
        const k = i * n + i;
        if ((rBits >>> k) & 1) return false;
      }
    }

    if (ax.reflexive) {
      for (let i = 0; i < n; i++) {
        const k = i * n + i;
        if (((rBits >>> k) & 1) === 0) return false;
      }
    }

    if (ax.symmetric) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = bitAt(rBits, n, i, j);
          const b = bitAt(rBits, n, j, i);
          if (a !== b) return false;
        }
      }
    }

    if (ax.antisymmetric) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = bitAt(rBits, n, i, j);
          const b = bitAt(rBits, n, j, i);
          if (a && b) return false;
        }
      }
    }

    if (ax.total || ax.tournament) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = bitAt(rBits, n, i, j);
          const b = bitAt(rBits, n, j, i);
          if (ax.tournament) {
            if ((a ^ b) === 0) return false;
          } else {
            if ((a | b) === 0) return false;
          }
        }
      }
    }

    let rows = null;
    if (ax.transitive || ax.pUpwardClosed) {
      rows = computeRowMasks(rBits, n);
    }
    if (ax.transitive) {
      for (let i = 0; i < n; i++) {
        const ri = rows[i];
        for (let j = 0; j < n; j++) {
          if ((ri >>> j) & 1) {
            const rj = rows[j];
            if (((ri | rj) >>> 0) !== (ri >>> 0)) return false;
          }
        }
      }
    }

    const fullMask = (1 << n) - 1;
    if (ax.pEmpty && pBits !== 0) return false;
    if (ax.pNonempty && pBits === 0) return false;
    if (ax.pAll && pBits !== fullMask) return false;
    if (ax.pExactlyOne && popcount32(pBits) !== 1) return false;

    if (ax.pUpwardClosed) {
      for (let x = 0; x < n; x++) {
        if ((pBits >>> x) & 1) {
          const reach = rows[x];
          if (((pBits | reach) >>> 0) !== (pBits >>> 0)) return false;
        }
      }
    }

    if (ax.pDownwardClosed) {
      const cols = computeColMasks(rBits, n);
      for (let x = 0; x < n; x++) {
        if ((pBits >>> x) & 1) {
          const incoming = cols[x];
          if (((pBits | incoming) >>> 0) !== (pBits >>> 0)) return false;
        }
      }
    }

    return true;
  }

  function currentAxioms() {
    return {
      reflexive: ui.ax.reflexive.checked,
      irreflexive: ui.ax.irreflexive.checked,
      symmetric: ui.ax.symmetric.checked,
      antisymmetric: ui.ax.antisymmetric.checked,
      transitive: ui.ax.transitive.checked,
      total: ui.ax.total.checked,
      tournament: ui.ax.tournament.checked,
      noLoops: ui.ax.noLoops.checked,

      pNonempty: ui.ax.pNonempty.checked,
      pEmpty: ui.ax.pEmpty.checked,
      pAll: ui.ax.pAll.checked,
      pExactlyOne: ui.ax.pExactlyOne.checked,
      pUpwardClosed: ui.ax.pUpwardClosed.checked,
      pDownwardClosed: ui.ax.pDownwardClosed.checked,
    };
  }

  function totalStructures(n) {
    const bits = n * n + n;
    return 1 << bits;
  }

  function updateOutputs({ count, total }) {
    ui.outCount.textContent = fmtInt(count);
    ui.outTotal.textContent = fmtInt(total);
    ui.outFrac.textContent = fmtFrac(count, total);
    if (count <= 0) ui.outLog2.textContent = "-∞";
    else ui.outLog2.textContent = Math.log2(count).toFixed(2);
  }

  function setMatrixFromMask(n, rBits) {
    ui.matrix.innerHTML = "";
    ui.matrix.style.gridTemplateRows = `repeat(${n}, auto)`;
    for (let i = 0; i < n; i++) {
      const row = document.createElement("div");
      row.className = "matrixRow";
      row.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
      for (let j = 0; j < n; j++) {
        const cell = document.createElement("div");
        const on = bitAt(rBits, n, i, j) === 1;
        cell.className = `cell${on ? " on" : ""}${i === j ? " diag" : ""}`;
        cell.textContent = on ? "1" : "0";
        row.appendChild(cell);
      }
      ui.matrix.appendChild(row);
    }
  }

  function drawWitness(n, rBits, pBits) {
    const w = ui.canvas.width;
    const h = ui.canvas.height;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    const scale = window.devicePixelRatio || 1;
    const cssW = ui.canvas.getBoundingClientRect().width;
    const cssH = ui.canvas.getBoundingClientRect().height;
    const targetW = Math.max(2, Math.floor(cssW * scale));
    const targetH = Math.max(2, Math.floor(cssH * scale));
    if (ui.canvas.width !== targetW || ui.canvas.height !== targetH) {
      ui.canvas.width = targetW;
      ui.canvas.height = targetH;
    }

    const W = ui.canvas.width;
    const H = ui.canvas.height;

    ctx.fillStyle = "#0b0f18";
    ctx.fillRect(0, 0, W, H);

    const cx = W * 0.5;
    const cy = H * 0.47;
    const rad = Math.min(W, H) * 0.31;
    const positions = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      positions[i] = {
        x: cx + Math.cos(a) * rad,
        y: cy + Math.sin(a) * rad,
      };
    }

    const edgeAlpha = 0.55;
    const edgeColor = "rgba(125, 211, 252, 0.75)";
    const edgeColor2 = "rgba(167, 139, 250, 0.70)";

    function arrow(x1, y1, x2, y2, tint) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const d = Math.hypot(dx, dy) || 1;
      const ux = dx / d;
      const uy = dy / d;
      const pad = 18;
      const sx = x1 + ux * pad;
      const sy = y1 + uy * pad;
      const ex = x2 - ux * pad;
      const ey = y2 - uy * pad;

      ctx.globalAlpha = edgeAlpha;
      ctx.strokeStyle = tint;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const mx = (sx + ex) * 0.5;
      const my = (sy + ey) * 0.5;
      const bend = 22;
      const nx = -uy;
      const ny = ux;
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx + nx * bend, my + ny * bend, ex, ey);
      ctx.stroke();

      const ah = 10;
      const aw = 7;
      ctx.beginPath();
      ctx.fillStyle = tint;
      ctx.globalAlpha = 0.78;
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - ux * ah + nx * aw, ey - uy * ah + ny * aw);
      ctx.lineTo(ex - ux * ah - nx * aw, ey - uy * ah - ny * aw);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (bitAt(rBits, n, i, j) === 1) {
          const a = positions[i];
          const b = positions[j];
          const tint = (i + j) % 2 === 0 ? edgeColor : edgeColor2;
          arrow(a.x, a.y, b.x, b.y, tint);
        }
      }
    }

    for (let i = 0; i < n; i++) {
      const inP = ((pBits >>> i) & 1) === 1;
      const p = positions[i];
      ctx.beginPath();
      ctx.fillStyle = inP ? "rgba(52, 211, 153, 0.95)" : "rgba(251, 113, 133, 0.92)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
      ctx.lineWidth = 2;
      ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(0,0,0,0.62)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = `600 ${Math.max(12, Math.floor(Math.min(W, H) * 0.020))}px ${getComputedStyle(document.documentElement).getPropertyValue("--mono")}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), p.x, p.y + 0.5);
    }

    ctx.restore();
  }

  function setWitness(n, mask) {
    if (mask == null) {
      ui.witnessHint.textContent = "No witness to show.";
      ui.btnExample.disabled = true;
      setMatrixFromMask(n, 0);
      drawWitness(n, 0, 0);
      return;
    }
    const rBits = mask & ((1 << (n * n)) - 1);
    const pBits = mask >>> (n * n);
    ui.witnessHint.textContent = "A sampled structure that satisfies your selected axioms.";
    ui.btnExample.disabled = state.witnessMasks.length === 0;
    setMatrixFromMask(n, rBits);
    drawWitness(n, rBits, pBits);
  }

  function pickNewWitness() {
    if (!state.lastResult || state.witnessMasks.length === 0) return;
    const idx = Math.floor(Math.random() * state.witnessMasks.length);
    state.witnessPick = state.witnessMasks[idx];
    setWitness(state.lastResult.n, state.witnessPick);
  }

  function recount() {
    const n = Number(ui.size.value) || 4;
    const ax = currentAxioms();

    state.runId++;
    const runId = state.runId;
    state.running = true;
    state.lastResult = null;
    state.witnessMasks = [];
    state.witnessPick = null;

    ui.btnStop.disabled = false;
    ui.btnExample.disabled = true;

    const total = totalStructures(n);
    updateOutputs({ count: 0, total });
    setProgress(0);
    setStatus("neutral", "Counting", "Starting...");

    const rBitsCount = n * n;
    const rMask = (1 << rBitsCount) - 1;
    const witnessCap = 24;

    let mask = 0;
    let count = 0;
    const t0 = performance.now();
    let lastUi = t0;

    function step() {
      if (runId !== state.runId) return;
      if (!state.running) return;

      const sliceStart = performance.now();
      const timeBudgetMs = 12;

      while (mask < total) {
        const rBits = mask & rMask;
        const pBits = mask >>> rBitsCount;
        if (checkAxioms({ n, rBits, pBits, ax })) {
          count++;
          if (state.witnessMasks.length < witnessCap) {
            state.witnessMasks.push(mask);
          } else {
            const r = Math.floor(Math.random() * count);
            if (r < witnessCap) state.witnessMasks[r] = mask;
          }
        }
        mask++;

        if (performance.now() - sliceStart > timeBudgetMs) break;
      }

      const now = performance.now();
      if (now - lastUi > 80 || mask >= total) {
        const frac = mask / total;
        setProgress(frac);
        updateOutputs({ count, total });

        const elapsed = Math.max(1, now - t0);
        const rate = mask / elapsed;
        const remain = (total - mask) / Math.max(0.00001, rate);
        const remainSec = Math.max(0, remain / 1000);

        const meta =
          mask >= total
            ? `Done in ${(elapsed / 1000).toFixed(2)}s.`
            : `${fmtInt(mask)} checked. About ${remainSec.toFixed(1)}s left.`;
        setStatus("neutral", "Counting", meta);
        lastUi = now;
      }

      if (mask >= total) {
        state.running = false;
        state.lastResult = { n, ax, count, total };
        ui.btnStop.disabled = true;
        ui.btnExample.disabled = state.witnessMasks.length === 0;
        setProgress(1);
        setStatus(count > 0 ? "good" : "bad", "Done", count > 0 ? "Found at least one model." : "No models.");
        state.witnessPick = state.witnessMasks.length ? state.witnessMasks[0] : null;
        setWitness(n, state.witnessPick);
        return;
      }

      requestAnimationFrame(step);
    }

    requestAnimationFrame(step);
  }

  function stop() {
    state.running = false;
    ui.btnStop.disabled = true;
    setStatus("bad", "Stopped", "Computation stopped.");
  }

  function onAnyChange() {
    if (state.running) return;
    setStatus("neutral", "Idle", "Press Count models to run the counter.");
    setProgress(0);
  }

  ui.btnRecount.addEventListener("click", () => recount());
  ui.btnStop.addEventListener("click", () => stop());
  ui.btnExample.addEventListener("click", () => pickNewWitness());

  ui.size.addEventListener("change", onAnyChange);
  for (const k of Object.keys(ui.ax)) ui.ax[k].addEventListener("change", onAnyChange);

  function initialPaint() {
    const n = Number(ui.size.value) || 4;
    updateOutputs({ count: 0, total: totalStructures(n) });
    setStatus("neutral", "Idle", "Press Count models to run the counter.");
    setProgress(0);
    setWitness(n, null);
  }

  initialPaint();
})();
