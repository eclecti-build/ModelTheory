(() => {
  const el = (id) => document.getElementById(id);
  const canvas = el("scene");
  const ctx = canvas.getContext("2d", { alpha: false });

  const seedInput = el("seed");
  const nRange = el("n");
  const nValue = el("nValue");
  const speedRange = el("speed");
  const speedValue = el("speedValue");
  const wrap = el("wrap");
  const peekBtn = el("peek");

  const statsCost = el("cost");
  const statsSteps = el("steps");
  const statsFound = el("found");
  const detailsEl = el("details");

  const btnRestart = el("restart");
  const btnScramble = el("scramble");
  const btnHide = el("hide");

  const checks = {
    reflexive: el("c_reflexive"),
    irreflexive: el("c_irreflexive"),
    symmetric: el("c_symmetric"),
    antisymmetric: el("c_antisymmetric"),
    transitive: el("c_transitive"),
    total: el("c_total"),
    functional: el("c_functional"),
    acyclic: el("c_acyclic"),
    has3Cycle: el("c_has3cycle"),
    existsP: el("c_existsP"),
    pSubsetQ: el("c_psubsetq"),
    existsSink: el("c_existssink"),
  };

  const DPR = () => Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  let w = 0;
  let h = 0;
  let dprNow = 0;
  function resize() {
    const newW = Math.max(1, Math.floor(canvas.clientWidth));
    const newH = Math.max(1, Math.floor(canvas.clientHeight));
    const dpr = DPR();
    if (newW === w && newH === h && dpr === dprNow) return;
    w = newW;
    h = newH;
    dprNow = dpr;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }
  window.addEventListener("resize", resize);

  let pointer = { x: 0.5, y: 0.5, down: false };
  window.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = (e.clientX - rect.left) / Math.max(1, rect.width);
    pointer.y = (e.clientY - rect.top) / Math.max(1, rect.height);
  });
  window.addEventListener("pointerdown", () => (pointer.down = true));
  window.addEventListener("pointerup", () => (pointer.down = false));

  let worker = null;
  let runJitter = 1;

  let model = null;
  let cost = null;
  let steps = 0;
  let details = null;
  let enabled = null;

  function currentSettings() {
    const n = parseInt(nRange.value, 10);
    const stepsPerTick = parseInt(speedRange.value, 10);
    const seed = seedInput.value;
    const settings = {
      n,
      stepsPerTick,
      seed,
      seedJitter: runJitter,
    };
    for (const k of Object.keys(checks)) settings[k] = !!checks[k].checked;
    if (settings.reflexive && settings.irreflexive) settings.irreflexive = false;
    return settings;
  }

  function syncMutualExclusion() {
    if (checks.reflexive.checked) checks.irreflexive.checked = false;
    if (checks.irreflexive.checked) checks.reflexive.checked = false;
    checks.irreflexive.disabled = checks.reflexive.checked;
    checks.reflexive.disabled = checks.irreflexive.checked;
  }

  function startWorker() {
    runJitter = (runJitter + 1) >>> 0;
    syncMutualExclusion();

    if (worker) worker.terminate();
    worker = new Worker("./worker.js");

    worker.onmessage = (e) => {
      const msg = e.data || {};
      if (msg.type === "state") {
        model = {
          n: msg.n,
          edges: msg.edges,
          P: msg.P,
          Q: msg.Q,
        };
        cost = msg.cost;
        steps = msg.steps;
        details = msg.details;
        enabled = msg.enabled;
        paintStats();
      }
    };

    worker.postMessage({ type: "start", settings: currentSettings() });
  }

  function paintStats() {
    if (typeof cost === "number") {
      statsCost.textContent = String(cost);
      statsFound.textContent = cost === 0 ? "yes" : "no";
      statsFound.className = cost === 0 ? "ok" : "no";
    } else {
      statsCost.textContent = "…";
      statsFound.textContent = "…";
      statsFound.className = "";
    }
    statsSteps.textContent = String(steps);

    if (!details || !enabled) {
      detailsEl.textContent = "…";
      return;
    }

    const order = [
      ["reflexive", "Reflexive"],
      ["irreflexive", "Irreflexive"],
      ["symmetric", "Symmetric"],
      ["antisymmetric", "Antisymmetric"],
      ["transitive", "Transitive"],
      ["total", "Total"],
      ["functional", "Functional"],
      ["acyclic", "Acyclic"],
      ["has3Cycle", "Has 3-cycle"],
      ["existsP", "Exists P"],
      ["pSubsetQ", "P subset Q"],
      ["existsSink", "Exists sink"],
    ];

    const lines = [];
    for (const [k, label] of order) {
      if (!enabled[k]) continue;
      const v = details[k] ?? 0;
      const ok = v === 0;
      lines.push(`${ok ? "OK" : "NO"}  ${label}  (${v})`);
    }
    detailsEl.textContent = lines.length ? lines.join("\n") : "No constraints selected.";
  }

  function scrambleSeed() {
    const a = Math.floor(Math.random() * 9999);
    const b = Math.floor(Math.random() * 9999);
    const words = ["small", "sharp", "quiet", "dense", "wild", "plain", "lost", "local", "slow", "hard", "soft"];
    seedInput.value = `${words[Math.floor(Math.random() * words.length)]} ${a} ${b}`;
  }

  function setCollapsed(collapsed) {
    wrap.classList.toggle("collapsed", collapsed);
    peekBtn.classList.toggle("show", collapsed);
  }

  btnRestart.addEventListener("click", startWorker);
  btnScramble.addEventListener("click", () => {
    scrambleSeed();
    startWorker();
  });

  btnHide.addEventListener("click", () => {
    setCollapsed(true);
  });

  peekBtn.addEventListener("click", () => setCollapsed(false));

  seedInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") startWorker();
  });

  nRange.addEventListener("input", () => {
    nValue.textContent = nRange.value;
  });
  nRange.addEventListener("change", startWorker);

  speedRange.addEventListener("input", () => {
    speedValue.textContent = speedRange.value;
  });
  speedRange.addEventListener("change", startWorker);

  for (const k of Object.keys(checks)) {
    checks[k].addEventListener("change", () => {
      if (k === "reflexive" || k === "irreflexive") syncMutualExclusion();
      startWorker();
    });
  }

  function bg() {
    ctx.fillStyle = "#06070a";
    ctx.fillRect(0, 0, w, h);
  }

  function drawArrow(ax, ay, bx, by, alpha, width, curveSign = 0) {
    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    const px = -ny;
    const py = nx;

    const inset = 13;
    const startX = ax + nx * inset;
    const startY = ay + ny * inset;
    const endX = bx - nx * inset;
    const endY = by - ny * inset;

    const bend = curveSign * Math.min(60, dist * 0.18);
    const mx = (startX + endX) * 0.5 + px * bend;
    const my = (startY + endY) * 0.5 + py * bend;

    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(mx, my, endX, endY);
    ctx.stroke();

    const tx = endX - mx;
    const ty = endY - my;
    const td = Math.hypot(tx, ty) || 1;
    const ux = tx / td;
    const uy = ty / td;
    const hx = -uy;
    const hy = ux;
    const head = 7 + width * 0.8;
    const wing = 4 + width * 0.6;

    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(endX - ux * head + hx * wing, endY - uy * head + hy * wing);
    ctx.lineTo(endX - ux * head - hx * wing, endY - uy * head - hy * wing);
    ctx.closePath();
    ctx.fill();
  }

  function drawLoop(x, y, alpha) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(x + 8, y - 7, 9, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawNode(x, y, isQ, isP, label) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = isQ ? "rgba(170, 210, 255, 0.22)" : "rgba(255, 255, 255, 0.08)";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isP) {
      ctx.strokeStyle = "rgba(155, 255, 210, 0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 14.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y + 0.5);
  }

  function render(time) {
    requestAnimationFrame(render);
    resize();
    bg();

    if (!model) return;
    const n = model.n;
    const edges = model.edges;
    const P = model.P;
    const Q = model.Q;

    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = Math.min(w, h) * 0.34;

    const px = (pointer.x - 0.5) * 2;
    const py = (pointer.y - 0.5) * 2;
    const rot = (time / 1000) * 0.08 + px * 0.35;
    const squish = 0.92 + 0.12 * (0.5 + 0.5 * Math.sin(time / 1700 + py));

    const pos = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      pos.push({
        x: cx + Math.cos(a) * radius,
        y: cy + Math.sin(a) * radius * squish,
      });
    }

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "rgba(170, 210, 255, 0.28)";
    ctx.fillStyle = "rgba(170, 210, 255, 0.32)";

    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (!edges[a * n + b]) continue;
        const A = pos[a];
        const B = pos[b];
        if (a === b) {
          ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
          drawLoop(A.x, A.y, 0.65);
          continue;
        }

        const rev = edges[b * n + a] ? 1 : 0;
        const curveSign = rev ? (a < b ? 1 : -1) : 0.35 * (a < b ? 1 : -1);
        const alpha = rev ? 0.22 : 0.18;
        const width = rev ? 1.3 : 1.1;
        ctx.strokeStyle = "rgba(170, 210, 255, 0.26)";
        ctx.fillStyle = "rgba(170, 210, 255, 0.32)";
        drawArrow(A.x, A.y, B.x, B.y, alpha, width, curveSign);
      }
    }

    ctx.restore();

    for (let i = 0; i < n; i++) {
      const p = pos[i];
      drawNode(p.x, p.y, !!Q[i], !!P[i], String(i + 1));
    }

    ctx.globalCompositeOperation = "source-over";
  }

  nValue.textContent = nRange.value;
  speedValue.textContent = speedRange.value;
  scrambleSeed();
  setCollapsed(false);
  startWorker();
  requestAnimationFrame(render);
})();

