(() => {
  "use strict";

  const svg = document.getElementById("scene");
  const field = document.getElementById("field");
  const labelsLayer = document.getElementById("labels");
  const pauseBtn = document.getElementById("pauseBtn");
  const resetBtn = document.getElementById("resetBtn");
  const soundBtn = document.getElementById("soundBtn");
  const statusEl = document.getElementById("status");

  const NS = "http://www.w3.org/2000/svg";
  const vb = { w: 1000, h: 700 };

  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  const baseDt = prefersReduced ? 1 / 90 : 1 / 60;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function make(tag, attrs = {}) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function setText(el, txt) {
    el.textContent = txt;
  }

  function now() {
    return performance.now() / 1000;
  }

  const palette = [
    { core: "#ff7aa8", edge: "rgba(255,122,168,0.35)" },
    { core: "#ff9b5c", edge: "rgba(255,155,92,0.33)" },
    { core: "#6b8cff", edge: "rgba(107,140,255,0.30)" },
    { core: "#32b99a", edge: "rgba(50,185,154,0.28)" },
    { core: "#b07cff", edge: "rgba(176,124,255,0.28)" },
  ];

  const tokens = [
    "∀",
    "∃",
    "∧",
    "∨",
    "¬",
    "→",
    "↔",
    "⊢",
    "⊨",
    "≡",
    "∈",
    "⊂",
    "⊥",
    "⊤",
    "◇",
    "□",
  ];

  function tokenFor(i) {
    return tokens[i % tokens.length];
  }

  function niceInt(n) {
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(n);
  }

  const state = {
    paused: false,
    pointer: { x: vb.w * 0.5, y: vb.h * 0.55, down: false, active: false },
    wind: { x: 0, y: 0 },
    t: 0,
    nodes: [],
    edges: [],
    dom: { edgePaths: [], nodeCircles: [], nodeHalos: [], labels: [] },
  };

  function svgPointFromEvent(ev) {
    const rect = svg.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * vb.w;
    const y = ((ev.clientY - rect.top) / rect.height) * vb.h;
    return { x: clamp(x, 0, vb.w), y: clamp(y, 0, vb.h) };
  }

  function pickColor(i) {
    return palette[i % palette.length];
  }

  function seedGraph(count = 18) {
    state.nodes.length = 0;
    state.edges.length = 0;
    state.dom.edgePaths.length = 0;
    state.dom.nodeCircles.length = 0;
    state.dom.nodeHalos.length = 0;
    state.dom.labels.length = 0;
    field.replaceChildren();
    labelsLayer.replaceChildren();

    const edgesGroup = make("g", { opacity: "1", filter: "url(#wobble)" });
    const halosGroup = make("g", { opacity: "0.95" });
    const nodesGroup = make("g", {});
    const labelsGroup = make("g", { opacity: "0.95" });

    field.appendChild(edgesGroup);
    field.appendChild(halosGroup);
    field.appendChild(nodesGroup);
    labelsLayer.appendChild(labelsGroup);

    const cx = vb.w * 0.5;
    const cy = vb.h * 0.5;
    for (let i = 0; i < count; i++) {
      const r = rand(140, 310);
      const a = rand(0, Math.PI * 2);
      const x = clamp(cx + Math.cos(a) * r + rand(-40, 40), 80, vb.w - 80);
      const y = clamp(cy + Math.sin(a) * r + rand(-30, 30), 80, vb.h - 80);
      state.nodes.push({
        id: i,
        x,
        y,
        vx: rand(-20, 20),
        vy: rand(-20, 20),
        mass: rand(0.7, 1.6),
        charge: rand(0.8, 1.5),
        hueIdx: i,
        radius: rand(7, 12),
        label: tokenFor(i + Math.floor(rand(0, 1000))),
        jitter: rand(0.3, 1.2),
      });
    }

    const pairs = new Set();
    const connect = (i, j) => {
      if (i === j) return;
      const a = Math.min(i, j);
      const b = Math.max(i, j);
      const key = `${a}:${b}`;
      if (pairs.has(key)) return;
      pairs.add(key);
      state.edges.push({
        a,
        b,
        rest: rand(80, 180),
        strength: rand(0.08, 0.14),
      });
    };

    for (let i = 0; i < count; i++) {
      const degree = 2 + Math.floor(rand(0, 3));
      for (let k = 0; k < degree; k++) {
        connect(i, Math.floor(rand(0, count)));
      }
    }

    for (let i = 0; i < state.edges.length; i++) {
      const p = make("path", {
        fill: "none",
        stroke: pickColor(i).edge,
        "stroke-width": rand(1.2, 2.2),
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: rand(0.55, 0.85),
      });
      edgesGroup.appendChild(p);
      state.dom.edgePaths.push(p);
    }

    for (let i = 0; i < state.nodes.length; i++) {
      const color = pickColor(i);
      const halo = make("circle", {
        cx: "0",
        cy: "0",
        r: (state.nodes[i].radius * 3.2).toFixed(2),
        fill: "url(#nodeGlow)",
        opacity: "0.65",
      });
      halosGroup.appendChild(halo);
      state.dom.nodeHalos.push(halo);

      const c = make("circle", {
        cx: "0",
        cy: "0",
        r: state.nodes[i].radius.toFixed(2),
        fill: color.core,
        opacity: "0.88",
      });
      nodesGroup.appendChild(c);
      state.dom.nodeCircles.push(c);

      const t = make("text", {
        x: "0",
        y: "0",
        "font-size": rand(18, 24).toFixed(2),
        "text-anchor": "middle",
        "dominant-baseline": "central",
        fill: "rgba(44,38,53,0.82)",
        style: "paint-order: stroke; stroke: rgba(255,255,255,0.6); stroke-width: 4px;",
      });
      setText(t, state.nodes[i].label);
      labelsGroup.appendChild(t);
      state.dom.labels.push(t);
    }

    updateStatus();
  }

  function addClauseAt(x, y) {
    const id = state.nodes.length;
    const node = {
      id,
      x: clamp(x, 60, vb.w - 60),
      y: clamp(y, 60, vb.h - 60),
      vx: rand(-40, 40),
      vy: rand(-40, 40),
      mass: rand(0.8, 1.7),
      charge: rand(0.9, 1.6),
      hueIdx: id,
      radius: rand(7, 12),
      label: tokenFor(id + Math.floor(rand(0, 8000))),
      jitter: rand(0.3, 1.3),
    };
    state.nodes.push(node);

    const targetLinks = 2 + Math.floor(rand(0, 3));
    for (let k = 0; k < targetLinks; k++) {
      const j = Math.floor(rand(0, Math.max(1, state.nodes.length - 1)));
      if (j === id) continue;
      state.edges.push({
        a: Math.min(id, j),
        b: Math.max(id, j),
        rest: rand(80, 190),
        strength: rand(0.08, 0.13),
      });
    }

    const edgesGroup = field.children[0];
    const halosGroup = field.children[1];
    const nodesGroup = field.children[2];
    const labelsGroup = labelsLayer.children[0];

    for (let i = state.dom.edgePaths.length; i < state.edges.length; i++) {
      const p = make("path", {
        fill: "none",
        stroke: pickColor(i).edge,
        "stroke-width": rand(1.2, 2.2),
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: rand(0.55, 0.85),
      });
      edgesGroup.appendChild(p);
      state.dom.edgePaths.push(p);
    }

    const color = pickColor(id);
    const halo = make("circle", {
      cx: "0",
      cy: "0",
      r: (node.radius * 3.2).toFixed(2),
      fill: "url(#nodeGlow)",
      opacity: "0.65",
    });
    halosGroup.appendChild(halo);
    state.dom.nodeHalos.push(halo);

    const c = make("circle", {
      cx: "0",
      cy: "0",
      r: node.radius.toFixed(2),
      fill: color.core,
      opacity: "0.88",
    });
    nodesGroup.appendChild(c);
    state.dom.nodeCircles.push(c);

    const t = make("text", {
      x: "0",
      y: "0",
      "font-size": rand(18, 24).toFixed(2),
      "text-anchor": "middle",
      "dominant-baseline": "central",
      fill: "rgba(44,38,53,0.82)",
      style: "paint-order: stroke; stroke: rgba(255,255,255,0.6); stroke-width: 4px;",
    });
    setText(t, node.label);
    labelsGroup.appendChild(t);
    state.dom.labels.push(t);

    updateStatus();
  }

  function stepPhysics(dt) {
    const nodes = state.nodes;
    const edges = state.edges;

    const cx = vb.w * 0.5;
    const cy = vb.h * 0.52;
    const edgeCount = edges.length;

    const px = state.pointer.x;
    const py = state.pointer.y;
    const pointerForce = state.pointer.active ? (state.pointer.down ? 2200 : 900) : 0;

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const dx = n.x - cx;
      const dy = n.y - cy;
      n.vx += (-dx * 0.10) * dt;
      n.vy += (-dy * 0.10) * dt;

      if (pointerForce) {
        const ux = px - n.x;
        const uy = py - n.y;
        const d2 = Math.max(1400, ux * ux + uy * uy);
        const inv = 1 / Math.sqrt(d2);
        const fx = ux * inv * (pointerForce / d2) * 520000;
        const fy = uy * inv * (pointerForce / d2) * 520000;
        n.vx += (fx / n.mass) * dt;
        n.vy += (fy / n.mass) * dt;
      }

      n.vx += state.wind.x * dt;
      n.vy += state.wind.y * dt;
    }

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy + 0.0001;
        const inv = 1 / Math.sqrt(d2);
        const minD = 18 + (a.radius + b.radius) * 1.4;
        const repel = (a.charge * b.charge * 6800) / Math.max(minD * minD, d2);
        const fx = -dx * inv * repel;
        const fy = -dy * inv * repel;
        a.vx += (fx / a.mass) * dt;
        a.vy += (fy / a.mass) * dt;
        b.vx -= (fx / b.mass) * dt;
        b.vy -= (fy / b.mass) * dt;
      }
    }

    for (let i = 0; i < edgeCount; i++) {
      const e = edges[i];
      const a = nodes[e.a];
      const b = nodes[e.b];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) + 0.0001;
      const diff = d - e.rest;
      const k = e.strength;
      const fx = (dx / d) * diff * k * 60;
      const fy = (dy / d) * diff * k * 60;
      a.vx += (fx / a.mass) * dt;
      a.vy += (fy / a.mass) * dt;
      b.vx -= (fx / b.mass) * dt;
      b.vy -= (fy / b.mass) * dt;
    }

    const margin = 42;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const damping = prefersReduced ? 0.88 : 0.92;
      n.vx *= damping;
      n.vy *= damping;

      n.x += n.vx * dt;
      n.y += n.vy * dt;

      if (n.x < margin) {
        n.x = margin;
        n.vx *= -0.55;
      } else if (n.x > vb.w - margin) {
        n.x = vb.w - margin;
        n.vx *= -0.55;
      }
      if (n.y < margin) {
        n.y = margin;
        n.vy *= -0.55;
      } else if (n.y > vb.h - margin) {
        n.y = vb.h - margin;
        n.vy *= -0.55;
      }
    }
  }

  function updateDom() {
    const nodes = state.nodes;
    const edges = state.edges;

    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const a = nodes[e.a];
      const b = nodes[e.b];
      const path = state.dom.edgePaths[i];
      if (!a || !b || !path) continue;

      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.sqrt(dx * dx + dy * dy) + 0.001;
      const nx = -dy / len;
      const ny = dx / len;

      const sway = Math.sin(state.t * 0.8 + i * 0.33) * 10;
      const pull = state.pointer.active ? 20 : 10;
      const bias = (Math.sin(state.t * 0.23 + i * 1.11) + 1) * 0.5;
      const cx = mx + nx * (sway + (bias - 0.5) * pull);
      const cy = my + ny * (sway + (bias - 0.5) * pull);

      path.setAttribute("d", `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`);
    }

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const c = state.dom.nodeCircles[i];
      const h = state.dom.nodeHalos[i];
      const t = state.dom.labels[i];
      if (!c || !h || !t) continue;

      const jx = Math.sin(state.t * (0.55 + n.jitter * 0.12) + i) * 1.8;
      const jy = Math.cos(state.t * (0.48 + n.jitter * 0.12) + i * 1.3) * 1.8;

      const x = n.x + jx;
      const y = n.y + jy;

      c.setAttribute("cx", x.toFixed(2));
      c.setAttribute("cy", y.toFixed(2));

      h.setAttribute("cx", x.toFixed(2));
      h.setAttribute("cy", y.toFixed(2));

      t.setAttribute("x", (x + rand(-0.2, 0.2)).toFixed(2));
      t.setAttribute("y", (y - n.radius * 2.2).toFixed(2));
    }
  }

  function updateStatus() {
    const n = state.nodes.length;
    const e = state.edges.length;
    setText(statusEl, `${niceInt(n)} clauses, ${niceInt(e)} threads`);
  }

  function setPaused(next) {
    state.paused = next;
    pauseBtn.setAttribute("aria-pressed", String(next));
    pauseBtn.textContent = next ? "Resume" : "Pause";
  }

  function reset() {
    seedGraph(prefersReduced ? 14 : 18);
    state.pointer.active = false;
    state.pointer.down = false;
    setPaused(false);
    ping(0.65, 0.06);
  }

  svg.addEventListener("pointerdown", (ev) => {
    svg.setPointerCapture?.(ev.pointerId);
    state.pointer.down = true;
    state.pointer.active = true;
    const p = svgPointFromEvent(ev);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
  });

  svg.addEventListener("pointermove", (ev) => {
    const p = svgPointFromEvent(ev);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.active = true;

    const dx = (p.x - vb.w * 0.5) / vb.w;
    const dy = (p.y - vb.h * 0.52) / vb.h;
    state.wind.x = dx * 90;
    state.wind.y = dy * 90;
  });

  svg.addEventListener("pointerup", (ev) => {
    state.pointer.down = false;
    const p = svgPointFromEvent(ev);
    addClauseAt(p.x, p.y);
    ping(0.9, 0.05);
  });

  svg.addEventListener("pointerleave", () => {
    state.pointer.active = false;
    state.pointer.down = false;
    state.wind.x *= 0.2;
    state.wind.y *= 0.2;
  });

  pauseBtn.addEventListener("click", () => setPaused(!state.paused));
  resetBtn.addEventListener("click", () => reset());

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "r" || ev.key === "R") reset();
    if (ev.key === " " || ev.key === "p" || ev.key === "P") setPaused(!state.paused);
  });

  let audio = null;
  function createAudio() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    const bed = ctx.createOscillator();
    bed.type = "sine";
    bed.frequency.value = 110;
    const bedGain = ctx.createGain();
    bedGain.gain.value = 0.05;
    bed.connect(bedGain).connect(master);
    bed.start();

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1200;
    filter.Q.value = 0.2;
    bedGain.disconnect();
    bedGain.connect(filter).connect(master);

    return { ctx, master, filter };
  }

  function setSound(on) {
    if (!on) {
      if (audio?.ctx?.state === "running") audio.ctx.suspend().catch(() => {});
      soundBtn.setAttribute("aria-pressed", "false");
      soundBtn.textContent = "Sound off";
      if (audio) audio.master.gain.setTargetAtTime(0.0, audio.ctx.currentTime, 0.03);
      return;
    }

    if (!audio) audio = createAudio();
    if (!audio) {
      soundBtn.textContent = "No audio";
      soundBtn.disabled = true;
      return;
    }

    audio.ctx.resume().catch(() => {});
    audio.master.gain.setTargetAtTime(0.95, audio.ctx.currentTime, 0.06);
    soundBtn.setAttribute("aria-pressed", "true");
    soundBtn.textContent = "Sound on";
  }

  soundBtn.addEventListener("click", () => {
    const on = soundBtn.getAttribute("aria-pressed") !== "true";
    setSound(on);
    if (on) ping(0.8, 0.05);
  });

  function ping(intensity = 0.8, seconds = 0.06) {
    if (!audio || audio.ctx.state !== "running") return;
    const t0 = audio.ctx.currentTime;

    const osc = audio.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = 220 + Math.random() * 660;

    const g = audio.ctx.createGain();
    g.gain.value = 0.0;

    const f = audio.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 380 + Math.random() * 1200;
    f.Q.value = 6.5;

    osc.connect(f).connect(g).connect(audio.master);

    const a = 0.008;
    const d = clamp(seconds, 0.03, 0.14);
    const peak = clamp(intensity, 0.1, 1.0) * 0.12;
    g.gain.setValueAtTime(0.0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);

    osc.start(t0);
    osc.stop(t0 + a + d + 0.02);
  }

  function animate() {
    if (!state.paused) {
      state.t = now();
      stepPhysics(baseDt);
      updateDom();
    }
    requestAnimationFrame(animate);
  }

  seedGraph(prefersReduced ? 14 : 18);
  setPaused(false);
  setSound(false);
  requestAnimationFrame(animate);
})();
