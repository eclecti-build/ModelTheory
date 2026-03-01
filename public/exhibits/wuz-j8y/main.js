const VB_W = 1000;
const VB_H = 700;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hsl(h, s, l, a = 1) {
  const hh = ((h % 360) + 360) % 360;
  return `hsla(${hh} ${clamp(s, 0, 100)}% ${clamp(l, 0, 100)}% / ${clamp(
    a,
    0,
    1,
  )})`;
}

function nowMs() {
  return performance.now();
}

function fmt(n) {
  return (Math.round(n * 10) / 10).toString();
}

function pathForRibbon(r, t) {
  const pts = Math.max(60, Math.min(260, r.points | 0));
  const phase = r.phase || 0;
  const twist = r.twist || 0;

  const fx = clamp(r.fx || 3, 1, 12);
  const fy = clamp(r.fy || 2, 1, 12);
  const ax = clamp(r.ax || 180, 20, 600);
  const ay = clamp(r.ay || 120, 20, 600);

  const cx = r.cx || 500;
  const cy = r.cy || 350;

  const bendX = clamp(r.bendX || 0, -1.2, 1.2);
  const bendY = clamp(r.bendY || 0, -1.2, 1.2);

  const wobbleA = 0.12 + 0.08 * Math.sin(t * 0.00023 + twist);
  const wobbleB = 0.10 + 0.06 * Math.cos(t * 0.00019 + twist * 1.7);

  let d = "";
  for (let i = 0; i < pts; i++) {
    const u = i / (pts - 1);
    const ang = u * Math.PI * 2;

    const bendU = u - 0.5;
    const bend = bendU * bendU * bendU;

    const x =
      cx +
      ax *
        (Math.sin(fx * ang + phase + 0.7 * Math.sin(t * 0.00031 + twist)) +
          wobbleA * Math.sin((fx + 1) * ang - phase * 0.55)) +
      bendX * bend * 520;

    const y =
      cy +
      ay *
        (Math.cos(fy * ang + phase * 1.1 + 0.6 * Math.cos(t * 0.00027 + twist)) +
          wobbleB * Math.sin((fy + 2) * ang + phase * 0.6)) +
      bendY * bend * 420;

    if (i === 0) d += `M ${fmt(x)} ${fmt(y)}`;
    else d += ` L ${fmt(x)} ${fmt(y)}`;
  }
  return d;
}

function makeSvgEl(tag) {
  return document.createElementNS("http://www.w3.org/2000/svg", tag);
}

function toast(el, msg) {
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  window.clearTimeout(toast._t);
  toast._t = window.setTimeout(() => el.classList.remove("show"), 1200);
}

class AudioBloom {
  constructor({ meterFill, toastEl }) {
    this.meterFill = meterFill;
    this.toastEl = toastEl;
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this.muted = true;
    this.voices = new Map();
    this._meterBuf = null;
  }

  async ensureStarted() {
    if (this.ctx) return;

    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      toast(this.toastEl, "No audio support here.");
      return;
    }

    const ctx = new Ctx({ latencyHint: "interactive" });
    await ctx.resume().catch(() => {});

    const master = ctx.createGain();
    master.gain.value = 0.0001;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -24;
    comp.knee.value = 24;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.18;

    const convolver = ctx.createConvolver();
    convolver.buffer = this._makeImpulse(ctx, 1.2, 2.5);

    const wet = ctx.createGain();
    wet.gain.value = 0.16;
    const dry = ctx.createGain();
    dry.gain.value = 0.92;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;

    master.connect(comp);
    comp.connect(dry);
    comp.connect(convolver);
    convolver.connect(wet);
    dry.connect(analyser);
    wet.connect(analyser);
    analyser.connect(ctx.destination);

    this.ctx = ctx;
    this.master = master;
    this.analyser = analyser;
    this._meterBuf = new Uint8Array(analyser.frequencyBinCount);
    this.muted = false;
    master.gain.setTargetAtTime(0.65, ctx.currentTime, 0.02);
  }

  _makeImpulse(ctx, seconds, decay) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return buf;
  }

  setMuted(m) {
    this.muted = !!m;
    if (!this.ctx || !this.master) return;
    const target = this.muted ? 0.0001 : 0.65;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  clear() {
    for (const v of this.voices.values()) v.stop();
    this.voices.clear();
  }

  ensureVoice(ribbon) {
    if (!this.ctx || !this.master) return;
    if (this.voices.has(ribbon.id)) return;
    const v = new Voice(this.ctx, this.master, ribbon);
    this.voices.set(ribbon.id, v);
  }

  removeVoice(id) {
    const v = this.voices.get(id);
    if (!v) return;
    v.stop();
    this.voices.delete(id);
  }

  update(ribbons, field) {
    if (!this.ctx || !this.master) return;
    for (const r of ribbons) this.ensureVoice(r);

    for (const v of this.voices.values()) {
      const r = ribbons.find((x) => x.id === v.id);
      if (!r) continue;
      v.update(r, field);
    }

    if (this.analyser && this._meterBuf && this.meterFill) {
      this.analyser.getByteFrequencyData(this._meterBuf);
      let sum = 0;
      for (let i = 0; i < this._meterBuf.length; i++) sum += this._meterBuf[i];
      const avg = sum / this._meterBuf.length / 255;
      const pct = clamp(avg * 160, 0, 100);
      this.meterFill.style.width = `${pct.toFixed(1)}%`;
    }
  }
}

