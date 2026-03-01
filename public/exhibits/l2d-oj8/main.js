(() => {
  const el = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const canvas = /** @type {HTMLCanvasElement} */ (el("c"));
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  const soundBtn = /** @type {HTMLButtonElement} */ (el("soundBtn"));
  const muteEl = /** @type {HTMLInputElement} */ (el("mute"));

  const nEl = /** @type {HTMLInputElement} */ (el("n"));
  const nVal = el("nVal");
  const scanEl = /** @type {HTMLInputElement} */ (el("scan"));
  const stepEl = /** @type {HTMLButtonElement} */ (el("step"));
  const rerollEl = /** @type {HTMLButtonElement} */ (el("reroll"));

  const axiomsWrap = el("axioms");
  const scoreEl = el("score");
  const foundEl = el("found");
  const modeEl = el("mode");
  const hudBad = el("hudBad");
  const hudLine = el("hudLine");
  const logEl = el("log");

  const AXIOMS = [
    { key: "existsP", name: "Some P", form: "∃x P(x)", on: false },
    { key: "existsNotP", name: "Some not P", form: "∃x ¬P(x)", on: false },
    { key: "allP", name: "All P", form: "∀x P(x)", on: false },
    { key: "reflexive", name: "Reflexive", form: "∀x R(x,x)", on: false },
    { key: "irreflexive", name: "Irreflexive", form: "∀x ¬R(x,x)", on: true },
    { key: "symmetric", name: "Symmetric", form: "∀x∀y (Rxy → Ryx)", on: false },
    { key: "antisymmetric", name: "Antisymmetric", form: "∀x∀y (Rxy ∧ Ryx → x=y)", on: false },
    { key: "transitive", name: "Transitive", form: "∀x∀y∀z (Rxy ∧ Ryz → Rxz)", on: false },
    { key: "serial", name: "Serial", form: "∀x ∃y Rxy", on: false },
    { key: "functional", name: "Functional", form: "∀x ∃!y Rxy", on: false },
  ];

  /** @type {Record<string, boolean>} */
  const ax = Object.fromEntries(AXIOMS.map((a) => [a.key, a.on]));

  let dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
  let W = 1;
  let H = 1;

  let angle = -0.7;
  let drag = null;

  let found = 0;
  let bestId = 0;

  /** @type {{n:number, P:boolean[], R:number[]}} */
  let cur = makeRandom(Number(nEl.value));

  const sound = new Sound();
  let lastToneAt = 0;
  let lastLogAt = 0;

  renderAxiomUI();
  updateNLabel();
  setModeText();

  const worker = startEngine();
  sendConfig();

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  requestAnimationFrame(frame);

  soundBtn.addEventListener("click", async () => {
    const ok = await sound.enable();
    soundBtn.textContent = ok ? "Sound enabled" : "Sound blocked";
  });

  muteEl.addEventListener("change", () => {
    sound.muted = muteEl.checked;
  });

  nEl.addEventListener("input", () => {
    updateNLabel();
  });
  nEl.addEventListener("change", () => {
    cur = makeRandom(Number(nEl.value));
    found = 0;
    bestId = 0;
    clearLog();
    sendConfig();
    hudLine.textContent = "Click nodes to flip P. Drag to rotate.";
  });

  scanEl.addEventListener("change", () => {
    setModeText();
    sendScan();
  });

  stepEl.addEventListener("click", () => {
    if (scanEl.checked) {
      scanEl.checked = false;
      setModeText();
      sendScan();
    }
    postToEngine({ type: "step" });
  });

  rerollEl.addEventListener("click", () => {
    postToEngine({ type: "reroll" });
  });

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    const p = canvasPoint(e);
    const hit = hitNode(p.x, p.y);
    if (hit != null) {
      if (scanEl.checked) {
        scanEl.checked = false;
        setModeText();
        sendScan();
        hudLine.textContent = "Scan paused. You can edit this structure.";
      }
      cur.P[hit] = !cur.P[hit];
      onLocalChange();
      return;
    }
    drag = { x: p.x, y: p.y, a: angle };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const p = canvasPoint(e);
    const dx = p.x - drag.x;
    angle = drag.a + dx * 0.0042;
  });
  window.addEventListener("pointerup", () => {
    drag = null;
  });

  function renderAxiomUI() {
    axiomsWrap.textContent = "";
    for (const a of AXIOMS) {
      const row = document.createElement("label");
      row.className = "axiom";
      row.htmlFor = `ax_${a.key}`;

      const txt = document.createElement("div");
      txt.className = "txt";

      const nm = document.createElement("div");
      nm.className = "aName";
      nm.textContent = a.name;

      const fm = document.createElement("div");
      fm.className = "aForm";
      fm.textContent = a.form;

      txt.appendChild(nm);
      txt.appendChild(fm);

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.id = `ax_${a.key}`;
      cb.checked = !!a.on;

      cb.addEventListener("change", () => {
        ax[a.key] = cb.checked;
        clearLog();
        found = 0;
        bestId = 0;
        sendConfig();
      });

      row.appendChild(txt);
      row.appendChild(cb);
      axiomsWrap.appendChild(row);
    }
  }

  function updateNLabel() {
    nVal.textContent = String(nEl.value);
  }

  function setModeText() {
    modeEl.textContent = scanEl.checked ? "scanning" : "manual";
  }

  function sendConfig() {
    postToEngine({
      type: "config",
      n: Number(nEl.value),
      axioms: ax,
      scan: !!scanEl.checked,
    });
  }
  function sendScan() {
    postToEngine({ type: "scan", scan: !!scanEl.checked });
  }

  function postToEngine(msg) {
    if (worker && worker.postMessage) worker.postMessage(msg);
    else fallbackPost(msg);
  }

  function startEngine() {
    if (typeof Worker === "undefined") return null;
    try {
      const w = new Worker("./worker.js");
      w.onmessage = (ev) => onEngine(ev.data || {});
      w.onerror = () => {
        addLog("engine error, using fallback");
      };
      return w;
    } catch {
      return null;
    }
  }

  function onEngine(msg) {
    if (msg.type === "status") {
      found = msg.found | 0;
      foundEl.textContent = String(found);
      return;
    }
    if (msg.type === "best") {
      applyStructure(msg, msg.reason === "tick");
      return;
    }
    if (msg.type === "found") {
      found = msg.found | 0;
      foundEl.textContent = String(found);
      applyStructure(msg, false, true);
      return;
    }
  }

  function applyStructure(msg, quiet, isFound = false) {
    const n = msg.n | 0;
    const P = Array.isArray(msg.P) ? msg.P.map(Boolean) : [];
    const R = Array.isArray(msg.R) ? msg.R.map((x) => (x ? 1 : 0)) : [];
    if (P.length !== n || R.length !== n * n) return;

    cur = { n, P, R };
    const res = check(cur, ax);
    const score = Number.isFinite(msg.score) ? (msg.score | 0) : res.score;
    const details = Array.isArray(msg.details) ? msg.details : res.details;

    bestId = (msg.id >>> 0) || bestId;
    scoreEl.textContent = String(score);
    updateHud(score, details);

    const now = performance.now();
    if (!quiet && now - lastLogAt > 220) {
      lastLogAt = now;
      const s = score === 0 ? "model" : `score ${score}`;
      addLog(`${hex(bestId)}  ${s}`);
    }

    if (isFound) {
      addLog(`${hex(bestId)}  model found`);
    }

    if (sound.enabled && !sound.muted) {
      const minGap = isFound ? 140 : 240;
      if (now - lastToneAt > minGap) {
        lastToneAt = now;
        const tone = toneFrom(cur, score);
        sound.ping(tone);
      }
    }
  }

  function onLocalChange() {
    const res = check(cur, ax);
    scoreEl.textContent = String(res.score);
    updateHud(res.score, res.details);
    addLog(`${hex(hashStructure(cur))}  edited`);
    if (sound.enabled && !sound.muted) {
      const now = performance.now();
      if (now - lastToneAt > 170) {
        lastToneAt = now;
        sound.ping(toneFrom(cur, res.score));
      }
    }
  }

  function updateHud(score, details) {
    if (!details || details.length === 0 || score === 0) {
      hudBad.style.display = "none";
      hudBad.textContent = "";
      return;
    }
    const top = details
      .slice()
      .sort((a, b) => (b.count | 0) - (a.count | 0))
      .slice(0, 3)
      .map((d) => `${labelFor(d.key)} (${d.count})`)
      .join(", ");
    hudBad.textContent = `Violations: ${top}`;
    hudBad.style.display = "block";
  }

  function labelFor(key) {
    const a = AXIOMS.find((x) => x.key === key);
    return a ? a.name : key;
  }

  function resize() {
    dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(r.width * dpr));
    H = Math.max(1, Math.floor(r.height * dpr));
    canvas.width = W;
    canvas.height = H;
  }

  function frame() {
    draw();
    requestAnimationFrame(frame);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const n = cur.n;
    const center = { x: W * 0.53, y: H * 0.50 };
    const radius = Math.min(W, H) * 0.28;
    const nodeR = Math.max(10 * dpr, Math.min(18 * dpr, radius * 0.12));

    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = angle + (i / n) * Math.PI * 2;
      pts.push({
        x: center.x + Math.cos(t) * radius,
        y: center.y + Math.sin(t) * radius,
      });
    }

    const R = cur.R;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!R[i * n + j]) continue;
        const a = pts[i];
        const b = pts[j];
        if (i === j) {
          ctx.strokeStyle = "rgba(167,179,255,0.18)";
          ctx.lineWidth = 2 * dpr;
          ctx.beginPath();
          ctx.arc(a.x, a.y, nodeR * 1.25, 0, Math.PI * 1.85);
          ctx.stroke();
          continue;
        }
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;

        const ax = a.x + ux * nodeR;
        const ay = a.y + uy * nodeR;
        const bx = b.x - ux * nodeR;
        const by = b.y - uy * nodeR;

        const alpha = 0.08 + 0.16 * (1 / (1 + dist / (radius * 0.9)));
        ctx.strokeStyle = `rgba(167,179,255,${alpha})`;
        ctx.lineWidth = 1.4 * dpr;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();

        const ah = 6 * dpr;
        const px = bx - ux * ah;
        const py = by - uy * ah;
        ctx.fillStyle = `rgba(167,179,255,${Math.min(0.35, alpha * 2.2)})`;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(px - uy * ah * 0.55, py + ux * ah * 0.55);
        ctx.lineTo(px + uy * ah * 0.55, py - ux * ah * 0.55);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const isP = cur.P[i];

      ctx.fillStyle = isP ? "rgba(139,255,184,0.92)" : "rgba(255,255,255,0.78)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isP ? "rgba(139,255,184,0.55)" : "rgba(255,255,255,0.22)";
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeR + 2 * dpr, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(7,8,18,0.9)";
      ctx.font = `${Math.floor(12 * dpr)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), p.x, p.y + 0.2 * dpr);
    }

    drawMatrix(cur, 14 * dpr, 14 * dpr);
  }

  function drawMatrix(s, x, y) {
    const n = s.n;
    const cell = Math.max(10 * dpr, Math.min(18 * dpr, (Math.min(W, H) * 0.16) / n));
    const pad = 10 * dpr;
    const w = n * cell + pad * 2;
    const h = n * cell + pad * 2 + 18 * dpr;

    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.22)";
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1 * dpr;
    roundRect(ctx, x, y, w, h, 12 * dpr);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(255,255,255,.60)";
    ctx.font = `${Math.floor(10 * dpr)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("R matrix", x + pad, y + 8 * dpr);

    const ox = x + pad;
    const oy = y + pad + 18 * dpr;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = s.R[i * n + j] ? 1 : 0;
        ctx.fillStyle = v ? "rgba(167,179,255,.60)" : "rgba(255,255,255,.05)";
        ctx.fillRect(ox + j * cell, oy + i * cell, cell - 1 * dpr, cell - 1 * dpr);
      }
    }

    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function canvasPoint(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * dpr,
      y: (e.clientY - r.top) * dpr,
    };
  }

  function hitNode(x, y) {
    const n = cur.n;
    const center = { x: W * 0.53, y: H * 0.50 };
    const radius = Math.min(W, H) * 0.28;
    const nodeR = Math.max(10 * dpr, Math.min(18 * dpr, radius * 0.12));
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const t = angle + (i / n) * Math.PI * 2;
      const px = center.x + Math.cos(t) * radius;
      const py = center.y + Math.sin(t) * radius;
      const d = Math.hypot(x - px, y - py);
      if (d < nodeR * 1.3 && d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function addLog(line) {
    const now = new Date();
    const t = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
    const txt = `${t}  ${line}`;
    const lines = (logEl.textContent || "").split("\n").filter(Boolean);
    lines.push(txt);
    while (lines.length > 22) lines.shift();
    logEl.textContent = lines.join("\n") + "\n";
    logEl.scrollTop = logEl.scrollHeight;
  }

  function clearLog() {
    logEl.textContent = "";
  }

  function toneFrom(s, score) {
    const seed = hashStructure(s) ^ (score * 2654435761);
    const base = 90 + ((seed >>> 8) % 220);
    const bright = score === 0;
    const det = ((seed >>> 3) % 17) - 8;
    const ratios = bright ? [1, 5 / 4, 3 / 2] : [1, 6 / 5, 7 / 5];
    return {
      base: base + det * 0.6,
      ratios,
      dur: bright ? 0.24 : 0.16,
      gain: bright ? 0.18 : 0.12,
    };
  }

  function hex(x) {
    return (x >>> 0).toString(16).padStart(8, "0");
  }

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function makeRandom(n) {
    const P = Array.from({ length: n }, () => Math.random() < 0.5);
    const R = Array.from({ length: n * n }, () => (Math.random() < 0.22 ? 1 : 0));
    return { n, P, R };
  }

  function check(s, axiomFlags) {
    const n = s.n;
    const P = s.P;
    const R = s.R;
    let score = 0;
    /** @type {{key:string, count:number}[]} */
    const details = [];
    const add = (key, count) => {
      if (!count) return;
      const c = Math.min(400, count | 0);
      score += c;
      details.push({ key, count: c });
    };

    if (axiomFlags.allP) add("allP", P.reduce((c, v) => c + (v ? 0 : 1), 0));
    if (axiomFlags.existsP) add("existsP", P.some(Boolean) ? 0 : 1);
    if (axiomFlags.existsNotP) add("existsNotP", P.some((v) => !v) ? 0 : 1);

    if (axiomFlags.reflexive) {
      let c = 0;
      for (let i = 0; i < n; i++) if (!R[i * n + i]) c++;
      add("reflexive", c);
    }
    if (axiomFlags.irreflexive) {
      let c = 0;
      for (let i = 0; i < n; i++) if (R[i * n + i]) c++;
      add("irreflexive", c);
    }
    if (axiomFlags.symmetric) {
      let c = 0;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          if (R[i * n + j] && !R[j * n + i]) c++;
        }
      }
      add("symmetric", c);
    }
    if (axiomFlags.antisymmetric) {
      let c = 0;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (R[i * n + j] && R[j * n + i]) c++;
        }
      }
      add("antisymmetric", c);
    }
    if (axiomFlags.serial) {
      let c = 0;
      for (let i = 0; i < n; i++) {
        let ok = false;
        for (let j = 0; j < n; j++) if (R[i * n + j]) { ok = true; break; }
        if (!ok) c++;
      }
      add("serial", c);
    }
    if (axiomFlags.functional) {
      let c = 0;
      for (let i = 0; i < n; i++) {
        let out = 0;
        for (let j = 0; j < n; j++) out += R[i * n + j] ? 1 : 0;
        if (out !== 1) c++;
      }
      add("functional", c);
    }
    if (axiomFlags.transitive) {
      let c = 0;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (!R[i * n + j]) continue;
          for (let k = 0; k < n; k++) {
            if (!R[j * n + k]) continue;
            if (!R[i * n + k]) c++;
            if (c > 400) break;
          }
          if (c > 400) break;
        }
        if (c > 400) break;
      }
      add("transitive", c);
    }
    return { score, details };
  }

  function hashStructure(s) {
    const n = s.n;
    let h = 2166136261 >>> 0;
    h = fnv1a(h, n);
    for (let i = 0; i < n; i++) h = fnv1a(h, s.P[i] ? 1 : 0);
    for (let k = 0; k < n * n; k++) h = fnv1a(h, s.R[k] ? 1 : 0);
    return h >>> 0;
  }
  function fnv1a(h, v) {
    h ^= v & 0xff;
    return Math.imul(h, 16777619) >>> 0;
  }

  /** Fallback engine (no Worker) */
  let fbTimer = null;
  function fallbackPost(msg) {
    if (msg.type === "config") {
      if (fbTimer) clearInterval(fbTimer);
      found = 0;
      foundEl.textContent = "0";
      if (msg.scan) {
        fbTimer = setInterval(() => {
          for (let i = 0; i < 200; i++) {
            const s = makeRandom(msg.n);
            const res = check(s, msg.axioms);
            if (res.score === 0) {
              found++;
              foundEl.textContent = String(found);
              cur = s;
              scoreEl.textContent = "0";
              updateHud(0, []);
              addLog(`${hex(hashStructure(s))}  model found`);
              if (sound.enabled && !sound.muted) sound.ping(toneFrom(s, 0));
              break;
            }
            if (i === 199) {
              cur = s;
              scoreEl.textContent = String(res.score);
              updateHud(res.score, res.details);
            }
          }
        }, 60);
      }
      return;
    }
    if (msg.type === "scan") {
      if (!fbTimer) return;
      if (!msg.scan) {
        clearInterval(fbTimer);
        fbTimer = null;
      }
      return;
    }
    if (msg.type === "step" || msg.type === "reroll") {
      cur = makeRandom(Number(nEl.value));
      onLocalChange();
    }
  }

  class Sound {
    constructor() {
      /** @type {AudioContext|null} */
      this.ctx = null;
      this.enabled = false;
      this.muted = false;
    }
    async enable() {
      if (this.enabled) return true;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return false;
        this.ctx = new Ctx();
        await this.ctx.resume();
        this.enabled = true;
        this.ping({ base: 160, ratios: [1, 5 / 4, 3 / 2], dur: 0.12, gain: 0.08 });
        return true;
      } catch {
        return false;
      }
    }
    ping(t) {
      if (!this.ctx || !this.enabled || this.muted) return;
      const now = this.ctx.currentTime;
      const out = this.ctx.createGain();
      out.gain.value = 0;
      out.connect(this.ctx.destination);

      const attack = 0.01;
      const dur = clamp(t.dur, 0.06, 0.5);
      const g = clamp(t.gain, 0.02, 0.26);
      out.gain.setValueAtTime(0, now);
      out.gain.linearRampToValueAtTime(g, now + attack);
      out.gain.exponentialRampToValueAtTime(0.0008, now + attack + dur);

      const freqs = t.ratios.map((r) => t.base * r);
      for (let i = 0; i < freqs.length; i++) {
        const o = this.ctx.createOscillator();
        o.type = i === 2 ? "triangle" : "sine";
        o.frequency.setValueAtTime(freqs[i], now);
        o.detune.setValueAtTime((i - 1) * 6, now);
        const g2 = this.ctx.createGain();
        g2.gain.value = 1 / freqs.length;
        o.connect(g2).connect(out);
        o.start(now);
        o.stop(now + attack + dur + 0.03);
      }
    }
  }
})();
