const canvas = document.getElementById("world");
const ctx = canvas.getContext("2d", { alpha: false });
const capture = document.getElementById("capture");
const pinnedLineEl = document.getElementById("pinnedLine");
const receiptListEl = document.getElementById("receiptList");
const muteBtn = document.getElementById("muteBtn");
const clearBtn = document.getElementById("clearBtn");

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(0x6f796e67);
const TAU = Math.PI * 2;

let W = 0;
let H = 0;
let dpr = 1;

let tiles = [];
let pinned = [];
let receipt = [];

let nextId = 1;

let wind = { x: 0, y: 0 };
let pointer = { down: false, x: 0, y: 0, px: 0, py: 0, t: 0 };

let soundOn = true;
let audio = {
  ctx: null,
  ready: false,
  lastAt: 0,
};

const STORAGE_KEY = "oyn-gx6.receipt.v1";

function safeJsonParse(s) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

function loadReceipt() {
  const raw = localStorage.getItem(STORAGE_KEY);
  const parsed = safeJsonParse(raw || "null");
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((x) => typeof x === "string").slice(-20);
}

function saveReceipt(lines) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines.slice(-20)));
  } catch {
    // ignore
  }
}

function syncReceiptList() {
  receiptListEl.textContent = "";
  for (const line of receipt.slice().reverse()) {
    const li = document.createElement("li");
    li.textContent = line;
    receiptListEl.appendChild(li);
  }
}

function syncPinned() {
  pinnedLineEl.textContent = pinned.join("");
}

function ensureAudio() {
  if (!soundOn) return;
  if (audio.ctx && audio.ready) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio.ctx = new AC();
    audio.ready = true;
  } catch {
    // ignore
  }
}

function playTick(strength, xNorm) {
  if (!soundOn || !audio.ctx || !audio.ready) return;
  const now = audio.ctx.currentTime;
  if (now - audio.lastAt < 0.02) return;
  audio.lastAt = now;

  const s = clamp(strength, 0, 1);
  const f = 180 + 620 * s * s;

  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  const pan = audio.ctx.createStereoPanner ? audio.ctx.createStereoPanner() : null;

  osc.type = "triangle";
  osc.frequency.setValueAtTime(f, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.06 + 0.12 * s, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06 + 0.06 * s);

  if (pan) {
    pan.pan.setValueAtTime(clamp(xNorm * 2 - 1, -1, 1), now);
    osc.connect(pan);
    pan.connect(gain);
  } else {
    osc.connect(gain);
  }

  gain.connect(audio.ctx.destination);
  osc.start(now);
  osc.stop(now + 0.18);
}

function tileRadiusForChar(ch) {
  const base = clamp(Math.min(W, H) * 0.03, 14, 22);
  if (ch === " ") return base * 0.9;
  const wide = "MW@#%&";
  const thin = "il.,'`:";
  if (wide.includes(ch)) return base * 1.15;
  if (thin.includes(ch)) return base * 0.95;
  return base;
}

function addTile(ch, opts = {}) {
  const r = tileRadiusForChar(ch);
  const x = opts.x ?? clamp(W * (0.35 + rand() * 0.3) + (rand() - 0.5) * 40, r, W - r);
  const y = opts.y ?? (-r - 4);
  const isGhost = !!opts.isGhost;
  const canPin = opts.canPin ?? !isGhost;

  const hue = (200 + Math.floor(rand() * 120) + (ch.charCodeAt(0) % 7) * 11) % 360;
  const mass = isGhost ? 0.5 : 1.1 + r / 24;

  tiles.push({
    id: nextId++,
    ch,
    x,
    y,
    vx: (rand() - 0.5) * 110,
    vy: (rand() - 0.5) * 40,
    r,
    mass,
    hue,
    spin: (rand() - 0.5) * 0.6,
    rot: (rand() - 0.5) * 0.18,
    isGhost,
    canPin,
    born: performance.now(),
  });

  const limit = 160;
  if (tiles.length > limit) tiles.splice(0, tiles.length - limit);
}

function clearWorld() {
  tiles = [];
  pinned = [];
  syncPinned();
}

