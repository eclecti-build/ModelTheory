(() => {
  "use strict";

  const svg = document.getElementById("glass");
  const defs = document.getElementById("defs");
  const gTris = document.getElementById("triangles");
  const gLines = document.getElementById("lines");
  const gFocus = document.getElementById("focus");

  const btnRegen = document.getElementById("regen");
  const btnPause = document.getElementById("pause");
  const btnSound = document.getElementById("sound");

  const VB = { w: 1000, h: 700 };
  const PAD = 42;

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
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

  function nowMs() {
    return performance.now();
  }

  function clientToSvg(clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * VB.w;
    const y = ((clientY - rect.top) / rect.height) * VB.h;
    return { x, y };
  }

  function makeEl(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function setupDefs() {
    const bg = makeEl("linearGradient", {
      id: "bg",
      x1: "0",
      y1: "0",
      x2: "1",
      y2: "1",
    });
    bg.appendChild(makeEl("stop", { offset: "0%", "stop-color": "#fff8ef" }));
    bg.appendChild(makeEl("stop", { offset: "52%", "stop-color": "#fbf1e2" }));
    bg.appendChild(makeEl("stop", { offset: "100%", "stop-color": "#f4eee4" }));

    const gloss = makeEl("radialGradient", {
      id: "gloss",
      cx: "24%",
      cy: "18%",
      r: "80%",
    });
    gloss.appendChild(
      makeEl("stop", { offset: "0%", "stop-color": "#ffffff", "stop-opacity": "0.85" })
    );
    gloss.appendChild(
      makeEl("stop", { offset: "65%", "stop-color": "#ffffff", "stop-opacity": "0" })
    );

    const f = makeEl("filter", { id: "grain", x: "-10%", y: "-10%", width: "120%", height: "120%" });
    const turb = makeEl("feTurbulence", {
      type: "fractalNoise",
      baseFrequency: "0.9",
      numOctaves: "2",
      seed: "2",
      result: "noise",
    });
    const cm = makeEl("feColorMatrix", {
      type: "matrix",
      values:
        "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.06 0",
      result: "fade",
    });
    const comp = makeEl("feComposite", {
      in: "fade",
      in2: "SourceGraphic",
      operator: "over",
    });
    f.appendChild(turb);
    f.appendChild(cm);
    f.appendChild(comp);

    defs.appendChild(bg);
    defs.appendChild(gloss);
    defs.appendChild(f);
  }

  function circumcircle(ax, ay, bx, by, cx, cy) {
    const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    if (Math.abs(d) < 1e-12) return { x: 0, y: 0, r2: Infinity };
    const ax2ay2 = ax * ax + ay * ay;
    const bx2by2 = bx * bx + by * by;
    const cx2cy2 = cx * cx + cy * cy;
    const ux =
      (ax2ay2 * (by - cy) + bx2by2 * (cy - ay) + cx2cy2 * (ay - by)) / d;
    const uy =
      (ax2ay2 * (cx - bx) + bx2by2 * (ax - cx) + cx2cy2 * (bx - ax)) / d;
    const dx = ux - ax;
    const dy = uy - ay;
    return { x: ux, y: uy, r2: dx * dx + dy * dy };
  }

  function delaunay(pts) {
    let minx = Infinity,
      miny = Infinity,
      maxx = -Infinity,
      maxy = -Infinity;
    for (const p of pts) {
      if (p.x < minx) minx = p.x;
      if (p.y < miny) miny = p.y;
      if (p.x > maxx) maxx = p.x;
      if (p.y > maxy) maxy = p.y;
    }

    const dx = maxx - minx;
    const dy = maxy - miny;
    const d = Math.max(dx, dy) || 1;
    const mx = (minx + maxx) / 2;
    const my = (miny + maxy) / 2;

    const sp0 = { x: mx - 20 * d, y: my - 8 * d };
    const sp1 = { x: mx, y: my + 22 * d };
    const sp2 = { x: mx + 20 * d, y: my - 8 * d };

    const n = pts.length;
    const all = pts.concat([sp0, sp1, sp2]);
    const s0 = n,
      s1 = n + 1,
      s2 = n + 2;

    function makeTri(i, j, k) {
      const a = all[i],
        b = all[j],
        c = all[k];
      const cc = circumcircle(a.x, a.y, b.x, b.y, c.x, c.y);
      return { i, j, k, cx: cc.x, cy: cc.y, r2: cc.r2 };
    }

    function inCirc(p, tri) {
      if (!Number.isFinite(tri.r2)) return false;
      const dxp = p.x - tri.cx;
      const dyp = p.y - tri.cy;
      return dxp * dxp + dyp * dyp <= tri.r2 + 1e-7;
    }

    let triangles = [makeTri(s0, s1, s2)];

    for (let pi = 0; pi < n; pi++) {
      const p = all[pi];
      const bad = [];
      for (const tri of triangles) {
        if (inCirc(p, tri)) bad.push(tri);
      }

      if (bad.length === 0) continue;

      const edgeCount = new Map();
      const addEdge = (a, b) => {
        const i = a < b ? a : b;
        const j = a < b ? b : a;
        const key = i + "," + j;
        edgeCount.set(key, (edgeCount.get(key) || 0) + 1);
      };

      for (const tri of bad) {
        addEdge(tri.i, tri.j);
        addEdge(tri.j, tri.k);
        addEdge(tri.k, tri.i);
      }

      const badSet = new Set(bad);
      triangles = triangles.filter((t) => !badSet.has(t));

      const boundary = [];
      for (const [key, count] of edgeCount.entries()) {
        if (count !== 1) continue;
        const [aStr, bStr] = key.split(",");
        boundary.push([Number(aStr), Number(bStr)]);
      }

      for (const [a, b] of boundary) triangles.push(makeTri(a, b, pi));
    }

    triangles = triangles.filter(
      (t) => t.i < n && t.j < n && t.k < n
    );

    return triangles.map((t) => [t.i, t.j, t.k]);
  }

  function uniqEdges(tris) {
    const set = new Set();
    const edges = [];
    for (const [a, b, c] of tris) {
      const pairs = [
        [a, b],
        [b, c],
        [c, a],
      ];
      for (const [u, v] of pairs) {
        const i = u < v ? u : v;
        const j = u < v ? v : u;
        const key = i + "," + j;
        if (set.has(key)) continue;
        set.add(key);
        edges.push([i, j]);
      }
    }
    return edges;
  }

  function triPath(points, a, b, c) {
    const pa = points[a],
      pb = points[b],
      pc = points[c];
    return `M ${pa.x.toFixed(2)} ${pa.y.toFixed(2)} L ${pb.x.toFixed(
      2
    )} ${pb.y.toFixed(2)} L ${pc.x.toFixed(2)} ${pc.y.toFixed(2)} Z`;
  }

  function edgePath(points, edges) {
    let d = "";
    for (const [a, b] of edges) {
      const pa = points[a],
        pb = points[b];
      d += `M ${pa.x.toFixed(2)} ${pa.y.toFixed(2)} L ${pb.x.toFixed(
        2
      )} ${pb.y.toFixed(2)} `;
    }
    return d.trim();
  }

  const state = {
    running: true,
    seed: 5,
    points: [],
    tris: [],
    edges: [],
    triEls: [],
    edgeEl: null,
    bgRect: null,
    glossRect: null,
    cursor: { x: VB.w * 0.55, y: VB.h * 0.45, active: false, down: false },
    ring: { active: false, x: 0, y: 0, t0: 0 },
    lastRebuild: 0,
    rebuildEvery: 820,
  };

  const audio = {
    enabled: false,
    ctx: null,
    master: null,
    o1: null,
    o2: null,
    o3: null,
    g1: null,
    g2: null,
    g3: null,
  };

  function ensureAudio() {
    if (audio.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;

    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    function osc(type) {
      const o = ctx.createOscillator();
      o.type = type;
      const g = ctx.createGain();
      g.gain.value = 0.0;
      o.connect(g).connect(master);
      o.start();
      return { o, g };
    }

    const a = osc("sine");
    const b = osc("triangle");
    const c = osc("sine");

    audio.ctx = ctx;
    audio.master = master;
    audio.o1 = a.o;
    audio.g1 = a.g;
    audio.o2 = b.o;
    audio.g2 = b.g;
    audio.o3 = c.o;
    audio.g3 = c.g;
    return true;
  }

  function setAudioEnabled(on) {
    if (on) {
      const ok = ensureAudio();
      if (!ok) return;
      audio.enabled = true;
      btnSound.setAttribute("aria-pressed", "true");
      btnSound.textContent = "Sound: on";
      if (audio.ctx && audio.ctx.state === "suspended") audio.ctx.resume().catch(() => {});
    } else {
      audio.enabled = false;
      btnSound.setAttribute("aria-pressed", "false");
      btnSound.textContent = "Sound: off";
      if (audio.master) audio.master.gain.value = 0.0;
      if (audio.g1) audio.g1.gain.value = 0.0;
      if (audio.g2) audio.g2.gain.value = 0.0;
      if (audio.g3) audio.g3.gain.value = 0.0;
    }
  }

  function buildPoints(seed) {
    const rand = mulberry32(seed);
    const pts = [];

    const anchors = [
      { x: PAD, y: PAD },
      { x: VB.w - PAD, y: PAD },
      { x: VB.w - PAD, y: VB.h - PAD },
      { x: PAD, y: VB.h - PAD },
      { x: VB.w * 0.5, y: PAD * 0.85 },
      { x: VB.w * 0.5, y: VB.h - PAD * 0.85 },
      { x: PAD * 0.85, y: VB.h * 0.5 },
      { x: VB.w - PAD * 0.85, y: VB.h * 0.5 },
    ];

    for (const a of anchors) {
      pts.push({
        x: a.x,
        y: a.y,
        vx: 0,
        vy: 0,
        fixed: true,
        drift: 0,
      });
    }

    const count = 64;
    for (let i = 0; i < count; i++) {
      const x = lerp(PAD, VB.w - PAD, rand());
      const y = lerp(PAD, VB.h - PAD, rand());
      const ang = rand() * TAU;
      const sp = lerp(12, 40, rand()) / 60;
      pts.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        fixed: false,
        drift: lerp(0.3, 1.2, rand()),
      });
    }

    return pts;
  }

  function clearGroup(g) {
    while (g.firstChild) g.removeChild(g.firstChild);
  }

  function rebuildMesh() {
    const tris = delaunay(state.points);
    state.tris = tris;
    state.edges = uniqEdges(tris);

    clearGroup(gTris);
    clearGroup(gLines);

    state.bgRect = makeEl("rect", {
      x: "0",
      y: "0",
      width: String(VB.w),
      height: String(VB.h),
      fill: "url(#bg)",
    });
    gTris.appendChild(state.bgRect);

    state.glossRect = makeEl("rect", {
      x: "0",
      y: "0",
      width: String(VB.w),
      height: String(VB.h),
      fill: "url(#gloss)",
      opacity: "0.65",
      filter: "url(#grain)",
    });

    const frag = document.createDocumentFragment();
    const triEls = [];
    for (let i = 0; i < tris.length; i++) {
      const [a, b, c] = tris[i];
      const p = makeEl("path", {
        d: triPath(state.points, a, b, c),
        fill: "hsl(35 70% 70%)",
        "fill-opacity": "0.92",
        stroke: "rgba(31,36,48,0.16)",
        "stroke-width": "1",
        "stroke-linejoin": "round",
      });
      frag.appendChild(p);
      triEls.push({ el: p, a, b, c });
    }
    gTris.appendChild(frag);
    gTris.appendChild(state.glossRect);
    state.triEls = triEls;

    state.edgeEl = makeEl("path", {
      d: edgePath(state.points, state.edges),
      fill: "none",
      stroke: "rgba(31,36,48,0.20)",
      "stroke-width": "1",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
    gLines.appendChild(state.edgeEl);
  }

  const focus = {
    cursor: makeEl("circle", {
      cx: String(state.cursor.x),
      cy: String(state.cursor.y),
      r: "10",
      fill: "rgba(255,120,92,0.35)",
      stroke: "rgba(31,36,48,0.20)",
      "stroke-width": "1",
    }),
    cursor2: makeEl("circle", {
      cx: String(state.cursor.x),
      cy: String(state.cursor.y),
      r: "24",
      fill: "rgba(90,160,255,0.18)",
      stroke: "none",
    }),
    ring: makeEl("circle", {
      cx: "0",
      cy: "0",
      r: "0",
      fill: "none",
      stroke: "rgba(31,36,48,0.18)",
      "stroke-width": "2",
    }),
  };

  function setupFocus() {
    clearGroup(gFocus);
    gFocus.appendChild(focus.cursor2);
    gFocus.appendChild(focus.cursor);
    gFocus.appendChild(focus.ring);
  }

  function kickRing(x, y) {
    state.ring.active = true;
    state.ring.x = x;
    state.ring.y = y;
    state.ring.t0 = nowMs();
    focus.ring.setAttribute("cx", String(x));
    focus.ring.setAttribute("cy", String(y));
    focus.ring.setAttribute("r", "1");
    focus.ring.style.opacity = "0.9";
  }

  function applyForces(dt, t) {
    const c = state.cursor;
    const hasCursor = c.active;
    const mx = c.x;
    const my = c.y;

    const ring = state.ring;
    const ringAge = ring.active ? (t - ring.t0) / 1000 : 0;
    const ringR = ring.active ? ringAge * 410 : 0;

    let avgSpeed = 0;
    let moveCount = 0;

    for (let i = 0; i < state.points.length; i++) {
      const p = state.points[i];
      if (p.fixed) continue;

      const wob = 0.018 * p.drift;
      p.vx += Math.sin((p.y * 0.012 + t * 0.0007) * p.drift) * wob * dt * 60;
      p.vy += Math.cos((p.x * 0.012 + t * 0.00065) * p.drift) * wob * dt * 60;

      if (hasCursor) {
        const dx = mx - p.x;
        const dy = my - p.y;
        const dist = Math.hypot(dx, dy);
        const pull = c.down ? 0.95 : 0.40;
        const strength = pull * 120 / (dist + 38);
        p.vx += (dx / (dist + 1e-6)) * strength * dt;
        p.vy += (dy / (dist + 1e-6)) * strength * dt;
      }

      if (ring.active) {
        const dx = p.x - ring.x;
        const dy = p.y - ring.y;
        const dist = Math.hypot(dx, dy);
        const band = Math.abs(dist - ringR);
        if (band < 36) {
          const amp = (1 - band / 36) ** 2;
          const dirx = dx / (dist + 1e-6);
          const diry = dy / (dist + 1e-6);
          const push = 2.15 * amp;
          p.vx += dirx * push * dt * 60;
          p.vy += diry * push * dt * 60;
        }
      }

      const damp = 0.992;
      p.vx *= damp;
      p.vy *= damp;

      p.x += p.vx * dt * 60;
      p.y += p.vy * dt * 60;

      if (p.x < PAD) {
        p.x = PAD;
        p.vx = Math.abs(p.vx) * 0.92;
      } else if (p.x > VB.w - PAD) {
        p.x = VB.w - PAD;
        p.vx = -Math.abs(p.vx) * 0.92;
      }
      if (p.y < PAD) {
        p.y = PAD;
        p.vy = Math.abs(p.vy) * 0.92;
      } else if (p.y > VB.h - PAD) {
        p.y = VB.h - PAD;
        p.vy = -Math.abs(p.vy) * 0.92;
      }

      const sp = Math.hypot(p.vx, p.vy);
      avgSpeed += sp;
      moveCount++;
    }

    if (ring.active) {
      const r = ringR;
      focus.ring.setAttribute("r", String(r));
      const fade = clamp(1 - ringAge / 2.2, 0, 1);
      focus.ring.style.opacity = String(0.9 * fade);
      if (ringAge > 2.2) ring.active = false;
    }

    focus.cursor.setAttribute("cx", String(mx));
    focus.cursor.setAttribute("cy", String(my));
    focus.cursor2.setAttribute("cx", String(mx));
    focus.cursor2.setAttribute("cy", String(my));
    focus.cursor2.setAttribute("r", String(c.down ? 36 : 24));

    return moveCount ? avgSpeed / moveCount : 0;
  }

  function paintTris(t) {
    for (let i = 0; i < state.triEls.length; i++) {
      const tri = state.triEls[i];
      tri.el.setAttribute("d", triPath(state.points, tri.a, tri.b, tri.c));

      const a = state.points[tri.a];
      const b = state.points[tri.b];
      const c = state.points[tri.c];
      const cx = (a.x + b.x + c.x) / 3;
      const cy = (a.y + b.y + c.y) / 3;

      const h =
        (t * 0.015 + cx * 0.055 + cy * 0.075 + Math.sin((cx + cy) * 0.01) * 18) %
        360;
      const s = 56 + 10 * Math.sin(t * 0.001 + (cx - cy) * 0.01);
      const l = 68 + 7 * Math.cos(t * 0.0009 + (cx + cy) * 0.008);

      tri.el.setAttribute("fill", `hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}%)`);
    }
  }

  function paintEdges() {
    if (!state.edgeEl) return;
    state.edgeEl.setAttribute("d", edgePath(state.points, state.edges));
  }

  function updateAudio(t, avgSpeed) {
    if (!audio.enabled || !audio.ctx || !audio.master) return;

    const c = state.cursor;
    const nx = clamp(c.x / VB.w, 0, 1);
    const ny = clamp(c.y / VB.h, 0, 1);
    const motion = clamp(avgSpeed * 3.8, 0, 1.2);
    const ring = state.ring.active ? clamp(((t - state.ring.t0) / 1000) / 2.2, 0, 1) : 0;

    const base = 110 + 120 * nx;
    const f1 = base + 18 * Math.sin(t * 0.001);
    const f2 = base * 2 + 42 * ny + 30 * motion;
    const f3 = base * 3 + 25 * Math.sin(t * 0.0007 + 1.2);

    audio.o1.frequency.setTargetAtTime(f1, audio.ctx.currentTime, 0.03);
    audio.o2.frequency.setTargetAtTime(f2, audio.ctx.currentTime, 0.03);
    audio.o3.frequency.setTargetAtTime(f3, audio.ctx.currentTime, 0.03);

    const live = state.running ? 1 : 0;
    const gBase = 0.018 * live;
    const g1 = gBase * (0.7 + 0.45 * motion);
    const g2 = gBase * (0.6 + 0.55 * (1 - ny));
    const g3 = gBase * (0.5 + 0.65 * ring);

    audio.master.gain.setTargetAtTime(0.055 * live, audio.ctx.currentTime, 0.06);
    audio.g1.gain.setTargetAtTime(g1, audio.ctx.currentTime, 0.06);
    audio.g2.gain.setTargetAtTime(g2, audio.ctx.currentTime, 0.06);
    audio.g3.gain.setTargetAtTime(g3, audio.ctx.currentTime, 0.06);
  }

  function regenerate() {
    state.seed = (state.seed + 1) >>> 0;
    state.points = buildPoints(state.seed);
    state.lastRebuild = 0;
    rebuildMesh();
  }

  function setPaused(paused) {
    state.running = !paused;
    btnPause.setAttribute("aria-pressed", paused ? "true" : "false");
    btnPause.textContent = paused ? "Resume" : "Pause";
  }

  function wireUI() {
    btnRegen.addEventListener("click", () => regenerate());
    btnPause.addEventListener("click", () => setPaused(state.running));
    btnSound.addEventListener("click", () => setAudioEnabled(!audio.enabled));

    svg.addEventListener("pointerenter", () => {
      state.cursor.active = true;
    });
    svg.addEventListener("pointerleave", () => {
      state.cursor.active = false;
      state.cursor.down = false;
    });

    svg.addEventListener("pointerdown", (e) => {
      svg.setPointerCapture(e.pointerId);
      const p = clientToSvg(e.clientX, e.clientY);
      state.cursor.x = p.x;
      state.cursor.y = p.y;
      state.cursor.active = true;
      state.cursor.down = true;
      kickRing(p.x, p.y);
      if (audio.enabled && audio.ctx && audio.ctx.state === "suspended") audio.ctx.resume().catch(() => {});
    });

    svg.addEventListener("pointerup", () => {
      state.cursor.down = false;
    });

    svg.addEventListener("pointermove", (e) => {
      const p = clientToSvg(e.clientX, e.clientY);
      state.cursor.x = p.x;
      state.cursor.y = p.y;
      state.cursor.active = true;
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "p" || e.key === "P") {
        e.preventDefault();
        setPaused(state.running);
      }
      if (e.key === "r" || e.key === "R") regenerate();
      if (e.key === "s" || e.key === "S") setAudioEnabled(!audio.enabled);
    });
  }

  function frameLoop() {
    const t = nowMs();
    if (!state._tPrev) state._tPrev = t;
    const dt = clamp((t - state._tPrev) / 1000, 0, 0.05);
    state._tPrev = t;

    if (state.running) {
      const avgSpeed = applyForces(dt, t);

      if (t - state.lastRebuild > state.rebuildEvery) {
        state.lastRebuild = t;
        rebuildMesh();
      }

      paintTris(t);
      paintEdges();
      updateAudio(t, avgSpeed);
    } else {
      paintTris(t);
      paintEdges();
      updateAudio(t, 0);
    }

    requestAnimationFrame(frameLoop);
  }

  setupDefs();
  state.points = buildPoints(state.seed);
  rebuildMesh();
  setupFocus();
  wireUI();
  setPaused(false);
  requestAnimationFrame(frameLoop);
})();
