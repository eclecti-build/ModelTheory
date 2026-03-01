(() => {
  "use strict";

  const stage = document.getElementById("stage");
  const audioBtn = document.getElementById("audioBtn");
  const clearBtn = document.getElementById("clearBtn");
  const seedBtn = document.getElementById("seedBtn");
  const statusEl = document.getElementById("status");
  const chipsEl = document.getElementById("chips");

  const NS = "http://www.w3.org/2000/svg";

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (t) => t * t * (3 - 2 * t);
  const rand = (seed) => {
    let s = seed >>> 0;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  };

  function setStatus(msg) {
    statusEl.textContent = msg;
  }

  function make(tag, attrs = {}) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function clearStage() {
    while (stage.firstChild) stage.removeChild(stage.firstChild);
  }

  function fmtHz(hz) {
    if (!Number.isFinite(hz)) return "";
    if (hz < 1000) return `${Math.round(hz)} Hz`;
    return `${(hz / 1000).toFixed(2)} kHz`;
  }

  function quantizeToScale(x01) {
    const scale = [0, 2, 4, 7, 9];
    const oct = Math.floor(clamp(x01, 0, 0.999999) * 4);
    const step = Math.floor(clamp(x01 * scale.length, 0, scale.length - 1));
    return 48 + oct * 12 + scale[step];
  }

  function midiToHz(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function catmullRomPath(points, tension = 0.5) {
    if (points.length < 2) return "";
    const pts = points;
    const last = pts.length - 1;

    const d = [];
    d.push(`M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`);

    for (let i = 0; i < last; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;

      const c1x = p1.x + ((p2.x - p0.x) * tension) / 6;
      const c1y = p1.y + ((p2.y - p0.y) * tension) / 6;
      const c2x = p2.x - ((p3.x - p1.x) * tension) / 6;
      const c2y = p2.y - ((p3.y - p1.y) * tension) / 6;

      d.push(
        `C ${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(
          2
        )} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
      );
    }
    return d.join(" ");
  }

  function build(seed) {
    clearStage();

    const r = rand(seed);
    const w = Math.max(1, stage.clientWidth);
    const h = Math.max(1, stage.clientHeight);

    stage.setAttribute("viewBox", `0 0 ${w} ${h}`);
    stage.setAttribute("preserveAspectRatio", "none");

    const defs = make("defs");

    const f = make("filter", {
      id: "softWarp",
      x: "-20%",
      y: "-20%",
      width: "140%",
      height: "140%",
      filterUnits: "objectBoundingBox",
    });
    const turb = make("feTurbulence", {
      type: "fractalNoise",
      baseFrequency: "0.012 0.02",
      numOctaves: "2",
      seed: Math.floor(r() * 9999),
      result: "noise",
    });
    const disp = make("feDisplacementMap", {
      in: "SourceGraphic",
      in2: "noise",
      scale: "14",
      xChannelSelector: "R",
      yChannelSelector: "G",
      result: "warped",
    });
    const blur = make("feGaussianBlur", { in: "warped", stdDeviation: "0.6" });
    f.appendChild(turb);
    f.appendChild(disp);
    f.appendChild(blur);
    defs.appendChild(f);

    const gradA = make("linearGradient", {
      id: "gradA",
      x1: "0%",
      y1: "0%",
      x2: "100%",
      y2: "100%",
    });
    const stopsA = [
      ["0%", `hsla(${Math.floor(330 + r() * 30)}, 78%, 64%, 0.9)`],
      ["45%", `hsla(${Math.floor(210 + r() * 40)}, 80%, 60%, 0.88)`],
      ["100%", `hsla(${Math.floor(95 + r() * 25)}, 70%, 58%, 0.88)`],
    ];
    for (const [off, col] of stopsA) gradA.appendChild(make("stop", { offset: off, "stop-color": col }));
    defs.appendChild(gradA);

    const gradB = make("linearGradient", {
      id: "gradB",
      x1: "100%",
      y1: "0%",
      x2: "0%",
      y2: "100%",
    });
    const stopsB = [
      ["0%", `hsla(${Math.floor(25 + r() * 20)}, 88%, 60%, 0.85)`],
      ["55%", `hsla(${Math.floor(275 + r() * 30)}, 76%, 66%, 0.78)`],
      ["100%", `hsla(${Math.floor(170 + r() * 35)}, 78%, 60%, 0.78)`],
    ];
    for (const [off, col] of stopsB) gradB.appendChild(make("stop", { offset: off, "stop-color": col }));
    defs.appendChild(gradB);

    stage.appendChild(defs);

    const base = make("rect", {
      x: 0,
      y: 0,
      width: w,
      height: h,
      fill: "rgba(255,255,255,0.0)",
    });
    stage.appendChild(base);

    const weaveGroup = make("g", { filter: "url(#softWarp)" });
    stage.appendChild(weaveGroup);

    const glints = make("g", { opacity: "0.9" });
    stage.appendChild(glints);

    const ribbonCount = Math.round(7 + r() * 4);
    const ribbons = [];
    for (let i = 0; i < ribbonCount; i++) {
      const path = make("path", {
        fill: "none",
        stroke: i % 2 ? "url(#gradA)" : "url(#gradB)",
        "stroke-width": (3 + r() * 7).toFixed(2),
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: (0.18 + r() * 0.22).toFixed(3),
      });
      weaveGroup.appendChild(path);
      ribbons.push({
        path,
        a: 0.6 + r() * 2.2,
        b: 0.6 + r() * 2.2,
        c: 0.6 + r() * 2.2,
        phase: r() * Math.PI * 2,
        drift: (r() * 2 - 1) * 0.0008,
        weight: 0.2 + r() * 0.9,
      });
    }

    const glintCount = 26;
    const glintDots = [];
    for (let i = 0; i < glintCount; i++) {
      const cx = r() * w;
      const cy = r() * h;
      const rad = 1.5 + r() * 4.2;
      const dot = make("circle", {
        cx: cx.toFixed(2),
        cy: cy.toFixed(2),
        r: rad.toFixed(2),
        fill: `hsla(${Math.floor(r() * 360)}, 85%, 72%, 0.28)`,
      });
      glints.appendChild(dot);
      glintDots.push({ dot, cx, cy, rad, t: r() * 10 });
    }

    let t0 = performance.now();
    let t = 0;

    const pointer = {
      x: w * 0.52,
      y: h * 0.45,
      tx: w * 0.52,
      ty: h * 0.45,
      down: false,
      pressure: 0,
    };

    const sparks = [];
    function addSpark(x, y, strength) {
      const k = 10 + Math.floor(strength * 18);
      for (let i = 0; i < k; i++) {
        const a = (Math.PI * 2 * i) / k + (r() - 0.5) * 0.3;
        const sp = 40 + r() * 260;
        sparks.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 0,
          ttl: 0.7 + r() * 0.9,
          hue: Math.floor(20 + r() * 330),
          size: 1.2 + r() * 2.6,
        });
      }
    }

    const sparkGroup = make("g");
    stage.appendChild(sparkGroup);

    function paintSparks(dt) {
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        if (s.life > s.ttl) {
          sparks.splice(i, 1);
          continue;
        }
        const p = s.life / s.ttl;
        const ease = 1 - (1 - p) * (1 - p);
        const x = s.x + s.vx * ease * 0.018;
        const y = s.y + s.vy * ease * 0.018;
        s._x = x;
        s._y = y;
        s._a = (1 - p) * 0.55;
      }

      while (sparkGroup.firstChild) sparkGroup.removeChild(sparkGroup.firstChild);
      const maxDraw = Math.min(220, sparks.length);
      for (let i = 0; i < maxDraw; i++) {
        const s = sparks[sparks.length - 1 - i];
        const c = make("circle", {
          cx: s._x.toFixed(2),
          cy: s._y.toFixed(2),
          r: (s.size * (0.6 + 0.7 * (1 - s.life / s.ttl))).toFixed(2),
          fill: `hsla(${s.hue}, 90%, 70%, ${s._a.toFixed(3)})`,
        });
        sparkGroup.appendChild(c);
      }
    }

    function step(now) {
      const dt = Math.min(0.05, (now - t0) / 1000);
      t0 = now;
      t += dt;

      const relax = 1 - Math.pow(0.0008, dt);
      pointer.x = lerp(pointer.x, pointer.tx, relax);
      pointer.y = lerp(pointer.y, pointer.ty, relax);
      pointer.pressure = lerp(
        pointer.pressure,
        pointer.down ? 1 : 0,
        1 - Math.pow(0.0012, dt)
      );

      for (const g of glintDots) {
        g.t += dt;
        const wob = 0.6 + 0.45 * Math.sin(g.t * 0.6 + g.cx * 0.004);
        g.dot.setAttribute("r", (g.rad * wob).toFixed(2));
      }

      const px = pointer.x / w;
      const py = pointer.y / h;
      const focus = 0.45 + 0.55 * pointer.pressure;

      for (let i = 0; i < ribbons.length; i++) {
        const rb = ribbons[i];
        rb.phase += rb.drift * (1 + 2.2 * pointer.pressure);

        const pts = [];
        const n = 110;
        for (let j = 0; j < n; j++) {
          const u = j / (n - 1);
          const uu = smoothstep(u);

          const fx = Math.sin((uu * Math.PI * 2) * rb.a + rb.phase);
          const fy = Math.cos((uu * Math.PI * 2) * rb.b + rb.phase * 0.93);
          const fz = Math.sin((uu * Math.PI * 2) * rb.c + rb.phase * 1.11);

          const bend = 0.16 + 0.44 * rb.weight;
          const twist = 0.08 + 0.18 * rb.weight;

          const cx = w * (0.5 + 0.44 * fx * bend + 0.06 * fz);
          const cy = h * (0.5 + 0.38 * fy * bend - 0.05 * fz);

          const ax = (px - 0.5) * w * (0.18 + 0.34 * focus) * Math.sin(uu * Math.PI);
          const ay = (py - 0.5) * h * (0.18 + 0.34 * focus) * Math.sin(uu * Math.PI);

          const spin = Math.sin(uu * Math.PI * 2 + rb.phase * 0.7);
          const sx = spin * w * twist * (0.05 + 0.35 * pointer.pressure);
          const sy = -spin * h * twist * (0.05 + 0.35 * pointer.pressure);

          pts.push({
            x: cx + ax + sx,
            y: cy + ay + sy,
          });
        }

        rb.path.setAttribute("d", catmullRomPath(pts, 0.86));
        const baseOp = 0.14 + 0.18 * rb.weight;
        const extra = 0.22 * pointer.pressure * (i % 2 ? 0.9 : 0.7);
        rb.path.setAttribute("opacity", (baseOp + extra).toFixed(3));
        rb.path.setAttribute(
          "stroke-width",
          (2.2 + 8.2 * rb.weight + 3.5 * pointer.pressure).toFixed(2)
        );
      }

      paintSparks(dt);
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);

    function clientToLocal(evt) {
      const rect = stage.getBoundingClientRect();
      const x = ((evt.clientX - rect.left) / rect.width) * w;
      const y = ((evt.clientY - rect.top) / rect.height) * h;
      return { x: clamp(x, 0, w), y: clamp(y, 0, h) };
    }

    stage.addEventListener("pointermove", (e) => {
      const p = clientToLocal(e);
      pointer.tx = p.x;
      pointer.ty = p.y;
      if (audioState.enabled) audioState.updateFromPointer(p.x / w, p.y / h, pointer.pressure);
    });

    stage.addEventListener("pointerdown", (e) => {
      stage.setPointerCapture(e.pointerId);
      pointer.down = true;
      const p = clientToLocal(e);
      pointer.tx = p.x;
      pointer.ty = p.y;
      addSpark(p.x, p.y, 0.9);
      if (audioState.enabled) audioState.pluck(p.x / w, p.y / h);
    });

    stage.addEventListener("pointerup", (e) => {
      pointer.down = false;
      if (audioState.enabled) audioState.release();
      try { stage.releasePointerCapture(e.pointerId); } catch {}
    });

    stage.addEventListener("pointercancel", () => {
      pointer.down = false;
      if (audioState.enabled) audioState.release();
    });

    return {
      seed,
      setPointer: (x01, y01) => {
        pointer.tx = x01 * w;
        pointer.ty = y01 * h;
      },
      ping: () => addSpark(pointer.x, pointer.y, 0.6),
      clearSparks: () => {
        sparks.length = 0;
        while (sparkGroup.firstChild) sparkGroup.removeChild(sparkGroup.firstChild);
      },
    };
  }

  const audioState = (() => {
    let ctx = null;
    let master = null;
    let filter = null;
    let mix = null;
    let oscs = [];
    let g = [];
    let enabled = false;
    let baseHz = 220;

    const ratios = [1, 5 / 4, 3 / 2, 2, 9 / 8];

    function supports() {
      return !!(window.AudioContext || window.webkitAudioContext);
    }

    function ensure() {
      if (!supports()) return false;
      if (ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();

      master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);

      filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1200;
      filter.Q.value = 0.5;

      mix = ctx.createGain();
      mix.gain.value = 0.75;
      mix.connect(filter);
      filter.connect(master);

      oscs = [];
      g = [];
      for (let i = 0; i < ratios.length; i++) {
        const o = ctx.createOscillator();
        const gg = ctx.createGain();
        o.type = i === 0 ? "sine" : i === 2 ? "triangle" : "sine";
        gg.gain.value = 0.0;
        o.connect(gg);
        gg.connect(mix);
        o.start();
        oscs.push(o);
        g.push(gg);
      }

      return true;
    }

    function setOn(on) {
      enabled = !!on;
      if (!enabled) {
        if (master && ctx) {
          const t = ctx.currentTime;
          master.gain.cancelScheduledValues(t);
          master.gain.setTargetAtTime(0.0, t, 0.03);
        }
        return;
      }
      if (!ensure()) return;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(0.18, t, 0.06);
    }

    function setBaseFromX(x01) {
      const midi = quantizeToScale(x01);
      baseHz = midiToHz(midi);
      if (!ctx) return;
      const t = ctx.currentTime;
      for (let i = 0; i < oscs.length; i++) {
        const target = baseHz * ratios[i];
        oscs[i].frequency.cancelScheduledValues(t);
        oscs[i].frequency.setTargetAtTime(target, t, 0.03);
      }
    }

    function updateFromPointer(x01, y01, pressure01) {
      if (!enabled || !ctx) return;
      setBaseFromX(x01);
      const t = ctx.currentTime;
      const bright = clamp(0.15 + 0.85 * pressure01, 0, 1);
      const cutoff = lerp(650, 5200, clamp(1 - y01 * 0.95, 0, 1)) * lerp(0.9, 1.35, bright);
      filter.frequency.setTargetAtTime(cutoff, t, 0.04);
      filter.Q.setTargetAtTime(lerp(0.35, 1.2, bright), t, 0.06);

      const width = 0.6 + 0.4 * Math.sin((x01 + y01) * Math.PI * 2);
      mix.gain.setTargetAtTime(lerp(0.62, 0.9, width), t, 0.07);
    }

    function pluck(x01, y01) {
      if (!enabled || !ctx) return;
      setBaseFromX(x01);

      const t = ctx.currentTime;
      const v = clamp(0.12 + 0.24 * (1 - y01), 0.08, 0.32);

      for (let i = 0; i < g.length; i++) {
        const gg = g[i];
        const amp = v * (i === 0 ? 1 : i === 3 ? 0.5 : 0.65);
        gg.gain.cancelScheduledValues(t);
        gg.gain.setValueAtTime(gg.gain.value, t);
        gg.gain.linearRampToValueAtTime(amp, t + 0.02);
        gg.gain.linearRampToValueAtTime(amp * 0.55, t + 0.18);
      }
    }

    function release() {
      if (!enabled || !ctx) return;
      const t = ctx.currentTime;
      for (let i = 0; i < g.length; i++) {
        const gg = g[i];
        gg.gain.cancelScheduledValues(t);
        gg.gain.setValueAtTime(gg.gain.value, t);
        gg.gain.setTargetAtTime(0.0, t, 0.12);
      }
    }

    function stopAll() {
      enabled = false;
      if (ctx && master) {
        const t = ctx.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setTargetAtTime(0.0, t, 0.02);
      }
    }

    return {
      get enabled() {
        return enabled;
      },
      get supported() {
        return supports();
      },
      enable: () => setOn(true),
      disable: () => setOn(false),
      updateFromPointer,
      pluck,
      release,
      stopAll,
      getInfo: () => {
        return { baseHz };
      },
    };
  })();

  function setChips(items) {
    chipsEl.innerHTML = "";
    for (const it of items) {
      const d = document.createElement("div");
      d.className = "chip";
      d.textContent = it;
      chipsEl.appendChild(d);
    }
  }

  let seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  let world = null;

  function rebuild(newSeed) {
    seed = newSeed >>> 0;
    world = build(seed);
    world.setPointer(0.56, 0.45);
    world.ping();
    setStatus("Woven.");
  }

  function toggleAudio() {
    if (!audioState.supported) {
      setStatus("Sound is not supported in this browser.");
      return;
    }

    if (!audioState.enabled) {
      audioState.enable();
      audioBtn.textContent = "Sound: on";
      setStatus("Sound on. Tap and hold to brighten.");
    } else {
      audioState.disable();
      audioBtn.textContent = "Sound: off";
      setStatus("Sound off.");
    }
  }

  function clearVisual() {
    if (world) world.clearSparks();
    setStatus("Cleared.");
  }

  audioBtn.addEventListener("click", () => {
    toggleAudio();
    if (world) world.ping();
  });
  clearBtn.addEventListener("click", () => clearVisual());
  seedBtn.addEventListener("click", () => rebuild(((Date.now() * 2654435761) ^ (Math.random() * 1e9)) >>> 0));

  window.addEventListener("blur", () => {
    audioState.release();
  });

  window.addEventListener("resize", () => rebuild(seed));

  rebuild(seed);

  if (!audioState.supported) {
    audioBtn.disabled = true;
    audioBtn.textContent = "Sound: unavailable";
    setStatus("This browser blocks the audio engine.");
  } else {
    setChips(["SVG", "touch", "sound optional"]);
    const info = audioState.getInfo();
    setChips(["SVG weave", "touch", `base ${fmtHz(info.baseHz)}`]);
    setStatus("Ready.");
  }
})();