function resize() {
  dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const rect = canvas.getBoundingClientRect();
  W = Math.max(1, Math.floor(rect.width));
  H = Math.max(1, Math.floor(rect.height));
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function background() {
  ctx.fillStyle = "#0b0b0f";
  ctx.fillRect(0, 0, W, H);

  const gx = W * (0.2 + wind.x * 0.06);
  const gy = H * (0.1 + wind.y * 0.06);
  const r = Math.max(W, H) * 0.95;
  const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
  grad.addColorStop(0, "rgba(140, 120, 255, 0.16)");
  grad.addColorStop(0.35, "rgba(40, 60, 160, 0.08)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}

function roundRectPath(x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawTile(t) {
  const a = t.isGhost ? 0.25 : 0.92;
  const fadeIn = clamp((performance.now() - t.born) / 240, 0, 1);
  const alpha = a * (0.25 + 0.75 * fadeIn);

  const size = t.r * 2;
  const x = t.x - t.r;
  const y = t.y - t.r;
  const corner = Math.max(6, t.r * 0.32);

  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.rot);
  ctx.translate(-t.x, -t.y);

  roundRectPath(x, y, size, size, corner);
  const g = ctx.createLinearGradient(x, y, x + size, y + size);
  g.addColorStop(0, `hsla(${t.hue}, 80%, 62%, ${0.18 * alpha})`);
  g.addColorStop(1, `hsla(${(t.hue + 60) % 360}, 80%, 52%, ${0.10 * alpha})`);
  ctx.fillStyle = g;
  ctx.fill();

  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgba(238, 240, 255, ${0.14 * alpha})`;
  ctx.stroke();

  ctx.font = `${Math.floor(t.r * 1.15)}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = `rgba(238, 240, 255, ${0.92 * alpha})`;
  ctx.fillText(t.ch === " " ? "·" : t.ch, t.x, t.y + 0.5);

  ctx.restore();
}

function findTileAt(x, y) {
  let best = null;
  let bestD = Infinity;
  for (const t of tiles) {
    if (!t.canPin) continue;
    const dx = x - t.x;
    const dy = y - t.y;
    const d = Math.hypot(dx, dy);
    if (d < t.r + 10 && d < bestD) {
      best = t;
      bestD = d;
    }
  }
  return best;
}

function pinTile(t) {
  pinned.push(t.ch);
  tiles = tiles.filter((x) => x !== t);
  syncPinned();
}

function printPinned() {
  const line = pinned.join("").trimEnd();
  if (!line) {
    pinned = [];
    syncPinned();
    return;
  }
  receipt.push(line);
  receipt = receipt.slice(-18);
  saveReceipt(receipt);
  syncReceiptList();
  pinned = [];
  syncPinned();

  for (let i = 0; i < Math.min(6, line.length); i++) {
    const ch = line[Math.floor(rand() * line.length)];
    if (!ch || ch === "\n") continue;
    addTile(ch, { isGhost: true, canPin: false, x: W * (0.1 + rand() * 0.8), y: -20 - rand() * 40 });
  }
}

function maybeLeakGhost() {
  if (!receipt.length) return;
  if (tiles.length > 150) return;
  if (rand() > 0.018) return;
  const line = receipt[Math.floor(rand() * receipt.length)];
  if (!line) return;
  const ch = line[Math.floor(rand() * line.length)];
  if (!ch || ch === "\n") return;
  addTile(ch, { isGhost: true, canPin: false, x: rand() * W, y: -18 - rand() * 30 });
}

function integrate(dt) {
  const g = 1400;
  const bx = wind.x * 520;
  const by = wind.y * 220;
  const floor = H - 10;

  for (const t of tiles) {
    const air = t.isGhost ? 0.985 : 0.992;
    t.vx *= air;
    t.vy *= air;

    t.vx += bx * dt * (t.isGhost ? 0.35 : 1);
    t.vy += (g + by) * dt * (t.isGhost ? 0.45 : 1);

    t.x += t.vx * dt;
    t.y += t.vy * dt;
    t.rot += t.spin * dt;

    if (t.x < t.r + 10) {
      t.x = t.r + 10;
      t.vx = Math.abs(t.vx) * 0.6;
    }
    if (t.x > W - t.r - 10) {
      t.x = W - t.r - 10;
      t.vx = -Math.abs(t.vx) * 0.6;
    }
    if (t.y < t.r + 10) {
      t.y = t.r + 10;
      t.vy = Math.abs(t.vy) * 0.5;
    }
    if (t.y > floor - t.r) {
      t.y = floor - t.r;
      const impact = Math.abs(t.vy);
      t.vy = -impact * 0.55;
      t.vx *= 0.93;
      if (!t.isGhost && impact > 320) playTick(clamp((impact - 320) / 920, 0, 1), t.x / W);
    }
  }
}

function collide() {
  const cell = 60;
  const grid = new Map();

  const solid = tiles.filter((t) => !t.isGhost);
  for (const t of solid) {
    const cx = Math.floor(t.x / cell);
    const cy = Math.floor(t.y / cell);
    const k = `${cx},${cy}`;
    const arr = grid.get(k) || [];
    arr.push(t);
    grid.set(k, arr);
  }

  function listAt(cx, cy) {
    return grid.get(`${cx},${cy}`) || [];
  }

  const e = 0.22;

  for (const t of solid) {
    const cx = Math.floor(t.x / cell);
    const cy = Math.floor(t.y / cell);

    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const list = listAt(cx + ox, cy + oy);
        for (const u of list) {
          if (u === t) continue;
          if (u.id <= t.id) continue;

          const dx = u.x - t.x;
          const dy = u.y - t.y;
          const dist = Math.hypot(dx, dy);
          const min = t.r + u.r + 1;
          if (!dist || dist >= min) continue;

          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = min - dist;

          const invA = 1 / t.mass;
          const invB = 1 / u.mass;
          const invSum = invA + invB;

          t.x -= nx * overlap * (invA / invSum);
          t.y -= ny * overlap * (invA / invSum);
          u.x += nx * overlap * (invB / invSum);
          u.y += ny * overlap * (invB / invSum);

          const rvx = u.vx - t.vx;
          const rvy = u.vy - t.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn > 0) continue;

          const j = (-(1 + e) * vn) / invSum;
          const ix = j * nx;
          const iy = j * ny;

          t.vx -= ix * invA;
          t.vy -= iy * invA;
          u.vx += ix * invB;
          u.vy += iy * invB;

          const hit = Math.abs(j);
          if (hit > 55) playTick(clamp((hit - 55) / 190, 0, 1), (t.x + u.x) / 2 / W);
        }
      }
    }
  }
}

