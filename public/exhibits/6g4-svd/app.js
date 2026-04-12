(() => {
  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  const els = {
    radius: document.getElementById("radius"),
    wind: document.getElementById("wind"),
    directed: document.getElementById("directed"),
    showEdges: document.getElementById("showEdges"),
    drift: document.getElementById("drift"),
    radiusValue: document.getElementById("radiusValue"),
    windValue: document.getElementById("windValue"),
    nValue: document.getElementById("nValue"),
    mValue: document.getElementById("mValue"),
    sentences: document.getElementById("sentences"),
    randomize: document.getElementById("randomize"),
    add10: document.getElementById("add10"),
    clear: document.getElementById("clear"),
    toast: document.getElementById("toast"),
    togglePanel: document.getElementById("togglePanel"),
    panelBody: document.getElementById("panelBody"),
  };

  if (!ctx) {
    document.body.innerHTML = `<div style="padding:16px">Canvas is not available here.</div>`;
    return;
  }

  const TAU = Math.PI * 2;

  /** @typedef {{x:number,y:number,vx:number,vy:number,id:number,hue:number}} Pt */
  /** @type {Pt[]} */
  const pts = [];
  let nextId = 1;

  let selectedId = null;
  let dragging = false;
  let dragOffset = { x: 0, y: 0 };
  let paused = false;
  let lastT = performance.now();

  let relationCache = {
    n: 0,
    m: 0,
    /** @type {boolean[][]} */
    R: [],
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add("is-on");
    window.clearTimeout(toast._t);
    toast._t = window.setTimeout(() => {
      els.toast.classList.remove("is-on");
    }, 1100);
  }

  function resize() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function addPt(x, y) {
    const hue = rand(190, 320);
    pts.push({ x, y, vx: rand(-10, 10), vy: rand(-10, 10), id: nextId++, hue });
  }

  function clearPts() {
    pts.length = 0;
    selectedId = null;
  }

  function randomize(count = 22) {
    clearPts();
    const rect = canvas.getBoundingClientRect();
    const pad = 26;
    const w = rect.width;
    const h = rect.height;
    const c = clamp(count, 0, 80);
    for (let i = 0; i < c; i++) {
      addPt(rand(pad, w - pad), rand(pad, h - pad));
    }
  }

  function addMany(count = 10) {
    const rect = canvas.getBoundingClientRect();
    const pad = 26;
    const w = rect.width;
    const h = rect.height;
    const target = clamp(count, 0, 80);
    for (let i = 0; i < target; i++) addPt(rand(pad, w - pad), rand(pad, h - pad));
  }

  function getById(id) {
    return pts.find((p) => p.id === id) || null;
  }

  function hitTest(x, y) {
    let best = null;
    let bestD2 = Infinity;
    const r = 14;
    const r2 = r * r;
    for (const p of pts) {
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= r2 && d2 < bestD2) {
        best = p;
        bestD2 = d2;
      }
    }
    return best;
  }

  function buildRelation() {
    const n = pts.length;
    const radius = Number(els.radius.value);
    const directed = !!els.directed.checked;
    const windDeg = Number(els.wind.value);
    const windRad = (windDeg * Math.PI) / 180;
    const wx = Math.cos(windRad);
    const wy = Math.sin(windRad);
    const r2 = radius * radius;

    /** @type {boolean[][]} */
    const R = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    let m = 0;

    if (n === 0) return { n, m, R };

    if (!directed) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const dx = pts[j].x - pts[i].x;
          const dy = pts[j].y - pts[i].y;
          if (dx * dx + dy * dy <= r2) {
            R[i][j] = true;
            R[j][i] = true;
            m += 2;
          }
        }
      }
      return { n, m, R };
    }

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = pts[j].x - pts[i].x;
        const dy = pts[j].y - pts[i].y;
        if (dx * dx + dy * dy > r2) continue;
        const dot = dx * wx + dy * wy;
        if (dot > 0) {
          R[i][j] = true;
          m += 1;
        }
      }
    }

    return { n, m, R };
  }

  function forall(n, pred) {
    for (let i = 0; i < n; i++) if (!pred(i)) return false;
    return true;
  }

  function exists(n, pred) {
    for (let i = 0; i < n; i++) if (pred(i)) return true;
    return false;
  }

  function evalSentences(rel) {
    const { n, R } = rel;
    const neq = (i, j) => i !== j;

    const s1 = forall(n, (x) => exists(n, (y) => neq(x, y) && R[x][y]));
    const s2 = forall(n, (x) => !R[x][x]);
    const s3 = exists(n, (x) => forall(n, (y) => y === x || R[x][y]));
    const s4 = forall(n, (x) => forall(n, (y) => !R[x][y] || !R[y][x]));
    const s5 = exists(n, (x) => exists(n, (y) => neq(x, y) && R[x][y] && R[y][x]));
    const s6 = forall(n, (x) => exists(n, (y) => neq(x, y) && R[y][x]));

    return [
      {
        name: "∀x ∃y R(x,y)",
        plain: "Every point has an outgoing edge.",
        ok: s1,
      },
      {
        name: "∀x ¬R(x,x)",
        plain: "No point points to itself.",
        ok: s2,
      },
      {
        name: "∃x ∀y (y=x ∨ R(x,y))",
        plain: "Some point reaches all the others.",
        ok: s3,
      },
      {
        name: "∀x∀y (R(x,y) → ¬R(y,x))",
        plain: "No two points point at each other.",
        ok: s4,
      },
      {
        name: "∃x∃y (x≠y ∧ R(x,y) ∧ R(y,x))",
        plain: "There is a two cycle somewhere.",
        ok: s5,
      },
      {
        name: "∀x ∃y (x≠y ∧ R(y,x))",
        plain: "Every point has an incoming edge.",
        ok: s6,
      },
    ];
  }

  function renderSentences(items) {
    els.sentences.innerHTML = "";
    for (const it of items) {
      const row = document.createElement("div");
      row.className = "sentence";
      row.setAttribute("role", "listitem");

      const top = document.createElement("div");
      top.className = "sentence__top";

      const name = document.createElement("div");
      name.className = "sentence__name";
      name.textContent = it.name;

      const pill = document.createElement("div");
      pill.className = `pill ${it.ok ? "pill--true" : "pill--false"}`;
      pill.textContent = it.ok ? "True" : "False";

      const plain = document.createElement("div");
      plain.className = "sentence__plain";
      plain.textContent = it.plain;

      top.appendChild(name);
      top.appendChild(pill);
      row.appendChild(top);
      row.appendChild(plain);
      els.sentences.appendChild(row);
    }
  }

  function drawWindGizmo(windDeg) {
    const rect = canvas.getBoundingClientRect();
    const x = rect.width - 64;
    const y = 62;
    const r = 18;
    const a = (windDeg * Math.PI) / 180;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 0.92;

    ctx.beginPath();
    ctx.arc(0, 0, r + 10, 0, TAU);
    ctx.fillStyle = "rgba(10, 14, 28, 0.55)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.strokeStyle = "rgba(139,212,255,0.9)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(r - 7, -4);
    ctx.lineTo(r - 7, 4);
    ctx.closePath();
    ctx.fillStyle = "rgba(139,212,255,0.9)";
    ctx.fill();

    ctx.restore();
  }

  function draw() {
    resize();
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    ctx.clearRect(0, 0, w, h);

    const radius = Number(els.radius.value);
    const windDeg = Number(els.wind.value);
    const directed = !!els.directed.checked;
    const showEdges = !!els.showEdges.checked;

    const rel = relationCache;

    if (showEdges && rel.n === pts.length) {
      const alpha = directed ? 0.18 : 0.14;
      ctx.lineWidth = 1;
      for (let i = 0; i < rel.n; i++) {
        for (let j = 0; j < rel.n; j++) {
          if (!rel.R[i][j]) continue;
          const a = pts[i];
          const b = pts[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 1;
          const ux = dx / d;
          const uy = dy / d;
          const pad = 9;
          const ax = a.x + ux * pad;
          const ay = a.y + uy * pad;
          const bx = b.x - ux * pad;
          const by = b.y - uy * pad;

          const grad = ctx.createLinearGradient(ax, ay, bx, by);
          grad.addColorStop(0, `rgba(160, 190, 255, ${alpha})`);
          grad.addColorStop(1, `rgba(190, 255, 220, ${alpha})`);

          ctx.strokeStyle = grad;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();

          if (directed) {
            const s = 5;
            const tx = bx;
            const ty = by;
            ctx.fillStyle = `rgba(190, 255, 220, ${alpha + 0.1})`;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(tx - ux * s - uy * (s * 0.6), ty - uy * s + ux * (s * 0.6));
            ctx.lineTo(tx - ux * s + uy * (s * 0.6), ty - uy * s - ux * (s * 0.6));
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    if (pts.length) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, radius, 0, TAU);
      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    for (const p of pts) {
      const isSel = selectedId === p.id;
      const r = isSel ? 8.5 : 7;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fillStyle = `hsla(${p.hue}, 90%, ${isSel ? "70%" : "66%"}, ${isSel ? 0.98 : 0.9})`;
      ctx.fill();
      ctx.strokeStyle = isSel ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.18)";
      ctx.lineWidth = isSel ? 2 : 1;
      ctx.stroke();
    }

    drawWindGizmo(windDeg);

    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Consolas, Liberation Mono, monospace";
    ctx.fillStyle = "rgba(231,235,255,0.8)";
    ctx.fillText(`n=${pts.length}  radius=${radius}  ${directed ? "directed" : "undirected"}`, 14, h - 14);
    ctx.restore();
  }

  let lastEvalAt = 0;
  function updateDerived(now) {
    els.radiusValue.textContent = `${els.radius.value}px`;
    els.windValue.textContent = `${els.wind.value}°`;

    const force = now - lastEvalAt > 170;
    if (!force) return;
    lastEvalAt = now;

    relationCache = buildRelation();
    els.nValue.textContent = String(relationCache.n);
    els.mValue.textContent = String(relationCache.m);

    const items = evalSentences(relationCache);
    renderSentences(items);
  }

  function step(now) {
    const dt = Math.min(0.032, Math.max(0.0, (now - lastT) / 1000));
    lastT = now;

    if (!paused && els.drift.checked && !dragging) {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const pad = 18;
      const damp = 0.985;

      for (const p of pts) {
        const nx = (p.x / w) * 2 - 1;
        const ny = (p.y / h) * 2 - 1;
        const ax = Math.sin((ny + p.id * 0.17) * 2.3 + now * 0.0007) * 14;
        const ay = Math.cos((nx + p.id * 0.13) * 2.0 + now * 0.0006) * 14;
        p.vx = (p.vx + ax * dt) * damp;
        p.vy = (p.vy + ay * dt) * damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        if (p.x < pad) {
          p.x = pad;
          p.vx *= -0.6;
        }
        if (p.x > w - pad) {
          p.x = w - pad;
          p.vx *= -0.6;
        }
        if (p.y < pad) {
          p.y = pad;
          p.vy *= -0.6;
        }
        if (p.y > h - pad) {
          p.y = h - pad;
          p.vy *= -0.6;
        }
      }
    }

    updateDerived(now);
    draw();
    requestAnimationFrame(step);
  }

  function clientPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const { x, y } = clientPos(ev);
    const hit = hitTest(x, y);

    if (ev.shiftKey || !hit) {
      addPt(x, y);
      selectedId = pts[pts.length - 1]?.id ?? null;
      dragging = false;
      toast("Point added");
      updateDerived(performance.now());
      return;
    }

    selectedId = hit.id;
    dragging = true;
    dragOffset.x = hit.x - x;
    dragOffset.y = hit.y - y;
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (!dragging || selectedId == null) return;
    const p = getById(selectedId);
    if (!p) return;
    const { x, y } = clientPos(ev);
    p.x = x + dragOffset.x;
    p.y = y + dragOffset.y;
  });

  function stopDrag() {
    dragging = false;
  }
  canvas.addEventListener("pointerup", stopDrag);
  canvas.addEventListener("pointercancel", stopDrag);
  canvas.addEventListener("lostpointercapture", stopDrag);

  els.randomize.addEventListener("click", () => {
    randomize(24);
    toast("Randomized");
    updateDerived(performance.now());
  });
  els.add10.addEventListener("click", () => {
    addMany(10);
    toast("Added 10");
    updateDerived(performance.now());
  });
  els.clear.addEventListener("click", () => {
    clearPts();
    toast("Cleared");
    updateDerived(performance.now());
  });

  function togglePanel() {
    const isHidden = els.panelBody.style.display === "none";
    els.panelBody.style.display = isHidden ? "" : "none";
    els.togglePanel.textContent = isHidden ? "Hide" : "Show";
    els.togglePanel.setAttribute("aria-expanded", isHidden ? "true" : "false");
  }
  els.togglePanel.addEventListener("click", togglePanel);

  const onControl = () => updateDerived(performance.now());
  els.radius.addEventListener("input", onControl);
  els.wind.addEventListener("input", onControl);
  els.directed.addEventListener("change", onControl);
  els.showEdges.addEventListener("change", onControl);

  window.addEventListener("keydown", (ev) => {
    if (ev.target && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA")) return;

    const k = ev.key.toLowerCase();
    if (k === "r") {
      randomize(24);
      toast("Random");
      updateDerived(performance.now());
      return;
    }
    if (k === "c") {
      clearPts();
      toast("Clear");
      updateDerived(performance.now());
      return;
    }
    if (k === "e") {
      els.showEdges.checked = !els.showEdges.checked;
      toast(els.showEdges.checked ? "Edges on" : "Edges off");
      updateDerived(performance.now());
      return;
    }
    if (k === "d") {
      els.directed.checked = !els.directed.checked;
      toast(els.directed.checked ? "Directed" : "Undirected");
      updateDerived(performance.now());
      return;
    }
    if (ev.code === "Space") {
      ev.preventDefault();
      paused = !paused;
      toast(paused ? "Paused" : "Running");
    }
  });

  window.addEventListener("resize", () => {
    resize();
    updateDerived(performance.now());
  });

  randomize(24);
  updateDerived(performance.now());
  requestAnimationFrame(step);
})();