class Voice {
  constructor(ctx, master, ribbon) {
    this.id = ribbon.id;
    this.ctx = ctx;
    this.master = master;

    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 5.2 + Math.random() * 1.5;

    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 6 + Math.random() * 10;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.6;

    const amp = ctx.createGain();
    amp.gain.value = 0.0001;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(amp);
    amp.connect(master);

    this.osc1 = osc1;
    this.osc2 = osc2;
    this.filter = filter;
    this.amp = amp;
    this.lfo = lfo;

    const t0 = ctx.currentTime;
    osc1.frequency.setValueAtTime(220, t0);
    osc2.frequency.setValueAtTime(330, t0);
    osc2.detune.setValueAtTime((Math.random() * 2 - 1) * 6, t0);

    osc1.start();
    osc2.start();
    lfo.start();
  }

  update(r, field) {
    const ctx = this.ctx;
    const t = ctx.currentTime;

    const nx = clamp(r.cx / VB_W, 0, 1);
    const ny = clamp(r.cy / VB_H, 0, 1);

    const base = 80 + (1 - ny) * 620;
    const spread = 0.75 + nx * 0.45;
    const bend = Math.hypot(field.bendX, field.bendY);

    const f1 = base * (1 + 0.12 * bend);
    const f2 = base * (1.5 + 0.35 * spread);

    const intensity = clamp(0.12 + 0.75 * field.energy + 0.35 * r.weight, 0, 1);
    const cutoff = 520 + intensity * 4200;

    this.osc1.frequency.setTargetAtTime(f1, t, 0.04);
    this.osc2.frequency.setTargetAtTime(f2, t, 0.05);
    this.filter.frequency.setTargetAtTime(cutoff, t, 0.06);
    this.amp.gain.setTargetAtTime(0.0001 + intensity * 0.085, t, 0.05);
  }

  stop() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    this.amp.gain.setTargetAtTime(0.0001, t, 0.03);
    const stopAt = t + 0.18;
    for (const o of [this.osc1, this.osc2, this.lfo]) {
      try {
        o.stop(stopAt);
      } catch {
        // ignore
      }
    }
  }
}

class RibbonField {
  constructor() {
    this.x = VB_W * 0.5;
    this.y = VB_H * 0.5;
    this.energy = 0;
    this.bendX = 0;
    this.bendY = 0;
    this.hold = 0;
    this._lastT = nowMs();
  }

  updateFromPointers(ptrs) {
    const t = nowMs();
    const dt = Math.max(1, t - this._lastT);
    this._lastT = t;

    const list = Array.from(ptrs.values());
    if (list.length === 0) {
      this.energy = lerp(this.energy, 0, 0.08);
      this.bendX = lerp(this.bendX, 0, 0.06);
      this.bendY = lerp(this.bendY, 0, 0.06);
      this.hold = lerp(this.hold, 0, 0.06);
      return;
    }

    if (list.length === 1) {
      const p = list[0];
      const dx = p.x - p.px;
      const dy = p.y - p.py;
      const sp = Math.hypot(dx, dy) / dt;

      this.x = lerp(this.x, p.x, 0.25);
      this.y = lerp(this.y, p.y, 0.25);
      this.energy = lerp(this.energy, clamp(sp * 1.5, 0, 1), 0.18);
      this.bendX = lerp(this.bendX, clamp(dx / 140, -1, 1), 0.12);
      this.bendY = lerp(this.bendY, clamp(dy / 140, -1, 1), 0.12);
      const held = clamp((t - p.downT) / 1200, 0, 1);
      this.hold = lerp(this.hold, held, 0.16);
      return;
    }

    const p1 = list[0];
    const p2 = list[1];

    const mx = (p1.x + p2.x) * 0.5;
    const my = (p1.y + p2.y) * 0.5;

    const vx = p2.x - p1.x;
    const vy = p2.y - p1.y;
    const dist = Math.hypot(vx, vy);
    const s = clamp(dist / 360, 0, 1);
    const ang = Math.atan2(vy, vx);

    this.x = lerp(this.x, mx, 0.22);
    this.y = lerp(this.y, my, 0.22);
    this.bendX = lerp(this.bendX, Math.cos(ang) * s, 0.14);
    this.bendY = lerp(this.bendY, Math.sin(ang) * s, 0.14);

    const sp1 = Math.hypot(p1.x - p1.px, p1.y - p1.py) / dt;
    const sp2 = Math.hypot(p2.x - p2.px, p2.y - p2.py) / dt;
    this.energy = lerp(this.energy, clamp((sp1 + sp2) * 1.2, 0, 1), 0.18);
    const held = clamp(Math.min(t - p1.downT, t - p2.downT) / 1100, 0, 1);
    this.hold = lerp(this.hold, held, 0.16);
  }
}

