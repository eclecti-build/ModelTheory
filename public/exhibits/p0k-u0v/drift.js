(() => {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');

  let W, H;
  let mouse = { x: -1000, y: -1000 };
  let particles = [];
  let time = 0;
  let paused = false;
  let mode = 'flow'; // 'flow', 'orbit', 'scatter'

  const PARTICLE_COUNT = 1800;
  const TRAIL_ALPHA = 0.04;
  const NOISE_SCALE = 0.003;
  const MOUSE_RADIUS = 180;

  const palettes = {
    flow: ['#6366f1', '#8b5cf6', '#a78bfa', '#c4b5fd', '#818cf8'],
    orbit: ['#f472b6', '#fb7185', '#fda4af', '#e879f9', '#d946ef'],
    scatter: ['#34d399', '#2dd4bf', '#67e8f9', '#38bdf8', '#22d3ee']
  };

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  // Simple 2D noise approximation using sin combinations
  function noise2D(x, y) {
    const a = Math.sin(x * 1.2 + y * 0.7 + time * 0.3) * 0.5;
    const b = Math.sin(x * 0.8 - y * 1.1 + time * 0.2) * 0.5;
    const c = Math.sin(x * 0.5 + y * 0.5 + time * 0.15) * 0.3;
    return a + b + c;
  }

  function noise2DY(x, y) {
    const a = Math.sin(x * 0.9 - y * 1.3 + time * 0.25) * 0.5;
    const b = Math.sin(x * 1.1 + y * 0.6 - time * 0.35) * 0.5;
    const c = Math.sin(x * 0.4 - y * 0.9 + time * 0.1) * 0.3;
    return a + b + c;
  }

  class Particle {
    constructor() {
      this.reset();
    }

    reset() {
      this.x = Math.random() * (W || 1000);
      this.y = Math.random() * (H || 700);
      this.vx = 0;
      this.vy = 0;
      this.life = Math.random() * 300 + 200;
      this.maxLife = this.life;
      this.size = Math.random() * 2 + 0.5;
      this.colorIndex = Math.floor(Math.random() * 5);
    }

    update() {
      const nx = this.x * NOISE_SCALE;
      const ny = this.y * NOISE_SCALE;

      let fx, fy;

      if (mode === 'flow') {
        const angle = noise2D(nx, ny) * Math.PI * 2;
        fx = Math.cos(angle) * 1.2;
        fy = Math.sin(angle) * 1.2;
      } else if (mode === 'orbit') {
        const cx = W / 2;
        const cy = H / 2;
        const dx = this.x - cx;
        const dy = this.y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy) + 1;
        const angle = Math.atan2(dy, dx) + 0.03 + noise2D(nx, ny) * 0.3;
        const pull = Math.max(0, 1 - dist / (Math.min(W, H) * 0.45));
        fx = Math.cos(angle) * 1.5 - dx * pull * 0.002;
        fy = Math.sin(angle) * 1.5 - dy * pull * 0.002;
      } else {
        fx = noise2D(nx, ny) * 2.5;
        fy = noise2DY(nx, ny) * 2.5;
      }

      // Mouse interaction
      const mdx = this.x - mouse.x;
      const mdy = this.y - mouse.y;
      const mDist = Math.sqrt(mdx * mdx + mdy * mdy);
      if (mDist < MOUSE_RADIUS && mDist > 0) {
        const force = (1 - mDist / MOUSE_RADIUS) * 3;
        if (mode === 'scatter') {
          fx += (mdx / mDist) * force;
          fy += (mdy / mDist) * force;
        } else {
          const perpX = -mdy / mDist;
          const perpY = mdx / mDist;
          fx += perpX * force * 2;
          fy += perpY * force * 2;
        }
      }

      this.vx = this.vx * 0.92 + fx * 0.08;
      this.vy = this.vy * 0.92 + fy * 0.08;
      this.x += this.vx;
      this.y += this.vy;
      this.life--;

      if (this.life <= 0 || this.x < -50 || this.x > W + 50 ||
          this.y < -50 || this.y > H + 50) {
        this.reset();
      }
    }

    draw() {
      const palette = palettes[mode];
      const alpha = Math.min(1, this.life / 50, (this.maxLife - this.life) / 30);
      const color = palette[this.colorIndex];
      const r = parseInt(color.slice(1, 3), 16);
      const g = parseInt(color.slice(3, 5), 16);
      const b = parseInt(color.slice(5, 7), 16);

      ctx.fillStyle = `rgba(${r},${g},${b},${alpha * 0.7})`;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function init() {
    resize();
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push(new Particle());
    }
  }

  function render() {
    if (paused) {
      requestAnimationFrame(render);
      return;
    }

    ctx.fillStyle = `rgba(10, 10, 18, ${TRAIL_ALPHA})`;
    ctx.fillRect(0, 0, W, H);

    time += 0.01;

    for (let i = 0; i < particles.length; i++) {
      particles[i].update();
      particles[i].draw();
    }

    requestAnimationFrame(render);
  }

  // Events
  window.addEventListener('resize', resize);

  canvas.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
  }, { passive: false });

  canvas.addEventListener('mouseleave', () => {
    mouse.x = -1000;
    mouse.y = -1000;
  });

  canvas.addEventListener('touchend', () => {
    mouse.x = -1000;
    mouse.y = -1000;
  });

  // Controls
  const btnFlow = document.getElementById('btn-flow');
  const btnOrbit = document.getElementById('btn-orbit');
  const btnScatter = document.getElementById('btn-scatter');
  const btnPause = document.getElementById('btn-pause');

  function setMode(newMode) {
    mode = newMode;
    [btnFlow, btnOrbit, btnScatter].forEach(b => b.classList.remove('active'));
    if (newMode === 'flow') btnFlow.classList.add('active');
    if (newMode === 'orbit') btnOrbit.classList.add('active');
    if (newMode === 'scatter') btnScatter.classList.add('active');
  }

  btnFlow.addEventListener('click', () => setMode('flow'));
  btnOrbit.addEventListener('click', () => setMode('orbit'));
  btnScatter.addEventListener('click', () => setMode('scatter'));
  btnPause.addEventListener('click', () => {
    paused = !paused;
    btnPause.textContent = paused ? 'Play' : 'Pause';
  });

  setMode('flow');
  init();
  render();
})();
