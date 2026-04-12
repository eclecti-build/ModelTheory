(() => {
  const elTune = document.getElementById("tune");
  const elFreqNum = document.getElementById("freqNum");
  const elSig = document.getElementById("sig");
  const elStationName = document.getElementById("stationName");
  const elStationHint = document.getElementById("stationHint");
  const elMsg = document.getElementById("msg");
  const elFound = document.getElementById("foundList");
  const canvas = document.getElementById("crt");
  const ctx = canvas.getContext("2d", { alpha: false });

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const MEM_KEY = "off-esn.signal-not-found.v1";

  const stations = [
    {
      id: "roomtone",
      f: 113,
      w: 18,
      name: "ROOM TONE",
      hint: "Hold here. Let it settle.",
      lines: [
        "A quiet that still has shape.",
        "If you listen long enough, it becomes a place.",
      ],
      color: [93, 226, 255],
      tone: 138,
      noise: 0.25,
    },
    {
      id: "lostkeys",
      f: 256,
      w: 22,
      name: "LOST KEYS",
      hint: "Turn a little past the urge to give up.",
      lines: [
        "You check the same pocket twice.",
        "The third time, it is a different pocket.",
      ],
      color: [255, 206, 122],
      tone: 220,
      noise: 0.18,
    },
    {
      id: "nightbus",
      f: 404,
      w: 20,
      name: "NIGHT BUS",
      hint: "Everything is glass for a second.",
      lines: [
        "Stop names slide by like subtitles.",
        "Someone laughs. Nobody looks up.",
      ],
      color: [180, 255, 196],
      tone: 98,
      noise: 0.22,
    },
    {
      id: "drylake",
      f: 587,
      w: 28,
      name: "DRY LAKE",
      hint: "Sharp signal. Thin air.",
      lines: [
        "Your footsteps are the only percussion.",
        "A bright crack in the ground holds yesterday's water.",
      ],
      color: [176, 172, 255],
      tone: 164,
      noise: 0.12,
    },
    {
      id: "ghostlog",
      f: 731,
      w: 30,
      name: "GHOST LOG",
      hint: "This station is yours. It uses your past tuning.",
      lines: [],
      color: [255, 150, 188],
      tone: 74,
      noise: 0.28,
      isGhost: true,
    },
    {
      id: "handoff",
      f: 919,
      w: 16,
      name: "HANDOFF",
      hint: "Leave while it is still clear.",
      lines: [
        "A hand on a shoulder. A nod you return too late.",
        "Some signals are only meant to pass through.",
      ],
      color: [135, 245, 201],
      tone: 196,
      noise: 0.15,
    },
  ];

  const state = {
    w: 0,
    h: 0,
    t: 0,
    freq: 512,
    found: new Set(),
    mute: false,
    audioReady: false,
    lastUserGestureAt: 0,
    history: [],
  };

  let audio = null;
  const noiseCanvas = document.createElement("canvas");
  const noiseCtx = noiseCanvas.getContext("2d", { alpha: true });
  let noiseW = 0;
  let noiseH = 0;
  let noiseImg = null;
  let noiseFrame = 0;

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(a, b, x) {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function choice(arr, seed) {
    const i = Math.abs(hash32(seed)) % arr.length;
    return arr[i];
  }

  function hash32(n) {
    let x = n | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x | 0;
  }

  function rand01(seed) {
    return ((hash32(seed) >>> 0) / 4294967296) % 1;
  }

  function loadMem() {
    try {
      const raw = localStorage.getItem(MEM_KEY);
      if (!raw) return;
      const mem = JSON.parse(raw);
      if (typeof mem?.freq === "number") state.freq = clamp(mem.freq, 0, 1000);
      if (Array.isArray(mem?.found)) mem.found.forEach((id) => state.found.add(String(id)));
      if (Array.isArray(mem?.history)) state.history = mem.history.slice(-240);
      if (typeof mem?.mute === "boolean") state.mute = mem.mute;
    } catch {
      // ignore
    }
  }

  function saveMem() {
    try {
      localStorage.setItem(
        MEM_KEY,
        JSON.stringify({
          freq: state.freq,
          found: [...state.found],
          history: state.history.slice(-240),
          mute: state.mute,
        }),
      );
    } catch {
      // ignore
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * DPR);
    canvas.height = Math.floor(state.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function setTune(v, source = "ui") {
    const next = clamp(Math.round(v), 0, 1000);
    if (next === state.freq) return;
    state.freq = next;
    if (elTune && elTune.value !== String(next)) elTune.value = String(next);
    if (source !== "anim") {
      state.history.push({ t: performance.now(), f: next });
      if (state.history.length > 240) state.history.shift();
    }
    saveMem();
  }

  function nearestStation(freq) {
    let best = null;
    let bestDist = Infinity;
    for (const s of stations) {
      const d = Math.abs(freq - s.f);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    if (!best) return { station: null, signal: 0, dist: 9999 };
    const signal = clamp(1 - bestDist / best.w, 0, 1);
    return { station: best, signal, dist: bestDist };
  }

  function ghostLines(strength) {
    const words = [
      "almost",
      "again",
      "here",
      "not",
      "yet",
      "wait",
      "hold",
      "listen",
      "close",
      "quiet",
      "static",
      "signal",
      "hands",
      "pocket",
      "glass",
      "stop",
      "water",
      "late",
    ];
    const now = performance.now();
    const recent = state.history.filter((h) => now - h.t < 16000);
    let drift = 0;
    if (recent.length > 6) {
      for (let i = 1; i < recent.length; i++) drift += Math.abs(recent[i].f - recent[i - 1].f);
      drift /= recent.length - 1;
    }
    const mood = drift > 7 ? "restless" : drift > 2.5 ? "searching" : "steady";

    const seed = Math.floor(now / 900) ^ (Math.floor(drift * 100) << 1);
    const a = choice(words, seed + 3);
    const b = choice(words, seed + 19);
    const c = choice(words, seed + 41);

    const head =
      mood === "restless"
        ? "You keep turning the dial like a worry stone."
        : mood === "searching"
          ? "You circle the same range and call it new."
          : "You stop. The noise learns your outline.";

    const tail = strength > 0.72 ? "It sounds like you." : "It wants to sound like you.";
    return [head, `Last few seconds: ${a} ${b} ${c}.`, tail];
  }

  function scramble(text, strength, seedBase) {
    const glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,:;!?/";
    if (strength >= 0.999) return text;
    let out = "";
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === " " || ch === "\n") {
        out += ch;
        continue;
      }
      const r = rand01(seedBase + i * 97 + Math.floor(state.t * 30) * 131);
      const keep = strength * strength;
      out += r < keep ? ch : glyphs[Math.floor(r * glyphs.length) % glyphs.length];
    }
    return out;
  }

  function fmtSig(signal) {
    if (signal > 0.86) return "locked";
    if (signal > 0.55) return "holding";
    if (signal > 0.2) return "searching";
    return "noise";
  }

  function renderFound() {
    if (!elFound) return;
    elFound.textContent = "";
    if (state.found.size === 0) {
      const pill = document.createElement("div");
      pill.className = "pill";
      pill.textContent = "Nothing yet";
      elFound.appendChild(pill);
      return;
    }
    const names = [...state.found]
      .map((id) => stations.find((s) => s.id === id)?.name || id.toUpperCase())
      .sort((a, b) => a.localeCompare(b));
    for (const n of names) {
      const pill = document.createElement("div");
      pill.className = "pill";
      pill.textContent = n;
      elFound.appendChild(pill);
    }
  }

  function ensureAudio() {
    if (audio || state.audioReady) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = new AC();
      const gain = ac.createGain();
      gain.gain.value = 0;
      gain.connect(ac.destination);

      const osc = ac.createOscillator();
      osc.type = "sine";
      osc.frequency.value = 160;

      const noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.25;
      const noise = ac.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;

      const filt = ac.createBiquadFilter();
      filt.type = "bandpass";
      filt.frequency.value = 800;
      filt.Q.value = 0.7;

      const mix = ac.createGain();
      mix.gain.value = 0.7;

      osc.connect(mix);
      noise.connect(filt);
      filt.connect(mix);
      mix.connect(gain);

      osc.start();
      noise.start();

      audio = { ac, gain, osc, filt, mix };
      state.audioReady = true;
      if (elStationHint) {
        elStationHint.textContent = state.mute
          ? "Audio is muted. Press M to unmute."
          : "Audio is on. Press M to mute.";
      }
    } catch {
      // ignore
    }
  }

  function updateAudio(station, signal) {
    if (!audio) return;
    const ac = audio.ac;
    const now = ac.currentTime;
    const active = !state.mute && signal > 0.02;

    const base = station ? station.tone : 140;
    const tone = base + (state.freq - (station?.f ?? 512)) * 0.35;
    const q = station ? lerp(0.6, 10, smoothstep(0.2, 0.9, signal)) : 0.8;
    const f0 = station ? lerp(220, 1900, smoothstep(0.05, 0.95, signal)) : 760;
    const nMix = station ? station.noise : 0.3;

    audio.osc.frequency.setTargetAtTime(clamp(tone, 40, 880), now, 0.03);
    audio.filt.frequency.setTargetAtTime(f0, now, 0.04);
    audio.filt.Q.setTargetAtTime(q, now, 0.04);
    audio.mix.gain.setTargetAtTime(lerp(0.5, 0.9, nMix), now, 0.06);

    const targetGain = active ? lerp(0.0, 0.09, signal * signal) : 0;
    audio.gain.gain.setTargetAtTime(targetGain, now, 0.05);
  }

  function drawCRT(station, signal) {
    const w = state.w;
    const h = state.h;

    const baseNoise = 0.26 + (1 - signal) * 0.55;

    const col = station ? station.color : [130, 190, 210];
    const glow = station ? lerp(0.05, 0.22, signal) : 0.06;

    ctx.fillStyle = `rgb(${Math.floor(col[0] * 0.06)},${Math.floor(col[1] * 0.08)},${Math.floor(col[2] * 0.1)})`;
    ctx.fillRect(0, 0, w, h);

    const grad = ctx.createRadialGradient(w * 0.45, h * 0.38, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    grad.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${glow})`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const tw = Math.max(120, Math.min(260, Math.floor(w / 7)));
    const th = Math.max(90, Math.min(180, Math.floor(h / 7)));
    if (tw !== noiseW || th !== noiseH) {
      noiseW = tw;
      noiseH = th;
      noiseCanvas.width = tw;
      noiseCanvas.height = th;
      noiseImg = noiseCtx.createImageData(tw, th);
    }

    noiseFrame++;
    if (noiseImg && noiseFrame % 2 === 0) {
      const d = noiseImg.data;
      const t0 = Math.floor(state.t * 120);
      for (let y = 0; y < th; y++) {
        for (let x = 0; x < tw; x++) {
          const i = (y * tw + x) * 4;
          const r = rand01((x + (y << 10) + (t0 << 18)) | 0);
          const v = Math.floor(255 * (0.25 + 0.75 * r));
          d[i + 0] = v;
          d[i + 1] = v;
          d[i + 2] = v;
          d[i + 3] = 255;
        }
      }
      noiseCtx.putImageData(noiseImg, 0, 0);
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = baseNoise * 0.42;
    ctx.drawImage(noiseCanvas, 0, 0, w, h);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.18 + (1 - signal) * 0.12;
    ctx.fillStyle = "rgba(0,0,0,1)";
    for (let y = 0; y < h; y += 2) ctx.fillRect(0, y, w, 1);
    ctx.restore();

    const cx = w * 0.5;
    const cy = h * 0.58;
    const ring = lerp(12, Math.min(w, h) * 0.28, smoothstep(0.1, 0.95, signal));
    ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${lerp(0.06, 0.22, signal)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, ring, 0, Math.PI * 2);
    ctx.stroke();

    if (station && station.isGhost) {
      ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${lerp(0.02, 0.16, signal)})`;
      ctx.lineWidth = 1;
      const now = performance.now();
      const recent = state.history.filter((h) => now - h.t < 16000);
      if (recent.length > 2) {
        ctx.beginPath();
        for (let i = 0; i < recent.length; i++) {
          const px = (i / (recent.length - 1)) * w;
          const py = lerp(h * 0.82, h * 0.24, recent[i].f / 1000);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }

    const vign = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.18, w * 0.5, h * 0.52, Math.max(w, h) * 0.78);
    vign.addColorStop(0, "rgba(0,0,0,0)");
    vign.addColorStop(1, "rgba(0,0,0,0.62)");
    ctx.fillStyle = vign;
    ctx.fillRect(0, 0, w, h);
  }

  function updateUI() {
    const { station, signal } = nearestStation(state.freq);

    if (elFreqNum) elFreqNum.textContent = String(state.freq).padStart(3, "0");
    if (elSig) elSig.textContent = fmtSig(signal);

    if (elStationName) elStationName.textContent = station && signal > 0.18 ? station.name : "No lock";

    if (station && signal > 0.22) {
      if (elStationHint) elStationHint.textContent = station.hint;
      if (signal > 0.78) {
        state.found.add(station.id);
        renderFound();
        saveMem();
      }
    } else {
      if (elStationHint) {
        elStationHint.textContent = state.audioReady
          ? state.mute
            ? "Audio is muted. Press M to unmute."
            : "Audio is on. Press M to mute."
          : "Click or tap once to enable audio (optional).";
      }
    }

    const baseSeed = (station?.f ?? 512) ^ state.freq ^ (Math.floor(state.t * 10) << 6);
    const lines = station
      ? station.isGhost
        ? ghostLines(signal)
        : station.lines
      : ["...", "A band of noise you have not named yet."];
    const text = lines.join("\n");
    const shown = scramble(text, smoothstep(0.08, 0.92, signal), baseSeed);
    if (elMsg) elMsg.textContent = shown;

    drawCRT(station, signal);
    updateAudio(station, signal);
  }

  function onKey(e) {
    if (e.key === "m" || e.key === "M") {
      state.mute = !state.mute;
      saveMem();
      updateUI();
      return;
    }

    const step = e.shiftKey ? 15 : 3;
    if (e.key === "ArrowLeft") setTune(state.freq - step);
    if (e.key === "ArrowRight") setTune(state.freq + step);
  }

  function onPointerDown() {
    state.lastUserGestureAt = performance.now();
    ensureAudio();
  }

  function loop(ts) {
    if (!loop.last) loop.last = ts;
    const dt = Math.min(0.05, (ts - loop.last) / 1000);
    loop.last = ts;
    state.t += dt;
    updateUI();
    requestAnimationFrame(loop);
  }

  loadMem();
  resize();
  if (elTune) elTune.value = String(state.freq);
  renderFound();
  updateUI();

  window.addEventListener("resize", resize);
  window.addEventListener("keydown", onKey, { passive: true });
  window.addEventListener("pointerdown", onPointerDown, { passive: true, once: false });
  if (elTune) elTune.addEventListener("input", () => setTune(Number(elTune.value)));

  requestAnimationFrame(loop);
})();