class RibbonManager {
  constructor(groupEl) {
    this.groupEl = groupEl;
    this.ribbons = [];
    this._nextId = 1;
  }

  add(seed) {
    const id = `r${this._nextId++}`;
    const r = {
      id,
      cx: seed?.cx ?? VB_W * 0.5,
      cy: seed?.cy ?? VB_H * 0.5,
      ax: seed?.ax ?? 180,
      ay: seed?.ay ?? 120,
      fx: seed?.fx ?? 3,
      fy: seed?.fy ?? 2,
      phase: seed?.phase ?? Math.random() * Math.PI * 2,
      twist: seed?.twist ?? Math.random() * 10,
      bendX: seed?.bendX ?? 0,
      bendY: seed?.bendY ?? 0,
      points: seed?.points ?? 160,
      weight: seed?.weight ?? 0.2,
      strokeWidth: seed?.strokeWidth ?? 2.1,
      hue: seed?.hue ?? Math.random() * 360,
      sat: seed?.sat ?? 74,
      light: seed?.light ?? 46,
      alpha: seed?.alpha ?? 0.36,
      baseAx: seed?.baseAx ?? (140 + Math.random() * 190),
      baseAy: seed?.baseAy ?? (100 + Math.random() * 170),
    };

    const path = makeSvgEl("path");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    path.style.mixBlendMode = "multiply";
    path.style.opacity = String(r.alpha);
    path.setAttribute("stroke", hsl(r.hue, r.sat, r.light, 1));
    path.setAttribute("stroke-width", String(r.strokeWidth));
    this.groupEl.appendChild(path);
    r.el = path;

    this.ribbons.push(r);
    return r;
  }

  clear(audio) {
    for (const r of this.ribbons) {
      if (r.el && r.el.parentNode) r.el.parentNode.removeChild(r.el);
      if (audio) audio.removeVoice(r.id);
    }
    this.ribbons = [];
  }

  prune(max, audio) {
    while (this.ribbons.length > max) {
      const r = this.ribbons.shift();
      if (!r) break;
      if (r.el && r.el.parentNode) r.el.parentNode.removeChild(r.el);
      if (audio) audio.removeVoice(r.id);
    }
  }
}

