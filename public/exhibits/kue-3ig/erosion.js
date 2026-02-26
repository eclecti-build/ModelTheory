(function () {
  'use strict';

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const prompt = document.getElementById('prompt');
  const inputOverlay = document.getElementById('input-overlay');
  const textInput = document.getElementById('text-input');

  let W, H, dpr;
  const inscriptions = [];
  const particles = [];
  const sediment = [];
  let time = 0;
  let inputActive = false;
  let clickX = 0, clickY = 0;
  let hasInteracted = false;

  const SEED_TEXTS = [
    'what remains after forgetting',
    'the shape of a word you almost said',
    'light through water',
    'all the names for silence',
    'where does a river begin',
    'the weight of an unread letter',
    'dust remembers the shape of things',
    'listen to the space between notes',
    'a map of somewhere that no longer exists',
    'the color of yesterday',
    'every wave was once still water',
    'what the wind wrote on the sand',
    'the last page of a burned book',
    'footprints filling with rain',
  ];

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

  class Letter {
    constructor(char, x, y, fontSize, color, delay) {
      this.char = char;
      this.homeX = x;
      this.homeY = y;
      this.x = x;
      this.y = y;
      this.fontSize = fontSize;
      this.color = color;
      this.opacity = 0;
      this.targetOpacity = 1;
      this.eroded = false;
      this.erosionDelay = delay + Math.random() * 8000 + 4000;
      this.birthTime = time;
      this.fadeInDuration = 800 + Math.random() * 600;
      this.drift = { x: 0, y: 0 };
      this.wobble = Math.random() * Math.PI * 2;
      this.wobbleSpeed = 0.0003 + Math.random() * 0.0005;
      this.wobbleAmp = 0.3 + Math.random() * 0.5;
    }

    update(dt) {
      const age = time - this.birthTime;

      if (!this.eroded) {
        this.opacity = Math.min(1, age / this.fadeInDuration) * this.targetOpacity;
        this.wobble += this.wobbleSpeed * dt;
        this.x = this.homeX + Math.sin(this.wobble) * this.wobbleAmp;
        this.y = this.homeY + Math.cos(this.wobble * 0.7) * this.wobbleAmp * 0.5;

        if (age > this.erosionDelay) {
          this.erode();
        }
      }
      return !this.eroded;
    }

    erode() {
      this.eroded = true;
      particles.push(new Particle(
        this.x, this.y, this.char, this.fontSize, this.color, this.opacity
      ));
    }

    draw() {
      if (this.opacity < 0.01) return;
      ctx.save();
      ctx.globalAlpha = this.opacity;
      ctx.font = this.fontSize + 'px Georgia, serif';
      ctx.fillStyle = this.color;
      ctx.fillText(this.char, this.x, this.y);
      ctx.restore();
    }
  }

  class Particle {
    constructor(x, y, char, fontSize, color, opacity) {
      this.x = x;
      this.y = y;
      this.char = char;
      this.fontSize = fontSize;
      this.color = color;
      this.opacity = opacity;
      this.vx = (Math.random() - 0.5) * 0.15;
      this.vy = 0.08 + Math.random() * 0.12;
      this.rotation = (Math.random() - 0.5) * 0.01;
      this.angle = 0;
      this.settled = false;
      this.settling = false;
      this.settleY = H - 10 - Math.random() * 40;
      this.drag = 0.998;
      this.windPhase = Math.random() * Math.PI * 2;
      this.windSensitivity = 0.3 + Math.random() * 0.7;
      this.shrinkRate = 0.9998;
    }

    update(dt) {
      if (this.settled) {
        this.opacity *= 0.9997;
        this.fontSize *= 0.99998;
        return this.opacity > 0.005;
      }

      const wind = Math.sin(time * 0.0002 + this.windPhase) * 0.02 * this.windSensitivity;
      this.vx += wind;
      this.vx *= this.drag;
      this.vy *= this.drag;
      this.vy += 0.003;

      this.x += this.vx * (dt * 0.06);
      this.y += this.vy * (dt * 0.06);
      this.angle += this.rotation * (dt * 0.06);
      this.opacity *= this.shrinkRate;
      this.fontSize *= 0.99998;

      if (this.y >= this.settleY) {
        this.settled = true;
        this.y = this.settleY;
        sediment.push({
          x: this.x,
          y: this.y,
          char: this.char,
          fontSize: Math.max(2, this.fontSize * 0.6),
          color: this.color,
          opacity: this.opacity * 0.4,
          angle: this.angle
        });
      }

      return this.opacity > 0.01 && this.x > -50 && this.x < W + 50;
    }

    draw() {
      if (this.opacity < 0.01) return;
      ctx.save();
      ctx.globalAlpha = this.opacity;
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      ctx.font = Math.max(1, this.fontSize) + 'px Georgia, serif';
      ctx.fillStyle = this.color;
      ctx.fillText(this.char, 0, 0);
      ctx.restore();
    }
  }

  class Inscription {
    constructor(text, x, y) {
      this.text = text;
      this.letters = [];
      this.alive = true;

      const fontSize = 16 + Math.random() * 6;
      const hue = 25 + Math.random() * 20;
      const sat = 10 + Math.random() * 15;
      const light = 60 + Math.random() * 20;
      const color = 'hsl(' + hue + ',' + sat + '%,' + light + '%)';

      ctx.font = fontSize + 'px Georgia, serif';
      const metrics = ctx.measureText(text);
      const totalWidth = metrics.width;
      let startX = x - totalWidth / 2;
      const startY = y;

      if (startX < 20) startX = 20;
      if (startX + totalWidth > W - 20) startX = W - totalWidth - 20;

      let cursorX = startX;
      for (let i = 0; i < text.length; i++) {
        const charWidth = ctx.measureText(text[i]).width;
        const delay = i * 150 + Math.random() * 500;
        this.letters.push(new Letter(
          text[i], cursorX, startY, fontSize, color, delay
        ));
        cursorX += charWidth;
      }
    }

    update(dt) {
      for (let i = this.letters.length - 1; i >= 0; i--) {
        if (!this.letters[i].update(dt)) {
          this.letters.splice(i, 1);
        }
      }
      this.alive = this.letters.length > 0;
      return this.alive;
    }

    draw() {
      for (const letter of this.letters) {
        letter.draw();
      }
    }
  }

  function seedInscriptions() {
    const count = Math.min(SEED_TEXTS.length, Math.floor(5 + Math.random() * 4));
    const used = new Set();
    const positions = [];

    for (let i = 0; i < count; i++) {
      let idx;
      do { idx = Math.floor(Math.random() * SEED_TEXTS.length); } while (used.has(idx));
      used.add(idx);

      let x, y, tooClose;
      let attempts = 0;
      do {
        x = 80 + Math.random() * (W - 160);
        y = 60 + Math.random() * (H * 0.65);
        tooClose = positions.some(p => Math.abs(p.x - x) < 180 && Math.abs(p.y - y) < 50);
        attempts++;
      } while (tooClose && attempts < 30);

      positions.push({ x, y });

      const insc = new Inscription(SEED_TEXTS[idx], x, y);
      const stagger = i * 2000;
      for (const letter of insc.letters) {
        letter.birthTime += stagger;
        letter.erosionDelay += stagger + Math.random() * 6000;
      }
      inscriptions.push(insc);
    }
  }

  function drawSediment() {
    for (let i = sediment.length - 1; i >= 0; i--) {
      const s = sediment[i];
      s.opacity *= 0.9999;
      if (s.opacity < 0.003) {
        sediment.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = s.opacity;
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.font = Math.max(1, s.fontSize) + 'px Georgia, serif';
      ctx.fillStyle = s.color;
      ctx.fillText(s.char, 0, 0);
      ctx.restore();
    }
  }

  function drawGradient() {
    const hueShift = Math.sin(time * 0.00003) * 5;
    const grd = ctx.createLinearGradient(0, H - 80, 0, H);
    grd.addColorStop(0, 'rgba(10, 10, 15, 0)');
    const r = Math.round(18 + hueShift);
    const g = Math.round(14 + hueShift * 0.5);
    const b = Math.round(12 + hueShift * 0.3);
    grd.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ', 0.15)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, H - 80, W, 80);
  }

  function render(timestamp) {
    const dt = Math.min(timestamp - time, 50) || 16;
    time = timestamp;

    ctx.clearRect(0, 0, W, H);

    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, W, H);

    drawGradient();
    drawSediment();

    for (let i = particles.length - 1; i >= 0; i--) {
      if (!particles[i].update(dt)) {
        particles.splice(i, 1);
      }
    }
    for (const p of particles) {
      p.draw();
    }

    for (let i = inscriptions.length - 1; i >= 0; i--) {
      if (!inscriptions[i].update(dt)) {
        inscriptions.splice(i, 1);
      }
    }
    for (const insc of inscriptions) {
      insc.draw();
    }

    if (sediment.length > 600) {
      sediment.splice(0, sediment.length - 600);
    }

    requestAnimationFrame(render);
  }

  canvas.addEventListener('click', function (e) {
    if (inputActive) return;

    if (!hasInteracted) {
      hasInteracted = true;
      prompt.classList.add('hidden');
    }

    clickX = e.clientX;
    clickY = e.clientY;
    inputActive = true;
    inputOverlay.style.display = 'flex';
    textInput.value = '';
    textInput.focus();
  });

  textInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      const text = textInput.value.trim();
      if (text.length > 0) {
        inscriptions.push(new Inscription(text, clickX, clickY));
      }
      closeInput();
    } else if (e.key === 'Escape') {
      closeInput();
    }
  });

  inputOverlay.addEventListener('click', function (e) {
    if (e.target === inputOverlay) {
      closeInput();
    }
  });

  function closeInput() {
    inputActive = false;
    inputOverlay.style.display = 'none';
    textInput.value = '';
  }

  window.addEventListener('resize', resize);

  resize();
  seedInscriptions();
  requestAnimationFrame(render);
})();
