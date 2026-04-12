(() => {
  const canvas = document.getElementById("c");
  const fallback = document.getElementById("fallback");
  const captionEl = document.getElementById("caption");
  const muteBtn = document.getElementById("muteBtn");
  const flipBtn = document.getElementById("flipBtn");

  if (!(canvas instanceof HTMLCanvasElement)) {
    fallback.hidden = false;
    return;
  }

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    fallback.hidden = false;
    return;
  }

  const DPR = Math.min(2, window.devicePixelRatio || 1);
  let W = 0;
  let H = 0;
  let t = 0;

  const state = {
    tiltX: 0,
    tiltY: 1,
    targetTiltX: 0,
    targetTiltY: 1,
    flipSign: 1,
    lastFlipAt: 0,
    pointerDown: false,
    pointerX: 0,
    pointerY: 0,
    soundEnabled: false,
    soundMuted: true,
  };

  const phrases = [
    "What you touch becomes weight.",
    "Some letters fall faster.",
    "Tilt is a kind of choice.",
    "Hold still. Let it settle.",
    "Flip it. See what stays.",
  ];

  const glyphSets = [
    "wind,wire,warmth,water,wait".split(""),
    "salt,silt,sleep,sigh,soft".split(""),
    "note,near,need,name,none".split(""),
    "time,tiny,touch,turn,true".split(""),
  ];

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let b = Math.imul(a ^ (a >>> 15), 1 | a);
      b ^= b + Math.imul(b ^ (b >>> 7), 61 | b);
      return ((b ^ (b >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rand = mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);

  function resize() {
    W = Math.max(1, Math.floor(canvas.clientWidth));
    H = Math.max(1, Math.floor(canvas.clientHeight));
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  window.addEventListener("resize", resize, { passive: true });

  const particles = [];
  function spawn(count = 260) {
    particles.length = 0;
    const set = glyphSets[Math.floor(rand() * glyphSets.length)];
    for (let i = 0; i < count; i++) {
      const y = rand() * H;
      const x = W * 0.5 + (rand() - 0.5) * (W * 0.18);
      particles.push({
        x,
        y,
        vx: (rand() - 0.5) * 0.3,
        vy: (rand() - 0.5) * 0.3,
        g: set[Math.floor(rand() * set.length)],
        a: 0.3 + rand() * 0.7,
        s: 10 + rand() * 6,
        settled: 0,
      });
    }
  }

  function hourglassBounds(y) {
    const cy = H * 0.5;
    const ny = (y - cy) / (H * 0.5);
    const abs = Math.min(1, Math.abs(ny));
    const maxW = Math.min(W * 0.68, 820);
    const minW = Math.min(W * 0.16, 220);
    const w = minW + Math.pow(abs, 0.78) * (maxW - minW);
    return w;
  }

  function clampToHourglass(p) {
    const cx = W * 0.5;
    const w = hourglassBounds(p.y);
    const left = cx - w * 0.5;
    const right = cx + w * 0.5;
    if (p.x < left) {
      p.x = left;
      p.vx *= -0.55;
      p.vy *= 0.97;
      p.settled += 0.05;
    } else if (p.x > right) {
      p.x = right;
      p.vx *= -0.55;
      p.vy *= 0.97;
      p.settled += 0.05;
    }
    if (p.y < 10) {
      p.y = 10;
      p.vy *= -0.45;
      p.settled += 0.08;
    } else if (p.y > H - 10) {
      p.y = H - 10;
      p.vy *= -0.45;
      p.settled += 0.12;
    }
  }

  // Sound
  let audio = null;
  function ensureAudio() {
    if (audio) return audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = 0.0;
    master.connect(ac.destination);

    const osc = ac.createOscillator();
    osc.type = "triangle";
    const filt = ac.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 900;

    const lfo = ac.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.09;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 45;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    osc.connect(filt);
    filt.connect(master);
    osc.start();
    lfo.start();

    audio = { ac, master, osc, filt };
    return audio;
  }

  function setMuted(muted) {
    state.soundMuted = muted;
    muteBtn.setAttribute("aria-pressed", String(!muted));
    muteBtn.textContent = muted ? "Sound: off" : "Sound: on";
    if (!audio) return;
    const now = audio.ac.currentTime;
    const target = muted ? 0.0 : 0.22;
    audio.master.gain.cancelScheduledValues(now);
    audio.master.gain.setTargetAtTime(target, now, 0.03);
  }

  function flip() {
    const now = performance.now();
    if (now - state.lastFlipAt < 150) return;
    state.lastFlipAt = now;
    state.flipSign *= -1;
    for (const p of particles) {
      p.vy *= -0.6;
      p.vx *= 0.85;
      p.settled *= 0.4;
    }
    captionEl.textContent = phrases[Math.floor(rand() * phrases.length)];
  }

  function pointerTiltFrom(x, y) {
    const nx = (x / Math.max(1, W)) * 2 - 1;
    const ny = (y / Math.max(1, H)) * 2 - 1;
    state.targetTiltX = Math.max(-1, Math.min(1, nx));
    state.targetTiltY = Math.max(-1, Math.min(1, 1 - Math.abs(ny)));
  }

  function onFirstGesture() {
    if (state.soundEnabled) return;
    state.soundEnabled = true;
    const a = ensureAudio();
    if (a && a.ac.state === "suspended") a.ac.resume().catch(() => {});
  }

  window.addEventListener(
    "pointerdown",
    (e) => {
      state.pointerDown = true;
      state.pointerX = e.clientX;
      state.pointerY = e.clientY;
      pointerTiltFrom(e.clientX, e.clientY);
      onFirstGesture();
    },
    { passive: true },
  );

  window.addEventListener(
    "pointermove",
    (e) => {
      state.pointerX = e.clientX;
      state.pointerY = e.clientY;
      if (state.pointerDown) pointerTiltFrom(e.clientX, e.clientY);
    },
    { passive: true },
  );

  window.addEventListener(
    "pointerup",
    () => {
      state.pointerDown = false;
      state.targetTiltX = 0;
      state.targetTiltY = 1;
    },
    { passive: true },
  );

  window.addEventListener("dblclick", () => flip(), { passive: true });
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      flip();
    }
  });

  muteBtn.addEventListener("click", () => {
    onFirstGesture();
    if (!audio) ensureAudio();
    setMuted(!state.soundMuted);
  });

  flipBtn.addEventListener("click", () => flip());

  function drawGlass() {
    const cx = W * 0.5;
    const cy = H * 0.5;
    const maxW = Math.min(W * 0.68, 820);
    const minW = Math.min(W * 0.16, 220);
    const topY = 10;
    const botY = H - 10;

    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = "rgba(190, 200, 255, 0.18)";
    ctx.lineWidth = 1.2;

    ctx.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = i / 90;
      const y = topY + a * (botY - topY);
      const ny = (y - cy) / (H * 0.5);
      const abs = Math.min(1, Math.abs(ny));
      const w = minW + Math.pow(abs, 0.78) * (maxW - minW);
      const x = cx - w * 0.5;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = 90; i >= 0; i--) {
      const a = i / 90;
      const y = topY + a * (botY - topY);
      const ny = (y - cy) / (H * 0.5);
      const abs = Math.min(1, Math.abs(ny));
      const w = minW + Math.pow(abs, 0.78) * (maxW - minW);
      const x = cx + w * 0.5;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    t += 1 / 60;

    state.tiltX += (state.targetTiltX - state.tiltX) * 0.08;
    state.tiltY += (state.targetTiltY - state.tiltY) * 0.08;

    const gx = state.tiltX * 0.18 * state.flipSign;
    const gy = (0.22 + (1 - state.tiltY) * 0.06) * state.flipSign;

    // Background
    const grd = ctx.createRadialGradient(W * 0.5, H * 0.5, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    grd.addColorStop(0, "#0b0d26");
    grd.addColorStop(1, "#070815");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // Soft glow
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.09;
    ctx.fillStyle = "#7aa2ff";
    ctx.beginPath();
    ctx.arc(W * 0.5 + state.tiltX * 40, H * 0.5 - state.flipSign * 30, Math.min(W, H) * 0.23, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Particles
    let settledScore = 0;
    let bottomCount = 0;
    const cx = W * 0.5;
    const neckY = H * 0.5;

    for (const p of particles) {
      const swirl = 0.012 * Math.sin(t * 0.9 + p.y * 0.02);
      p.vx += gx + swirl;
      p.vy += gy - swirl * 0.4;

      const air = 0.985;
      p.vx *= air;
      p.vy *= air;

      p.x += p.vx;
      p.y += p.vy;

      // Gentle drift toward the neck
      const neckPull = 0.0018 * (1 - Math.min(1, Math.abs((p.y - neckY) / (H * 0.5))));
      p.vx += (cx - p.x) * neckPull;

      clampToHourglass(p);

      const speed = Math.hypot(p.vx, p.vy);
      p.settled = Math.max(0, p.settled - speed * 0.0012);
      if (speed < 0.09) p.settled += 0.002;
      p.settled = Math.min(1, p.settled);

      if ((state.flipSign > 0 && p.y > H * 0.62) || (state.flipSign < 0 && p.y < H * 0.38)) {
        bottomCount++;
        settledScore += p.settled;
      }
    }

    drawGlass();

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 10;

    for (const p of particles) {
      const w = hourglassBounds(p.y);
      const absNeck = Math.abs(p.y - neckY) / (H * 0.5);
      const neck = 1 - Math.min(1, absNeck);
      const glow = 0.25 + neck * 0.6;
      const alpha = (0.25 + p.a * 0.75) * (0.55 + glow * 0.35);
      ctx.globalAlpha = alpha;
      ctx.font = `${Math.floor(p.s)}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Arial`;
      const hue = 216 + (w / Math.max(1, W)) * 35;
      const sat = 70;
      const light = 74 - p.settled * 14;
      ctx.fillStyle = `hsl(${hue} ${sat}% ${light}%)`;
      ctx.fillText(p.g, p.x, p.y);
    }
    ctx.restore();

    const settle = bottomCount ? settledScore / bottomCount : 0;
    const mood = Math.max(0, Math.min(1, settle));
    if (captionEl.textContent === "") captionEl.textContent = phrases[0];
    if (mood > 0.73 && (Math.floor(t * 2) % 2 === 0)) {
      captionEl.textContent = phrases[Math.floor(rand() * phrases.length)];
    }

    if (audio && state.soundEnabled) {
      const a = audio;
      const tiltMag = Math.min(1, Math.hypot(state.tiltX, 1 - state.tiltY));
      const base = 130 + tiltMag * 180;
      const flip = state.flipSign > 0 ? 1 : 0.82;
      a.osc.frequency.setTargetAtTime(base * flip, a.ac.currentTime, 0.04);
      a.filt.frequency.setTargetAtTime(550 + 1400 * (0.25 + mood * 0.75), a.ac.currentTime, 0.06);
    }

    requestAnimationFrame(draw);
  }

  resize();
  spawn();
  setMuted(true);
  captionEl.textContent = phrases[Math.floor(rand() * phrases.length)];
  requestAnimationFrame(draw);
})();