function main() {
  const scene = document.getElementById("scene");
  const group = document.getElementById("ribbons");
  const soundBtn = document.getElementById("sound");
  const clearBtn = document.getElementById("clear");
  const toastEl = document.getElementById("toast");
  const meterFill = document.getElementById("meterFill");

  if (!scene || !group || !soundBtn || !clearBtn) return;

  const manager = new RibbonManager(group);
  const field = new RibbonField();
  const pointers = new Map();
  const audio = new AudioBloom({ meterFill, toastEl });

  let worker = null;
  let workerBusy = false;
  let pendingPayload = null;

  try {
    worker = new Worker("./worker.js");
    worker.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.type !== "frame") return;
      workerBusy = false;
      const paths = msg.paths || [];
      for (const p of paths) {
        const r = manager.ribbons.find((x) => x.id === p.id);
        if (!r || !r.el) continue;
        r.el.setAttribute("d", p.d);
        if (typeof p.strokeWidth === "number")
          r.el.setAttribute("stroke-width", String(p.strokeWidth));
      }
      if (pendingPayload) {
        const next = pendingPayload;
        pendingPayload = null;
        workerBusy = true;
        worker.postMessage(next);
      }
    };
  } catch {
    worker = null;
  }

  function clientToViewBox(clientX, clientY) {
    const rect = scene.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * VB_W;
    const y = ((clientY - rect.top) / rect.height) * VB_H;
    return { x: clamp(x, 0, VB_W), y: clamp(y, 0, VB_H) };
  }

  function onPointerDown(e) {
    const p = clientToViewBox(e.clientX, e.clientY);
    const t = nowMs();
    const obj = {
      id: e.pointerId,
      x: p.x,
      y: p.y,
      px: p.x,
      py: p.y,
      downT: t,
    };
    pointers.set(e.pointerId, obj);

    try {
      scene.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const hue = (t * 0.03 + p.x * 0.08 + p.y * 0.05) % 360;
    manager.add({
      cx: p.x,
      cy: p.y,
      hue,
      sat: 76,
      light: 45 + Math.random() * 10,
      alpha: 0.22 + Math.random() * 0.18,
      fx: 2 + (Math.random() * 7) | 0,
      fy: 2 + (Math.random() * 6) | 0,
      points: 150 + ((Math.random() * 40) | 0),
      strokeWidth: 1.7 + Math.random() * 2.1,
      weight: 0.14 + Math.random() * 0.18,
    });
    manager.prune(14, audio.ctx ? audio : null);
  }

  function onPointerMove(e) {
    const obj = pointers.get(e.pointerId);
    if (!obj) return;
    const p = clientToViewBox(e.clientX, e.clientY);
    obj.px = obj.x;
    obj.py = obj.y;
    obj.x = p.x;
    obj.y = p.y;
  }

  function onPointerUp(e) {
    pointers.delete(e.pointerId);
  }

  scene.addEventListener("pointerdown", onPointerDown, { passive: true });
  scene.addEventListener("pointermove", onPointerMove, { passive: true });
  scene.addEventListener("pointerup", onPointerUp, { passive: true });
  scene.addEventListener("pointercancel", onPointerUp, { passive: true });

  clearBtn.addEventListener("click", () => {
    manager.clear(audio.ctx ? audio : null);
    if (audio.ctx) audio.clear();
    toast(toastEl, "Cleared.");
  });

  soundBtn.addEventListener("click", async () => {
    await audio.ensureStarted();
    if (!audio.ctx) return;
    audio.setMuted(!audio.muted);
    soundBtn.textContent = audio.muted ? "Unmute" : "Mute";
    toast(toastEl, audio.muted ? "Muted." : "Sound on.");
  });

  soundBtn.textContent = "Start sound";

  function seed() {
    const seeds = [
      { cx: 290, cy: 230, hue: 320, fx: 3, fy: 2 },
      { cx: 690, cy: 260, hue: 30, fx: 5, fy: 3 },
      { cx: 520, cy: 410, hue: 210, fx: 4, fy: 2 },
      { cx: 360, cy: 470, hue: 150, fx: 2, fy: 5 },
    ];
    for (const s of seeds) {
      manager.add({
        ...s,
        sat: 78,
        light: 49,
        alpha: 0.26,
        points: 170,
        strokeWidth: 2.0,
        weight: 0.12,
      });
    }
  }

  seed();
  toast(toastEl, "Drag to draw. Sound is optional.");

  function frame(t) {
    field.updateFromPointers(pointers);

    for (let i = 0; i < manager.ribbons.length; i++) {
      const r = manager.ribbons[i];

      const drift = 0.018 + i * 0.0012;
      r.cx = lerp(r.cx, field.x, drift);
      r.cy = lerp(r.cy, field.y, drift);

      const breathe = 0.5 + 0.5 * Math.sin(t * 0.00022 + r.twist);
      const energy = field.energy;
      const hold = field.hold;

      const axT = r.baseAx * (0.78 + 0.65 * breathe) + energy * 260 + hold * 170;
      const ayT = r.baseAy * (0.78 + 0.62 * (1 - breathe)) + energy * 210 + hold * 150;
      r.ax = lerp(r.ax, axT, 0.06);
      r.ay = lerp(r.ay, ayT, 0.06);

      r.bendX = lerp(r.bendX, field.bendX, 0.07);
      r.bendY = lerp(r.bendY, field.bendY, 0.07);

      const thickT = 1.2 + 3.0 * r.weight + 2.6 * energy + 3.2 * hold;
      r.strokeWidth = lerp(r.strokeWidth, thickT, 0.08);
      if (r.el) r.el.setAttribute("stroke-width", String(r.strokeWidth));
    }

    audio.update(manager.ribbons, field);

    if (worker) {
      const payload = {
        type: "frame",
        t,
        ribbons: manager.ribbons.map((r) => ({
          id: r.id,
          cx: r.cx,
          cy: r.cy,
          ax: r.ax,
          ay: r.ay,
          fx: r.fx,
          fy: r.fy,
          phase: r.phase,
          twist: r.twist,
          bendX: r.bendX,
          bendY: r.bendY,
          points: r.points,
          strokeWidth: r.strokeWidth,
        })),
      };

      if (workerBusy) pendingPayload = payload;
      else {
        workerBusy = true;
        worker.postMessage(payload);
      }
    } else {
      for (const r of manager.ribbons) {
        if (!r.el) continue;
        r.el.setAttribute("d", pathForRibbon(r, t));
      }
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", main);
} else {
  main();
}

