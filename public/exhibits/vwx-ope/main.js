(() => {
  const svg = document.getElementById("loom");
  const gThreads = document.getElementById("threads");
  const gWeft = document.getElementById("weft");
  const btnSound = document.getElementById("sound");
  const hint = document.getElementById("hint");

  const W = 1000;
  const H = 700;

  const prefersReducedMotion = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  )?.matches;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function smoothstep(a, b, t) {
    const x = clamp((t - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  }

  function hash(n) {
    const s = Math.sin(n) * 43758.5453123;
    return s - Math.floor(s);
  }

  function noise1(x) {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return lerp(hash(i), hash(i + 1), u);
  }

  function fbm(x) {
    let v = 0;
    let a = 0.56;
    let f = 1;
    for (let k = 0; k < 4; k++) {
      v += a * (noise1(x * f) - 0.5) * 2;
      f *= 2.03;
      a *= 0.55;
    }
    return v;
  }

  const pointer = {
    x: W * 0.5,
    y: H * 0.5,
    vx: 0,
    vy: 0,
    down: false,
    seen: false,
    lastT: performance.now(),
  };

  const ripples = [];

  function svgPointFromEvent(e) {
    const r = svg.getBoundingClientRect();
    const px = clamp((e.clientX - r.left) / r.width, 0, 1);
    const py = clamp((e.clientY - r.top) / r.height, 0, 1);
    return { x: px * W, y: py * H };
  }

  function updatePointer(e) {
    const now = performance.now();
    const dt = Math.max(0.001, (now - pointer.lastT) / 1000);
    pointer.lastT = now;

    const p = svgPointFromEvent(e);
    pointer.vx = (p.x - pointer.x) / dt;
    pointer.vy = (p.y - pointer.y) / dt;
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.seen = true;
  }

  window.addEventListener(
    "pointermove",
    (e) => {
      updatePointer(e);
    },
    { passive: true },
  );

  svg.addEventListener(
    "pointerdown",
    (e) => {
      pointer.down = true;
      updatePointer(e);
      maybeStrike(true);
    },
    { passive: true },
  );

  window.addEventListener(
    "pointerup",
    () => {
      pointer.down = false;
    },
    { passive: true },
  );

  window.addEventListener("keydown", (e) => {
    if (e.key === "h" || e.key === "H") {
      const isHidden = hint.style.display === "none";
      hint.style.display = isHidden ? "" : "none";
    }
    if (e.key === "m" || e.key === "M") {
      if (!audio) return;
      audio.muted = !audio.muted;
      btnSound.textContent = audio.muted ? "Sound muted" : "Sound on";
      btnSound.setAttribute("aria-pressed", audio.muted ? "false" : "true");
      setMasterGain();
    }
  });

  const NS = "http://www.w3.org/2000/svg";

  function makePath() {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("fill", "none");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    p.setAttribute("vector-effect", "non-scaling-stroke");
    return p;
  }

  const THREADS = 72;
  const SEG = 46;
  const threads = [];

  for (let i = 0; i < THREADS; i++) {
    const path = makePath();
    const t = i / (THREADS - 1);

    const hue = 215 + 105 * Math.sin((i + 1.8) * 0.38);
    const sat = 68 + 12 * Math.sin(i * 0.11);
    const lit = 44 + 10 * Math.cos(i * 0.23);

    path.setAttribute("stroke", `hsl(${hue.toFixed(1)} ${sat.toFixed(1)}% ${lit.toFixed(1)}%)`);
    path.setAttribute("stroke-opacity", (0.22 + 0.52 * smoothstep(0, 1, 1 - Math.abs(t - 0.5) * 2)).toFixed(3));
    path.setAttribute("stroke-width", (0.75 + 1.35 * (0.35 + 0.65 * hash(i * 9.17))).toFixed(3));

    gThreads.appendChild(path);
    threads.push({
      path,
      baseY: lerp(40, H - 40, t),
      seed: hash(i * 41.31) * 1000,
      bias: (hash(i * 7.7) - 0.5) * 0.75,
    });
  }

  const WEFT = 18;
  const weftLines = [];
  for (let i = 0; i < WEFT; i++) {
    const p = makePath();
    p.setAttribute("stroke", "rgba(35, 50, 90, 0.10)");
    p.setAttribute("stroke-width", (0.8 + 1.1 * hash(i * 5.13)).toFixed(3));
    gWeft.appendChild(p);
    weftLines.push({
      path: p,
      x: lerp(70, W - 70, i / (WEFT - 1)),
      seed: hash(i * 99.1) * 1000,
    });
  }

  function influenceAt(x, y, t) {
    const dx = x - pointer.x;
    const dy = y - pointer.y;
    const d2 = dx * dx + dy * dy;
    const radius = 110;
    const g = Math.exp(-d2 / (radius * radius));

    let r = 0;
    for (let k = 0; k < ripples.length; k++) {
      const rp = ripples[k];
      const age = t - rp.t0;
      if (age < 0) continue;
      const front = age * rp.speed;
      const dd = Math.hypot(x - rp.x, y - rp.y);
      const band = Math.exp(-Math.pow((dd - front) / 38, 2));
      r += band * (0.6 + 0.4 * Math.cos(dd * 0.055 - age * 5.2));
    }
    return g * 1.25 + r * 0.85;
  }

  function cleanupRipples(t) {
    for (let i = ripples.length - 1; i >= 0; i--) {
      if (t - ripples[i].t0 > 2.4) ripples.splice(i, 1);
    }
  }

  let lastStrikeT = 0;

  function maybeStrike(force) {
    const now = performance.now() / 1000;
    const speed = Math.hypot(pointer.vx, pointer.vy);
    const interval = force ? 0 : 0.16;
    if (now - lastStrikeT < interval) return;

    const want = force ? 1 : smoothstep(220, 1600, speed);
    if (want < 0.18) return;

    lastStrikeT = now;
    ripples.push({
      x: pointer.x,
      y: pointer.y,
      t0: now,
      speed: 420 + 380 * want,
    });
    strikeSound(want);
  }

  svg.addEventListener(
    "pointermove",
    () => {
      if (pointer.down) maybeStrike(false);
    },
    { passive: true },
  );

  btnSound.addEventListener("click", async () => {
    const ok = await ensureAudio();
    if (!ok) return;
    audio.muted = false;
    btnSound.textContent = "Sound on";
    btnSound.setAttribute("aria-pressed", "true");
    setMasterGain();
  });

  let audio = null;

  async function ensureAudio() {
    if (audio) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) throw new Error("No AudioContext");
      const ctx = new AudioContext();
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      const master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);

      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.23;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.22;
      delay.connect(feedback);
      feedback.connect(delay);

      const delayWet = ctx.createGain();
      delayWet.gain.value = 0.30;
      delay.connect(delayWet);
      delayWet.connect(master);

      const convolver = ctx.createConvolver();
      convolver.buffer = makeImpulse(ctx, 1.7, 2.2);
      const verbWet = ctx.createGain();
      verbWet.gain.value = 0.26;
      convolver.connect(verbWet);
      verbWet.connect(master);

      audio = {
        ctx,
        master,
        convolver,
        delay,
        muted: true,
      };

      btnSound.textContent = "Sound muted";
      btnSound.setAttribute("aria-pressed", "false");
      return true;
    } catch (err) {
      btnSound.textContent = "Sound blocked";
      btnSound.setAttribute("aria-pressed", "false");
      return false;
    }
  }

  function setMasterGain() {
    if (!audio) return;
    const { ctx, master } = audio;
    const target = audio.muted ? 0.0 : 0.34;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(target, t, 0.02);
  }

  function makeImpulse(ctx, seconds, decay) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = ctx.createBuffer(2, length, rate);
    for (let c = 0; c < 2; c++) {
      const ch = buffer.getChannelData(c);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const n = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
        ch[i] = n;
      }
    }
    return buffer;
  }

  function strikeSound(intensity) {
    if (!audio || audio.muted) return;
    const { ctx, master, convolver, delay } = audio;

    const scale = [0, 2, 3, 5, 7, 9, 10];
    const pos = clamp(pointer.y / H, 0, 1);
    const deg = Math.floor(lerp(0, scale.length - 1, 1 - pos));
    const semis = scale[deg];
    const base = 220;
    const oct = pos < 0.45 ? 2 : 1;
    const freq = base * Math.pow(2, oct + semis / 12) * (0.95 + 0.1 * hash(pointer.x * 0.01));

    const t0 = ctx.currentTime;
    const dur = lerp(0.12, 0.42, intensity);

    const vca = ctx.createGain();
    vca.gain.value = 0.0;
    vca.connect(master);
    vca.connect(convolver);
    vca.connect(delay);

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = freq;
    osc.detune.value = (hash(freq) - 0.5) * 9;
    osc.connect(vca);

    const tilt = ctx.createBiquadFilter();
    tilt.type = "lowpass";
    tilt.frequency.value = lerp(1100, 4200, intensity);
    tilt.Q.value = 0.5;

    const noise = ctx.createBufferSource();
    noise.buffer = makeNoise(ctx, Math.max(0.06, dur * 0.35));
    noise.loop = false;

    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = freq * lerp(1.0, 2.4, hash(pointer.x * 0.013));
    band.Q.value = lerp(1.2, 6.8, intensity);

    const nGain = ctx.createGain();
    nGain.gain.value = 0;
    noise.connect(band);
    band.connect(tilt);
    tilt.connect(nGain);
    nGain.connect(vca);

    const peak = lerp(0.06, 0.22, intensity);
    vca.gain.setValueAtTime(0.0, t0);
    vca.gain.linearRampToValueAtTime(peak, t0 + 0.008);
    vca.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);

    nGain.gain.setValueAtTime(0.0, t0);
    nGain.gain.linearRampToValueAtTime(1.0, t0 + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.05, dur * 0.35));

    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
    noise.start(t0);

    osc.onended = () => {
      vca.disconnect();
      nGain.disconnect();
      tilt.disconnect();
      band.disconnect();
    };
  }

  function makeNoise(ctx, seconds) {
    const rate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const buffer = ctx.createBuffer(1, length, rate);
    const ch = buffer.getChannelData(0);
    let x = Math.random() * 2 - 1;
    for (let i = 0; i < length; i++) {
      x = x * 0.98 + (Math.random() * 2 - 1) * 0.02;
      ch[i] = x;
    }
    return buffer;
  }

  let t0 = performance.now();
  let lastFrame = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    const t = (now - t0) / 1000;

    if (!pointer.seen) {
      pointer.x = lerp(pointer.x, W * 0.52 + 120 * Math.sin(t * 0.6), 0.025);
      pointer.y = lerp(pointer.y, H * 0.46 + 90 * Math.cos(t * 0.55), 0.025);
      pointer.vx = 0;
      pointer.vy = 0;
    } else {
      pointer.vx *= Math.pow(0.001, dt);
      pointer.vy *= Math.pow(0.001, dt);
    }

    cleanupRipples(t);

    const calm = prefersReducedMotion ? 0.45 : 1.0;
    const sway = (0.7 + 0.9 * smoothstep(0, 1, Math.abs(pointer.y / H - 0.5) * 2)) * calm;
    const pull = (0.55 + 0.55 * smoothstep(0, 1, Math.abs(pointer.x / W - 0.5) * 2)) * calm;

    for (let i = 0; i < threads.length; i++) {
      const th = threads[i];
      const pts = [];
      for (let s = 0; s < SEG; s++) {
        const u = s / (SEG - 1);
        const x = lerp(0, W, u);

        const wv =
          fbm(u * 2.9 + t * 0.55 + th.seed * 0.003) * 14 * sway +
          fbm(u * 6.3 - t * 0.35 + th.seed * 0.006) * 9 * pull;

        const inf = influenceAt(x, th.baseY, t) * (pointer.down ? 1.15 : 0.75);
        const bend = inf * (18 + 28 * Math.sin(t * 1.2 + th.seed * 0.01));

        const y =
          th.baseY +
          wv +
          th.bias * 18 +
          bend * Math.sin(u * Math.PI + t * 1.8 + th.seed * 0.02);

        pts.push([x, y]);
      }

      let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
      for (let s = 1; s < pts.length; s++) {
        d += ` L ${pts[s][0].toFixed(2)} ${pts[s][1].toFixed(2)}`;
      }
      th.path.setAttribute("d", d);
    }

    for (let i = 0; i < weftLines.length; i++) {
      const wl = weftLines[i];
      const u = i / (WEFT - 1);
      const x0 =
        wl.x +
        fbm(t * 0.4 + wl.seed * 0.002 + u * 4.0) * 20 * calm +
        (influenceAt(wl.x, pointer.y, t) - 0.2) * 10;

      const wob =
        (0.25 + 0.75 * hash(i * 12.77)) *
        (prefersReducedMotion ? 0.6 : 1.0);

      const yTop = 0;
      const yBot = H;

      const mid = H * 0.5 + fbm(t * 0.75 + wl.seed * 0.004) * 60 * wob;
      const d = `M ${x0.toFixed(2)} ${yTop.toFixed(2)} Q ${(x0 + 20 * wob).toFixed(2)} ${mid.toFixed(2)} ${x0.toFixed(2)} ${yBot.toFixed(2)}`;
      wl.path.setAttribute("d", d);
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
