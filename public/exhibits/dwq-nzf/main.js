(function () {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');

  let W, H;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener('resize', resize);

  // Digit segment definitions on a 5x7 grid
  // Each digit is represented as a 7-row x 5-col bitmap
  const DIGIT_MAPS = {
    '0': [
      [0,1,1,1,0],
      [1,0,0,0,1],
      [1,0,0,1,1],
      [1,0,1,0,1],
      [1,1,0,0,1],
      [1,0,0,0,1],
      [0,1,1,1,0]
    ],
    '1': [
      [0,0,1,0,0],
      [0,1,1,0,0],
      [1,0,1,0,0],
      [0,0,1,0,0],
      [0,0,1,0,0],
      [0,0,1,0,0],
      [1,1,1,1,1]
    ],
    '2': [
      [0,1,1,1,0],
      [1,0,0,0,1],
      [0,0,0,0,1],
      [0,0,1,1,0],
      [0,1,0,0,0],
      [1,0,0,0,0],
      [1,1,1,1,1]
    ],
    '3': [
      [0,1,1,1,0],
      [1,0,0,0,1],
      [0,0,0,0,1],
      [0,0,1,1,0],
      [0,0,0,0,1],
      [1,0,0,0,1],
      [0,1,1,1,0]
    ],
    '4': [
      [0,0,0,1,0],
      [0,0,1,1,0],
      [0,1,0,1,0],
      [1,0,0,1,0],
      [1,1,1,1,1],
      [0,0,0,1,0],
      [0,0,0,1,0]
    ],
    '5': [
      [1,1,1,1,1],
      [1,0,0,0,0],
      [1,1,1,1,0],
      [0,0,0,0,1],
      [0,0,0,0,1],
      [1,0,0,0,1],
      [0,1,1,1,0]
    ],
    '6': [
      [0,1,1,1,0],
      [1,0,0,0,0],
      [1,0,0,0,0],
      [1,1,1,1,0],
      [1,0,0,0,1],
      [1,0,0,0,1],
      [0,1,1,1,0]
    ],
    '7': [
      [1,1,1,1,1],
      [0,0,0,0,1],
      [0,0,0,1,0],
      [0,0,1,0,0],
      [0,0,1,0,0],
      [0,0,1,0,0],
      [0,0,1,0,0]
    ],
    '8': [
      [0,1,1,1,0],
      [1,0,0,0,1],
      [1,0,0,0,1],
      [0,1,1,1,0],
      [1,0,0,0,1],
      [1,0,0,0,1],
      [0,1,1,1,0]
    ],
    '9': [
      [0,1,1,1,0],
      [1,0,0,0,1],
      [1,0,0,0,1],
      [0,1,1,1,1],
      [0,0,0,0,1],
      [0,0,0,0,1],
      [0,1,1,1,0]
    ],
    ':': [
      [0,0,0,0,0],
      [0,0,1,0,0],
      [0,0,1,0,0],
      [0,0,0,0,0],
      [0,0,1,0,0],
      [0,0,1,0,0],
      [0,0,0,0,0]
    ]
  };

  const PARTICLES_PER_CELL = 6;
  const COLS = 5;
  const ROWS = 7;

  // Warm sand/stone palette
  const COLORS = [
    { r: 210, g: 185, b: 155 },
    { r: 190, g: 165, b: 135 },
    { r: 230, g: 210, b: 180 },
    { r: 170, g: 150, b: 120 },
    { r: 200, g: 175, b: 145 },
    { r: 160, g: 140, b: 110 },
  ];

  function randomColor() {
    return COLORS[Math.floor(Math.random() * COLORS.length)];
  }

  class Particle {
    constructor(homeX, homeY, color) {
      this.homeX = homeX;
      this.homeY = homeY;
      this.x = homeX;
      this.y = homeY;
      this.vx = 0;
      this.vy = 0;
      this.color = color;
      this.size = 1.2 + Math.random() * 1.8;
      this.alpha = 0.6 + Math.random() * 0.4;
      this.eroding = false;
      this.erosionVx = 0;
      this.erosionVy = 0;
      this.settled = true;
      this.wanderAngle = Math.random() * Math.PI * 2;
      this.wanderSpeed = 0.1 + Math.random() * 0.3;
    }

    setHome(x, y) {
      this.homeX = x;
      this.homeY = y;
      this.settled = false;
      this.eroding = false;
    }

    erode(angle, force) {
      this.eroding = true;
      this.settled = false;
      this.erosionVx = Math.cos(angle) * force * (0.5 + Math.random() * 1.0);
      this.erosionVy = Math.sin(angle) * force * (0.5 + Math.random() * 1.0);
      this.erosionVy += (Math.random() - 0.5) * force * 0.5;
      this.erosionVx += (Math.random() - 0.5) * force * 0.3;
    }

    update() {
      if (this.eroding) {
        this.vx += this.erosionVx * 0.02;
        this.vy += this.erosionVy * 0.02;
        this.vy += 0.008; // slight gravity
        this.erosionVx *= 0.98;
        this.erosionVy *= 0.98;

        if (Math.abs(this.erosionVx) < 0.001 && Math.abs(this.erosionVy) < 0.001) {
          this.eroding = false;
        }
      }

      if (!this.eroding) {
        const dx = this.homeX - this.x;
        const dy = this.homeY - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist > 0.5) {
          const returnForce = 0.04 + Math.min(dist * 0.002, 0.06);
          this.vx += (dx / dist) * returnForce;
          this.vy += (dy / dist) * returnForce;
        } else {
          this.settled = true;
          this.wanderAngle += (Math.random() - 0.5) * 0.3;
          this.vx += Math.cos(this.wanderAngle) * this.wanderSpeed * 0.02;
          this.vy += Math.sin(this.wanderAngle) * this.wanderSpeed * 0.02;
        }
      }

      this.vx *= 0.92;
      this.vy *= 0.92;
      this.x += this.vx;
      this.y += this.vy;
    }

    draw(ctx) {
      const distFromHome = Math.sqrt(
        (this.x - this.homeX) ** 2 + (this.y - this.homeY) ** 2
      );
      const fadeFactor = Math.max(0, 1 - distFromHome / 200);
      const a = this.alpha * fadeFactor;
      if (a < 0.01) return;

      ctx.fillStyle = `rgba(${this.color.r},${this.color.g},${this.color.b},${a})`;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // A DigitField manages the particle population for one character position
  class DigitField {
    constructor(centerX, centerY, cellSize) {
      this.centerX = centerX;
      this.centerY = centerY;
      this.cellSize = cellSize;
      this.particles = [];
      this.currentChar = null;
      this.erosionTimer = 0;
      this.erosionPhase = false;

      // Pre-populate with max possible particles (all cells on)
      const maxParticles = ROWS * COLS * PARTICLES_PER_CELL;
      for (let i = 0; i < maxParticles; i++) {
        const color = randomColor();
        const p = new Particle(centerX, centerY, color);
        p.alpha = 0;
        this.particles.push(p);
      }
    }

    setChar(ch) {
      if (ch === this.currentChar) return;

      const prevChar = this.currentChar;
      this.currentChar = ch;

      if (prevChar !== null) {
        this.erosionPhase = true;
        this.erosionTimer = 0;
      }

      this._assignParticles(ch);
    }

    _assignParticles(ch) {
      const map = DIGIT_MAPS[ch];
      if (!map) return;

      const totalW = COLS * this.cellSize;
      const totalH = ROWS * this.cellSize;
      const startX = this.centerX - totalW / 2;
      const startY = this.centerY - totalH / 2;

      let pIdx = 0;

      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          const isOn = map[row][col];
          for (let k = 0; k < PARTICLES_PER_CELL; k++) {
            const p = this.particles[pIdx];
            if (isOn) {
              const cx = startX + col * this.cellSize + this.cellSize / 2;
              const cy = startY + row * this.cellSize + this.cellSize / 2;
              const px = cx + (Math.random() - 0.5) * this.cellSize * 0.8;
              const py = cy + (Math.random() - 0.5) * this.cellSize * 0.8;

              if (this.erosionPhase) {
                const windAngle = -0.3 + Math.random() * 0.6 - Math.PI / 2;
                p.erode(windAngle, 2 + Math.random() * 3);
              }

              p.setHome(px, py);
              p.alpha = 0.6 + Math.random() * 0.4;
              p.color = randomColor();
            } else {
              p.alpha = 0;
              p.setHome(this.centerX + (Math.random() - 0.5) * 40, this.centerY + (Math.random() - 0.5) * 40);
            }
            pIdx++;
          }
        }
      }
    }

    update() {
      if (this.erosionPhase) {
        this.erosionTimer++;
        if (this.erosionTimer > 30) {
          this.erosionPhase = false;
        }
      }

      for (let i = 0; i < this.particles.length; i++) {
        if (this.particles[i].alpha > 0.01) {
          this.particles[i].update();
        }
      }
    }

    draw(ctx) {
      for (let i = 0; i < this.particles.length; i++) {
        if (this.particles[i].alpha > 0.01) {
          this.particles[i].draw(ctx);
        }
      }
    }
  }

  // Ambient dust particles that float slowly across the scene
  class DustParticle {
    constructor() {
      this.reset();
    }

    reset() {
      this.x = Math.random() * W;
      this.y = Math.random() * H;
      this.vx = (Math.random() - 0.3) * 0.3;
      this.vy = -0.05 - Math.random() * 0.2;
      this.size = 0.4 + Math.random() * 0.8;
      this.alpha = 0.05 + Math.random() * 0.12;
      this.life = 0;
      this.maxLife = 300 + Math.random() * 600;
      const c = COLORS[Math.floor(Math.random() * COLORS.length)];
      this.color = c;
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;
      this.life++;
      if (this.life > this.maxLife || this.x < -20 || this.x > W + 20 || this.y < -20 || this.y > H + 20) {
        this.reset();
      }
    }

    draw(ctx) {
      const lifeFrac = this.life / this.maxLife;
      const fadeIn = Math.min(lifeFrac * 5, 1);
      const fadeOut = Math.max(1 - (lifeFrac - 0.7) / 0.3, 0);
      const a = this.alpha * fadeIn * (lifeFrac > 0.7 ? fadeOut : 1);
      if (a < 0.005) return;
      ctx.fillStyle = `rgba(${this.color.r},${this.color.g},${this.color.b},${a})`;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Build digit fields for HH:MM:SS
  let digitFields = [];
  let dustParticles = [];
  let lastTimeStr = '';

  function buildFields() {
    digitFields = [];

    const isSmall = W < 500;
    const cellSize = isSmall ? Math.max(4, W / 70) : Math.min(W / 55, H / 30, 14);
    const digitWidth = COLS * cellSize;
    const digitGap = cellSize * 1.2;
    const colonWidth = COLS * cellSize * 0.5;

    // Total width for HH:MM:SS = 6 digits + 2 colons + gaps
    const totalWidth = 6 * digitWidth + 2 * colonWidth + 7 * digitGap;
    let startX = (W - totalWidth) / 2 + digitWidth / 2;
    const centerY = H / 2;

    const charPositions = ['h1','h2',':','m1','m2',':','s1','s2'];

    for (let i = 0; i < charPositions.length; i++) {
      const isColon = charPositions[i] === ':';
      const w = isColon ? colonWidth : digitWidth;
      const field = new DigitField(startX + w / 2, centerY, cellSize);
      digitFields.push(field);
      startX += w + digitGap;
    }

    // Reinitialize dust
    const dustCount = Math.min(Math.floor(W * H / 4000), 200);
    dustParticles = [];
    for (let i = 0; i < dustCount; i++) {
      dustParticles.push(new DustParticle());
    }

    lastTimeStr = '';
  }

  buildFields();
  window.addEventListener('resize', () => {
    resize();
    buildFields();
  });

  function getTimeString() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    return h + ':' + m + ':' + s;
  }

  // Subtle vignette
  function drawVignette() {
    const gradient = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.7);
    gradient.addColorStop(0, 'rgba(10, 10, 15, 0)');
    gradient.addColorStop(1, 'rgba(10, 10, 15, 0.5)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);
  }

  // Ground texture: a faint gradient at the bottom suggesting accumulated sediment
  function drawGround() {
    const gradient = ctx.createLinearGradient(0, H * 0.85, 0, H);
    gradient.addColorStop(0, 'rgba(170, 150, 120, 0)');
    gradient.addColorStop(0.5, 'rgba(170, 150, 120, 0.015)');
    gradient.addColorStop(1, 'rgba(170, 150, 120, 0.03)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, H * 0.85, W, H * 0.15);
  }

  function frame() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, W, H);

    drawGround();

    const timeStr = getTimeString();
    if (timeStr !== lastTimeStr) {
      const chars = timeStr.split('');
      for (let i = 0; i < chars.length; i++) {
        if (digitFields[i]) {
          digitFields[i].setChar(chars[i]);
        }
      }
      lastTimeStr = timeStr;
    }

    for (let i = 0; i < digitFields.length; i++) {
      digitFields[i].update();
      digitFields[i].draw(ctx);
    }

    for (let i = 0; i < dustParticles.length; i++) {
      dustParticles[i].update();
      dustParticles[i].draw(ctx);
    }

    drawVignette();

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
