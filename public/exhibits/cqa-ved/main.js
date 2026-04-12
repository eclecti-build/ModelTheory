const el = {
  grid: document.getElementById("grid"),
  empty: document.getElementById("empty"),
  status: document.getElementById("status"),
  wordInput: document.getElementById("wordInput"),
  addBtn: document.getElementById("addBtn"),
  sweepBtn: document.getElementById("sweepBtn"),
  resetBtn: document.getElementById("resetBtn"),
  rate: document.getElementById("rate"),
  muteBtn: document.getElementById("muteBtn"),
};

const STORAGE_KEY = "cqa-ved.soft-index.v2";

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function hash32(n) {
  n |= 0;
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = n ^ (n >>> 16);
  return n >>> 0;
}
function idFrom(word, t) {
  let n = 2166136261;
  for (let i = 0; i < word.length; i++) n = Math.imul(n ^ word.charCodeAt(i), 16777619);
  n ^= t | 0;
  return String(hash32(n));
}
function prng01(seed) {
  return (hash32(seed) % 100000) / 100000;
}
function round1(v) {
  return Math.round(v * 10) / 10;
}

function nowMs() {
  return Date.now();
}

let state = {
  entries: [],
  rate01: 0.35, // 0..1
  muted: true,
  lastRender: 0,
};

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return;
    if (Array.isArray(data.entries)) {
      state.entries = data.entries
        .filter((e) => e && typeof e.word === "string" && typeof e.id === "string")
        .map((e) => ({
          id: e.id,
          word: cleanWord(e.word),
          strength: clamp(Number(e.strength ?? 0.75), 0, 1),
          createdAt: Number(e.createdAt ?? nowMs()),
          touchedAt: Number(e.touchedAt ?? Number(e.createdAt ?? nowMs())),
        }))
        .filter((e) => e.word.length > 0);
    }
    if (typeof data.rate01 === "number") state.rate01 = clamp(data.rate01, 0, 1);
    if (typeof data.muted === "boolean") state.muted = data.muted;
  } catch {}
}

function save() {
  const payload = {
    entries: state.entries,
    rate01: state.rate01,
    muted: state.muted,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {}
}

function cleanWord(s) {
  return String(s)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 36);
}

function ratePerMinute() {
  // Maps slider to a decay constant in strength per minute.
  // Low values still forget, just slower.
  return lerp(0.06, 0.85, state.rate01);
}

function decayStrength(strength, dtMs) {
  const k = ratePerMinute(); // per minute
  const dtMin = dtMs / 60000;
  // Exponential-ish decay but gentle near zero.
  const s = strength * Math.exp(-k * dtMin);
  return clamp(s, 0, 1);
}

function bumpStrength(strength) {
  // Touching a word does not make it immortal.
  return clamp(strength + 0.28 * (1 - strength), 0, 1);
}