function draw() {
  background();
  for (const t of tiles) drawTile(t);

  const groundY = H - 10;
  ctx.strokeStyle = "rgba(238, 240, 255, 0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(10, groundY);
  ctx.lineTo(W - 10, groundY);
  ctx.stroke();

  if (pointer.down) {
    const mag = Math.hypot(wind.x, wind.y);
    if (mag > 0.02) {
      const x = 22;
      const y = H - 26;
      ctx.save();
      ctx.translate(x, y);
      const a = Math.atan2(wind.y, wind.x);
      ctx.rotate(a);
      ctx.strokeStyle = "rgba(238, 240, 255, 0.18)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(14 + 26 * clamp(mag, 0, 1), 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(14, -6);
      ctx.lineTo(30, 0);
      ctx.lineTo(14, 6);
      ctx.stroke();
      ctx.restore();
    }
  }
}

let last = performance.now();
function tick(now) {
  const dt = clamp((now - last) / 1000, 0.001, 0.03);
  last = now;

  wind.x *= 0.88;
  wind.y *= 0.88;

  maybeLeakGhost();
  integrate(dt);
  collide();
  draw();

  requestAnimationFrame(tick);
}

function focusCapture() {
  capture.focus({ preventScroll: true });
}

function onPointerDown(e) {
  ensureAudio();
  focusCapture();

  pointer.down = true;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.px = e.clientX;
  pointer.py = e.clientY;
  pointer.t = performance.now();

  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width;
  const y = (e.clientY - rect.top) / rect.height;

  const hit = findTileAt(x * W, y * H);
  if (hit) {
    pinTile(hit);
  } else {
    addTile(" ", { x: clamp(x * W, 40, W - 40), y: clamp(y * H, 40, H - 40), isGhost: true, canPin: false });
  }
}

function onPointerMove(e) {
  if (!pointer.down) return;
  const now = performance.now();
  const dt = Math.max(0.016, (now - pointer.t) / 1000);
  const dx = e.clientX - pointer.px;
  const dy = e.clientY - pointer.py;
  pointer.px = e.clientX;
  pointer.py = e.clientY;
  pointer.t = now;

  const vx = dx / dt;
  const vy = dy / dt;
  wind.x += clamp(vx / 1400, -1.2, 1.2) * 0.6;
  wind.y += clamp(vy / 1400, -1.2, 1.2) * 0.6;
}

function onPointerUp() {
  pointer.down = false;
}

function isPrintableKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.key.length !== 1) return false;
  return true;
}

function handleKey(e) {
  ensureAudio();

  if (e.key === "Enter") {
    e.preventDefault();
    printPinned();
    return;
  }

  if (e.key === "Backspace") {
    if (tiles.length) tiles.pop();
    return;
  }

  if (e.key.toLowerCase() === "r") {
    clearWorld();
    return;
  }

  if (e.key.toLowerCase() === "m") {
    soundOn = !soundOn;
    muteBtn.textContent = soundOn ? "Sound: on" : "Sound: off";
    if (soundOn) ensureAudio();
    return;
  }

  if (!isPrintableKey(e)) return;

  const ch = e.key;
  addTile(ch);
}

function handleTextInput(text) {
  if (!text) return;
  for (const ch of text) addTile(ch);
}

muteBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  muteBtn.textContent = soundOn ? "Sound: on" : "Sound: off";
  if (soundOn) ensureAudio();
  focusCapture();
});

clearBtn.addEventListener("click", () => {
  clearWorld();
  focusCapture();
});

capture.addEventListener("input", () => {
  ensureAudio();
  const v = capture.value;
  if (!v) return;
  capture.value = "";
  handleTextInput(v);
});

capture.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    printPinned();
    return;
  }
  if (e.key === "Backspace") {
    if (tiles.length) tiles.pop();
  }
});

window.addEventListener("resize", resize, { passive: true });
canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
window.addEventListener("pointermove", onPointerMove, { passive: true });
window.addEventListener("pointerup", onPointerUp, { passive: true });
window.addEventListener("pointercancel", onPointerUp, { passive: true });
window.addEventListener("keydown", handleKey);

receipt = loadReceipt();
syncReceiptList();
syncPinned();
resize();
requestAnimationFrame(tick);
