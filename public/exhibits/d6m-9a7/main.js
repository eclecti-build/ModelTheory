(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext && canvas.getContext("2d", { alpha: true });
  const statusPill = document.getElementById("statusPill");
  const nPointsEl = document.getElementById("nPoints");
  const nLinksEl = document.getElementById("nLinks");
  const energyEl = document.getElementById("energy");

  const addModeBtn = document.getElementById("addModeBtn");
  const eraseModeBtn = document.getElementById("eraseModeBtn");
  const freezeBtn = document.getElementById("freezeBtn");
  const soundBtn = document.getElementById("soundBtn");
  const segButtons = Array.from(document.querySelectorAll(".segbtn"));

  if (!ctx) {
    statusPill.textContent = "no canvas";
    return;
  }

  const DPR = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const state = {
    w: 1,
    h: 1,
    t: 0,
    frozen: false,
    mode: "add",
    rule: 0,
    pointer: { x: 0, y: 0, down: false, dx: 0, dy: 0 },
    nodes: [],
    linkCount: 0,
    energy: 0,
    lastChangePulse: 0,
    sound: {
      enabled: false,
      supported: typeof window.AudioContext !== "undefined" || typeof window.webkitAudioContext !== "undefined",
      ctx: null,
      master: null,
      unlockRequested: false,
      lastNoteAt: 0,
    },
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function setStatus(text) {
    statusPill.textContent = text;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * DPR);
    canvas.height = Math.floor(state.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function nodeAt(x, y) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < state.nodes.length; i++) {
      const n = state.nodes[i];
      const d = dist2(x, y, n.x, n.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { idx: best, d2: bestD };
  }

  function addNode(x, y, impulseX = 0, impulseY = 0) {
    const r = rand(2.8, 4.6);
    const phase = Math.random() * Math.PI * 2;
    const v = 0.8 + Math.random() * 1.6;
    const mask = (Math.random() * 4) | 0;
    state.nodes.push({
      x,
      y,
      vx: Math.cos(phase) * v + impulseX,
      vy: Math.sin(phase) * v + impulseY,
      r,
      a: 0.88,
      mask,
      heat: 0,
      age: 0,
    });
    state.lastChangePulse = state.t;
  }

  function eraseNear(x, y) {
    if (state.nodes.length === 0) return;
    const hit = nodeAt(x, y);
    const max = 22 * 22;
    if (hit.idx >= 0 && hit.d2 < max) {
      state.nodes.splice(hit.idx, 1);
      state.lastChangePulse = state.t;
    }
  }

  function setMode(mode) {
    state.mode = mode;
    addModeBtn.setAttribute("aria-pressed", mode === "add" ? "true" : "false");
    eraseModeBtn.setAttribute("aria-pressed", mode === "erase" ? "true" : "false");
    setStatus(mode);
  }

  function setFrozen(f) {
    state.frozen = f;
    freezeBtn.setAttribute("aria-pressed", f ? "true" : "false");
    setStatus(f ? "frozen" : state.mode);
  }

  function setRule(ruleIdx) {
    state.rule = ruleIdx;
    for (const btn of segButtons) {
      const r = Number(btn.dataset.rule || "0");
      btn.setAttribute("aria-selected", r === ruleIdx ? "true" : "false");
    }
    const names = ["drift", "closure", "parity", "echo"];
    setStatus(names[ruleIdx] || "rule");
  }

  function ensureAudio() {
    if (!state.sound.supported) return false;
    if (state.sound.ctx && state.sound.ctx.state !== "closed") return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    try {
      const ac = new AC();
      const master = ac.createGain();
      master.gain.value = 0.0;
      master.connect(ac.destination);
      state.sound.ctx = ac;
      state.sound.master = master;
      return true;
    } catch {
      return false;
    }
  }

  function setSound(on) {
    state.sound.enabled = on;
    soundBtn.setAttribute("aria-pressed", on ? "true" : "false");
    soundBtn.textContent = on ? "sound: on" : "sound: off";
    if (!on) {
      if (state.sound.master) state.sound.master.gain.setTargetAtTime(0.0, state.sound.ctx.currentTime, 0.02);
      return;
    }
    if (!ensureAudio()) {
      state.sound.enabled = false;
      soundBtn.setAttribute("aria-pressed", "false");
      soundBtn.textContent = "sound: off";
      return;
    }
    state.sound.unlockRequested = true;
    setStatus("sound ready");
  }

  function tryUnlockAudio() {
    if (!state.sound.enabled) return;
    if (!ensureAudio()) return;
    const ac = state.sound.ctx;
    if (ac.state === "suspended") {
      ac.resume().catch(() => {});
    }
    const t = ac.currentTime;
    if (state.sound.master) state.sound.master.gain.setTargetAtTime(0.18, t, 0.03);
  }

  function note(freq, dur = 0.06, brightness = 0.2) {
    if (!state.sound.enabled) return;
    if (!ensureAudio()) return;
    const ac = state.sound.ctx;
    if (!ac || ac.state === "closed") return;
    const now = ac.currentTime;
    if (now - state.sound.lastNoteAt < 0.01) return;
    state.sound.lastNoteAt = now;

    const osc = ac.createOscillator();
    const g = ac.createGain();
    const f = clamp(freq, 80, 1200);
    osc.type = "sine";
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * (1 + brightness * 0.09), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.12, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(state.sound.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function tickPhysics(dt) {
    const nodes = state.nodes;
    const w = state.w;
    const h = state.h;
    const px = state.pointer.x;
    const py = state.pointer.y;
    const stir = state.pointer.down ? 1 : 0;
    const stirR = 140;
    const stirR2 = stirR * stirR;

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      n.age += dt;
      const d2p = dist2(n.x, n.y, px, py);
      if (stir && d2p < stirR2) {
        const d = Math.sqrt(d2p) + 0.001;
        const ux = (n.x - px) / d;
        const uy = (n.y - py) / d;
        n.vx += (ux * 0.45 + state.pointer.dx * 0.05) * dt * 60;
        n.vy += (uy * 0.45 + state.pointer.dy * 0.05) * dt * 60;
        n.heat = clamp(n.heat + 0.35 * dt * 60, 0, 2.2);
      } else {
        n.heat *= 0.985;
      }

      n.vx *= 0.992;
      n.vy *= 0.992;
      n.x += n.vx * dt * 60;
      n.y += n.vy * dt * 60;

      const pad = 10;
      if (n.x < pad) {
        n.x = pad;
        n.vx *= -0.75;
      } else if (n.x > w - pad) {
        n.x = w - pad;
        n.vx *= -0.75;
      }
      if (n.y < pad) {
        n.y = pad;
        n.vy *= -0.75;
      } else if (n.y > h - pad) {
        n.y = h - pad;
        n.vy *= -0.75;
      }
    }
  }

  function applyRule(dt) {
    const nodes = state.nodes;
    const n = nodes.length;
    if (n === 0) return;

    const baseR = 92;
    const baseR2 = baseR * baseR;
    const nextMask = new Uint8Array(n);
    let changes = 0;
    let links = 0;
    let energy = 0;

    for (let i = 0; i < n; i++) nextMask[i] = nodes[i].mask & 3;

    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      let count = 0;
      let sum = 0;
      let parity = 0;
      let touch = 0;

      for (let j = i + 1; j < n; j++) {
        const b = nodes[j];
        const d2 = dist2(a.x, a.y, b.x, b.y);
        if (d2 < baseR2) {
          links++;
          const w = 1 - d2 / baseR2;
          energy += w;
          const am = a.mask & 3;
          const bm = b.mask & 3;
          sum += bm;
          parity ^= bm;
          touch += w;
          count++;

          sum += am;
          parity ^= am;
          touch += w;
        }
      }

      let m = a.mask & 3;
      if (state.rule === 0) {
        const nud = (touch * 0.75 + a.heat * 0.35) * dt * 60;
        if (nud > 0.15) {
          const flip = (Math.random() * 4) | 0;
          m = (m + flip) & 3;
        } else if (Math.random() < 0.0035 * dt * 60) {
          m = (m + 1) & 3;
        }
      } else if (state.rule === 1) {
        if (count >= 3) {
          const avg = Math.round(sum / Math.max(1, count * 2));
          m = clamp(avg, 0, 3) | 0;
        } else if (count === 0 && Math.random() < 0.0018 * dt * 60) {
          m = (m + 1) & 3;
        }
      } else if (state.rule === 2) {
        const p = parity & 3;
        if (count >= 2) m = p;
        if (a.heat > 0.9 && Math.random() < 0.06 * dt * 60) m = (m ^ 1) & 3;
      } else {
        const centerPull = (a.heat * 0.3 + touch * 0.55) * dt * 60;
        if (centerPull > 0.28) {
          m = (m + 2) & 3;
        } else if (count >= 4 && Math.random() < 0.02 * dt * 60) {
          m = (m + 1) & 3;
        }
      }

      nextMask[i] = m;
    }

    for (let i = 0; i < n; i++) {
      const before = nodes[i].mask & 3;
      const after = nextMask[i] & 3;
      if (before !== after) {
        changes++;
        nodes[i].mask = after;
        nodes[i].heat = clamp(nodes[i].heat + 0.45, 0, 2.2);
      }
    }

    state.linkCount = links;
    state.energy = energy;

    if (changes > 0) {
      state.lastChangePulse = state.t;
      if (state.sound.enabled) {
        const density = clamp(energy / Math.max(1, n), 0, 6);
        const root = [196, 246.94, 293.66, 349.23][state.rule] || 220;
        note(root * (1 + density * 0.02), 0.05, density);
      }
    }
  }

  function palette(mask, heat) {
    const h = clamp(heat, 0, 2.2);
    if (mask === 0) return { dot: `rgba(120, 168, 255, ${0.72 + h * 0.06})`, glow: `rgba(120, 168, 255, ${0.09 + h * 0.03})` };
    if (mask === 1) return { dot: `rgba(255, 170, 120, ${0.72 + h * 0.06})`, glow: `rgba(255, 170, 120, ${0.09 + h * 0.03})` };
    if (mask === 2) return { dot: `rgba(180, 255, 170, ${0.7 + h * 0.06})`, glow: `rgba(180, 255, 170, ${0.085 + h * 0.03})` };
    return { dot: `rgba(230, 210, 255, ${0.66 + h * 0.06})`, glow: `rgba(230, 210, 255, ${0.08 + h * 0.03})` };
  }

  function render() {
    const w = state.w;
    const h = state.h;
    ctx.clearRect(0, 0, w, h);

    const nodes = state.nodes;
    const n = nodes.length;
    const r = 92;
    const r2 = r * r;

    const pulse = Math.exp(-clamp((state.t - state.lastChangePulse) * 1.6, 0, 8));
    const bg = ctx.createRadialGradient(w * 0.35, h * 0.25, 20, w * 0.35, h * 0.25, Math.max(w, h));
    bg.addColorStop(0, `rgba(18, 24, 60, ${0.22 + pulse * 0.06})`);
    bg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.lineWidth = 1;
    let links = 0;

    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < n; j++) {
        const b = nodes[j];
        const d2 = dist2(a.x, a.y, b.x, b.y);
        if (d2 < r2) {
          links++;
          const wgt = 1 - d2 / r2;
          const m = (a.mask + b.mask) & 3;
          const c = palette(m, (a.heat + b.heat) * 0.5);
          ctx.strokeStyle = `rgba(180, 210, 255, ${0.03 + wgt * 0.11 + pulse * 0.02})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5;
          const bend = (m - 1.5) * 6 * wgt;
          ctx.quadraticCurveTo(mx + (b.y - a.y) * 0.06 + bend, my + (a.x - b.x) * 0.06 - bend, b.x, b.y);
          ctx.stroke();

          if (wgt > 0.78 && pulse > 0.28) {
            ctx.strokeStyle = c.glow;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            ctx.lineWidth = 1;
          }
        }
      }
    }

    for (let i = 0; i < n; i++) {
      const p = nodes[i];
      const c = palette(p.mask & 3, p.heat);
      const rr = p.r + p.heat * 1.2 + pulse * 0.7;

      ctx.fillStyle = c.glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rr * 3.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = c.dot;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.pointer.down) {
      ctx.strokeStyle = `rgba(240, 246, 255, ${0.08 + pulse * 0.04})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(state.pointer.x, state.pointer.y, 38, 0, Math.PI * 2);
      ctx.stroke();
    }

    state.linkCount = links;
  }

  function updateHud() {
    nPointsEl.textContent = String(state.nodes.length);
    nLinksEl.textContent = String(state.linkCount);
    energyEl.textContent = String(Math.round(state.energy * 10) / 10);
  }

  function step(ts) {
    const now = ts * 0.001;
    const dt = clamp(now - state.t, 0.0, 0.05);
    state.t = now;

    if (!state.frozen) {
      tickPhysics(dt);
      applyRule(dt);
    }

    render();
    updateHud();

    state.pointer.dx *= 0.85;
    state.pointer.dy *= 0.85;
    requestAnimationFrame(step);
  }

  function toCanvasXY(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp(ev.clientX - rect.left, 0, rect.width),
      y: clamp(ev.clientY - rect.top, 0, rect.height),
    };
  }

  function pointerMove(ev) {
    const p = toCanvasXY(ev);
    state.pointer.dx = p.x - state.pointer.x;
    state.pointer.dy = p.y - state.pointer.y;
    state.pointer.x = p.x;
    state.pointer.y = p.y;
  }

  function pointerDown(ev) {
    pointerMove(ev);
    state.pointer.down = true;
    tryUnlockAudio();
    if (state.mode === "add") {
      const impulse = 0.06;
      addNode(state.pointer.x, state.pointer.y, state.pointer.dx * impulse, state.pointer.dy * impulse);
    } else {
      eraseNear(state.pointer.x, state.pointer.y);
    }
  }

  function pointerUp() {
    state.pointer.down = false;
  }

  function seed() {
    const count = Math.round(clamp((Math.min(state.w, state.h) / 70) * 10, 18, 60));
    for (let i = 0; i < count; i++) {
      addNode(rand(30, state.w - 30), rand(30, state.h - 30));
    }
    setStatus("ready");
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem("d6m-9a7:prefs");
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p && typeof p === "object") {
        if (p.rule != null) setRule(clamp(Number(p.rule) | 0, 0, 3));
        if (p.mode === "add" || p.mode === "erase") setMode(p.mode);
        if (typeof p.frozen === "boolean") setFrozen(p.frozen);
        if (typeof p.sound === "boolean") setSound(p.sound);
      }
    } catch {
      // ignore
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        "d6m-9a7:prefs",
        JSON.stringify({ rule: state.rule, mode: state.mode, frozen: state.frozen, sound: state.sound.enabled })
      );
    } catch {
      // ignore
    }
  }

  function wireUI() {
    addModeBtn.addEventListener("click", () => {
      setMode("add");
      savePrefs();
    });
    eraseModeBtn.addEventListener("click", () => {
      setMode("erase");
      savePrefs();
    });
    freezeBtn.addEventListener("click", () => {
      setFrozen(!state.frozen);
      savePrefs();
    });
    soundBtn.addEventListener("click", () => {
      setSound(!state.sound.enabled);
      savePrefs();
    });
    for (const btn of segButtons) {
      btn.addEventListener("click", () => {
        setRule(Number(btn.dataset.rule || "0") | 0);
        savePrefs();
      });
    }

    canvas.addEventListener("pointermove", pointerMove, { passive: true });
    canvas.addEventListener("pointerdown", pointerDown);
    window.addEventListener("pointerup", pointerUp, { passive: true });
    window.addEventListener("pointercancel", pointerUp, { passive: true });

    window.addEventListener("keydown", (ev) => {
      const k = (ev.key || "").toLowerCase();
      if (k === "a") setMode("add");
      if (k === "e") setMode("erase");
      if (k === "f") setFrozen(!state.frozen);
      if (k === "s") setSound(!state.sound.enabled);
      if (k === "1") setRule(0);
      if (k === "2") setRule(1);
      if (k === "3") setRule(2);
      if (k === "4") setRule(3);
      savePrefs();
    });

    window.addEventListener("resize", () => {
      resize();
    });
  }

  resize();
  setMode("add");
  setRule(0);
  setFrozen(false);
  wireUI();
  loadPrefs();
  seed();
  requestAnimationFrame(step);
})();

