(() => {
  const svg = document.getElementById("s");
  const g = document.getElementById("blobs");
  const turb = document.getElementById("turb");
  const disp = document.getElementById("disp");
  const soundBtn = document.getElementById("sound");
  const resetBtn = document.getElementById("reset");

  if (!(svg instanceof SVGElement) || !(g instanceof SVGGElement)) return;

  const reduceMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  let W = 0;
  let H = 0;

  function size() {
    const r = svg.getBoundingClientRect();
    W = Math.max(1, Math.floor(r.width));
    H = Math.max(1, Math.floor(r.height));
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("preserveAspectRatio", "none");
  }

  const pointer = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    down: false,
    active: false,
    _px: 0,
    _py: 0,
  };

  function onPointerMove(e) {
    const r = svg.getBoundingClientRect();
    const x = clamp(e.clientX - r.left, 0, r.width);
    const y = clamp(e.clientY - r.top, 0, r.height);
    pointer.vx = x - pointer._px;
    pointer.vy = y - pointer._py;
    pointer._px = x;
    pointer._py = y;
    pointer.x = (x / r.width) * W;
    pointer.y = (y / r.height) * H;
    pointer.active = true;
  }

  function onPointerDown(e) {
    pointer.down = true;
    onPointerMove(e);
    ensureAudio(true);
  }

  function onPointerUp() {
    pointer.down = false;
  }

  svg.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerup", onPointerUp, { passive: true });
  window.addEventListener("pointercancel", onPointerUp, { passive: true });

  const blobs = [];
  const N = 16;

  function makeCircle(fill, opacity) {
    const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    c.setAttribute("fill", fill);
    c.setAttribute("fill-opacity", String(opacity));
    return c;
  }

  function reseed() {
    g.textContent = "";
    blobs.length = 0;

    const base = Math.min(W, H);
    const rMin = base * 0.06;
    const rMax = base * 0.14;

    for (let i = 0; i < N; i++) {
      const hue = (i * 360) / N + 10;
      const fill = `hsl(${hue} 92% 68%)`;
      const el = makeCircle(fill, 0.92);
      g.appendChild(el);

      const r = lerp(rMin, rMax, Math.random());
      blobs.push({
        el,
        x: Math.random() * W,
        y: Math.random() * H,
        vx: (Math.random() - 0.5) * 120,
        vy: (Math.random() - 0.5) * 120,
        r,
        phase: Math.random() * Math.PI * 2,
        wob: lerp(0.7, 1.6, Math.random()),
      });
    }
  }

  let energy = 0;
  let t0 = performance.now();
  let t = 0;

  function tick(now) {
    const dt = clamp((now - t0) / 1000, 0, 0.05);
    t0 = now;
    t += dt;

    const speed = Math.hypot(pointer.vx, pointer.vy);
    const targetEnergy = clamp(speed / 42 + (pointer.down ? 0.35 : 0), 0, 1);
    energy = lerp(energy, targetEnergy, 1 - Math.pow(0.001, dt));

    pointer.vx *= 0.82;
    pointer.vy *= 0.82;

    const f = 0.008 + energy * 0.018;
    turb?.setAttribute("baseFrequency", f.toFixed(4));
    disp?.setAttribute("scale", String(Math.round(14 + energy * 54)));

    const centerX = W * 0.5;
    const centerY = H * 0.54;
    const pull = pointer.active ? 1 : 0;
    const px = lerp(centerX, pointer.x, pull);
    const py = lerp(centerY, pointer.y, pull);

    const drag = 1 - Math.pow(0.0008, dt);
    const wobble = reduceMotion ? 0.18 : 1.0;

    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];

      let tx = px;
      let ty = py;
      if (!reduceMotion || pointer.down) {
        const a = b.phase + t * b.wob;
        tx += Math.cos(a) * (18 + 34 * energy);
        ty += Math.sin(a * 1.1) * (16 + 30 * energy);
      }

      const ax = (tx - b.x) * (1.4 + energy * 2.0);
      const ay = (ty - b.y) * (1.2 + energy * 2.2);

      b.vx = lerp(b.vx, b.vx + ax * dt, drag);
      b.vy = lerp(b.vy, b.vy + ay * dt, drag);

      for (let j = i + 1; j < blobs.length; j++) {
        const o = blobs[j];
        const dx = b.x - o.x;
        const dy = b.y - o.y;
        const d = Math.hypot(dx, dy) + 1e-6;
        const minD = (b.r + o.r) * 0.62;
        if (d < minD) {
          const push = (minD - d) / minD;
          const ux = dx / d;
          const uy = dy / d;
          const k = (0.9 + energy * 1.6) * push;
          b.vx += ux * k * 80 * dt;
          b.vy += uy * k * 80 * dt;
          o.vx -= ux * k * 80 * dt;
          o.vy -= uy * k * 80 * dt;
        }
      }

      b.vx *= 1 - dt * 0.65;
      b.vy *= 1 - dt * 0.65;

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      const pad = b.r * 0.35;
      if (b.x < pad) {
        b.x = pad;
        b.vx = Math.abs(b.vx) * 0.6;
      } else if (b.x > W - pad) {
        b.x = W - pad;
        b.vx = -Math.abs(b.vx) * 0.6;
      }
      if (b.y < pad) {
        b.y = pad;
        b.vy = Math.abs(b.vy) * 0.6;
      } else if (b.y > H - pad) {
        b.y = H - pad;
        b.vy = -Math.abs(b.vy) * 0.6;
      }

      const rr =
        b.r *
        (1 +
          wobble *
            (0.06 * Math.sin(b.phase + t * 2.0) +
              0.05 * Math.sin(b.phase * 1.7 + t * 1.2)));
      b.el.setAttribute("cx", b.x.toFixed(2));
      b.el.setAttribute("cy", b.y.toFixed(2));
      b.el.setAttribute("r", rr.toFixed(2));
    }

    updateAudio(energy);
    requestAnimationFrame(tick);
  }

  window.addEventListener(
    "resize",
    () => {
      size();
    },
    { passive: true }
  );

  // Audio
  const audio = {
    enabled: false,
    ctx: null,
    master: null,
    filter: null,
    pan: null,
    oscA: null,
    oscB: null,
    noise: null,
    noiseGain: null,
  };

  function makeNoiseBuffer(ctx) {
    const seconds = 1.0;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * 0.65;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    return src;
  }

  function ensureAudio(fromGesture) {
    if (audio.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      audio.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.0;
      audio.master = master;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 420;
      filter.Q.value = 0.8;
      audio.filter = filter;

      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      audio.pan = pan;

      const oscA = ctx.createOscillator();
      oscA.type = "sine";
      oscA.frequency.value = 74;

      const oscB = ctx.createOscillator();
      oscB.type = "triangle";
      oscB.frequency.value = 111;
      oscB.detune.value = 6;

      const noise = makeNoiseBuffer(ctx);
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.0;

      audio.oscA = oscA;
      audio.oscB = oscB;
      audio.noise = noise;
      audio.noiseGain = noiseGain;

      oscA.connect(filter);
      oscB.connect(filter);
      noise.connect(noiseGain);
      noiseGain.connect(filter);

      if (pan) {
        filter.connect(pan);
        pan.connect(master);
      } else {
        filter.connect(master);
      }

      master.connect(ctx.destination);

      oscA.start();
      oscB.start();
      noise.start();

      if (fromGesture && ctx.state === "suspended") ctx.resume().catch(() => {});
    } catch {
      // If audio fails, the exhibit still works.
    }
  }

  function setSoundEnabled(on) {
    audio.enabled = on;
    soundBtn?.setAttribute("aria-pressed", on ? "true" : "false");
    if (soundBtn) soundBtn.textContent = `Sound: ${on ? "on" : "off"}`;
    if (!audio.ctx) return;
    const ctx = audio.ctx;
    const master = audio.master;
    if (!master) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(on ? 0.12 : 0.0, t, 0.03);
    if (on && ctx.state === "suspended") ctx.resume().catch(() => {});
  }

  function updateAudio(e) {
    if (!audio.enabled || !audio.ctx) return;
    const ctx = audio.ctx;
    const filter = audio.filter;
    const pan = audio.pan;
    const noiseGain = audio.noiseGain;
    if (!filter || !noiseGain) return;

    const px = W ? pointer.x / W : 0.5;
    const now = ctx.currentTime;
    const cutoff = 260 + e * 1650;
    filter.frequency.setTargetAtTime(cutoff, now, 0.05);
    noiseGain.gain.setTargetAtTime(0.015 + e * 0.05, now, 0.06);
    if (pan) pan.pan.setTargetAtTime((px - 0.5) * 0.9, now, 0.08);
  }

  soundBtn?.addEventListener(
    "click",
    () => {
      ensureAudio(true);
      setSoundEnabled(!audio.enabled);
    },
    { passive: true }
  );

  resetBtn?.addEventListener(
    "click",
    () => {
      reseed();
    },
    { passive: true }
  );

  window.addEventListener("keydown", (e) => {
    if (e.key === "m" || e.key === "M") {
      ensureAudio(true);
      setSoundEnabled(!audio.enabled);
    }
    if (e.key === "r" || e.key === "R") {
      reseed();
    }
  });

  // Init
  size();
  reseed();
  requestAnimationFrame(tick);
})();
