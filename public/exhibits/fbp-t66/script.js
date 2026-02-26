const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d");
const modePill = document.getElementById("mode-pill");
const speedPill = document.getElementById("speed-pill");

const pointer = {
  x: 0,
  y: 0,
  active: false,
  mode: "attract",
};

const palette = [
  [160, 210, 255],
  [126, 172, 255],
  [255, 151, 212],
  [157, 255, 227],
];

let pulseSpeed = 1;
let dots = [];
let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
let w = 0;
let h = 0;

function createDot() {
  const angle = Math.random() * Math.PI * 2;
  const radius = Math.random() * Math.min(w, h) * 0.42;
  const centerX = w * 0.5;
  const centerY = h * 0.5;
  const color = palette[(Math.random() * palette.length) | 0];
  return {
    x: centerX + Math.cos(angle) * radius,
    y: centerY + Math.sin(angle) * radius,
    vx: (Math.random() - 0.5) * 0.35,
    vy: (Math.random() - 0.5) * 0.35,
    size: 1.1 + Math.random() * 2.8,
    phase: Math.random() * Math.PI * 2,
    drift: 0.3 + Math.random() * 0.8,
    color,
  };
}

function buildDots() {
  const count = Math.max(130, Math.floor((w * h) / 8500));
  dots = Array.from({ length: count }, createDot);
}

function resize() {
  dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  w = window.innerWidth;
  h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  buildDots();
}

function updateHud() {
  modePill.textContent = `Mode: ${pointer.mode === "attract" ? "Attract" : "Repel"}`;
  speedPill.textContent = `Pulse: ${pulseSpeed.toFixed(2)}x`;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function tick(t) {
  const now = t * 0.001;
  const pulse = 0.65 + Math.sin(now * pulseSpeed * 1.7) * 0.35;

  ctx.fillStyle = "rgba(6, 9, 15, 0.13)";
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < dots.length; i += 1) {
    const d = dots[i];

    const cx = w * 0.5;
    const cy = h * 0.5;
    const toCenterX = cx - d.x;
    const toCenterY = cy - d.y;
    d.vx += toCenterX * 0.00002 * d.drift;
    d.vy += toCenterY * 0.00002 * d.drift;

    if (pointer.active) {
      const dx = pointer.x - d.x;
      const dy = pointer.y - d.y;
      const distSq = dx * dx + dy * dy + 0.0001;
      const force = 380 / distSq;
      const sign = pointer.mode === "attract" ? 1 : -1;
      d.vx += dx * force * sign;
      d.vy += dy * force * sign;
    }

    d.vx += Math.sin(now + d.phase) * 0.0009;
    d.vy += Math.cos(now * 1.1 + d.phase) * 0.0009;

    d.vx *= 0.985;
    d.vy *= 0.985;
    d.x += d.vx * 8.5;
    d.y += d.vy * 8.5;

    if (d.x < -30) d.x = w + 30;
    if (d.x > w + 30) d.x = -30;
    if (d.y < -30) d.y = h + 30;
    if (d.y > h + 30) d.y = -30;

    const glow = d.size * (0.7 + pulse * 0.6 + Math.sin(now * 2 + d.phase) * 0.2);
    const alpha = clamp(0.2 + glow * 0.08, 0.15, 0.85);
    const [r, g, b] = d.color;

    ctx.beginPath();
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
    ctx.arc(d.x, d.y, glow, 0, Math.PI * 2);
    ctx.fill();
  }

  requestAnimationFrame(tick);
}

window.addEventListener("resize", resize);

window.addEventListener("pointerdown", (event) => {
  pointer.active = true;
  pointer.x = event.clientX;
  pointer.y = event.clientY;
});

window.addEventListener("pointermove", (event) => {
  if (!pointer.active) return;
  pointer.x = event.clientX;
  pointer.y = event.clientY;
});

window.addEventListener("pointerup", () => {
  pointer.active = false;
});

window.addEventListener("pointercancel", () => {
  pointer.active = false;
});

window.addEventListener("click", () => {
  pointer.mode = pointer.mode === "attract" ? "repel" : "attract";
  updateHud();
});

window.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    const delta = -Math.sign(event.deltaY) * 0.06;
    pulseSpeed = clamp(pulseSpeed + delta, 0.35, 2.5);
    updateHud();
  },
  { passive: false }
);

resize();
updateHud();
requestAnimationFrame(tick);
