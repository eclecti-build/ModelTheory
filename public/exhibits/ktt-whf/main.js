/* Tie a Sentence v2 */
(() => {
  const canvas = document.getElementById("c");
  const textEl = document.getElementById("text");
  const tieBtn = document.getElementById("tie");
  const shuffleBtn = document.getElementById("shuffle");
  const resetBtn = document.getElementById("reset");
  const tightenBtn = document.getElementById("tighten");
  const loosenBtn = document.getElementById("loosen");
  const muteBtn = document.getElementById("mute");
  const crossEl = document.getElementById("cross");
  const tvalEl = document.getElementById("tval");

  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dpr = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  let w = 0;
  let h = 0;
  let cx = 0;
  let cy = 0;
  let time0 = performance.now();

  let tightness = 0.35;
  let crossings = 0;
  let frame = 0;
  let seed = 1;

  /** @type {{x:number,y:number,px:number,py:number}[]} */
  let nodes = [];
  let restLen = 12;
  let dragIdx = -1;

  let ac = null;
  let osc = null;
  let filt = null;
  let gain = null;
  let audioOn = false;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashText(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(r.width));
    h = Math.max(1, Math.floor(r.height));
    cx = w * 0.5;
    cy = h * 0.5;
    const s = dpr();
    canvas.width = Math.floor(w * s);
    canvas.height = Math.floor(h * s);
    ctx.setTransform(s, 0, 0, s, 0, 0);
  }

  function ensureAudio() {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    filt = ac.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 900;
    gain = ac.createGain();
    gain.gain.value = 0;
    osc = ac.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = 120;
    osc.connect(filt);
    filt.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    return ac;
  }

  function setMuted(m) {
    audioOn = !m;
    muteBtn.setAttribute("aria-pressed", m ? "true" : "false");
    muteBtn.textContent = m ? "Muted" : "Sound";
    if (audioOn) ensureAudio();
    if (gain && ac) {
      const t = ac.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(audioOn ? 0.035 : 0, t, 0.05);
    }
  }

  function segIntersect(a, b, c, d) {
    const den = (d.y - c.y) * (b.x - a.x) - (d.x - c.x) * (b.y - a.y);
    if (Math.abs(den) < 1e-10) return null;
    const ua = ((d.x - c.x) * (a.y - c.y) - (d.y - c.y) * (a.x - c.x)) / den;
    const ub = ((b.x - a.x) * (a.y - c.y) - (b.y - a.y) * (a.x - c.x)) / den;
    if (ua <= 0 || ua >= 1 || ub <= 0 || ub >= 1) return null;
    return { x: a.x + ua * (b.x - a.x), y: a.y + ua * (b.y - a.y) };
  }

  function crossingsCount() {
    const n = nodes.length;
    if (n < 6) return 0;
    const hits = new Set();
    const q = 10;

    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      const b = nodes[(i + 1) % n];
      const i2 = (i + 2) % n;
      for (let j = i + 3; j < n; j++) {
        if (j === i || j === (i + 1) % n || j === i2) continue;
        const c = nodes[j];
        const d = nodes[(j + 1) % n];
        if (d === a || d === b || c === a || c === b) continue;
        const hit = segIntersect(a, b, c, d);
        if (!hit) continue;
        const k = `${Math.round(hit.x / q)},${Math.round(hit.y / q)}`;
        hits.add(k);
      }
    }
    return hits.size;
  }

  function buildFromText(s, extraSeed) {
    seed = (hashText(s) ^ extraSeed) >>> 0;
    const rnd = mulberry32(seed);

    const pts = [];
    let x = 0;
    let y = 0;
    let ang = rnd() * Math.PI * 2;

    const trimmed = (s || "").trim();
    const str = trimmed.length ? trimmed : "a thought i cannot untangle";

    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      const t = i / Math.max(1, str.length - 1);
      const a = (Math.sin(code * 0.21) + Math.cos(code * 0.13)) * 0.65;
      const jitter = (rnd() - 0.5) * 0.25;
      ang += a + jitter + (rnd() - 0.5) * 0.08;
      const step = 10 + (code % 11) + 6 * Math.sin(t * Math.PI);
      x += Math.cos(ang) * step;
      y += Math.sin(ang) * step;
      pts.push({ x, y });
    }

    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const mx = (minX + maxX) * 0.5;
    const my = (minY + maxY) * 0.5;
    for (const p of pts) {
      p.x -= mx;
      p.y -= my;
    }

    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const target = Math.min(w, h) * 0.35;
    const scale = target / Math.max(bw, bh);
    for (const p of pts) {
      p.x *= scale;
      p.y *= scale;
    }

    const closed = pts.slice();
    if (closed.length < 4) {
      closed.push({ x: 20, y: 0 }, { x: 0, y: 20 }, { x: -20, y: 0 }, { x: 0, y: -20 });
    }

    const N = clamp(120 + Math.floor((str.length / 120) * 50), 120, 180);
    nodes = resampleClosed(closed, N).map((p) => ({
      x: cx + p.x,
      y: cy + p.y,
      px: cx + p.x,
      py: cy + p.y,
    }));
    restLen = perimeter(nodes) / nodes.length;
    dragIdx = -1;
  }

  function perimeter(arr) {
    let L = 0;
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      const b = arr[(i + 1) % arr.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      L += Math.hypot(dx, dy);
    }
    return L;
  }

  function resampleClosed(poly, N) {
    const pts = poly;
    const segs = [];
    let total = 0;

    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      segs.push({ a, b, len });
      total += len;
    }

    const out = [];
    for (let i = 0; i < N; i++) {
      const t = (i / N) * total;
      let acc = 0;
      for (const s of segs) {
        if (acc + s.len >= t) {
          const u = s.len ? (t - acc) / s.len : 0;
          out.push({ x: lerp(s.a.x, s.b.x, u), y: lerp(s.a.y, s.b.y, u) });
          break;
        }
        acc += s.len;
      }
    }
    return out;
  }

  function stepSim(dt) {
    const n = nodes.length;
    if (!n) return;

    const t = performance.now() - time0;
    const drag = lerp(0.985, 0.94, tightness);
    const swirl = lerp(0.06, 0.015, tightness);
    const centerPull = lerp(0.0009, 0.004, tightness);
    const iters = Math.floor(lerp(4, 12, tightness));

    for (let i = 0; i < n; i++) {
      if (i === dragIdx) continue;
      const p = nodes[i];
      const vx = (p.x - p.px) * drag;
      const vy = (p.y - p.py) * drag;
      p.px = p.x;
      p.py = p.y;

      const ang = 0.0022 * t + i * 0.23 + (seed % 997) * 0.001;
      const ax = Math.cos(ang) * swirl;
      const ay = Math.sin(ang) * swirl;

      const dx = p.x - cx;
      const dy = p.y - cy;
      const ax2 = -dx * centerPull;
      const ay2 = -dy * centerPull;

      p.x += vx + (ax + ax2) * (dt * dt * 60);
      p.y += vy + (ay + ay2) * (dt * dt * 60);
    }

    for (let k = 0; k < iters; k++) {
      for (let i = 0; i < n; i++) {
        const a = nodes[i];
        const b = nodes[(i + 1) % n];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const diff = (d - restLen) / d;
        const ox = dx * 0.5 * diff;
        const oy = dy * 0.5 * diff;
        if (i !== dragIdx) {
          a.x += ox;
          a.y += oy;
        }
        const bi = (i + 1) % n;
        if (bi !== dragIdx) {
          b.x -= ox;
          b.y -= oy;
        }
      }
    }

    const repelPasses = tightness > 0.55 ? 1 : 0;
    if (repelPasses) {
      const minD = restLen * 0.75;
      const minD2 = minD * minD;
      for (let i = 0; i < n; i++) {
        const a = nodes[i];
        for (let j = i + 3; j < n; j++) {
          if ((j + 1) % n === i) continue;
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > minD2 || d2 < 1e-6) continue;
          const d = Math.sqrt(d2);
          const push = (minD - d) / d;
          const ox = dx * 0.22 * push;
          const oy = dy * 0.22 * push;
          if (i !== dragIdx) {
            a.x -= ox;
            a.y -= oy;
          }
          if (j !== dragIdx) {
            b.x += ox;
            b.y += oy;
          }
        }
      }
    }
  }

  function render() {
    ctx.clearRect(0, 0, w, h);
    const n = nodes.length;
    if (!n) return;

    const t = performance.now() - time0;

    const segs = [];
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      const b = nodes[(i + 1) % n];
      const z =
        0.65 * Math.sin(i * 0.18 + t * 0.001) +
        0.35 * Math.cos((a.x + a.y) * 0.01 + (seed % 101) * 0.07);
      segs.push({ i, a, b, z });
    }
    segs.sort((p, q) => p.z - q.z);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let pass = 0; pass < 2; pass++) {
      for (const s of segs) {
        const z = s.z;
        const thick = lerp(10.5, 15.5, tightness) + z * 2.2;
        const glow = clamp((z + 1) * 0.5, 0, 1);

        if (pass === 0) {
          ctx.strokeStyle = `rgba(0,0,0,${lerp(0.35, 0.55, tightness)})`;
          ctx.lineWidth = thick + 5;
        } else {
          const r = Math.floor(lerp(140, 183, glow));
          const g = Math.floor(lerp(210, 255, glow));
          const b = Math.floor(lerp(255, 214, glow));
          ctx.strokeStyle = `rgba(${r},${g},${b},0.92)`;
          ctx.lineWidth = thick;
        }

        ctx.beginPath();
        ctx.moveTo(s.a.x, s.a.y);
        ctx.lineTo(s.b.x, s.b.y);
        ctx.stroke();
      }
    }

    if (dragIdx >= 0) {
      const p = nodes[dragIdx];
      ctx.fillStyle = "rgba(157,255,214,0.85)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function updateAudio() {
    if (!audioOn || !ac || !osc || !gain || !filt) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});
    const t = ac.currentTime;
    const f = 80 + 9 * crossings + 90 * tightness;
    osc.frequency.setTargetAtTime(clamp(f, 60, 440), t, 0.08);
    filt.frequency.setTargetAtTime(lerp(520, 1400, tightness), t, 0.1);
  }

  function tick() {
    const t1 = performance.now();
    const dt = clamp((t1 - (tick._t || t1)) / 1000, 0.001, 0.033);
    tick._t = t1;

    frame++;
    stepSim(dt);
    render();

    if (frame % 12 === 0) {
      crossings = crossingsCount();
      crossEl.textContent = String(crossings);
    }
    tvalEl.textContent = tightness.toFixed(2);
    updateAudio();

    requestAnimationFrame(tick);
  }
  tick._t = 0;

  function pointerPos(ev) {
    const r = canvas.getBoundingClientRect();
    return {
      x: clamp(ev.clientX - r.left, 0, r.width),
      y: clamp(ev.clientY - r.top, 0, r.height),
    };
  }

  function nearestNode(x, y) {
    let best = -1;
    let bd2 = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd2) {
        bd2 = d2;
        best = i;
      }
    }
    return bd2 < 28 * 28 ? best : -1;
  }

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const p = pointerPos(ev);
    dragIdx = nearestNode(p.x, p.y);
    if (dragIdx >= 0) {
      const n = nodes[dragIdx];
      n.x = p.x;
      n.y = p.y;
      n.px = p.x;
      n.py = p.y;
    }
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (dragIdx < 0) return;
    const p = pointerPos(ev);
    const n = nodes[dragIdx];
    n.x = p.x;
    n.y = p.y;
    n.px = p.x;
    n.py = p.y;
  });

  function dropDrag() {
    dragIdx = -1;
  }
  canvas.addEventListener("pointerup", dropDrag);
  canvas.addEventListener("pointercancel", dropDrag);

  function randomSentence(rnd) {
    const a = ["i", "we", "you", "this", "that", "my", "our", "a"];
    const b = ["quiet", "small", "lost", "warm", "strange", "soft", "heavy", "bright"];
    const c = ["thread", "thought", "habit", "loop", "song", "promise", "mistake", "memory"];
    const d = ["keeps", "pulls", "drifts", "returns", "folds", "waits", "sticks", "circles"];
    const e = ["near", "inside", "around", "under", "through", "past", "into", "back"];
    const f = ["me", "us", "today", "the dark", "the light", "the edge", "the noise", "the hush"];
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    return `${pick(a)} ${pick(b)} ${pick(c)} ${pick(d)} ${pick(e)} ${pick(f)}`;
  }

  function tie(extra) {
    buildFromText(textEl.value, extra >>> 0);
    crossings = 0;
    crossEl.textContent = "0";
  }

  tieBtn.addEventListener("click", () => tie((seed + 1) >>> 0));
  shuffleBtn.addEventListener("click", () => {
    const rnd = mulberry32((seed + 0x9e3779b9) >>> 0);
    textEl.value = randomSentence(rnd);
    tie((seed + 2) >>> 0);
  });
  resetBtn.addEventListener("click", () => {
    textEl.value = "a thought i cannot untangle";
    tightness = 0.35;
    setMuted(true);
    tie(1);
  });
  tightenBtn.addEventListener("click", () => {
    tightness = clamp(tightness + 0.08, 0.05, 0.95);
  });
  loosenBtn.addEventListener("click", () => {
    tightness = clamp(tightness - 0.08, 0.05, 0.95);
  });
  muteBtn.addEventListener("click", () => {
    setMuted(audioOn);
  });

  window.addEventListener("resize", () => {
    const oldCx = cx;
    const oldCy = cy;
    resize();
    const dx = cx - oldCx;
    const dy = cy - oldCy;
    for (const p of nodes) {
      p.x += dx;
      p.y += dy;
      p.px += dx;
      p.py += dy;
    }
  });

  resize();
  textEl.value = "a thought i cannot untangle";
  setMuted(true);
  tie(1);
  requestAnimationFrame(tick);
})();
