(() => {
  const canvas = document.getElementById("c");
  const statusLeft = document.getElementById("statusLeft");
  const statusRight = document.getElementById("statusRight");
  const btnStartAudio = document.getElementById("btnStartAudio");
  const btnPlant = document.getElementById("btnPlant");
  const btnClear = document.getElementById("btnClear");
  const btnHelp = document.getElementById("btnHelp");
  const help = document.getElementById("help");
  const chkTrails = document.getElementById("chkTrails");
  const chkCalm = document.getElementById("chkCalm");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const DPR = () => Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  let w = 1;
  let h = 1;
  let dpr = DPR();

  const state = {
    pointer: { x: 0.5, y: 0.5, down: false, shift: false, moved: false },
    seeds: [],
    tips: [],
    time: 0,
    last: performance.now(),
    fps: 0,
    frameCount: 0,
    frameAcc: 0,
    trails: true,
    calm: false,
    audio: {
      enabled: false,
      ctx: null,
      master: null
    }
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6D2B79F5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2i(ix, iy) {
    let x = ix | 0;
    let y = iy | 0;
    let n = x * 374761393 + y * 668265263;
    n = (n ^ (n >>> 13)) * 1274126177;
    return (n ^ (n >>> 16)) >>> 0;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function noise2(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const a = hash2i(ix, iy) / 4294967296;
    const b = hash2i(ix + 1, iy) / 4294967296;
    const c = hash2i(ix, iy + 1) / 4294967296;
    const d = hash2i(ix + 1, iy + 1) / 4294967296;
    const ux = smoothstep(fx);
    const uy = smoothstep(fy);
    const ab = lerp(a, b, ux);
    const cd = lerp(c, d, ux);
    return lerp(ab, cd, uy);
  }

  function fieldAngle(x, y, t) {
    const s = 0.0045;
    const n1 = noise2(x * s + 11.1, y * s + t * 0.00035);
    const n2 = noise2(x * s + 71.7, y * s - t * 0.00028);
    const a = (n1 * 2 - 1) * Math.PI * 1.4;
    const b = (n2 * 2 - 1) * Math.PI * 0.9;
    return a + b;
  }

  function resize() {
    dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    clear(true);
  }

  function clear(hard = false) {
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#070a12";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    if (hard) {
      state.seeds.length = 0;
      state.tips.length = 0;
      setStatus("Cleared.");
    }
  }

  function setStatus(msg) {
    statusLeft.textContent = msg;
  }

  function setRight(msg) {
    statusRight.textContent = msg;
  }

  function pointerPos(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
    const y = clamp((ev.clientY - rect.top) / rect.height, 0, 1);
    return { x, y };
  }

  function toPx(p) {
    return { x: p.x * w, y: p.y * h };
  }

  function pickHue(x) {
    const base = 175;
    const spread = 140;
    const wobble = (noise2(x * 3.1, 4.2) * 2 - 1) * 18;
    return (base + (x - 0.5) * spread + wobble + 360) % 360;
  }

  function plant(at, strength = 1) {
    const p = toPx(at);
    const hue = pickHue(at.x);
    const seed = {
      id: cryptoSeed(),
      x: p.x,
      y: p.y,
      hue,
      born: performance.now(),
      energy: 1.0 * strength,
      rng: mulberry32(((p.x * 73856093) ^ (p.y * 19349663)) >>> 0)
    };
    state.seeds.push(seed);

    const burst = state.calm ? 4 : 7;
    for (let i = 0; i < burst; i++) {
      const ang = seed.rng() * Math.PI * 2;
      const sp = lerp(0.55, 1.35, seed.rng()) * (state.calm ? 0.75 : 1);
      state.tips.push({
        seedId: seed.id,
        x: seed.x,
        y: seed.y,
        px: seed.x,
        py: seed.y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: lerp(80, 220, seed.rng()) * (state.calm ? 0.85 : 1),
        width: lerp(0.8, 1.8, seed.rng()) * (state.calm ? 0.8 : 1),
        hue: (seed.hue + lerp(-18, 18, seed.rng()) + 360) % 360,
        sat: lerp(66, 92, seed.rng()),
        lum: lerp(50, 66, seed.rng()),
        glow: lerp(0.18, 0.42, seed.rng())
      });
    }

    if (state.audio.enabled) tone(at.x, strength);
    setStatus("Planted.");
  }

  function cryptoSeed() {
    const buf = new Uint32Array(1);
    if (globalThis.crypto && crypto.getRandomValues) {
      crypto.getRandomValues(buf);
      return buf[0] >>> 0;
    }
    return (Math.random() * 2 ** 32) >>> 0;
  }

  function initAudio() {
    if (state.audio.enabled) return true;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) {
      setStatus("No Web Audio support here.");
      return false;
    }
    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = 0.18;
    master.connect(ac.destination);
    state.audio.ctx = ac;
    state.audio.master = master;
    state.audio.enabled = true;
    setStatus("Sound on.");
    return true;
  }

  function tone(xNorm, strength) {
    const ac = state.audio.ctx;
    const master = state.audio.master;
    if (!ac || !master) return;

    const t0 = ac.currentTime;
    const scale = [0, 3, 5, 7, 10];
    const root = 55;
    const idx = Math.floor(clamp(xNorm, 0, 0.999) * scale.length);
    const semi = scale[idx] + (strength > 1 ? 12 : 0);
    const freq = root * Math.pow(2, semi / 12);

    const o = ac.createOscillator();
    const g = ac.createGain();
    const f = ac.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 900 + 1200 * xNorm;
    f.Q.value = 0.7;

    o.type = "triangle";
    o.frequency.setValueAtTime(freq, t0);
    o.frequency.exponentialRampToValueAtTime(freq * 1.01, t0 + 0.09);

    const amp = 0.16 * clamp(strength, 0.5, 1.8);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(amp, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);

    o.connect(f);
    f.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + 0.24);
  }

  function step(dtMs) {
    state.time += dtMs;

    if (state.trails) {
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(7,10,18,0.06)";
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#070a12";
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    const wind = state.pointer.shift ? 1 : 0;
    const windAng = fieldAngle(state.pointer.x * w + 130, state.pointer.y * h - 90, state.time);
    const wx = Math.cos(windAng) * wind * 0.22;
    const wy = Math.sin(windAng) * wind * 0.22;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const nextTips = [];
    const branchChance = state.calm ? 0.006 : 0.012;
    const jitter = state.calm ? 0.14 : 0.22;
    const maxTips = state.calm ? 900 : 1500;

    for (let i = 0; i < state.tips.length; i++) {
      const tip = state.tips[i];

      const a = fieldAngle(tip.x, tip.y, state.time);
      const fx = Math.cos(a);
      const fy = Math.sin(a);

      tip.vx = tip.vx * 0.985 + fx * jitter + wx;
      tip.vy = tip.vy * 0.985 + fy * jitter + wy;

      const sp = Math.hypot(tip.vx, tip.vy);
      const lim = state.calm ? 1.25 : 1.55;
      if (sp > lim) {
        tip.vx = (tip.vx / sp) * lim;
        tip.vy = (tip.vy / sp) * lim;
      }

      tip.px = tip.x;
      tip.py = tip.y;
      tip.x += tip.vx * (dtMs / 16.666);
      tip.y += tip.vy * (dtMs / 16.666);
      tip.life -= dtMs / 16.666;

      const inside = tip.x > -20 && tip.x < w + 20 && tip.y > -20 && tip.y < h + 20;
      if (!inside || tip.life <= 0 || !Number.isFinite(tip.x + tip.y)) continue;

      const fade = clamp(tip.life / 90, 0, 1);
      const alpha = (0.34 + tip.glow) * fade;
      ctx.strokeStyle = `hsla(${tip.hue} ${tip.sat}% ${tip.lum}% / ${alpha})`;
      ctx.lineWidth = tip.width * (0.75 + 0.55 * (1 - fade));

      ctx.beginPath();
      ctx.moveTo(tip.px, tip.py);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();

      if (state.tips.length < maxTips && Math.random() < branchChance * (fade + 0.2)) {
        const turn = (Math.random() * 2 - 1) * (state.calm ? 0.7 : 1.0);
        const cvx = tip.vx * Math.cos(turn) - tip.vy * Math.sin(turn);
        const cvy = tip.vx * Math.sin(turn) + tip.vy * Math.cos(turn);
        nextTips.push({
          seedId: tip.seedId,
          x: tip.x,
          y: tip.y,
          px: tip.x,
          py: tip.y,
          vx: cvx * lerp(0.78, 0.98, Math.random()),
          vy: cvy * lerp(0.78, 0.98, Math.random()),
          life: tip.life * lerp(0.55, 0.8, Math.random()),
          width: tip.width * lerp(0.72, 0.88, Math.random()),
          hue: (tip.hue + lerp(-12, 12, Math.random()) + 360) % 360,
          sat: tip.sat,
          lum: tip.lum,
          glow: tip.glow * 0.95
        });

        if (state.audio.enabled && Math.random() < 0.17) {
          tone(clamp(tip.x / w, 0, 1), 0.6);
        }
      } else {
        nextTips.push(tip);
      }
    }

    state.tips = nextTips;
    ctx.restore();

    if (state.pointer.down) {
      const strength = state.pointer.shift ? 1.35 : 1.0;
      const rate = state.calm ? 115 : 65;
      if (state.time % rate < dtMs) {
        plant(state.pointer, strength);
      }
    }
  }

  function loop(now) {
    const dt = clamp(now - state.last, 0, 45);
    state.last = now;

    step(dt);

    state.frameCount++;
    state.frameAcc += dt;
    if (state.frameAcc >= 500) {
      state.fps = Math.round((state.frameCount / state.frameAcc) * 1000);
      state.frameCount = 0;
      state.frameAcc = 0;
      setRight(`${state.tips.length} tips, ${state.fps} fps`);
    }

    requestAnimationFrame(loop);
  }

  function toggleHelp() {
    const isHidden = help.hasAttribute("hidden");
    if (isHidden) {
      help.removeAttribute("hidden");
      btnHelp.setAttribute("aria-expanded", "true");
    } else {
      help.setAttribute("hidden", "");
      btnHelp.setAttribute("aria-expanded", "false");
    }
  }

  function wire() {
    const stored = safeJSONParse(localStorage.getItem("t61-opg:settings"));
    if (stored && typeof stored === "object") {
      if (typeof stored.trails === "boolean") chkTrails.checked = stored.trails;
      if (typeof stored.calm === "boolean") chkCalm.checked = stored.calm;
    }
    state.trails = chkTrails.checked;
    state.calm = chkCalm.checked;

    chkTrails.addEventListener("change", () => {
      state.trails = chkTrails.checked;
      persist();
    });
    chkCalm.addEventListener("change", () => {
      state.calm = chkCalm.checked;
      persist();
      setStatus(state.calm ? "Calm mode on." : "Calm mode off.");
    });

    btnStartAudio.addEventListener("click", async () => {
      const ok = initAudio();
      if (!ok) return;
      try {
        if (state.audio.ctx && state.audio.ctx.state === "suspended") {
          await state.audio.ctx.resume();
        }
      } catch {
        // ignore
      }
      btnStartAudio.textContent = "Sound on";
      btnStartAudio.disabled = true;
    });

    btnPlant.addEventListener("click", () => {
      plant(state.pointer, 1);
    });

    btnClear.addEventListener("click", () => {
      clear(true);
    });

    btnHelp.addEventListener("click", () => toggleHelp());

    canvas.addEventListener("pointerdown", (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      const p = pointerPos(ev);
      state.pointer.x = p.x;
      state.pointer.y = p.y;
      state.pointer.down = true;
      state.pointer.moved = false;
      state.pointer.shift = !!ev.shiftKey;
      plant(state.pointer, state.pointer.shift ? 1.2 : 1.0);
    });

    canvas.addEventListener("pointermove", (ev) => {
      const p = pointerPos(ev);
      state.pointer.x = p.x;
      state.pointer.y = p.y;
      state.pointer.shift = !!ev.shiftKey;
      state.pointer.moved = true;
    });

    window.addEventListener("pointerup", (ev) => {
      state.pointer.down = false;
      state.pointer.shift = !!ev.shiftKey;
    });

    window.addEventListener("keydown", (ev) => {
      if (ev.key === "Shift") state.pointer.shift = true;
      if (ev.key.toLowerCase() === "c") clear(true);
      if (ev.key.toLowerCase() === "h") toggleHelp();
      if (ev.key.toLowerCase() === "s") btnStartAudio.click();
    });
    window.addEventListener("keyup", (ev) => {
      if (ev.key === "Shift") state.pointer.shift = false;
    });

    window.addEventListener("resize", () => resize());
  }

  function persist() {
    const obj = { trails: state.trails, calm: state.calm };
    try {
      localStorage.setItem("t61-opg:settings", JSON.stringify(obj));
    } catch {
      // ignore
    }
  }

  function safeJSONParse(s) {
    try {
      return JSON.parse(s);
    } catch {
      return null;
    }
  }

  function boot() {
    resize();
    wire();
    setStatus("Click to plant. Start sound if you want it.");
    requestAnimationFrame(loop);

    const center = { x: 0.5, y: 0.5 };
    state.pointer.x = center.x;
    state.pointer.y = center.y;
    for (let i = 0; i < 3; i++) {
      plant({ x: 0.25 + i * 0.25, y: 0.52 }, 0.85);
    }
  }

  boot();
})();
