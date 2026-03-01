(() => {
  "use strict";

  const svg = document.getElementById("loom");
  const ribbonsG = document.getElementById("ribbons");
  const soundBtn = document.getElementById("soundBtn");
  const statusEl = document.getElementById("status");

  if (!svg || !ribbonsG || !soundBtn || !statusEl) return;

  const VIEW_W = 1000;
  const VIEW_H = 700;
  const RIBBON_COUNT = 46;

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function hash01(n) {
    const x = Math.sin(n * 999.123 + 0.123) * 43758.5453;
    return x - Math.floor(x);
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function noise1D(x) {
    const i0 = Math.floor(x);
    const f = x - i0;
    const a = hash01(i0);
    const b = hash01(i0 + 1);
    return lerp(a, b, smoothstep(f));
  }

  function gaussian(d, sigma) {
    const s2 = sigma * sigma;
    return Math.exp(-(d * d) / (2 * s2));
  }

  const state = {
    pointer: { x: 0.5, y: 0.5, down: false, active: false },
    t0: performance.now(),
    last: performance.now(),
  };

  const ribbons = [];
  const svgns = "http://www.w3.org/2000/svg";

  for (let i = 0; i < RIBBON_COUNT; i++) {
    const p = document.createElementNS(svgns, "path");
    const y = (i + 0.5) / RIBBON_COUNT;
    const hue = lerp(26, 220, y);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", `hsla(${hue}, 74%, 42%, 0.28)`);
    p.setAttribute("stroke-width", `${lerp(0.9, 2.4, 1 - Math.abs(y - 0.5) * 2)}`);
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    p.style.mixBlendMode = "multiply";
    ribbonsG.appendChild(p);

    ribbons.push({
      el: p,
      y,
      seed: hash01(i * 91.7 + 7.1) * 1000,
      drift: lerp(-1, 1, hash01(i * 17.3 + 1.9)),
    });
  }

  function pointerToSvgNorm(ev) {
    const r = svg.getBoundingClientRect();
    const x = (ev.clientX - r.left) / Math.max(1, r.width);
    const y = (ev.clientY - r.top) / Math.max(1, r.height);
    state.pointer.x = clamp01(x);
    state.pointer.y = clamp01(y);
  }

  svg.addEventListener("pointermove", (ev) => {
    state.pointer.active = true;
    pointerToSvgNorm(ev);
  });

  svg.addEventListener("pointerleave", () => {
    state.pointer.active = false;
  });

  svg.addEventListener("pointerdown", (ev) => {
    state.pointer.down = true;
    state.pointer.active = true;
    pointerToSvgNorm(ev);
  });

  window.addEventListener(
    "pointerup",
    () => {
      state.pointer.down = false;
    },
    { passive: true }
  );

  const audio = (() => {
    const a = {
      ctx: null,
      gain: null,
      filter: null,
      oscA: null,
      oscB: null,
      oscC: null,
      lfo: null,
      lfoGain: null,
      enabled: false,
      supported: true,
    };

    function setStatus(text) {
      statusEl.textContent = text;
    }

    async function ensure() {
      if (a.ctx) return true;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        a.supported = false;
        setStatus("Audio is not supported here.");
        return false;
      }

      a.ctx = new AudioCtx();

      a.gain = a.ctx.createGain();
      a.gain.gain.value = 0.0;

      a.filter = a.ctx.createBiquadFilter();
      a.filter.type = "lowpass";
      a.filter.frequency.value = 1600;
      a.filter.Q.value = 0.6;

      a.oscA = a.ctx.createOscillator();
      a.oscA.type = "sine";

      a.oscB = a.ctx.createOscillator();
      a.oscB.type = "triangle";

      a.oscC = a.ctx.createOscillator();
      a.oscC.type = "sine";

      a.lfo = a.ctx.createOscillator();
      a.lfo.type = "sine";
      a.lfo.frequency.value = 4.5;

      a.lfoGain = a.ctx.createGain();
      a.lfoGain.gain.value = 9;

      a.lfo.connect(a.lfoGain);
      a.lfoGain.connect(a.oscA.frequency);
      a.lfoGain.connect(a.oscB.frequency);

      a.oscA.connect(a.filter);
      a.oscB.connect(a.filter);
      a.oscC.connect(a.filter);
      a.filter.connect(a.gain);
      a.gain.connect(a.ctx.destination);

      a.oscA.start();
      a.oscB.start();
      a.oscC.start();
      a.lfo.start();

      setStatus("Audio ready. Move, then adjust with sound on.");
      return true;
    }

    function setEnabled(on) {
      a.enabled = !!on;
      if (!a.ctx || !a.gain) return;
      const now = a.ctx.currentTime;
      a.gain.gain.cancelScheduledValues(now);
      a.gain.gain.setValueAtTime(a.gain.gain.value, now);
      a.gain.gain.linearRampToValueAtTime(on ? 0.14 : 0.0, now + 0.08);
      soundBtn.textContent = `Sound: ${on ? "on" : "off"}`;
      if (on) {
        setStatus("Sound is on. Space toggles. Move to shape it.");
      } else {
        setStatus("Sound is off. Space toggles, or click the button.");
      }
    }

    async function toggle() {
      if (!a.supported) return;
      const ok = await ensure();
      if (!ok) return;
      if (a.ctx.state === "suspended") {
        try {
          await a.ctx.resume();
        } catch {
          setStatus("Audio could not start. Try clicking again.");
          return;
        }
      }
      setEnabled(!a.enabled);
    }

    function updateFromPointer(px, py, intensity) {
      if (!a.ctx || !a.enabled || !a.filter || !a.oscA || !a.oscB || !a.oscC) return;
      const x = clamp01(px);
      const y = clamp01(py);

      const base = lerp(90, 520, x);
      const spread = lerp(0.8, 1.35, 1 - y);
      const tilt = lerp(-8, 8, noise1D((x + y) * 6.2));

      const now = a.ctx.currentTime;
      const t = 0.06;

      a.oscA.frequency.setTargetAtTime(base, now, t);
      a.oscB.frequency.setTargetAtTime(base * (1.01 * spread), now, t);
      a.oscC.frequency.setTargetAtTime(base * 0.5, now, t);

      a.oscB.detune.setTargetAtTime(tilt, now, t);
      a.oscC.detune.setTargetAtTime(-tilt * 0.75, now, t);

      const cutoff = lerp(500, 6200, 1 - y);
      a.filter.frequency.setTargetAtTime(cutoff, now, t);

      const level = lerp(0.07, 0.16, intensity);
      a.gain.gain.setTargetAtTime(level, now, 0.08);
    }

    return { toggle, updateFromPointer, setEnabled, ensure };
  })();

  function buildPath(r, tSec) {
    const px = state.pointer.x;
    const py = state.pointer.y;
    const active = state.pointer.active ? 1 : 0;
    const down = state.pointer.down ? 1 : 0;

    const y0 = r.y;

    const drift = r.drift * 0.07;
    const slow = tSec * 0.22;
    const fast = tSec * 0.85;

    const edge = Math.min(y0, 1 - y0);
    const edgeSoft = smoothstep(clamp01(edge * 2.6));
    const breath = Math.sin(fast + r.seed * 0.01) * 0.35 + Math.sin(slow * 0.7 + r.seed) * 0.18;

    const n = noise1D(r.seed * 0.02 + slow * 0.8 + y0 * 7.2);
    const n2 = noise1D(r.seed * 0.02 + slow * 0.8 + 20 + y0 * 11.2);

    const centerPull = gaussian(y0 - py, 0.12 + 0.06 * (1 - edgeSoft));
    const touch = active * (0.45 + 0.8 * down) * centerPull;

    const baseAmp = lerp(9, 42, edgeSoft);
    const amp = baseAmp * (0.65 + 0.65 * touch);

    const wobble = (breath + (n - 0.5) * 1.6) * amp;
    const bend = (px - 0.5) * 64 * touch + drift * 22;
    const lift = (py - 0.5) * -38 * touch;

    const yStart = (y0 * VIEW_H) + wobble * 0.3;
    const yEnd = (y0 * VIEW_H) + wobble * 0.3 + bend * 0.08;

    const x0 = -40;
    const x3 = VIEW_W + 40;

    const x1 = VIEW_W * 0.32 + bend * 0.45;
    const x2 = VIEW_W * 0.68 + bend * 0.45;

    const y1 =
      y0 * VIEW_H +
      wobble * 0.9 +
      lift +
      (n2 - 0.5) * amp * 0.85 +
      Math.sin(fast * 1.15 + r.seed * 0.3) * 8;

    const y2 =
      y0 * VIEW_H -
      wobble * 0.9 +
      lift -
      (n2 - 0.5) * amp * 0.65 +
      Math.sin(fast * 1.05 + r.seed * 0.4) * 6;

    return {
      d: `M ${x0.toFixed(2)} ${yStart.toFixed(2)} C ${x1.toFixed(2)} ${y1.toFixed(
        2
      )}, ${x2.toFixed(2)} ${y2.toFixed(2)}, ${x3.toFixed(2)} ${yEnd.toFixed(2)}`,
      intensity: clamp01(touch),
    };
  }

  function tick(now) {
    const tSec = (now - state.t0) / 1000;
    state.last = now;

    let maxIntensity = 0;
    for (const r of ribbons) {
      const { d, intensity } = buildPath(r, tSec);
      r.el.setAttribute("d", d);
      maxIntensity = Math.max(maxIntensity, intensity);
      const alpha = lerp(0.14, 0.34, intensity);
      const sw = parseFloat(r.el.getAttribute("stroke-width") || "1.6");
      r.el.setAttribute("stroke-opacity", alpha.toFixed(3));
      r.el.setAttribute("stroke-width", (sw * lerp(0.95, 1.22, intensity)).toFixed(3));
    }

    audio.updateFromPointer(state.pointer.x, state.pointer.y, maxIntensity);
    requestAnimationFrame(tick);
  }

  function tryToggleFromGesture() {
    audio.toggle().catch(() => {});
  }

  soundBtn.addEventListener("click", () => {
    tryToggleFromGesture();
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.code === "Space") {
      ev.preventDefault();
      tryToggleFromGesture();
    }
  });

  requestAnimationFrame(tick);
})();

