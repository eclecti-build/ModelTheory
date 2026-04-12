(() => {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const elWorld = document.getElementById("worldPill");
  const elAudio = document.getElementById("audioPill");
  const elLock = document.getElementById("lockPill");

  const btnNew = document.getElementById("newWorld");
  const btnLock = document.getElementById("lock");
  const btnUnlock = document.getElementById("unlock");
  const btnMute = document.getElementById("mute");

  const sliders = {
    size: document.getElementById("size"),
    friend: document.getElementById("friend"),
    arrow: document.getElementById("arrow"),
    recip: document.getElementById("recip"),
    memory: document.getElementById("memory"),
  };
  const sliderVals = {
    size: document.getElementById("sizeVal"),
    friend: document.getElementById("friendVal"),
    arrow: document.getElementById("arrowVal"),
    recip: document.getElementById("recipVal"),
    memory: document.getElementById("memoryVal"),
  };

  const elSentences = document.getElementById("sentences");

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  const state = {
    w: 0,
    h: 0,
    seed: 0,
    n: 12,
    friend: [],
    arrow: [],
    pos: [],
    vel: [],
    pinned: new Set(),
    locked: [],
    lastTruth: [],
    lockWarning: false,
    muted: true,
    audioReady: false,
    ac: null,
    master: null,
    t0: performance.now(),
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rand() {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(r.width));
    state.h = Math.max(1, Math.floor(r.height));
    canvas.width = Math.floor(state.w * DPR);
    canvas.height = Math.floor(state.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function makeMat(n, fill = false) {
    const m = new Array(n);
    for (let i = 0; i < n; i++) m[i] = new Array(n).fill(fill);
    return m;
  }

  function copyMat(m) {
    return m.map((row) => row.slice());
  }

  function initPos(n, rand) {
    const pos = new Array(n);
    const vel = new Array(n);
    for (let i = 0; i < n; i++) {
      pos[i] = {
        x: state.w * (0.12 + 0.76 * rand()),
        y: state.h * (0.14 + 0.76 * rand()),
      };
      vel[i] = { x: 0, y: 0 };
    }
    return { pos, vel };
  }

  function degreeFriend(friend, i) {
    let d = 0;
    for (let j = 0; j < friend.length; j++) if (friend[i][j]) d++;
    return d;
  }

  function outDeg(arrow, i) {
    let d = 0;
    for (let j = 0; j < arrow.length; j++) if (arrow[i][j]) d++;
    return d;
  }

  function has3Cycle(arrow) {
    const n = arrow.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!arrow[i][j] || i === j) continue;
        for (let k = 0; k < n; k++) {
          if (k === i || k === j) continue;
          if (arrow[j][k] && arrow[k][i]) return true;
        }
      }
    }
    return false;
  }

  function existsTriangle(friend) {
    const n = friend.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!friend[i][j]) continue;
        for (let k = j + 1; k < n; k++) {
          if (friend[i][k] && friend[j][k]) return true;
        }
      }
    }
    return false;
  }

  function existsTwins(friend, arrow) {
    const n = friend.length;
    for (let x = 0; x < n; x++) {
      for (let y = x + 1; y < n; y++) {
        let ok = true;
        for (let z = 0; z < n; z++) {
          if (friend[x][z] !== friend[y][z]) {
            ok = false;
            break;
          }
          if (arrow[x][z] !== arrow[y][z]) {
            ok = false;
            break;
          }
          if (arrow[z][x] !== arrow[z][y]) {
            ok = false;
            break;
          }
        }
        if (ok) return true;
      }
    }
    return false;
  }

  const sentenceSpecs = [
    {
      text: "There is a loner (no friends).",
      eval: (S) => {
        const { friend } = S;
        const n = friend.length;
        for (let x = 0; x < n; x++) {
          let ok = true;
          for (let y = 0; y < n; y++) {
            if (x === y) continue;
            if (friend[x][y]) {
              ok = false;
              break;
            }
          }
          if (ok) return true;
        }
        return false;
      },
    },
    {
      text: "Everyone has a friend.",
      eval: (S) => {
        const { friend } = S;
        const n = friend.length;
        for (let x = 0; x < n; x++) {
          let found = false;
          for (let y = 0; y < n; y++) {
            if (x === y) continue;
            if (friend[x][y]) {
              found = true;
              break;
            }
          }
          if (!found) return false;
        }
        return true;
      },
    },
    {
      text: "Someone points to everyone.",
      eval: (S) => {
        const { arrow } = S;
        const n = arrow.length;
        for (let x = 0; x < n; x++) {
          let ok = true;
          for (let y = 0; y < n; y++) {
            if (x === y) continue;
            if (!arrow[x][y]) {
              ok = false;
              break;
            }
          }
          if (ok) return true;
        }
        return false;
      },
    },
    {
      text: "There is a sink (points to nobody).",
      eval: (S) => {
        const { arrow } = S;
        const n = arrow.length;
        for (let x = 0; x < n; x++) {
          let ok = true;
          for (let y = 0; y < n; y++) {
            if (x === y) continue;
            if (arrow[x][y]) {
              ok = false;
              break;
            }
          }
          if (ok) return true;
        }
        return false;
      },
    },
    {
      text: "There are mutual arrows.",
      eval: (S) => {
        const { arrow } = S;
        const n = arrow.length;
        for (let x = 0; x < n; x++) {
          for (let y = x + 1; y < n; y++) {
            if (arrow[x][y] && arrow[y][x]) return true;
          }
        }
        return false;
      },
    },
    {
      text: "There is a friendship triangle.",
      eval: (S) => existsTriangle(S.friend),
    },
    {
      text: "No directed 3-cycle exists.",
      eval: (S) => !has3Cycle(S.arrow),
    },
    {
      text: "There are twins (same one-step view).",
      eval: (S) => existsTwins(S.friend, S.arrow),
    },
    {
      text: "There is a friend hub (at least half).",
      eval: (S) => {
        const n = S.friend.length;
        const need = Math.ceil((n - 1) / 2);
        for (let x = 0; x < n; x++) {
          if (degreeFriend(S.friend, x) >= need) return true;
        }
        return false;
      },
    },
    {
      text: "Arrows are sparse (average outdegree under 2).",
      eval: (S) => {
        const n = S.arrow.length;
        let total = 0;
        for (let x = 0; x < n; x++) total += outDeg(S.arrow, x);
        return total / n < 2;
      },
    },
  ];

  function evalAll(S) {
    return sentenceSpecs.map((sp) => !!sp.eval(S));
  }

  function describeWorld() {
    const n = state.n;
    let f = 0;
    let a = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) if (state.friend[i][j]) f++;
      for (let j = 0; j < n; j++) if (i !== j && state.arrow[i][j]) a++;
    }
    const friendMax = (n * (n - 1)) / 2;
    const arrowMax = n * (n - 1);
    const fd = friendMax ? f / friendMax : 0;
    const ad = arrowMax ? a / arrowMax : 0;
    elWorld.textContent = `World: n=${n}, friend=${fd.toFixed(2)}, arrow=${ad.toFixed(2)}`;
  }

  function ensureAudio() {
    if (state.audioReady) return;
    try {
      state.ac = new (window.AudioContext || window.webkitAudioContext)();
      state.master = state.ac.createGain();
      state.master.gain.value = 0.0;
      state.master.connect(state.ac.destination);
      state.audioReady = true;
      elAudio.textContent = "Sound ready";
    } catch {
      elAudio.textContent = "Sound unavailable";
    }
  }

  function setMuted(next) {
    state.muted = next;
    btnMute.setAttribute("aria-pressed", String(!next));
    btnMute.textContent = next ? "Sound off" : "Sound on";
    if (state.audioReady && state.master) {
      state.master.gain.value = next ? 0.0 : 0.5;
    }
  }

  function blip(i, up) {
    if (!state.audioReady || state.muted) return;
    const ac = state.ac;
    const now = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    const base = 220;
    const f = base * Math.pow(2, (i % 12) / 12);
    o.type = up ? "triangle" : "sine";
    o.frequency.value = up ? f * 1.5 : f;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.12, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    o.connect(g);
    g.connect(state.master);
    o.start(now);
    o.stop(now + 0.11);
  }

  function updateSentenceUI(truth) {
    const prev = state.lastTruth;
    state.lastTruth = truth.slice();

    const items = elSentences.querySelectorAll("li.sentence");
    items.forEach((li, i) => {
      li.classList.toggle("true", truth[i]);
      li.classList.toggle("pinned", state.pinned.has(i));
      const pin = li.querySelector(".pin");
      pin.textContent = state.pinned.has(i) ? "pinned" : "pin";
    });

    if (prev && prev.length === truth.length) {
      for (let i = 0; i < truth.length; i++) {
        if (prev[i] !== truth[i]) blip(i, truth[i]);
      }
    }
  }

  function buildSentenceUI() {
    elSentences.innerHTML = "";
    for (let i = 0; i < sentenceSpecs.length; i++) {
      const li = document.createElement("li");
      li.className = "sentence";
      li.dataset.idx = String(i);
      li.innerHTML = `
        <div class="dot" aria-hidden="true"></div>
        <div class="text">${sentenceSpecs[i].text}</div>
        <div class="pin">pin</div>
      `;
      li.addEventListener("click", () => {
        const idx = Number(li.dataset.idx);
        if (state.pinned.has(idx)) state.pinned.delete(idx);
        else state.pinned.add(idx);
        const t = evalAll({ friend: state.friend, arrow: state.arrow });
        updateSentenceUI(t);
      });
      elSentences.appendChild(li);
    }
  }

  function readKnobs() {
    const n = Number(sliders.size.value);
    const friendD = Number(sliders.friend.value);
    const arrowD = Number(sliders.arrow.value);
    const recip = Number(sliders.recip.value);
    const memory = Number(sliders.memory.value);
    sliderVals.size.textContent = String(n);
    sliderVals.friend.textContent = friendD.toFixed(2);
    sliderVals.arrow.textContent = arrowD.toFixed(2);
    sliderVals.recip.textContent = recip.toFixed(2);
    sliderVals.memory.textContent = memory.toFixed(2);
    return { n, friendD, arrowD, recip, memory };
  }

  function genMatrices(rand, knobs, prev) {
    const n = knobs.n;
    const friend = makeMat(n, false);
    const arrow = makeMat(n, false);

    const prevFriend = prev?.friend;
    const prevArrow = prev?.arrow;
    const keep = knobs.memory;

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let v;
        if (prevFriend && prevFriend[i] && typeof prevFriend[i][j] === "boolean" && rand() < keep) v = prevFriend[i][j];
        else v = rand() < knobs.friendD;
        friend[i][j] = v;
        friend[j][i] = v;
      }
    }

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        arrow[i][j] = false;
      }
    }

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const tie = rand() < knobs.recip;
        let aij;
        let aji;
        const prevOK = prevArrow && prevArrow[i] && typeof prevArrow[i][j] === "boolean" && typeof prevArrow[j][i] === "boolean";
        const usePrev = prevOK && rand() < keep;
        if (usePrev) {
          aij = prevArrow[i][j];
          aji = prevArrow[j][i];
        } else {
          aij = rand() < knobs.arrowD;
          aji = tie ? aij : rand() < knobs.arrowD;
        }
        arrow[i][j] = aij;
        arrow[j][i] = aji;
      }
    }

    return { friend, arrow };
  }

  function satisfiesLocked(truth) {
    for (const idx of state.locked) {
      if (!truth[idx]) return false;
    }
    return true;
  }

  function pickLocked(truth) {
    const trueIdx = [];
    for (let i = 0; i < truth.length; i++) if (truth[i]) trueIdx.push(i);
    if (trueIdx.length <= 4) return trueIdx;
    const rand = mulberry32((state.seed + 1337) >>> 0);
    for (let i = trueIdx.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = trueIdx[i];
      trueIdx[i] = trueIdx[j];
      trueIdx[j] = tmp;
    }
    return trueIdx.slice(0, 4);
  }

  function regenWorld(reason = "") {
    const knobs = readKnobs();
    state.n = knobs.n;
    state.seed = (Math.random() * 1e9) | 0;
    const randBase = mulberry32(state.seed);

    const prev = { friend: state.friend, arrow: state.arrow };
    const prevPos = state.pos;

    const attempts = state.locked.length ? 40 : 1;
    let best = null;
    let bestScore = -Infinity;
    let okFound = false;

    for (let t = 0; t < attempts; t++) {
      const rand = () => randBase();
      const mats = genMatrices(rand, knobs, prev);
      const truth = evalAll(mats);

      let score = 0;
      for (const idx of state.locked) score += truth[idx] ? 3 : -6;
      for (const idx of state.pinned) score += truth[idx] ? 1 : -1;

      if (score > bestScore) {
        bestScore = score;
        best = { ...mats, truth };
      }
      if (!state.locked.length || satisfiesLocked(truth)) {
        best = { ...mats, truth };
        okFound = true;
        break;
      }
    }

    state.friend = best.friend;
    state.arrow = best.arrow;
    state.lockWarning = state.locked.length ? !okFound : false;
    elLock.hidden = !state.lockWarning;

    const randPos = mulberry32((state.seed ^ 0x9e3779b9) >>> 0);
    const init = initPos(state.n, randPos);
    state.pos = init.pos;
    state.vel = init.vel;

    if (prevPos && prevPos.length) {
      const m = knobs.memory;
      const k = Math.min(prevPos.length, state.pos.length);
      for (let i = 0; i < k; i++) {
        state.pos[i].x = state.pos[i].x * (1 - m) + prevPos[i].x * m;
        state.pos[i].y = state.pos[i].y * (1 - m) + prevPos[i].y * m;
      }
    }

    describeWorld();
    updateSentenceUI(best.truth);
    if (reason) elWorld.textContent += `, ${reason}`;
  }

  function stepLayout(dt) {
    const n = state.n;
    if (!n) return;
    const friend = state.friend;
    const pos = state.pos;
    const vel = state.vel;

    const cx = state.w * 0.5;
    const cy = state.h * 0.5;
    const margin = 36;
    const targetR = Math.min(state.w, state.h) * 0.36;

    for (let i = 0; i < n; i++) {
      let fx = 0;
      let fy = 0;

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = pos[i].x - pos[j].x;
        const dy = pos[i].y - pos[j].y;
        const d2 = dx * dx + dy * dy + 0.001;
        const inv = 1 / d2;
        const rep = 9000 * inv;
        fx += dx * rep;
        fy += dy * rep;
      }

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (!friend[i][j]) continue;
        const dx = pos[j].x - pos[i].x;
        const dy = pos[j].y - pos[i].y;
        const d = Math.hypot(dx, dy) + 0.001;
        const desired = 120;
        const k = 0.18;
        const pull = k * (d - desired);
        fx += (dx / d) * pull * 80;
        fy += (dy / d) * pull * 80;
      }

      const vx = pos[i].x - cx;
      const vy = pos[i].y - cy;
      const vd = Math.hypot(vx, vy) + 0.001;
      const ring = 0.06 * (vd - targetR);
      fx += (vx / vd) * ring * 220;
      fy += (vy / vd) * ring * 220;

      vel[i].x = vel[i].x * 0.86 + fx * dt;
      vel[i].y = vel[i].y * 0.86 + fy * dt;
    }

    for (let i = 0; i < n; i++) {
      pos[i].x += vel[i].x * 0.014;
      pos[i].y += vel[i].y * 0.014;
      pos[i].x = clamp(pos[i].x, margin, state.w - margin);
      pos[i].y = clamp(pos[i].y, margin, state.h - margin);
    }
  }

  function drawArrow(x1, y1, x2, y2, alpha) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy);
    if (d < 0.001) return;
    const ux = dx / d;
    const uy = dy / d;
    const pad = 16;
    const sx = x1 + ux * pad;
    const sy = y1 + uy * pad;
    const ex = x2 - ux * pad;
    const ey = y2 - uy * pad;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    const ah = 8;
    const aw = 6;
    const px = -uy;
    const py = ux;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ux * ah + px * aw, ey - uy * ah + py * aw);
    ctx.lineTo(ex - ux * ah - px * aw, ey - uy * ah - py * aw);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function draw(t) {
    ctx.fillStyle = "#0b0c10";
    ctx.fillRect(0, 0, state.w, state.h);

    const n = state.n;
    if (!n) return;

    const friend = state.friend;
    const arrow = state.arrow;
    const pos = state.pos;

    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    const step = 28;
    for (let x = 0; x < state.w + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + 8 * Math.sin(t * 0.3), 0);
      ctx.lineTo(x - 8 * Math.sin(t * 0.3), state.h);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "rgba(120,255,214,0.22)";
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!friend[i][j]) continue;
        ctx.beginPath();
        ctx.moveTo(pos[i].x, pos[i].y);
        ctx.lineTo(pos[j].x, pos[j].y);
        ctx.stroke();
      }
    }
    ctx.restore();

    ctx.save();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "rgba(255,190,120,0.28)";
    ctx.fillStyle = "rgba(255,190,120,0.28)";
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (!arrow[i][j]) continue;
        drawArrow(pos[i].x, pos[i].y, pos[j].x, pos[j].y, 0.55);
      }
    }
    ctx.restore();

    const truth = state.lastTruth || [];
    const glow = truth.filter(Boolean).length / sentenceSpecs.length;
    const baseR = 11.5;

    for (let i = 0; i < n; i++) {
      const x = pos[i].x;
      const y = pos[i].y;
      const d = degreeFriend(friend, i);
      const o = outDeg(arrow, i);
      const hue = (160 + d * 10 + o * 6) % 360;
      const ring = `hsla(${hue}, 90%, 72%, ${0.28 + 0.22 * glow})`;
      const fill = `hsla(${hue}, 80%, 62%, ${0.05 + 0.05 * glow})`;

      ctx.beginPath();
      ctx.fillStyle = fill;
      ctx.arc(x, y, baseR + 0.6 * Math.sin(t * 1.3 + i), 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = ring;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, baseR + 0.8 * Math.sin(t * 1.1 + i * 0.7), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.font = "12px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = String(i + 1);
      ctx.fillText(label, x, y);
    }
  }

  let lastFrame = performance.now();
  function frame(now) {
    const t = (now - state.t0) / 1000;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    stepLayout(dt);
    draw(t);
    requestAnimationFrame(frame);
  }

  function lockTruths() {
    const truth = evalAll({ friend: state.friend, arrow: state.arrow });
    const locked = pickLocked(truth);
    state.locked = locked;
    btnUnlock.disabled = false;
    btnLock.disabled = true;
    const names = locked.map((i) => `#${i + 1}`).join(", ");
    regenWorld(`locked ${names}`);
  }

  function unlockTruths() {
    state.locked = [];
    btnUnlock.disabled = true;
    btnLock.disabled = false;
    elLock.hidden = true;
    regenWorld("unlocked");
  }

  function bind() {
    const onAnyInput = () => {
      ensureAudio();
      elAudio.textContent = state.audioReady ? (state.muted ? "Sound ready" : "Sound on") : elAudio.textContent;
    };

    window.addEventListener("pointerdown", onAnyInput, { once: true });

    btnNew.addEventListener("click", () => regenWorld("fresh"));
    btnLock.addEventListener("click", () => lockTruths());
    btnUnlock.addEventListener("click", () => unlockTruths());

    btnMute.addEventListener("click", () => {
      if (!state.audioReady) ensureAudio();
      setMuted(!state.muted);
      elAudio.textContent = state.audioReady ? (state.muted ? "Sound ready" : "Sound on") : elAudio.textContent;
    });

    for (const k of Object.keys(sliders)) {
      sliders[k].addEventListener("input", () => regenWorld());
    }

    window.addEventListener("resize", () => {
      resize();
      regenWorld();
    });
  }

  function init() {
    resize();
    buildSentenceUI();
    setMuted(true);
    regenWorld("ready");
    bind();
    requestAnimationFrame(frame);
  }

  init();
})();

