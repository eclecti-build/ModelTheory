(function () {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');

  let width, height;
  const echoes = [];
  const MAX_ECHOES = 40;
  const SPREAD = 120;
  const WAVE_WIDTH = 35;
  const CELL_SIZE = 14;
  const BASE_RADIUS = 1.2;
  const PEAK_RADIUS = 3.5;

  function resize() {
    width = canvas.width = canvas.clientWidth;
    height = canvas.height = canvas.clientHeight;
  }

  function addEcho(x, y) {
    echoes.push({ x, y, t: performance.now() / 1000 });
    if (echoes.length > MAX_ECHOES) echoes.shift();
  }

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    addEcho(e.clientX - rect.left, e.clientY - rect.top);
  });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    addEcho(t.clientX - rect.left, t.clientY - rect.top);
  }, { passive: false });

  function sample(x, y, now) {
    let sum = 0;
    for (let i = 0; i < echoes.length; i++) {
      const e = echoes[i];
      const r = (now - e.t) * SPREAD;
      const d = Math.hypot(x - e.x, y - e.y);
      const diff = Math.abs(d - r);
      if (diff < WAVE_WIDTH) {
        sum += 1 - diff / WAVE_WIDTH;
      }
    }
    return Math.min(1, sum);
  }

  function animate() {
    const now = performance.now() / 1000;
    ctx.fillStyle = '#0a0a12';
    ctx.fillRect(0, 0, width, height);

    const cols = Math.ceil(width / CELL_SIZE) + 1;
    const rows = Math.ceil(height / CELL_SIZE) + 1;

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const px = col * CELL_SIZE;
        const py = row * CELL_SIZE;
        const s = sample(px, py, now);

        const radius = BASE_RADIUS + (PEAK_RADIUS - BASE_RADIUS) * s;
        const alpha = 0.15 + 0.7 * s;

        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(200, 220, 255, ${alpha})`;
        ctx.fill();
      }
    }

    requestAnimationFrame(animate);
  }

  resize();
  window.addEventListener('resize', resize);
  addEcho(width / 2, height / 2);
  animate();
})();
