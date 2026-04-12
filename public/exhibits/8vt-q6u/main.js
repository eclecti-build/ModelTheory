(() => {
  const $ = (id) => document.getElementById(id);

  const elSize = $("size");
  const elSizeVal = $("sizeVal");
  const elBadge = $("badge");
  const elMsg = $("msg");
  const elEdgeCount = $("edgeCount");
  const elSvg = $("svg");
  const elMatrixWrap = $("matrixWrap");

  const btnReforge = $("btnReforge");
  const btnShuffle = $("btnShuffle");
  const btnFreeze = $("btnFreeze");
  const btnSound = $("btnSound");

  const ax = {
    reflexive: $("ax_reflexive"),
    irreflexive: $("ax_irreflexive"),
    symmetric: $("ax_symmetric"),
    antisymmetric: $("ax_antisymmetric"),
    transitive: $("ax_transitive"),
    total: $("ax_total"),
    function: $("ax_function"),
  };

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const TAU = Math.PI * 2;

  const state = {
    n: 6,
    mat: null, // Int8Array of -1/0/1
    pins: new Map(), // "i,j" -> 0|1
    frozen: false,
    soundOn: false,
    audio: null,
    rng: mulberry32((Date.now() ^ (Math.random() * 1e9)) >>> 0),
    labelPerm: null,
    frame: 0,
  };

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function idx(n, i, j) {
    return i * n + j;
  }

  function get(mat, n, i, j) {
    return mat[idx(n, i, j)];
  }

  function setCell(mat, n, i, j, v) {
    const k = idx(n, i, j);
    const cur = mat[k];
    if (cur === v) return true;
    if (cur !== -1 && cur !== v) return false;
    mat[k] = v;
    return true;
  }

  function badge(kind, text) {
    elBadge.classList.remove("good", "bad");
    if (kind) elBadge.classList.add(kind);
    elBadge.textContent = text;
  }

  function msg(text) {
    elMsg.textContent = text;
  }

  function readAxioms() {
    return {
      reflexive: ax.reflexive.checked,
      irreflexive: ax.irreflexive.checked,
      symmetric: ax.symmetric.checked,
      antisymmetric: ax.antisymmetric.checked,
      transitive: ax.transitive.checked,
      total: ax.total.checked,
      functional: ax.function.checked,
    };
  }

  function quickUnsatReason(A) {
    if (A.reflexive && A.irreflexive) return "Reflexive and irreflexive conflict.";
    if (A.antisymmetric && A.symmetric) {
      return "Symmetric and antisymmetric force only diagonal arrows.";
    }
    if (A.functional && A.irreflexive && A.symmetric && state.n % 2 === 1) {
      return "Odd size with symmetric one-outgoing is hard without loops.";
    }
    return null;
  }

  function cloneMat(mat) {
    const c = new Int8Array(mat.length);
    c.set(mat);
    return c;
  }

  function applyForced(mat, n, A, pins) {
    let changed = false;

    for (let i = 0; i < n; i++) {
      if (A.reflexive) {
        if (!setCell(mat, n, i, i, 1)) return { ok: false };
      }
      if (A.irreflexive) {
        if (!setCell(mat, n, i, i, 0)) return { ok: false };
      }
    }

    for (const [key, val] of pins.entries()) {
      const [iStr, jStr] = key.split(",");
      const i = Number(iStr);
      const j = Number(jStr);
      if (!setCell(mat, n, i, j, val)) return { ok: false };
    }

    if (A.symmetric) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = get(mat, n, i, j);
          const b = get(mat, n, j, i);
          if (a !== -1 && b === -1) {
            if (!setCell(mat, n, j, i, a)) return { ok: false };
            changed = true;
          } else if (b !== -1 && a === -1) {
            if (!setCell(mat, n, i, j, b)) return { ok: false };
            changed = true;
          } else if (a !== -1 && b !== -1 && a !== b) {
            return { ok: false };
          }
        }
      }
    }

    if (A.antisymmetric) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const a = get(mat, n, i, j);
          if (a === 1) {
            const b = get(mat, n, j, i);
            if (b === 1) return { ok: false };
            if (b === -1) {
              if (!setCell(mat, n, j, i, 0)) return { ok: false };
              changed = true;
            }
          }
        }
      }
    }

    if (A.total) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = get(mat, n, i, j);
          const b = get(mat, n, j, i);
          if (a === 0 && b === 0) return { ok: false };
          if (a === 0 && b === -1) {
            if (!setCell(mat, n, j, i, 1)) return { ok: false };
            changed = true;
          }
          if (b === 0 && a === -1) {
            if (!setCell(mat, n, i, j, 1)) return { ok: false };
            changed = true;
          }
        }
      }
    }

    if (A.functional) {
      for (let i = 0; i < n; i++) {
        let ones = 0;
        let unknowns = 0;
        let lastUnknownJ = -1;
        for (let j = 0; j < n; j++) {
          const v = get(mat, n, i, j);
          if (v === 1) ones++;
          else if (v === -1) {
            unknowns++;
            lastUnknownJ = j;
          }
        }
        if (ones > 1) return { ok: false };
        if (unknowns === 0 && ones !== 1) return { ok: false };
        if (ones === 1) {
          for (let j = 0; j < n; j++) {
            if (get(mat, n, i, j) === -1) {
              if (!setCell(mat, n, i, j, 0)) return { ok: false };
              changed = true;
            }
          }
        } else if (ones === 0 && unknowns === 1) {
          if (!setCell(mat, n, i, lastUnknownJ, 1)) return { ok: false };
          changed = true;
        }
      }
    }

    if (A.transitive) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (get(mat, n, i, j) !== 1) continue;
          for (let k = 0; k < n; k++) {
            if (get(mat, n, j, k) !== 1) continue;
            if (!setCell(mat, n, i, k, 1)) return { ok: false };
            changed = true;
          }
        }
      }
    }

    return { ok: true, changed };
  }

  function propagate(mat, n, A, pins) {
    for (let iter = 0; iter < 30; iter++) {
      const r = applyForced(mat, n, A, pins);
      if (!r.ok) return false;
      if (!r.changed) return true;
    }
    return true;
  }

  function pickNext(mat, n, A, rng) {
    const cands = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (get(mat, n, i, j) === -1) cands.push([i, j]);
      }
    }
    if (!cands.length) return null;
    for (let t = cands.length - 1; t > 0; t--) {
      const u = (rng() * (t + 1)) | 0;
      const tmp = cands[t];
      cands[t] = cands[u];
      cands[u] = tmp;
    }
    for (const [i, j] of cands) {
      if (i !== j) return [i, j];
    }
    return cands[0];
  }

  function solveOnce(n, A, pins, rng) {
    const mat = new Int8Array(n * n);
    mat.fill(-1);
    if (!propagate(mat, n, A, pins)) return null;

    function rec() {
      const pick = pickNext(mat, n, A, rng);
      if (!pick) return true;
      const [i, j] = pick;
      const first = rng() < 0.5 ? 1 : 0;
      const second = 1 - first;
      for (const v of [first, second]) {
        const snap = cloneMat(mat);
        if (!setCell(mat, n, i, j, v)) {
          mat.set(snap);
          continue;
        }
        if (!propagate(mat, n, A, pins)) {
          mat.set(snap);
          continue;
        }
        if (rec()) return true;
        mat.set(snap);
      }
      return false;
    }

    if (!rec()) return null;

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (get(mat, n, i, j) === -1) {
          if (!setCell(mat, n, i, j, 0)) return null;
        }
      }
    }
    return mat;
  }

  function solve(n, A, pins, rng) {
    const reason = quickUnsatReason(A);
    if (reason) return { ok: false, reason };
    const tries = 140;
    for (let t = 0; t < tries; t++) {
      const seed = ((t + 1) * 1103515245) ^ ((rng() * 1e9) | 0);
      const local = mulberry32(seed >>> 0);
      const m = solveOnce(n, A, pins, local);
      if (m) return { ok: true, mat: m };
    }
    return { ok: false, reason: "No world found. Try fewer rules or a different size." };
  }

  function permuteMatrix(mat, n, perm) {
    const out = new Int8Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const a = perm[i];
        const b = perm[j];
        out[idx(n, i, j)] = get(mat, n, a, b);
      }
    }
    return out;
  }

  function makePermutation(n, rng) {
    const p = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    return p;
  }

  function countEdges(mat, n) {
    let c = 0;
    for (let i = 0; i < n * n; i++) if (mat[i] === 1) c++;
    return c;
  }

  function ensureDefs(svg) {
    const existing = svg.querySelector("defs");
    if (existing) return existing;
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    defs.innerHTML = `
      <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="rgba(255,255,255,0.72)"></path>
      </marker>
      <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="2.5" result="b"></feGaussianBlur>
        <feMerge>
          <feMergeNode in="b"></feMergeNode>
          <feMergeNode in="SourceGraphic"></feMergeNode>
        </feMerge>
      </filter>
    `;
    svg.appendChild(defs);
    return defs;
  }

  function clearSvg(svg) {
    const defs = svg.querySelector("defs");
    svg.replaceChildren();
    if (defs) svg.appendChild(defs);
  }

  function drawGraph(svg, mat, n, frame) {
    ensureDefs(svg);
    clearSvg(svg);

    const W = 1000;
    const H = 700;
    const cx = W * 0.5;
    const cy = H * 0.5;
    const baseR = Math.min(W, H) * 0.33;
    const wiggle = state.frozen ? 0 : 14;

    const nodes = [];
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU - Math.PI / 2 + Math.sin(frame * 0.006) * 0.05;
      const rr =
        baseR +
        (state.frozen ? 0 : Math.sin(frame * 0.01 + i * 1.7) * wiggle);
      nodes.push({
        i,
        x: cx + Math.cos(ang) * rr,
        y: cy + Math.sin(ang) * rr,
      });
    }

    const gEdges = document.createElementNS("http://www.w3.org/2000/svg", "g");
    gEdges.setAttribute("stroke-linecap", "round");
    gEdges.setAttribute("stroke-linejoin", "round");

    const gNodes = document.createElementNS("http://www.w3.org/2000/svg", "g");

    const edgeBase = "rgba(255,255,255,0.34)";
    const edgeGlow = "rgba(119,224,255,0.22)";

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (get(mat, n, i, j) !== 1) continue;
        const a = nodes[i];
        const b = nodes[j];
        const both = i !== j && get(mat, n, j, i) === 1;

        const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;

        const off = 22;
        const axx = a.x + ux * off;
        const ayy = a.y + uy * off;
        const bxx = b.x - ux * off;
        const byy = b.y - uy * off;

        let d = "";
        if (i === j) {
          const loopR = 30 + (i % 3) * 6;
          const x1 = a.x + loopR;
          const y1 = a.y - loopR;
          d = `M ${a.x} ${a.y} C ${x1} ${y1}, ${a.x - loopR} ${
            a.y - loopR
          }, ${a.x} ${a.y}`;
        } else {
          const bend = both ? (i < j ? 38 : -38) : 12;
          const nx = -uy;
          const ny = ux;
          const mx = (axx + bxx) * 0.5 + nx * bend;
          const my = (ayy + byy) * 0.5 + ny * bend;
          d = `M ${axx} ${ayy} Q ${mx} ${my} ${bxx} ${byy}`;
        }

        p.setAttribute("d", d);
        p.setAttribute("fill", "none");
        p.setAttribute("stroke", edgeBase);
        p.setAttribute("stroke-width", i === j ? "1.4" : "1.25");
        p.setAttribute("marker-end", "url(#arrow)");
        p.setAttribute("filter", "url(#glow)");

        const p2 = document.createElementNS("http://www.w3.org/2000/svg", "path");
        p2.setAttribute("d", d);
        p2.setAttribute("fill", "none");
        p2.setAttribute("stroke", edgeGlow);
        p2.setAttribute("stroke-width", i === j ? "4.0" : "3.4");
        p2.setAttribute("opacity", "0.35");

        gEdges.appendChild(p2);
        gEdges.appendChild(p);
      }
    }

    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      const grp = document.createElementNS("http://www.w3.org/2000/svg", "g");
      const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("cx", String(a.x));
      c.setAttribute("cy", String(a.y));
      c.setAttribute("r", "18");
      c.setAttribute("fill", "rgba(0,0,0,0.20)");
      c.setAttribute("stroke", "rgba(255,255,255,0.18)");
      c.setAttribute("stroke-width", "1.2");

      const c2 = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c2.setAttribute("cx", String(a.x));
      c2.setAttribute("cy", String(a.y));
      c2.setAttribute("r", "18");
      c2.setAttribute("fill", "rgba(255,255,255,0.05)");
      c2.setAttribute("stroke", "rgba(119,224,255,0.14)");
      c2.setAttribute("stroke-width", "2.8");
      c2.setAttribute("opacity", "0.8");

      const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
      t.setAttribute("x", String(a.x));
      t.setAttribute("y", String(a.y + 4));
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("font-size", "13");
      t.setAttribute("font-family", "ui-sans-serif, system-ui");
      t.setAttribute("fill", "rgba(255,255,255,0.88)");
      t.setAttribute("style", "font-variant-numeric: tabular-nums;");
      t.textContent = String(i + 1);

      grp.appendChild(c2);
      grp.appendChild(c);
      grp.appendChild(t);
      gNodes.appendChild(grp);
    }

    svg.appendChild(gEdges);
    svg.appendChild(gNodes);
  }

  function cellKey(i, j) {
    return `${i},${j}`;
  }

  function rebuildMatrixUI() {
    const n = state.n;
    elMatrixWrap.style.gridTemplateColumns = `repeat(${n + 1}, 26px)`;
    elMatrixWrap.replaceChildren();

    const mat = state.mat;
    for (let r = 0; r < n + 1; r++) {
      for (let c = 0; c < n + 1; c++) {
        if (r === 0 && c === 0) {
          const corner = document.createElement("div");
          corner.className = "axis";
          corner.textContent = "R";
          elMatrixWrap.appendChild(corner);
          continue;
        }
        if (r === 0) {
          const top = document.createElement("div");
          top.className = "axis";
          top.textContent = String(c);
          elMatrixWrap.appendChild(top);
          continue;
        }
        if (c === 0) {
          const left = document.createElement("div");
          left.className = "axis";
          left.textContent = String(r);
          elMatrixWrap.appendChild(left);
          continue;
        }

        const i = r - 1;
        const j = c - 1;
        const key = cellKey(i, j);
        const v = mat ? get(mat, n, i, j) : 0;
        const on = v === 1;

        const cell = document.createElement("div");
        cell.className = "cell" + (on ? " on" : "") + (i === j ? " diag" : "");
        if (state.pins.has(key)) cell.classList.add("pin");
        cell.textContent = on ? "1" : "0";
        cell.title = `R(${i + 1},${j + 1})`;
        cell.dataset.i = String(i);
        cell.dataset.j = String(j);
        cell.addEventListener("click", () => {
          const k = cellKey(i, j);
          if (state.pins.has(k)) {
            state.pins.delete(k);
          } else {
            state.pins.set(k, on ? 1 : 0);
          }
          forge();
        });
        elMatrixWrap.appendChild(cell);
      }
    }
  }

  function clearPins() {
    state.pins.clear();
    forge();
  }

  function initAudio() {
    if (state.audio) return state.audio;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    const ac = new Ctx();
    const master = ac.createGain();
    master.gain.value = 0.18;
    master.connect(ac.destination);
    state.audio = { ac, master };
    return state.audio;
  }

  function playPing(mat, n) {
    if (!state.soundOn) return;
    const audio = initAudio();
    if (!audio) return;

    const { ac, master } = audio;
    const now = ac.currentTime;
    const edges = countEdges(mat, n);
    const dens = edges / (n * n);

    const base = 180 + dens * 260;
    const notes = [1, 1.25, 1.5].map((m) => base * m);
    for (let i = 0; i < notes.length; i++) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = i === 1 ? "triangle" : "sine";
      o.frequency.value = notes[i] + (i * 7);
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.25, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.20 + dens * 0.18);
      o.connect(g);
      g.connect(master);
      o.start(now);
      o.stop(now + 0.35 + dens * 0.2);
    }
  }

  function forge() {
    const n = state.n;
    const A = readAxioms();

    const res = solve(n, A, state.pins, state.rng);
    if (!res.ok) {
      badge("bad", "stuck");
      msg(res.reason);
      state.mat = new Int8Array(n * n);
      state.mat.fill(0);
      elEdgeCount.textContent = "0";
      rebuildMatrixUI();
      drawGraph(elSvg, state.mat, n, state.frame);
      return;
    }

    badge("good", "built");
    msg("Click cells to pin facts. Try adding one more rule.");
    state.mat = res.mat;

    elEdgeCount.textContent = String(countEdges(state.mat, n));
    rebuildMatrixUI();
    drawGraph(elSvg, state.mat, n, state.frame);
    playPing(state.mat, n);
  }

  function shuffleLabels() {
    if (!state.mat) return;
    const perm = makePermutation(state.n, state.rng);
    state.mat = permuteMatrix(state.mat, state.n, perm);

    const nextPins = new Map();
    for (const [key, val] of state.pins.entries()) {
      const [iStr, jStr] = key.split(",");
      const i = Number(iStr);
      const j = Number(jStr);
      const ii = perm.indexOf(i);
      const jj = perm.indexOf(j);
      nextPins.set(cellKey(ii, jj), val);
    }
    state.pins = nextPins;
    forge();
  }

  function setSize(n) {
    state.n = n;
    elSize.value = String(n);
    elSizeVal.textContent = String(n);
    state.pins.clear();
    forge();
  }

  function toggleFreeze() {
    state.frozen = !state.frozen;
    btnFreeze.textContent = state.frozen ? "Unfreeze drawing" : "Freeze drawing";
    drawGraph(elSvg, state.mat, state.n, state.frame);
  }

  function toggleSound() {
    state.soundOn = !state.soundOn;
    btnSound.textContent = state.soundOn ? "Sound on" : "Sound off";
    if (state.soundOn) initAudio()?.ac.resume?.();
  }

  function tick() {
    state.frame++;
    if (!state.frozen && state.mat) drawGraph(elSvg, state.mat, state.n, state.frame);
    requestAnimationFrame(tick);
  }

  function bind() {
    elSize.addEventListener("input", () => {
      elSizeVal.textContent = elSize.value;
    });
    elSize.addEventListener("change", () => setSize(Number(elSize.value)));

    for (const k of Object.keys(ax)) {
      ax[k].addEventListener("change", () => forge());
    }

    btnReforge.addEventListener("click", () => {
      state.pins.clear();
      forge();
    });
    btnShuffle.addEventListener("click", () => shuffleLabels());
    btnFreeze.addEventListener("click", () => toggleFreeze());
    btnSound.addEventListener("click", () => toggleSound());

    elMatrixWrap.addEventListener("dblclick", () => clearPins());
  }

  function boot() {
    badge("", "ready");
    msg("Pick rules. I will try to build a world.");
    elSizeVal.textContent = String(state.n);
    bind();
    forge();
    requestAnimationFrame(tick);
  }

  boot();
})();