function humanAge(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d`;
}

function setStatus(msg) {
  el.status.textContent = msg;
}

function addWord(raw) {
  const word = cleanWord(raw);
  if (!word) return;

  const t = nowMs();
  const id = idFrom(word.toLowerCase(), t);

  state.entries.unshift({
    id,
    word,
    strength: 0.86,
    createdAt: t,
    touchedAt: t,
  });

  // Keep it lean.
  if (state.entries.length > 180) state.entries.length = 180;
  save();
  ping(0.015, 520, 0.09);
  setStatus(`Added "${word}".`);
  render(true);
}

function sweep() {
  const before = state.entries.length;
  state.entries = state.entries.filter((e) => e.strength > 0.06);
  const after = state.entries.length;
  save();
  const gone = before - after;
  if (gone > 0) {
    ping(0.02, 260, 0.11);
    setStatus(`Swept ${gone} word${gone === 1 ? "" : "s"}.`);
  } else {
    setStatus("Nothing to sweep.");
  }
  render(true);
}

function resetAll() {
  const ok = confirm("Reset Soft Index? This clears your words on this browser.");
  if (!ok) return;
  state.entries = [];
  save();
  ping(0.02, 180, 0.12);
  setStatus("Cleared.");
  render(true);
}

function touch(id) {
  const t = nowMs();
  const e = state.entries.find((x) => x.id === id);
  if (!e) return;
  e.strength = bumpStrength(e.strength);
  e.touchedAt = t;
  save();
  ping(0.012, lerp(280, 880, e.strength), 0.07);
  setStatus(`Kept "${e.word}".`);
  render(false);
}

function driftFor(id, t) {
  // A calm, paper-like drift. Deterministic per card, slow over time.
  const base = Number(id) | 0;
  const a = prng01(base + 1) * Math.PI * 2;
  const b = prng01(base + 2) * Math.PI * 2;
  const c = prng01(base + 3) * Math.PI * 2;
  const phase = t * 0.00035;
  const dx = (Math.sin(phase + a) + Math.sin(phase * 1.7 + b) * 0.6) * (3 + prng01(base + 9) * 9);
  const dy = (Math.cos(phase + c) + Math.cos(phase * 1.3 + a) * 0.6) * (2 + prng01(base + 11) * 8);
  const rot = (prng01(base + 7) - 0.5) * 2.6;
  return { dx, dy, rot };
}

function render(force) {
  const t = nowMs();
  if (!force && t - state.lastRender < 120) return;
  state.lastRender = t;

  el.grid.replaceChildren();

  const list = [...state.entries].sort((a, b) => b.strength - a.strength);
  el.empty.hidden = list.length !== 0;

  const frag = document.createDocumentFragment();
  for (const e of list) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "word";
    btn.setAttribute("data-id", e.id);

    const drift = driftFor(e.id, t);
    btn.style.setProperty("--dx", `${round1(drift.dx)}px`);
    btn.style.setProperty("--dy", `${round1(drift.dy)}px`);
    btn.style.setProperty("--rot", `${round1(drift.rot)}deg`);
    btn.style.opacity = String(lerp(0.22, 1.0, e.strength));
    btn.style.setProperty("--p", `${Math.round(e.strength * 100)}%`);

    const w = document.createElement("div");
    w.className = "w";
    w.textContent = e.word;

    const meta = document.createElement("div");
    meta.className = "meta";
    const age = document.createElement("span");
    age.textContent = `seen ${humanAge(t - e.touchedAt)}`;
    const pct = document.createElement("span");
    pct.textContent = `${Math.round(e.strength * 100)}%`;
    meta.append(age, pct);

    const bar = document.createElement("div");
    bar.className = "bar";
    const i = document.createElement("i");
    bar.appendChild(i);

    btn.append(w, meta, bar);
    frag.appendChild(btn);
  }
  el.grid.appendChild(frag);
}

function step() {
  const t = nowMs();
  let changed = false;
  for (const e of state.entries) {
    const s0 = e.strength;
    e.strength = decayStrength(e.strength, 800);
    if (Math.abs(e.strength - s0) > 0.0001) changed = true;
  }
  if (changed) save();
  render(false);
}

// Small, local sound. No external assets.
let audio = null;
function initAudio() {
  if (audio) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  const ac = new AudioCtx();
  const out = ac.createGain();
  out.gain.value = 1;
  out.connect(ac.destination);
  audio = { ac, out };
}

function ping(gain, freq, dur) {
  if (state.muted) return;
  initAudio();
  if (!audio) return;
  const { ac, out } = audio;
  const t0 = ac.currentTime;

  const o = ac.createOscillator();
  const g = ac.createGain();
  const f = ac.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.setValueAtTime(Math.max(240, freq * 2.2), t0);

  o.type = "triangle";
  o.frequency.setValueAtTime(freq, t0);

  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  o.connect(f);
  f.connect(g);
  g.connect(out);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function setMuted(m) {
  state.muted = m;
  el.muteBtn.textContent = state.muted ? "Mute" : "Sound";
  el.muteBtn.setAttribute("aria-pressed", String(state.muted));
  save();
  if (!state.muted) {
    // Resume audio only after an explicit click.
    initAudio();
    try {
      audio?.ac?.resume?.();
    } catch {}
    ping(0.012, 440, 0.08);
  }
}

// Events
el.addBtn.addEventListener("click", () => {
  addWord(el.wordInput.value);
  el.wordInput.value = "";
  el.wordInput.focus();
});
el.wordInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    el.addBtn.click();
  }
});
el.sweepBtn.addEventListener("click", sweep);
el.resetBtn.addEventListener("click", resetAll);
el.rate.addEventListener("input", () => {
  state.rate01 = clamp(Number(el.rate.value) / 100, 0, 1);
  save();
  setStatus(`Forget is set to ${Math.round(state.rate01 * 100)}%.`);
});
el.muteBtn.addEventListener("click", () => setMuted(!state.muted));

el.grid.addEventListener("click", (e) => {
  const b = e.target.closest(".word");
  if (!b) return;
  const id = b.getAttribute("data-id");
  if (id) touch(id);
});

// Init
load();
el.rate.value = String(Math.round(state.rate01 * 100));
setMuted(state.muted);
render(true);

if (state.entries.length === 0) {
  setStatus("No words yet.");
} else {
  setStatus(`${state.entries.length} word${state.entries.length === 1 ? "" : "s"} in the index.`);
}

setInterval(step, 800);
