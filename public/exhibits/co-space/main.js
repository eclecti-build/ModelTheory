const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d");

const pointer = {
  x: 0.5,
  y: 0.5,
  down: false,
};

const stars = [];
const STAR_COUNT = 680;
let w = 0;
let h = 0;
let dpr = 1;
let t = 0;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  w = window.innerWidth;
  h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (!stars.length) {
    for (let i = 0; i < STAR_COUNT; i += 1) {
      stars.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.9,
        vy: (Math.random() - 0.5) * 0.9,
        mass: 0.5 + Math.random() * 1.5,
        hue: 200 + Math.random() * 120,
        seed: Math.random() * Math.PI * 2,
      });
    }
  } else {
    for (const star of stars) {
      star.x = Math.min(Math.max(star.x, 0), w);
      star.y = Math.min(Math.max(star.y, 0), h);
    }
  }
}

function onPointerMove(event) {
  const nx = event.clientX / Math.max(w, 1);
  const ny = event.clientY / Math.max(h, 1);
  pointer.x = Math.min(Math.max(nx, 0), 1);
  pointer.y = Math.min(Math.max(ny, 0), 1);
}

function onPointerDown() {
  pointer.down = true;
}

function onPointerUp() {
  pointer.down = false;
}

function step() {
  t += 0.008;
  const px = pointer.x * w;
  const py = pointer.y * h;
  const pullBase = pointer.down ? 180 : 72;

  ctx.fillStyle = "rgba(2, 2, 8, 0.22)";
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < stars.length; i += 1) {
    const star = stars[i];
    const dx = px - star.x;
    const dy = py - star.y;
    const distSq = dx * dx + dy * dy + 24;
    const influence = pullBase / distSq;

    star.vx += dx * influence * 0.09;
    star.vy += dy * influence * 0.09;

    const wave = Math.sin(t * 2.2 + star.seed) * 0.02;
    const drift = 0.005 + star.mass * 0.002;
    star.vx += Math.cos(star.seed + t) * wave * drift;
    star.vy += Math.sin(star.seed * 0.8 - t * 1.4) * wave * drift;

    star.vx *= 0.987;
    star.vy *= 0.987;
    star.x += star.vx;
    star.y += star.vy;

    if (star.x < -10) star.x = w + 10;
    if (star.x > w + 10) star.x = -10;
    if (star.y < -10) star.y = h + 10;
    if (star.y > h + 10) star.y = -10;
  }

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (let i = 0; i < stars.length; i += 1) {
    const star = stars[i];
    const speed = Math.hypot(star.vx, star.vy);
    const radius = 0.55 + star.mass * 0.6 + Math.min(speed, 1.4) * 0.45;
    const alpha = 0.3 + Math.min(0.65, speed * 0.45);

    ctx.fillStyle = `hsla(${star.hue}, 85%, 72%, ${alpha})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft mesh links are distance-gated to keep rendering performant.
  ctx.lineWidth = 0.7;
  for (let i = 0; i < stars.length; i += 1) {
    const a = stars[i];
    for (let j = i + 1; j < i + 5 && j < stars.length; j += 1) {
      const b = stars[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d > 60) continue;
      const opacity = (1 - d / 60) * 0.16;
      ctx.strokeStyle = `rgba(166, 200, 255, ${opacity})`;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  ctx.restore();

  requestAnimationFrame(step);
}

window.addEventListener("resize", resize);
window.addEventListener("pointermove", onPointerMove, { passive: true });
window.addEventListener("pointerdown", onPointerDown);
window.addEventListener("pointerup", onPointerUp);
window.addEventListener("pointercancel", onPointerUp);
window.addEventListener("mouseleave", onPointerUp);

resize();
step();
