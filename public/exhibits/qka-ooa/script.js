const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d", { alpha: true });
const densityInput = document.getElementById("density");
const driftInput = document.getElementById("drift");
const clearButton = document.getElementById("clear");

let width = 0;
let height = 0;
let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
let cols = 28;
let rows = 28;
let pointer = { x: -1000, y: -1000, active: false };
let frame = 0;
let field = [];
let traces = [];

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = width + "px";
  canvas.style.height = height + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  buildField();
}

function buildField() {
  const density = Number(densityInput.value);
  const step = Math.max(12, Math.floor(Math.min(width, height) / density));
  cols = Math.ceil(width / step) + 2;
  rows = Math.ceil(height / step) + 2;
  field = new Array(cols * rows);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const i = y * cols + x;
      field[i] = {
        x: x * step - step / 2,
        y: y * step - step / 2,
        nx: Math.random() * 1000,
        ny: Math.random() * 1000,
      };
    }
  }
}

function updateField() {
  const drift = Number(driftInput.value) * 0.00055;
  frame += 1;
  for (let i = 0; i < field.length; i += 1) {
    const p = field[i];
    const wave =
      Math.sin(p.nx + frame * drift * 1.7) + Math.cos(p.ny + frame * drift);
    const bendX = Math.sin(p.ny * 0.5 + frame * drift * 2.2);
    const bendY = Math.cos(p.nx * 0.45 + frame * drift * 1.9);
    p.dx = wave * 0.42 + bendX * 0.58;
    p.dy = wave * 0.42 + bendY * 0.58;

    const px = pointer.x - p.x;
    const py = pointer.y - p.y;
    const dist2 = px * px + py * py;
    if (dist2 < 38000) {
      const force = (1 - dist2 / 38000) * 1.35;
      p.dx -= (px / 120) * force;
      p.dy -= (py / 120) * force;
      if (pointer.active && Math.random() < 0.06) {
        traces.push({
          x: p.x,
          y: p.y,
          life: 90 + Math.random() * 60,
          speed: 0.7 + Math.random() * 1.1,
          vx: p.dx * 0.75,
          vy: p.dy * 0.75,
        });
      }
    }
  }
}

function draw() {
  ctx.fillStyle = "rgba(6, 9, 18, 0.09)";
  ctx.fillRect(0, 0, width, height);

  ctx.lineWidth = 1.2;
  for (let i = 0; i < field.length; i += 1) {
    const p = field[i];
    const x2 = p.x + p.dx * 13;
    const y2 = p.y + p.dy * 13;
    const hue = 208 + (p.dx + p.dy) * 10;
    ctx.strokeStyle = `hsla(${hue}, 85%, 70%, 0.36)`;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  for (let i = traces.length - 1; i >= 0; i -= 1) {
    const t = traces[i];
    const alpha = Math.max(0, t.life / 160);
    ctx.fillStyle = `rgba(180, 205, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 1.6 + alpha * 1.8, 0, Math.PI * 2);
    ctx.fill();
    t.x += t.vx * t.speed;
    t.y += t.vy * t.speed;
    t.life -= 1;
    if (t.life <= 0) traces.splice(i, 1);
  }
}

function tick() {
  updateField();
  draw();
  requestAnimationFrame(tick);
}

function setPointer(event) {
  const touch = event.touches ? event.touches[0] : event;
  pointer.x = touch.clientX;
  pointer.y = touch.clientY;
}

window.addEventListener("resize", resize);
canvas.addEventListener("mousemove", (event) => {
  pointer.active = true;
  setPointer(event);
});
canvas.addEventListener("mouseleave", () => {
  pointer.active = false;
  pointer.x = -1000;
  pointer.y = -1000;
});
canvas.addEventListener("touchstart", (event) => {
  pointer.active = true;
  setPointer(event);
});
canvas.addEventListener("touchmove", (event) => {
  pointer.active = true;
  setPointer(event);
});
canvas.addEventListener("touchend", () => {
  pointer.active = false;
  pointer.x = -1000;
  pointer.y = -1000;
});

densityInput.addEventListener("input", buildField);
clearButton.addEventListener("click", () => {
  traces = [];
  ctx.clearRect(0, 0, width, height);
});

resize();
tick();
