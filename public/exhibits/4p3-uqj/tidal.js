(function () {
  'use strict';

  const PHRASES = [
    'the shape of a thought before it becomes a word',
    'meaning moves like water over stones',
    'every sentence is a small act of faith',
    'grammar is the skeleton of attention',
    'language leans toward what it cannot say',
    'a vowel is an open door',
    'consonants are the bones of breath',
    'silence is the punctuation of presence',
    'words dissolve at the edges',
    'syntax is rhythm made visible',
    'to name a thing is to change it',
    'the alphabet is an ancient river',
    'each letter carries the weight of its history',
    'speech is sculpture in time',
    'a sentence bends light',
  ];

  const VOWELS = new Set('aeiouAEIOU');

  const svg = document.getElementById('field');
  const waveContainer = document.getElementById('wave-container');
  const rippleContainer = document.getElementById('ripple-container');
  const letterParticles = document.getElementById('letter-particles');
  const phraseDisplay = document.getElementById('phrase-display');
  const hint = document.getElementById('hint');

  let W, H;
  let time = 0;
  let waves = [];
  let ripples = [];
  let particles = [];
  let audioCtx = null;
  let clickCount = 0;
  let phraseIndex = 0;
  let currentPhrase = null;
  let phraseTimeout = null;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  window.addEventListener('resize', resize);
  resize();

  // --- Character analysis ---

  function charProps(ch) {
    const lower = ch.toLowerCase();
    const code = lower.charCodeAt(0);
    const isLetter = code >= 97 && code <= 122;
    const isVowel = VOWELS.has(ch);
    const alphaPos = isLetter ? (code - 97) / 25 : 0.5;
    return { ch, isLetter, isVowel, alphaPos };
  }

  function phraseToWaveParams(phrase) {
    const chars = phrase.split('').map(charProps);
    const letters = chars.filter(c => c.isLetter);
    if (letters.length === 0) return null;

    const vowelRatio = letters.filter(c => c.isVowel).length / letters.length;
    const avgPos = letters.reduce((s, c) => s + c.alphaPos, 0) / letters.length;
    const spread = Math.sqrt(
      letters.reduce((s, c) => s + (c.alphaPos - avgPos) ** 2, 0) / letters.length
    );

    return {
      frequency: 0.5 + vowelRatio * 3,
      amplitude: 0.15 + spread * 0.35,
      phase: avgPos * Math.PI * 2,
      speed: 0.2 + (1 - vowelRatio) * 0.6,
      yCenter: 0.3 + avgPos * 0.4,
      gradientId: `wave-grad-${1 + Math.floor(avgPos * 3.99)}`,
      letterCount: letters.length,
    };
  }

  // --- Wave rendering ---

  function createWavePath(params, t) {
    const steps = Math.max(40, Math.floor(W / 12));
    const { frequency, amplitude, phase, speed, yCenter } = params;
    const amp = amplitude * H;
    const cy = yCenter * H;

    let d = `M 0 ${H}`;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * W;
      const nx = x / W;
      const y =
        cy +
        amp * Math.sin(nx * frequency * Math.PI * 2 + t * speed + phase) *
        (0.6 + 0.4 * Math.sin(nx * 1.3 + t * 0.15)) +
        amp * 0.3 * Math.sin(nx * frequency * 1.7 * Math.PI * 2 + t * speed * 0.7 + phase * 1.4);

      if (i === 0) {
        d += ` L 0 ${y}`;
      }
      d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    d += ` L ${W} ${H} Z`;
    return d;
  }

  function addWave(params) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill', `url(#${params.gradientId})`);
    path.setAttribute('filter', 'url(#soft-blur)');
    path.style.opacity = '0';
    path.style.transition = 'opacity 3s ease';
    waveContainer.appendChild(path);

    const wave = { path, params, birthTime: time, opacity: 0, maxOpacity: 0.85 };
    waves.push(wave);

    requestAnimationFrame(() => {
      path.style.opacity = '0.85';
    });

    // keep wave count reasonable
    if (waves.length > 12) {
      const old = waves.shift();
      old.path.style.opacity = '0';
      setTimeout(() => old.path.remove(), 3000);
    }

    return wave;
  }

  // --- Ripples ---

  function addRipple(cx, cy, word) {
    const props = phraseToWaveParams(word);
    if (!props) return;

    const maxR = 60 + props.letterCount * 8;
    const rings = 3 + Math.floor(props.frequency);

    for (let i = 0; i < rings; i++) {
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      circle.setAttribute('cx', cx);
      circle.setAttribute('cy', cy);
      circle.setAttribute('rx', 0);
      circle.setAttribute('ry', 0);
      circle.setAttribute('fill', 'none');
      circle.setAttribute('stroke', props.gradientId.includes('1') ? '#b8705a' :
        props.gradientId.includes('2') ? '#7a9e7e' :
        props.gradientId.includes('3') ? '#6b8cae' : '#c4956b');
      circle.setAttribute('stroke-width', '1.5');
      circle.setAttribute('stroke-opacity', '0.6');
      rippleContainer.appendChild(circle);

      ripples.push({
        el: circle,
        cx, cy,
        delay: i * 0.15,
        maxR: maxR + i * 20,
        age: 0,
        duration: 2.5 + i * 0.4,
      });
    }
  }

  function updateRipples(dt) {
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.age += dt;
      const effective = r.age - r.delay;
      if (effective < 0) continue;

      const progress = Math.min(effective / r.duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      const radius = eased * r.maxR;
      const opacity = 0.6 * (1 - progress);

      r.el.setAttribute('rx', radius);
      r.el.setAttribute('ry', radius * 0.4);
      r.el.setAttribute('stroke-opacity', opacity);

      if (progress >= 1) {
        r.el.remove();
        ripples.splice(i, 1);
      }
    }
  }

  // --- Letter particles ---

  function spawnLetterParticles(cx, cy, word) {
    const chars = word.split('').filter(c => /[a-zA-Z]/.test(c));
    const count = Math.min(chars.length, 10);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const speed = 30 + Math.random() * 50;
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', cx);
      text.setAttribute('y', cy);
      text.setAttribute('class', 'letter-glyph');
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('dominant-baseline', 'central');
      text.setAttribute('font-size', `${12 + Math.random() * 10}px`);
      text.textContent = chars[i];
      letterParticles.appendChild(text);

      particles.push({
        el: text,
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        age: 0,
        duration: 2 + Math.random() * 1.5,
        gravity: 15 + Math.random() * 10,
      });

      requestAnimationFrame(() => { text.style.opacity = '0.8'; });
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      const progress = p.age / p.duration;

      if (progress >= 1) {
        p.el.remove();
        particles.splice(i, 1);
        continue;
      }

      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.99;

      const fade = progress < 0.2 ? progress / 0.2 : 1 - ((progress - 0.2) / 0.8);
      p.el.setAttribute('x', p.x);
      p.el.setAttribute('y', p.y);
      p.el.style.opacity = (fade * 0.8).toFixed(2);
    }
  }

  // --- Audio ---

  function initAudio() {
    if (audioCtx) return;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      audioCtx = null;
    }
  }

  function playTone(params) {
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const baseFreq = 180 + params.yCenter * 300;
    const now = audioCtx.currentTime;

    // two gentle oscillators
    for (let i = 0; i < 2; i++) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const filter = audioCtx.createBiquadFilter();

      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(
        baseFreq * (1 + params.frequency * 0.3) * (i === 0 ? 1 : 1.498),
        now
      );
      osc.frequency.exponentialRampToValueAtTime(
        baseFreq * 0.8,
        now + 2
      );

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(800 + params.amplitude * 2000, now);
      filter.frequency.exponentialRampToValueAtTime(200, now + 2.5);
      filter.Q.setValueAtTime(1.5, now);

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.04 * (i === 0 ? 1 : 0.4), now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now);
      osc.stop(now + 3);
    }
  }

  // --- Interaction ---

  function showPhrase(phrase) {
    if (phraseTimeout) clearTimeout(phraseTimeout);
    phraseDisplay.className = 'fading';

    setTimeout(() => {
      phraseDisplay.textContent = phrase;
      phraseDisplay.className = 'visible';
    }, currentPhrase ? 600 : 50);

    currentPhrase = phrase;
    phraseTimeout = setTimeout(() => {
      phraseDisplay.className = 'fading';
      phraseTimeout = null;
    }, 5000);
  }

  function handleClick(e) {
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;

    clickCount++;
    if (clickCount === 2) {
      hint.className = 'hidden';
    }

    initAudio();

    const phrase = PHRASES[phraseIndex % PHRASES.length];
    phraseIndex++;

    const words = phrase.split(' ');
    const word = words[Math.floor(Math.random() * words.length)];

    const params = phraseToWaveParams(phrase);
    if (params) {
      // shift wave center toward click position
      params.yCenter = 0.15 + (y / H) * 0.55;
      addWave(params);
      playTone(params);
    }

    addRipple(x, y, word);
    spawnLetterParticles(x, y, word);
    showPhrase(phrase);
  }

  document.addEventListener('click', handleClick);
  document.addEventListener('touchstart', function (e) {
    e.preventDefault();
    const touch = e.touches[0];
    handleClick({ clientX: touch.clientX, clientY: touch.clientY });
  }, { passive: false });

  // --- Seed initial waves ---

  function seedWaves() {
    const initial = [
      PHRASES[0],
      PHRASES[3],
      PHRASES[7],
    ];
    initial.forEach((phrase, i) => {
      const params = phraseToWaveParams(phrase);
      if (params) {
        params.yCenter = 0.25 + i * 0.2;
        addWave(params);
      }
    });
  }

  // --- Ambient motion: slow background swell ---

  let ambientPhase = 0;

  function createAmbientPath(t) {
    const steps = 30;
    const cy = H * 0.55;
    const amp = H * 0.08;
    let d = `M 0 ${H}`;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * W;
      const nx = x / W;
      const y = cy +
        amp * Math.sin(nx * 2.2 + t * 0.08) +
        amp * 0.5 * Math.sin(nx * 3.7 + t * 0.13 + 1.2);
      if (i === 0) d += ` L 0 ${y}`;
      d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    d += ` L ${W} ${H} Z`;
    return d;
  }

  const ambientPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  ambientPath.setAttribute('fill', 'url(#ripple-grad)');
  ambientPath.setAttribute('filter', 'url(#soft-blur)');
  ambientPath.style.opacity = '0.25';
  waveContainer.insertBefore(ambientPath, waveContainer.firstChild);

  // --- Main loop ---

  let lastTime = performance.now();

  function tick(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    time += dt;
    ambientPhase += dt;

    // update ambient background swell
    ambientPath.setAttribute('d', createAmbientPath(ambientPhase));

    // update waves
    for (const wave of waves) {
      const age = time - wave.birthTime;
      wave.path.setAttribute('d', createWavePath(wave.params, time));
      // slow fade after 30s
      if (age > 30) {
        const fade = Math.max(0, 1 - (age - 30) / 15);
        wave.path.style.opacity = (fade * wave.maxOpacity).toFixed(2);
      }
    }

    // remove fully faded waves
    for (let i = waves.length - 1; i >= 0; i--) {
      if (time - waves[i].birthTime > 45) {
        waves[i].path.remove();
        waves.splice(i, 1);
      }
    }

    updateRipples(dt);
    updateParticles(dt);

    requestAnimationFrame(tick);
  }

  seedWaves();
  requestAnimationFrame(tick);
})();
