const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d");
const driftInput = document.getElementById("drift");
const noiseInput = document.getElementById("noise");

const pointer = { x: 0.5, y: 0.5, active: false };
const seeds = [];
let cols = 0;
let rows = 0;
let cellSize = 24;
let t = 0;
let hueBase = 210;

function resize() {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cellSize = Math.max(14, Math.min(32, window.innerWidth / 38));
  cols = Math.ceil(window.innerWidth / cellSize);
  rows = Math.ceil(window.innerHeight / cellSize);
}

function wave(nx, ny, time) {
  const drift = Number(driftInput.value) / 100;
  const noise = Number(noiseInput.value) / 100;
  const pFalloff = pointer.active
    ? 1 / (0.08 + Math.hypot(nx - pointer.x, ny - pointer.y))
    : 0;

  let seedWave = 0;
  for (let i = seeds.length - 1; i >= 0; i -= 1) {
    const s = seeds[i];
    const age = time - s.t0;
    if (age > 8) {
      seeds.splice(i, 1);
      continue;
    }
    const d = Math.hypot(nx - s.x, ny - s.y);
    seedWave += Math.sin(age * 8 - d * 18) * Math.exp(-age * 0.45 - d * 1.8);
  }

  const a = Math.sin(nx * 9 + time * (0.9 + drift * 1.8));
  const b = Math.cos(ny * 10 - time * (1.2 + drift * 1.5));
  const c = Math.sin((nx + ny) * 6 + time * 0.7);
  const field = a * 0.42 + b * 0.38 + c * noise * 0.6 + seedWave * 1.1 + pFalloff * 0.08;
  return field;
}

function draw(timeMs) {
  const time = timeMs * 0.001;
  t = time;
  hueBase = 200 + Math.sin(time * 0.21) * 32;

  ctx.fillStyle = "rgba(4, 8, 20, 0.22)";
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const nx = x / Math.max(1, cols - 1);
      const ny = y / Math.max(1, rows - 1);
      const f = wave(nx, ny, time);

      const amp = Math.min(1, Math.abs(f));
      const angle = f * Math.PI;
      const px = x * cellSize + cellSize * 0.5;
      const py = y * cellSize + cellSize * 0.5;
      const len = (cellSize * 0.35 + amp * cellSize * 0.45) * (0.8 + amp * 0.7);

      ctx.strokeStyle = `hsla(${hueBase + f * 70}, 86%, ${50 + amp * 24}%, ${0.1 + amp * 0.62})`;
      ctx.lineWidth = 1 + amp * 1.7;
      ctx.beginPath();
      ctx.moveTo(px - Math.cos(angle) * len, py - Math.sin(angle) * len);
      ctx.lineTo(px + Math.cos(angle) * len, py + Math.sin(angle) * len);
      ctx.stroke();
    }
  }

  requestAnimationFrame(draw);
}

canvas.addEventListener("pointermove", (event) => {
  pointer.x = event.clientX / Math.max(1, window.innerWidth);
  pointer.y = event.clientY / Math.max(1, window.innerHeight);
  pointer.active = true;
});

canvas.addEventListener("pointerleave", () => {
  pointer.active = false;
});

canvas.addEventListener("pointerdown", (event) => {
  seeds.push({
    x: event.clientX / Math.max(1, window.innerWidth),
    y: event.clientY / Math.max(1, window.innerHeight),
    t0: t,
  });
});

window.addEventListener("resize", resize);

resize();
ctx.fillStyle = "#040814";
ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
requestAnimationFrame(draw);
