(() => {
  "use strict";

  const $ = (sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`Missing element: ${sel}`);
    return el;
  };

  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) throw new Error("2D canvas not supported.");

  const nRange = $("#nRange");
  const nValue = $("#nValue");
  const scoreEl = $("#score");
  const axiomsEl = $("#axioms");
  const btnPause = $("#btnPause");
  const btnShake = $("#btnShake");
  const btnRandomize = $("#btnRandomize");

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rng = mulberry32((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0);

  const axiomDefs = [
    {
      id: "reflexive",
      name: "Reflexive",
      formula: "∀x R(x,x)",
      help: "Every point loops to itself.",
      weight: 1,
    },
    {
      id: "irreflexive",
      name: "Irreflexive",
      formula: "∀x ¬R(x,x)",
      help: "No self-loops.",
      weight: 1,
    },
    {
      id: "symmetric",
      name: "Symmetric",
      formula: "∀x∀y (R(x,y) → R(y,x))",
      help: "Edges come in pairs.",
      weight: 1,
    },
    {
      id: "antisymmetric",
      name: "Antisymmetric",
      formula: "∀x∀y ((R(x,y) ∧ R(y,x)) → x=y)",
      help: "No 2-cycles between distinct points.",
      weight: 1,
    },
    {
      id: "transitive",
      name: "Transitive",
      formula: "∀x∀y∀z ((R(x,y) ∧ R(y,z)) → R(x,z))",
      help: "Two steps imply one step.",
      weight: 1,
    },
    {
      id: "total",
      name: "Total (comparability)",
      formula: "∀x∀y (x≠y → (R(x,y) ∨ R(y,x)))",
      help: "Every pair is related in at least one direction.",
      weight: 1,
    },
    {
      id: "serial",
      name: "Serial",
      formula: "∀x ∃y R(x,y)",
      help: "Every point has an outgoing edge.",
      weight: 2,
    },
    {
      id: "functional",
      name: "Functional",
      formula: "∀x∀y∀z ((R(x,y) ∧ R(x,z)) → y=z)",
      help: "Each point points to at most one target.",
      weight: 2,
    },
    {
      id: "hub",
      name: "Has a hub",
      formula: "∃x∀y R(x,y)",
      help: "Some point sees everything.",
      weight: 4,
    },
  ];

  const enabled = new Set();
  const axiomUI = new Map();

  function buildAxiomUI() {
    axiomsEl.innerHTML = "";
    axiomUI.clear();

    for (const a of axiomDefs) {
      const row = document.createElement("div");
      row.className = "ax";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.id = `ax_${a.id}`;
      cb.checked = false;
      cb.addEventListener("change", () => {
        if (cb.checked) enabled.add(a.id);
        else enabled.delete(a.id);
        current = evaluateAll(R, enabled);
        temp = Math.max(temp, 0.2);
      });

      const lbl = document.createElement("label");
      lbl.setAttribute("for", cb.id);
      const fml = document.createElement("div");
      fml.className = "fml";
      fml.textContent = `${a.name}: ${a.formula}`;
      const sub = document.createElement("div");
      sub.className = "sub";
      sub.textContent = a.help;
      lbl.appendChild(fml);
      lbl.appendChild(sub);

      const badge = document.createElement("div");
      badge.className = "badge";
      badge.textContent = "off";

      row.appendChild(cb);
      row.appendChild(lbl);
      row.appendChild(badge);
      axiomsEl.appendChild(row);

      axiomUI.set(a.id, { cb, badge });
    }
  }

  function makeRelation(n) {
    return Array.from({ length: n }, () => new Uint8Array(n));
  }

  function randomizeRelation(rel) {
    const n = rel.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) rel[i][j] = rng() < 0.22 ? 1 : 0;
    }
  }

  function evaluateAll(rel, enabledSet) {
    const n = rel.length;
    const per = {};
    let total = 0;

    const isOn = (id) => enabledSet.has(id);
    const add = (id, v) => {
      per[id] = v;
      const def = axiomDefs.find((x) => x.id === id);
      const w = def ? def.weight : 1;
      total += v * w;
    };

    if (isOn("reflexive")) {
      let v = 0;
      for (let i = 0; i < n; i++) if (!rel[i][i]) v++;
      add("reflexive", v);
    }

    if (isOn("irreflexive")) {
      let v = 0;
      for (let i = 0; i < n; i++) if (rel[i][i]) v++;
      add("irreflexive", v);
    }

    if (isOn("symmetric")) {
      let v = 0;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (rel[i][j] !== rel[j][i]) v++;
        }
      }
      add("symmetric", v);
    }

    if (isOn("antisymmetric")) {
      let v = 0;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (rel[i][j] && rel[j][i]) v++;
        }
      }
      add("antisymmetric", v);
    }

    if (isOn("transitive")) {
      let v = 0;
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          if (!rel[x][y]) continue;
          for (let z = 0; z < n; z++) {
            if (rel[y][z] && !rel[x][z]) v++;
          }
        }
      }
      add("transitive", v);
    }

    if (isOn("total")) {
      let v = 0;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (!rel[i][j] && !rel[j][i]) v++;
        }
      }
      add("total", v);
    }

    if (isOn("serial")) {
      let v = 0;
      for (let i = 0; i < n; i++) {
        let has = false;
        for (let j = 0; j < n; j++) {
          if (rel[i][j]) {
            has = true;
            break;
          }
        }
        if (!has) v++;
      }
      add("serial", v);
    }

    if (isOn("functional")) {
      let v = 0;
      for (let i = 0; i < n; i++) {
        let out = 0;
        for (let j = 0; j < n; j++) out += rel[i][j] ? 1 : 0;
        if (out > 1) v += out - 1;
      }
      add("functional", v);
    }

    if (isOn("hub")) {
      let ok = false;
      for (let i = 0; i < n; i++) {
        let all = true;
        for (let j = 0; j < n; j++) {
          if (!rel[i][j]) {
            all = false;
            break;
          }
        }
        if (all) {
          ok = true;
          break;
        }
      }
      add("hub", ok ? 0 : 1);
    }

    return { total, per };
  }

  function resize() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.floor(window.innerWidth * dpr);
    const h = Math.floor(window.innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let n = Number(nRange.value);
  let R = makeRelation(n);
  randomizeRelation(R);

  let pos = [];
  let vel = [];
  function initLayout() {
    pos = [];
    vel = [];
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w * 0.62;
    const cy = h * 0.56;
    const rad = Math.min(w, h) * 0.28;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      pos.push({ x: cx + Math.cos(t) * rad, y: cy + Math.sin(t) * rad });
      vel.push({ x: 0, y: 0 });
    }
  }
  initLayout();

  let current = evaluateAll(R, enabled);
  let paused = false;
  let temp = 1.0;

  function setUniverseSize(nextN) {
    n = nextN;
    R = makeRelation(n);
    randomizeRelation(R);
    initLayout();
    current = evaluateAll(R, enabled);
    temp = 1.0;
  }

  function flip(rel, a, b) {
    rel[a][b] = rel[a][b] ? 0 : 1;
  }

  function mixStep(steps) {
    if (enabled.size === 0) return;

    for (let s = 0; s < steps; s++) {
      const a = (rng() * n) | 0;
      const b = (rng() * n) | 0;
      flip(R, a, b);
      const next = evaluateAll(R, enabled);
      const delta = next.total - current.total;

      let accept = false;
      if (delta <= 0) accept = true;
      else {
        const p = Math.exp(-delta / Math.max(0.001, temp));
        accept = rng() < p;
      }

      if (accept) current = next;
      else flip(R, a, b);
    }

    temp = Math.max(0.04, temp * 0.9992);
  }

  function updateAxiomBadges() {
    scoreEl.textContent = String(current.total);
    for (const def of axiomDefs) {
      const ui = axiomUI.get(def.id);
      if (!ui) continue;
      if (!enabled.has(def.id)) {
        ui.badge.className = "badge";
        ui.badge.textContent = "off";
        continue;
      }
      const v = current.per[def.id] ?? 0;
      ui.badge.className = v === 0 ? "badge ok" : "badge bad";
      ui.badge.textContent = v === 0 ? "ok" : String(v);
    }
  }

  function countEdges(rel) {
    let m = 0;
    for (let i = 0; i < rel.length; i++) {
      for (let j = 0; j < rel.length; j++) if (rel[i][j]) m++;
    }
    return m;
  }

  function layoutStep(dt) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w * 0.62;
    const cy = h * 0.56;

    const repulse = 1200;
    const edgePull = 0.0026 + clamp(countEdges(R) / (n * n), 0, 1) * 0.0012;
    const centerPull = 0.002;
    const damping = 0.90;

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = pos[i].x - pos[j].x;
        const dy = pos[i].y - pos[j].y;
        const d2 = dx * dx + dy * dy + 0.0001;
        const f = repulse / d2;
        const fx = (dx / Math.sqrt(d2)) * f;
        const fy = (dy / Math.sqrt(d2)) * f;
        vel[i].x += fx * dt;
        vel[i].y += fy * dt;
        vel[j].x -= fx * dt;
        vel[j].y -= fy * dt;
      }
    }

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!(R[i][j] || R[j][i])) continue;
        const dx = pos[j].x - pos[i].x;
        const dy = pos[j].y - pos[i].y;
        const dist = Math.sqrt(dx * dx + dy * dy) + 0.0001;
        const target = Math.min(w, h) * 0.16;
        const k = (dist - target) * edgePull;
        const fx = (dx / dist) * k;
        const fy = (dy / dist) * k;
        vel[i].x += fx * dt;
        vel[i].y += fy * dt;
        vel[j].x -= fx * dt;
        vel[j].y -= fy * dt;
      }
    }

    for (let i = 0; i < n; i++) {
      vel[i].x += (cx - pos[i].x) * centerPull * dt;
      vel[i].y += (cy - pos[i].y) * centerPull * dt;
      vel[i].x *= damping;
      vel[i].y *= damping;
      pos[i].x += vel[i].x * dt;
      pos[i].y += vel[i].y * dt;
    }
  }

  function draw() {
    const w = window.innerWidth;
    const h = window.innerHeight;

    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 1.2;
    ctx.lineCap = "round";

    const edgeAlpha = clamp(0.12 + countEdges(R) / (n * n) * 0.6, 0.12, 0.68);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!R[i][j]) continue;
        const p0 = pos[i];
        const p1 = pos[j];
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const dist = Math.sqrt(dx * dx + dy * dy) + 0.0001;

        const nx = -dy / dist;
        const ny = dx / dist;
        const bend = (i === j ? 24 : 10) * (i < j ? 1 : -1);
        const cx = (p0.x + p1.x) * 0.5 + nx * bend;
        const cy = (p0.y + p1.y) * 0.5 + ny * bend;

        const hue = 190 + (i * 37 + j * 19) % 65;
        ctx.strokeStyle = `hsla(${hue}, 90%, 70%, ${edgeAlpha})`;

        ctx.beginPath();
        if (i === j) {
          const r = 12;
          ctx.arc(p0.x + 10, p0.y - 10, r, 0, Math.PI * 2);
        } else {
          ctx.moveTo(p0.x, p0.y);
          ctx.quadraticCurveTo(cx, cy, p1.x, p1.y);
        }
        ctx.stroke();

        if (i !== j) {
          const t = 0.88;
          const qx = lerp(lerp(p0.x, cx, t), lerp(cx, p1.x, t), t);
          const qy = lerp(lerp(p0.y, cy, t), lerp(cy, p1.y, t), t);
          const tx = lerp(lerp(p0.x, cx, 0.9), lerp(cx, p1.x, 0.9), 0.9);
          const ty = lerp(lerp(p0.y, cy, 0.9), lerp(cy, p1.y, 0.9), 0.9);
          const adx = tx - qx;
          const ady = ty - qy;
          const al = Math.sqrt(adx * adx + ady * ady) + 0.0001;
          const ux = adx / al;
          const uy = ady / al;
          const ax = qx + ux * 8;
          const ay = qy + uy * 8;

          ctx.fillStyle = `hsla(${hue}, 90%, 70%, ${edgeAlpha})`;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax - ux * 10 + -uy * 5, ay - uy * 10 + ux * 5);
          ctx.lineTo(ax - ux * 10 + uy * 5, ay - uy * 10 + -ux * 5);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    ctx.restore();

    for (let i = 0; i < n; i++) {
      const p = pos[i];
      const out = (() => {
        let d = 0;
        for (let j = 0; j < n; j++) d += R[i][j] ? 1 : 0;
        return d;
      })();
      const inn = (() => {
        let d = 0;
        for (let j = 0; j < n; j++) d += R[j][i] ? 1 : 0;
        return d;
      })();

      const hue = 190 + (out * 18 + inn * 10) % 90;
      const r = 9.5 + clamp(out + inn, 0, 10) * 0.45;

      ctx.save();
      ctx.fillStyle = `hsla(${hue}, 90%, 62%, 0.90)`;
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "rgba(10, 10, 18, 0.85)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), p.x, p.y + 0.2);
      ctx.restore();
    }
  }

  let dragging = null;
  let dragOff = { x: 0, y: 0 };

  function pickNode(x, y) {
    let best = -1;
    let bestD = 1e9;
    for (let i = 0; i < n; i++) {
      const dx = x - pos[i].x;
      const dy = y - pos[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) {
        bestD = d2;
        best = i;
      }
    }
    if (bestD < 22 * 22) return best;
    return null;
  }

  canvas.addEventListener("pointerdown", (e) => {
    const x = e.clientX;
    const y = e.clientY;
    const hit = pickNode(x, y);
    if (hit == null) return;
    dragging = hit;
    dragOff.x = pos[hit].x - x;
    dragOff.y = pos[hit].y - y;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (dragging == null) return;
    pos[dragging].x = e.clientX + dragOff.x;
    pos[dragging].y = e.clientY + dragOff.y;
    vel[dragging].x = 0;
    vel[dragging].y = 0;
  });

  canvas.addEventListener("pointerup", () => {
    dragging = null;
  });

  nRange.addEventListener("input", () => {
    nValue.textContent = nRange.value;
  });

  nRange.addEventListener("change", () => {
    setUniverseSize(Number(nRange.value));
  });

  btnPause.addEventListener("click", () => {
    paused = !paused;
    btnPause.textContent = paused ? "Resume" : "Pause";
  });

  btnShake.addEventListener("click", () => {
    temp = 3.0;
    for (let k = 0; k < Math.max(8, (n * n) / 6); k++) {
      const a = (rng() * n) | 0;
      const b = (rng() * n) | 0;
      flip(R, a, b);
    }
    current = evaluateAll(R, enabled);
  });

  btnRandomize.addEventListener("click", () => {
    randomizeRelation(R);
    current = evaluateAll(R, enabled);
    temp = 1.0;
  });

  window.addEventListener("resize", () => {
    resize();
  });

  buildAxiomUI();
  resize();
  current = evaluateAll(R, enabled);
  updateAxiomBadges();

  let last = performance.now();
  function frame(now) {
    const dtMs = clamp(now - last, 8, 42);
    last = now;
    const dt = dtMs * 0.032;

    if (!paused) {
      const work = enabled.size === 0 ? 0 : 140 + enabled.size * 30;
      mixStep(work);
    }

    layoutStep(dt);
    draw();
    updateAxiomBadges();

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
