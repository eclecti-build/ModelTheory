(function () {
  'use strict';

  const LEXICON = [
    'littoral', 'estuary', 'meridian', 'phosphor', 'ablation',
    'undertow', 'lacustrine', 'pelagic', 'shoal', 'neap',
    'halcyon', 'sargasso', 'liminal', 'benthic', 'thermohaline',
    'brackish', 'embayment', 'laminar', 'plankton', 'salinity',
    'iridescent', 'pellucid', 'riparian', 'confluence', 'abyssal',
    'ephemeral', 'quiescent', 'leeward', 'tidemark', 'foreshore',
    'oolitic', 'spindrift', 'seiche', 'halocline', 'bathyal',
    'maelstrom', 'calving', 'groynes', 'isthmus', 'lagoon',
    'windward', 'cetacean', 'bioluminous', 'nautical', 'fathom',
    'archipelago', 'doldrums', 'equinox', 'solstice', 'monsoon'
  ];

  const PALETTES = {
    sky: ['#7a9bb5', '#8faab8', '#a3b8c4', '#6b8fa3', '#94afc0'],
    sea: ['#3a7a8c', '#4d8e9e', '#2d6b7a', '#5a9eae', '#1f5c6b'],
    sand: ['#b89f78', '#c4a87e', '#a89068', '#d4b88a', '#9a8460'],
    foam: ['#dce8e0', '#e8f0ea', '#c8dcd2', '#f0f4f0', '#d0e0d6'],
    dusk: ['#c48a6a', '#d49878', '#b47c5e', '#a86e52', '#dea888']
  };

  const svg = document.getElementById('tide-svg');
  const waveGroup = document.getElementById('wave-lines');
  const wordGroup = document.getElementById('word-group');
  const scene = document.getElementById('scene');

  let W, H;
  let time = 0;
  let words = [];
  let waveLines = [];
  let audioCtx = null;
  let interacted = false;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function svgNS() {
    return 'http://www.w3.org/2000/svg';
  }

  // Generate a sine-wave path string
  function wavePath(y, amplitude, frequency, phase, width) {
    let d = `M 0 ${y}`;
    const step = 8;
    for (let x = step; x <= width; x += step) {
      const yOff = Math.sin((x * frequency) / width * Math.PI * 2 + phase) * amplitude;
      const yOff2 = Math.sin((x * frequency * 0.7) / width * Math.PI * 2 + phase * 1.3) * amplitude * 0.4;
      d += ` L ${x} ${y + yOff + yOff2}`;
    }
    return d;
  }

  function createWaveLines() {
    waveGroup.innerHTML = '';
    waveLines = [];
    const lineCount = 18;

    for (let i = 0; i < lineCount; i++) {
      const yBase = H * 0.4 + (i / lineCount) * H * 0.55;
      const paletteKey = i < 4 ? 'sky' : i < 12 ? 'sea' : 'sand';
      const color = pick(PALETTES[paletteKey]);
      const amplitude = rand(4, 16 + i * 1.2);
      const frequency = rand(1.5, 4);
      const speed = rand(0.3, 0.9) * (i % 2 === 0 ? 1 : -1);
      const strokeWidth = rand(1, 3);

      const path = document.createElementNS(svgNS(), 'path');
      path.setAttribute('class', 'wave-line');
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', strokeWidth);
      path.setAttribute('opacity', rand(0.08, 0.25));
      waveGroup.appendChild(path);

      waveLines.push({ el: path, yBase, amplitude, frequency, speed, phase: rand(0, Math.PI * 2) });
    }
  }

  function createWord() {
    const text = pick(LEXICON);
    const paletteKey = pick(['sea', 'sky', 'dusk', 'sand']);
    const color = pick(PALETTES[paletteKey]);
    const fontSize = rand(14, 42);
    const x = rand(-100, W + 100);
    const yBand = rand(0.3, 0.92);
    const y = H * yBand;
    const speedX = rand(0.08, 0.4) * (Math.random() > 0.5 ? 1 : -1);
    const waveAmp = rand(8, 30);
    const waveFreq = rand(0.5, 2);
    const opacity = rand(0.15, 0.7);
    const lifespan = rand(12000, 40000);

    const el = document.createElementNS(svgNS(), 'text');
    el.setAttribute('class', 'tide-word');
    el.setAttribute('font-size', fontSize);
    el.setAttribute('fill', color);
    el.setAttribute('opacity', '0');
    el.setAttribute('text-anchor', 'middle');
    el.textContent = text;
    wordGroup.appendChild(el);

    const word = {
      el, x, y, speedX, waveAmp, waveFreq,
      opacity, born: time, lifespan,
      phase: rand(0, Math.PI * 2),
      rotation: rand(-8, 8)
    };
    words.push(word);
    return word;
  }

  function updateWords(dt) {
    const toRemove = [];

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const age = time - w.born;
      const life = age / w.lifespan;

      if (life > 1) {
        toRemove.push(i);
        continue;
      }

      // Fade in during first 15%, fade out during last 20%
      let alpha = w.opacity;
      if (life < 0.15) {
        alpha *= life / 0.15;
      } else if (life > 0.8) {
        alpha *= (1 - life) / 0.2;
      }

      w.x += w.speedX * dt * 0.06;
      const yOff = Math.sin(time * 0.001 * w.waveFreq + w.phase) * w.waveAmp;
      const rot = Math.sin(time * 0.0005 + w.phase) * w.rotation;

      w.el.setAttribute('x', w.x);
      w.el.setAttribute('y', w.y + yOff);
      w.el.setAttribute('opacity', Math.max(0, alpha));
      w.el.setAttribute('transform', `rotate(${rot} ${w.x} ${w.y + yOff})`);
    }

    for (let i = toRemove.length - 1; i >= 0; i--) {
      const idx = toRemove[i];
      words[idx].el.remove();
      words.splice(idx, 1);
    }
  }

  function updateWaves() {
    for (const wl of waveLines) {
      const phase = wl.phase + time * 0.001 * wl.speed;
      const d = wavePath(wl.yBase, wl.amplitude, wl.frequency, phase, W);
      wl.el.setAttribute('d', d);
    }
  }

  // Spawn words at a natural rate
  let lastSpawn = 0;
  const SPAWN_INTERVAL = 1800;
  const MAX_WORDS = 35;

  function maybeSpawn() {
    if (time - lastSpawn > SPAWN_INTERVAL && words.length < MAX_WORDS) {
      createWord();
      lastSpawn = time;
    }
  }

  // Stir: spawn a cluster of words near click point
  function stir(cx, cy) {
    if (!interacted) {
      interacted = true;
      document.body.classList.add('active');
      initAudio();
      setTimeout(startAmbience, 200);
    }

    playRipple(cx / W);

    const count = Math.floor(rand(3, 7));
    for (let i = 0; i < count; i++) {
      const w = createWord();
      w.x = cx + rand(-120, 120);
      w.y = cy + rand(-60, 60);
      w.speedX *= rand(1.5, 3);
      w.waveAmp *= 1.5;
    }
  }

  // Web Audio: subtle generative water sounds
  function initAudio() {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      audioCtx = null;
    }
  }

  function playRipple(panPos) {
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const dur = rand(0.8, 2.5);

    // Filtered noise burst for water-like sound
    const bufferSize = audioCtx.sampleRate * dur;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.3;
    }

    const source = audioCtx.createBufferSource();
    source.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(rand(400, 1200), now);
    filter.frequency.exponentialRampToValueAtTime(rand(200, 600), now + dur);
    filter.Q.value = rand(0.5, 2);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(rand(0.03, 0.08), now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    const panner = audioCtx.createStereoPanner();
    panner.pan.value = (panPos - 0.5) * 1.6;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(audioCtx.destination);

    source.start(now);
    source.stop(now + dur);
  }

  // Ambient background drone
  function startAmbience() {
    if (!audioCtx) return;

    function playDrone() {
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const dur = rand(4, 10);
      const freq = pick([110, 146.83, 164.81, 220, 130.81]);

      const osc = audioCtx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(rand(0.008, 0.02), now + dur * 0.3);
      gain.gain.linearRampToValueAtTime(0, now + dur);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now);
      osc.stop(now + dur);

      setTimeout(playDrone, dur * 1000 * rand(0.6, 1.2));
    }

    setTimeout(playDrone, 500);
  }

  // Create foam particles (small SVG circles)
  function createFoam() {
    const foamGroup = document.createElementNS(svgNS(), 'g');
    foamGroup.setAttribute('id', 'foam-group');
    svg.appendChild(foamGroup);

    for (let i = 0; i < 40; i++) {
      const c = document.createElementNS(svgNS(), 'circle');
      const cx = rand(0, W);
      const cy = rand(H * 0.55, H * 0.85);
      c.setAttribute('cx', cx);
      c.setAttribute('cy', cy);
      c.setAttribute('r', rand(1, 3));
      c.setAttribute('class', 'foam-dot');
      c.style.animationDelay = `${rand(0, 6)}s`;
      c.style.animationDuration = `${rand(4, 9)}s`;
      foamGroup.appendChild(c);
    }
  }

  // Main loop
  let lastTime = 0;

  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = timestamp - lastTime;
    lastTime = timestamp;
    time = timestamp;

    updateWaves();
    updateWords(dt);
    maybeSpawn();

    requestAnimationFrame(loop);
  }

  // Initialize
  function init() {
    resize();
    createWaveLines();
    createFoam();

    // Pre-populate with some words
    for (let i = 0; i < 12; i++) {
      const w = createWord();
      w.born = -rand(2000, 15000);
    }

    window.addEventListener('resize', () => {
      resize();
      createWaveLines();
      document.getElementById('foam-group')?.remove();
      createFoam();
    });

    scene.addEventListener('click', (e) => {
      const rect = scene.getBoundingClientRect();
      stir(e.clientX - rect.left, e.clientY - rect.top);
    });

    scene.addEventListener('touchstart', (e) => {
      const touch = e.touches[0];
      const rect = scene.getBoundingClientRect();
      stir(touch.clientX - rect.left, touch.clientY - rect.top);
    }, { passive: true });

    // Subtle mouse-follow effect
    let mouseX = W / 2;
    scene.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
    });

    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
