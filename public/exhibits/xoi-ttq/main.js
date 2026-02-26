(() => {
  "use strict";

  const SLUG = "xoi-ttq";
  const STORAGE_KEY = `${SLUG}.settings.v1`;

  /** @param {string} sel */
  const $ = (sel) => document.querySelector(sel);

  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: true }));

  const elUnsat = $("#unsat");
  const elPinned = $("#pinned");

  const elVars = /** @type {HTMLInputElement} */ ($("#vars"));
  const elClauses = /** @type {HTMLInputElement} */ ($("#clauses"));
  const elSpeed = /** @type {HTMLInputElement} */ ($("#speed"));
  const elNoise = /** @type {HTMLInputElement} */ ($("#noise"));

  const elVarsV = $("#varsV");
  const elClausesV = $("#clausesV");
  const elSpeedV = $("#speedV");
  const elNoiseV = $("#noiseV");

  const btnPause = $("#pause");
  const btnRandomize = $("#randomize");
  const btnAdd = $("#add");
  const btnReset = $("#reset");
  const btnClearPins = $("#clearPins");

  const elToast = $("#toast");

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function toast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.classList.add("is-on");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => elToast.classList.remove("is-on"), 1700);
  }
  toast._t = 0;

  // Seeded RNG helpers (xmur3 + mulberry32)
  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return h >>> 0;
    };
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const seed = xmur3(`${SLUG}/seed`)();
  let rng = mulberry32(seed);

  /** @type {{value:boolean,pinned:boolean}[]} */
  let vars = [];
  /** @type {{lits:{i:number,neg:boolean}[]}[]} */
  let clauses = [];
  /** @type {boolean[]} */
  let clauseSat = [];
  /** @type {number[][]} */
  let varToClauses = [];

  /** @type {number[]} */
  let unsat = [];
  /** @type {Int32Array} */
  let unsatPos = new Int32Array(0);
  let unsatCount = 0;

  let paused = false;

  const camera = { x: 0, y: 0, z: 1.0 };
  let viewport = { w: 1, h: 1, dpr: 1 };

  /** @type {{x:number,y:number}[]} */
  let nodeBase = [];

  function saveSettings() {
    const data = {
      vars: Number(elVars.value),
      clauses: Number(elClauses.value),
      speed: Number(elSpeed.value),
      noise: Number(elNoise.value),
      cam: { x: camera.x, y: camera.y, z: camera.z },
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore
    }
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data?.vars) elVars.value = String(clamp(Number(data.vars) || 36, 8, 96));
      if (data?.clauses) elClauses.value = String(clamp(Number(data.clauses) || 96, 8, 280));
      if (data?.speed) elSpeed.value = String(clamp(Number(data.speed) || 80, 1, 240));
      if (data?.noise !== undefined) elNoise.value = String(clamp(Number(data.noise) || 0, 0, 100));
      if (data?.cam) {
        camera.x = Number(data.cam.x) || 0;
        camera.y = Number(data.cam.y) || 0;
        camera.z = clamp(Number(data.cam.z) || 1, 0.45, 3.5);
      }
    } catch {
      // ignore
    }
  }

  function setValueLabels() {
    elVarsV.textContent = elVars.value;
    elClausesV.textContent = elClauses.value;
    elSpeedV.textContent = elSpeed.value;
    elNoiseV.textContent = `${elNoise.value}%`;
  }

  function resize() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.floor(window.innerWidth);
    const h = Math.floor(window.innerHeight);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    viewport = { w, h, dpr };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function worldToScreen(p) {
    return {
      x: (p.x - camera.x) * camera.z + viewport.w * 0.5,
      y: (p.y - camera.y) * camera.z + viewport.h * 0.5,
    };
  }

  function screenToWorld(p) {
    return {
      x: (p.x - viewport.w * 0.5) / camera.z + camera.x,
      y: (p.y - viewport.h * 0.5) / camera.z + camera.y,
    };
  }

  function rebuildLayout() {
    const n = vars.length;
    nodeBase = new Array(n);
    const minDim = Math.min(viewport.w, viewport.h);
    const radius = clamp(minDim * 0.28, 140, 340);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const wob = (rng() * 2 - 1) * 0.08;
      const r = radius * (1 + wob);
      nodeBase[i] = { x: Math.cos(a) * r, y: Math.sin(a) * r };
    }
  }

  function makeClause(n, k = 3) {
    const picks = new Set();
    while (picks.size < k) picks.add(Math.floor(rng() * n));
    const lits = [...picks].map((i) => ({ i, neg: rng() < 0.5 }));
    return { lits };
  }

  function litTruth(lit) {
    const v = vars[lit.i].value;
    return lit.neg ? !v : v;
  }

  function clauseIsSat(cl) {
    for (let j = 0; j < cl.lits.length; j++) {
      if (litTruth(cl.lits[j])) return true;
    }
    return false;
  }

  function markUnsat(ci) {
    if (unsatPos[ci] !== -1) return;
    unsatPos[ci] = unsat.length;
    unsat.push(ci);
    unsatCount++;
  }

  function unmarkUnsat(ci) {
    const pos = unsatPos[ci];
    if (pos === -1) return;
    const last = unsat.pop();
    unsatCount--;
    if (last !== ci) {
      unsat[pos] = last;
      unsatPos[last] = pos;
    }
    unsatPos[ci] = -1;
  }

  function setClauseSat(ci, sat) {
    const prev = clauseSat[ci];
    if (prev === sat) return;
    clauseSat[ci] = sat;
    if (sat) unmarkUnsat(ci);
    else markUnsat(ci);
  }

  function buildWorld(nVars, nClauses) {
    rng = mulberry32(xmur3(`${SLUG}/seed/${nVars}/${nClauses}`)());

    vars = new Array(nVars);
    for (let i = 0; i < nVars; i++) vars[i] = { value: rng() < 0.5, pinned: false };

    clauses = new Array(nClauses);
    for (let i = 0; i < nClauses; i++) clauses[i] = makeClause(nVars, 3);

    clauseSat = new Array(nClauses);
    varToClauses = new Array(nVars);
    for (let i = 0; i < nVars; i++) varToClauses[i] = [];

    unsat = [];
    unsatPos = new Int32Array(nClauses);
    unsatPos.fill(-1);
    unsatCount = 0;

    for (let ci = 0; ci < nClauses; ci++) {
      const cl = clauses[ci];
      for (let j = 0; j < cl.lits.length; j++) varToClauses[cl.lits[j].i].push(ci);
      const sat = clauseIsSat(cl);
      clauseSat[ci] = sat;
      if (!sat) markUnsat(ci);
    }

    rebuildLayout();
    toast("New world.");
  }

  function appendClauses(k) {
    const n = vars.length;
    const maxClauses = Number(elClauses.max) || 280;
    const addable = Math.max(0, Math.min(k, maxClauses - clauses.length));
    if (addable === 0) return 0;

    const oldPos = unsatPos;
    const targetLen = clauses.length + addable;
    unsatPos = new Int32Array(targetLen);
    unsatPos.fill(-1);
    for (let i = 0; i < oldPos.length; i++) unsatPos[i] = oldPos[i];

    for (let t = 0; t < addable; t++) {
      const cl = makeClause(n, 3);
      const ci = clauses.length;
      clauses.push(cl);
      clauseSat.push(true);

      for (let j = 0; j < cl.lits.length; j++) varToClauses[cl.lits[j].i].push(ci);
      const sat = clauseIsSat(cl);
      clauseSat[ci] = sat;
      if (!sat) markUnsat(ci);
    }
    return addable;
  }

  function countPinned() {
    let p = 0;
    for (let i = 0; i < vars.length; i++) if (vars[i].pinned) p++;
    return p;
  }

  function simulateFlipScore(i) {
    vars[i].value = !vars[i].value;
    let d = 0;
    const affected = varToClauses[i];
    for (let t = 0; t < affected.length; t++) {
      const ci = affected[t];
      const after = clauseIsSat(clauses[ci]);
      const before = clauseSat[ci];
      if (before && !after) d++;
      else if (!before && after) d--;
    }
    vars[i].value = !vars[i].value;
    return unsatCount + d;
  }

  function applyFlip(i) {
    vars[i].value = !vars[i].value;
    const affected = varToClauses[i];
    for (let t = 0; t < affected.length; t++) {
      const ci = affected[t];
      const sat = clauseIsSat(clauses[ci]);
      setClauseSat(ci, sat);
    }
  }

  // Sound, optional
  let audio = {
    ctx: null,
    gain: null,
    enabled: false,
    last: 0,
  };

  function ensureAudio() {
    if (audio.enabled) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ac = new AudioCtx();
      const g = ac.createGain();
      g.gain.value = 0.0;
      g.connect(ac.destination);
      audio.ctx = ac;
      audio.gain = g;
      audio.enabled = true;
      toast("Sound on.");
    } catch {
      // ignore
    }
  }

  function ping(isGood) {
    if (!audio.enabled || !audio.ctx || !audio.gain) return;
    const now = audio.ctx.currentTime;
    if (now - audio.last < 0.012) return;
    audio.last = now;

    const o = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    const base = isGood ? 420 : 260;
    const wob = (rng() * 2 - 1) * 35;
    o.type = "triangle";
    o.frequency.setValueAtTime(base + wob, now);

    g.gain.setValueAtTime(0.0, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.08);

    o.connect(g);
    g.connect(audio.gain);

    audio.gain.gain.setTargetAtTime(0.85, now, 0.02);
    audio.gain.gain.setTargetAtTime(0.0, now + 0.05, 0.06);

    o.start(now);
    o.stop(now + 0.09);
  }

  function stepOnce(noiseRate) {
    if (paused) return;
    if (unsat.length === 0) return;

    const ci = unsat[Math.floor(rng() * unsat.length)];
    const cl = clauses[ci];

    const candidates = [];
    for (let j = 0; j < cl.lits.length; j++) {
      const vi = cl.lits[j].i;
      if (!vars[vi].pinned && !candidates.includes(vi)) candidates.push(vi);
    }
    if (candidates.length === 0) return;

    let chosen = candidates[0];

    if (rng() < noiseRate) {
      chosen = candidates[Math.floor(rng() * candidates.length)];
    } else {
      let best = Infinity;
      let bests = [];
      for (let t = 0; t < candidates.length; t++) {
        const vi = candidates[t];
        const score = simulateFlipScore(vi);
        if (score < best) {
          best = score;
          bests = [vi];
        } else if (score === best) {
          bests.push(vi);
        }
      }
      chosen = bests[Math.floor(rng() * bests.length)];
    }

    const before = unsatCount;
    applyFlip(chosen);
    const after = unsatCount;
    ping(after <= before);
  }

  function nodeAtScreen(x, y) {
    let best = -1;
    let bestD = 1e9;
    const r = 18;
    for (let i = 0; i < nodeBase.length; i++) {
      const s = worldToScreen(nodeBase[i]);
      const dx = s.x - x;
      const dy = s.y - y;
      const d = dx * dx + dy * dy;
      if (d < r * r && d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function randomizeValues() {
    for (let i = 0; i < vars.length; i++) {
      if (vars[i].pinned) continue;
      const v = rng() < 0.5;
      if (vars[i].value !== v) applyFlip(i);
    }
    toast("Randomized unpinned values.");
  }

  function clearPins() {
    for (let i = 0; i < vars.length; i++) vars[i].pinned = false;
    toast("Pins cleared.");
  }

  // Input wiring
  function wireUI() {
    const onRange = () => {
      setValueLabels();
      saveSettings();
    };

    elVars.addEventListener("input", onRange);
    elClauses.addEventListener("input", onRange);
    elSpeed.addEventListener("input", onRange);
    elNoise.addEventListener("input", onRange);

    elVars.addEventListener("change", () => buildWorld(Number(elVars.value), Number(elClauses.value)));
    elClauses.addEventListener("change", () => buildWorld(Number(elVars.value), Number(elClauses.value)));

    btnPause.addEventListener("click", () => {
      paused = !paused;
      btnPause.textContent = paused ? "resume" : "pause";
      toast(paused ? "Paused." : "Running.");
    });

    btnRandomize.addEventListener("click", () => randomizeValues());

    btnAdd.addEventListener("click", () => {
      const added = appendClauses(10);
      if (added === 0) {
        toast("Clause limit reached.");
        return;
      }
      elClauses.value = String(clauses.length);
      setValueLabels();
      saveSettings();
      toast("Added clauses.");
    });

    btnReset.addEventListener("click", () => buildWorld(Number(elVars.value), Number(elClauses.value)));

    btnClearPins.addEventListener("click", () => clearPins());
  }

  // Pointer interactions: click to pin, drag to pan, wheel to zoom
  let pointer = {
    down: false,
    downX: 0,
    downY: 0,
    lastX: 0,
    lastY: 0,
    downNode: -1,
    moved: false,
    panning: false,
  };

  function wirePointer() {
    canvas.addEventListener("pointerdown", (e) => {
      ensureAudio();
      canvas.setPointerCapture(e.pointerId);
      pointer.down = true;
      pointer.downX = e.clientX;
      pointer.downY = e.clientY;
      pointer.lastX = e.clientX;
      pointer.lastY = e.clientY;
      pointer.moved = false;
      pointer.downNode = nodeAtScreen(e.clientX, e.clientY);
      pointer.panning = pointer.downNode === -1;
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!pointer.down) return;
      const dx = e.clientX - pointer.lastX;
      const dy = e.clientY - pointer.lastY;
      pointer.lastX = e.clientX;
      pointer.lastY = e.clientY;
      if (Math.abs(e.clientX - pointer.downX) + Math.abs(e.clientY - pointer.downY) > 4) pointer.moved = true;
      if (pointer.panning) {
        camera.x -= dx / camera.z;
        camera.y -= dy / camera.z;
      }
    });

    canvas.addEventListener("pointerup", (e) => {
      pointer.down = false;
      if (pointer.downNode !== -1 && !pointer.moved) {
        const i = pointer.downNode;
        if (e.shiftKey) {
          applyFlip(i);
          vars[i].pinned = true;
          toast(`Pinned v${i} = ${vars[i].value ? "1" : "0"}`);
        } else {
          vars[i].pinned = !vars[i].pinned;
          toast(`${vars[i].pinned ? "Pinned" : "Unpinned"} v${i} (${vars[i].value ? "1" : "0"})`);
        }
      }
      pointer.downNode = -1;
      pointer.panning = false;
      saveSettings();
    });

    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const p = { x: e.clientX, y: e.clientY };
        const before = screenToWorld(p);
        const factor = Math.pow(1.0016, -e.deltaY);
        const nz = clamp(camera.z * factor, 0.45, 3.5);
        camera.z = nz;
        const after = screenToWorld(p);
        camera.x += before.x - after.x;
        camera.y += before.y - after.y;
        saveSettings();
      },
      { passive: false }
    );

    window.addEventListener("resize", () => {
      resize();
      rebuildLayout();
    });
  }

  function draw() {
    ctx.clearRect(0, 0, viewport.w, viewport.h);

    // subtle vignette
    const g = ctx.createRadialGradient(
      viewport.w * 0.45,
      viewport.h * 0.35,
      0,
      viewport.w * 0.45,
      viewport.h * 0.35,
      Math.max(viewport.w, viewport.h) * 0.75
    );
    g.addColorStop(0, "rgba(120,170,255,0.045)");
    g.addColorStop(0.55, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.26)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewport.w, viewport.h);

    // clauses
    for (let ci = 0; ci < clauses.length; ci++) {
      const cl = clauses[ci];
      const sat = clauseSat[ci];
      const col = sat ? "rgba(169,189,255,0.14)" : "rgba(255,130,188,0.22)";
      const w = sat ? 1.1 : 1.9;
      const a = sat ? 0.85 : 1.0;

      const pts = cl.lits.map((lit) => worldToScreen(nodeBase[lit.i]));
      const cx = (pts[0].x + pts[1].x + pts[2].x) / 3;
      const cy = (pts[0].y + pts[1].y + pts[2].y) / 3;

      ctx.globalAlpha = a;
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (let j = 0; j < pts.length; j++) {
        const p0 = pts[j];
        const p1 = pts[(j + 1) % pts.length];
        const mx = (p0.x + p1.x) * 0.5;
        const my = (p0.y + p1.y) * 0.5;
        const kx = (mx * 0.72 + cx * 0.28);
        const ky = (my * 0.72 + cy * 0.28);
        if (j === 0) ctx.moveTo(p0.x, p0.y);
        ctx.quadraticCurveTo(kx, ky, p1.x, p1.y);
      }
      ctx.closePath();
      ctx.stroke();

      // literal dots
      for (let j = 0; j < cl.lits.length; j++) {
        const lit = cl.lits[j];
        const p = pts[j];
        const tx = litTruth(lit);
        const dx = cx - p.x;
        const dy = cy - p.y;
        const fx = p.x + dx * 0.34;
        const fy = p.y + dy * 0.34;
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = tx ? "rgba(110,255,224,0.95)" : "rgba(255,110,154,0.9)";
        ctx.beginPath();
        ctx.arc(fx, fy, 2.6, 0, Math.PI * 2);
        ctx.fill();
        if (lit.neg) {
          ctx.globalAlpha = 0.8;
          ctx.strokeStyle = "rgba(240,240,255,0.55)";
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(fx, fy, 5.1, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;

    // nodes
    for (let i = 0; i < vars.length; i++) {
      const p = worldToScreen(nodeBase[i]);
      const v = vars[i].value;
      const pinned = vars[i].pinned;

      const r = 8.7;
      ctx.fillStyle = v ? "rgba(110,255,224,0.92)" : "rgba(255,110,154,0.9)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.65;
      ctx.strokeStyle = v ? "rgba(110,255,224,0.55)" : "rgba(255,110,154,0.55)";
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 3.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1.0;

      if (pinned) {
        ctx.strokeStyle = "rgba(238,241,255,0.78)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 6.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  let lastT = performance.now();
  let accum = 0;
  function frame(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000);
    lastT = t;

    const speed = Number(elSpeed.value);
    const stepsPerSecond = speed * 30;
    accum += dt * stepsPerSecond;
    const noiseRate = clamp(Number(elNoise.value) / 100, 0, 1);

    const steps = Math.min(2400, Math.floor(accum));
    if (!paused) {
      for (let s = 0; s < steps; s++) stepOnce(noiseRate);
    }
    accum -= steps;

    if (elUnsat) elUnsat.textContent = String(unsatCount);
    if (elPinned) elPinned.textContent = String(countPinned());

    draw();
    requestAnimationFrame(frame);
  }

  // Boot
  loadSettings();
  setValueLabels();
  resize();
  wireUI();
  wirePointer();
  buildWorld(Number(elVars.value), Number(elClauses.value));
  requestAnimationFrame(frame);
})();
