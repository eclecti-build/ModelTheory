(function () {
  'use strict';

  const NOUNS = [
    'shore', 'tide', 'salt', 'kelp', 'hull', 'reef', 'foam', 'swell',
    'dusk', 'gull', 'shell', 'sand', 'mast', 'stern', 'depth', 'drift',
    'cove', 'wake', 'brine', 'fjord', 'isle', 'ledge', 'pool', 'stone',
    'bay', 'cliff', 'wave', 'pearl', 'ebb', 'ark', 'fin', 'knot',
    'plank', 'rope', 'oar', 'helm', 'sail', 'anchor', 'net', 'catch',
    'current', 'horizon', 'estuary', 'passage', 'channel', 'shoal',
    'harbor', 'lighthouse', 'breakwater', 'jetty', 'wharf', 'mooring',
    'barnacle', 'driftwood', 'seaglass', 'tideline', 'sandbar', 'inlet'
  ];

  const VERBS = [
    'pulls', 'turns', 'breaks', 'holds', 'lifts', 'falls', 'runs',
    'sinks', 'folds', 'calls', 'rests', 'moves', 'waits', 'slips',
    'rises', 'settles', 'drifts', 'carries', 'reaches', 'returns',
    'gathers', 'scatters', 'dissolves', 'lingers', 'whispers', 'curls',
    'rolls', 'surges', 'ebbs', 'recedes', 'swells', 'crests'
  ];

  const ADJECTIVES = [
    'slow', 'salt', 'deep', 'grey', 'cold', 'still', 'wide', 'pale',
    'dark', 'blue', 'soft', 'worn', 'thin', 'long', 'green', 'clear',
    'quiet', 'distant', 'shallow', 'endless', 'patient', 'ancient',
    'weathered', 'luminous', 'brackish', 'restless', 'steady', 'faint'
  ];

  const PREPOSITIONS = [
    'beneath', 'beyond', 'against', 'across', 'through', 'along',
    'above', 'under', 'toward', 'within', 'between', 'among',
    'beside', 'around', 'over', 'near', 'past', 'into'
  ];

  const ARTICLES = ['the', 'a', 'this', 'that', 'each', 'every', 'no'];

  const CONJUNCTIONS = ['and', 'but', 'or', 'yet', 'while', 'as', 'when', 'where'];

  const GRADIENTS = ['url(#tide-grad-1)', 'url(#tide-grad-2)', 'url(#tide-grad-3)'];

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const wordLayer = document.getElementById('word-layer');
  const foamLayer = document.getElementById('foam-layer');
  const surfaceLayer = document.getElementById('surface-layer');
  const poemText = document.getElementById('poem-text');
  const turbFilter = document.getElementById('turb');
  const rippleFilter = document.getElementById('ripple-turb');

  let frame = 0;
  let words = [];
  let foamWords = [];
  let surfaceWords = [];
  let currentPoem = '';
  let poemTimer = 0;
  const POEM_INTERVAL = 12000;

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function generateLine() {
    const patterns = [
      () => `${pick(ARTICLES)} ${pick(ADJECTIVES)} ${pick(NOUNS)} ${pick(VERBS)}`,
      () => `${pick(PREPOSITIONS)} ${pick(ARTICLES)} ${pick(NOUNS)}`,
      () => `${pick(ADJECTIVES)} ${pick(CONJUNCTIONS)} ${pick(ADJECTIVES)}`,
      () => `${pick(NOUNS)} ${pick(VERBS)} ${pick(PREPOSITIONS)} ${pick(NOUNS)}`,
      () => `${pick(VERBS)} ${pick(ARTICLES)} ${pick(ADJECTIVES)} ${pick(NOUNS)}`,
      () => `${pick(PREPOSITIONS)} ${pick(ADJECTIVES)} ${pick(NOUNS)}`,
      () => `${pick(ARTICLES)} ${pick(NOUNS)} ${pick(CONJUNCTIONS)} ${pick(ARTICLES)} ${pick(NOUNS)}`,
    ];
    return pick(patterns)();
  }

  function generatePoem() {
    const lineCount = 3 + Math.floor(Math.random() * 3);
    const lines = [];
    for (let i = 0; i < lineCount; i++) {
      lines.push(generateLine());
    }
    return lines.join(' / ');
  }

  function sizeForWord(word) {
    if (word.length <= 3) return rand(14, 24);
    if (word.length <= 5) return rand(18, 36);
    if (word.length <= 7) return rand(24, 48);
    return rand(30, 60);
  }

  function createWordElement(word, layer) {
    const el = document.createElementNS(SVG_NS, 'text');
    el.textContent = word;
    const size = sizeForWord(word);
    el.setAttribute('font-size', size);
    el.setAttribute('x', rand(50, 1150));
    el.setAttribute('y', rand(50, 750));
    el.setAttribute('opacity', '0');

    if (layer === 'deep') {
      el.setAttribute('fill', pick(GRADIENTS));
      el.setAttribute('font-weight', Math.random() > 0.5 ? '700' : '400');
      el.setAttribute('letter-spacing', rand(0.5, 3).toFixed(1));
    } else if (layer === 'foam') {
      el.setAttribute('fill', '#a8d4cf');
      el.setAttribute('font-weight', '300');
      el.setAttribute('font-size', rand(10, 18));
      el.setAttribute('letter-spacing', rand(2, 6).toFixed(1));
    } else {
      el.setAttribute('fill', '#2b5a5e');
      el.setAttribute('font-weight', '400');
      el.setAttribute('font-size', rand(11, 16));
      el.setAttribute('opacity', '0.5');
    }

    return el;
  }

  class TidalWord {
    constructor(word, layer, el) {
      this.word = word;
      this.layer = layer;
      this.el = el;
      this.x = parseFloat(el.getAttribute('x'));
      this.y = parseFloat(el.getAttribute('y'));
      this.baseX = this.x;
      this.baseY = this.y;
      this.opacity = 0;
      this.targetOpacity = rand(0.4, 1.0);
      this.phase = rand(0, Math.PI * 2);
      this.speed = rand(0.0003, 0.002);
      this.driftX = rand(-0.15, 0.15);
      this.driftY = rand(-0.08, 0.08);
      this.amplitude = rand(8, 40);
      this.amplitudeY = rand(4, 20);
      this.rotation = rand(-8, 8);
      this.rotSpeed = rand(-0.0005, 0.0005);
      this.lifespan = rand(8000, 25000);
      this.born = performance.now();
      this.fadingIn = true;
      this.fadingOut = false;
      this.dead = false;
      this.fadeSpeed = rand(0.003, 0.01);
    }

    update(t, dt) {
      const age = t - this.born;

      if (age > this.lifespan * 0.75 && !this.fadingOut) {
        this.fadingOut = true;
        this.fadingIn = false;
      }

      if (this.fadingIn) {
        this.opacity = Math.min(this.opacity + this.fadeSpeed * dt, this.targetOpacity);
        if (this.opacity >= this.targetOpacity) this.fadingIn = false;
      }

      if (this.fadingOut) {
        this.opacity = Math.max(this.opacity - this.fadeSpeed * 0.6 * dt, 0);
        if (this.opacity <= 0) {
          this.dead = true;
          return;
        }
      }

      const wave = Math.sin(t * this.speed + this.phase);
      const wave2 = Math.cos(t * this.speed * 0.7 + this.phase * 1.3);

      this.x = this.baseX + wave * this.amplitude + this.driftX * dt;
      this.y = this.baseY + wave2 * this.amplitudeY + this.driftY * dt;
      this.baseX += this.driftX * dt * 0.02;
      this.baseY += this.driftY * dt * 0.02;

      const rot = this.rotation + Math.sin(t * this.rotSpeed + this.phase) * 4;

      this.el.setAttribute('x', this.x.toFixed(1));
      this.el.setAttribute('y', this.y.toFixed(1));
      this.el.setAttribute('opacity', this.opacity.toFixed(3));
      this.el.setAttribute('transform', `rotate(${rot.toFixed(1)} ${this.x.toFixed(1)} ${this.y.toFixed(1)})`);

      if (this.baseX < -100 || this.baseX > 1300 || this.baseY < -100 || this.baseY > 900) {
        this.dead = true;
      }
    }
  }

  function spawnWord(layer) {
    const vocab = layer === 'foam' ? [...PREPOSITIONS, ...ARTICLES, ...CONJUNCTIONS]
      : layer === 'surface' ? [...ADJECTIVES, ...CONJUNCTIONS]
      : [...NOUNS, ...VERBS, ...ADJECTIVES];

    const word = pick(vocab);
    const el = createWordElement(word, layer);

    let container, collection;
    if (layer === 'deep') {
      container = wordLayer;
      collection = words;
    } else if (layer === 'foam') {
      container = foamLayer;
      collection = foamWords;
    } else {
      container = surfaceLayer;
      collection = surfaceWords;
    }

    container.appendChild(el);
    const tw = new TidalWord(word, layer, el);
    collection.push(tw);
  }

  function updateTurbulence(t) {
    const bfx = 0.015 + Math.sin(t * 0.0001) * 0.005;
    const bfy = 0.025 + Math.cos(t * 0.00015) * 0.008;
    turbFilter.setAttribute('baseFrequency', `${bfx.toFixed(4)} ${bfy.toFixed(4)}`);

    const rfx = 0.02 + Math.sin(t * 0.00012 + 1) * 0.006;
    const rfy = 0.04 + Math.cos(t * 0.00008 + 2) * 0.01;
    rippleFilter.setAttribute('baseFrequency', `${rfx.toFixed(4)} ${rfy.toFixed(4)}`);
  }

  function cleanDead(collection, container) {
    for (let i = collection.length - 1; i >= 0; i--) {
      if (collection[i].dead) {
        container.removeChild(collection[i].el);
        collection.splice(i, 1);
      }
    }
  }

  function updatePoem(t) {
    if (t - poemTimer > POEM_INTERVAL) {
      poemTimer = t;
      currentPoem = generatePoem();
      poemText.style.transition = 'opacity 0.8s ease';
      poemText.style.opacity = '0';
      setTimeout(() => {
        poemText.textContent = currentPoem;
        poemText.style.opacity = '0.7';
      }, 800);
    }
  }

  const TARGET_DEEP = 35;
  const TARGET_FOAM = 20;
  const TARGET_SURFACE = 15;

  let lastSpawnDeep = 0;
  let lastSpawnFoam = 0;
  let lastSpawnSurface = 0;
  const SPAWN_INTERVAL_DEEP = 600;
  const SPAWN_INTERVAL_FOAM = 900;
  const SPAWN_INTERVAL_SURFACE = 1100;

  function tick(t) {
    const dt = 16.67;
    frame++;

    updateTurbulence(t);

    if (words.length < TARGET_DEEP && t - lastSpawnDeep > SPAWN_INTERVAL_DEEP) {
      spawnWord('deep');
      lastSpawnDeep = t;
    }
    if (foamWords.length < TARGET_FOAM && t - lastSpawnFoam > SPAWN_INTERVAL_FOAM) {
      spawnWord('foam');
      lastSpawnFoam = t;
    }
    if (surfaceWords.length < TARGET_SURFACE && t - lastSpawnSurface > SPAWN_INTERVAL_SURFACE) {
      spawnWord('surface');
      lastSpawnSurface = t;
    }

    for (const w of words) w.update(t, dt);
    for (const w of foamWords) w.update(t, dt);
    for (const w of surfaceWords) w.update(t, dt);

    cleanDead(words, wordLayer);
    cleanDead(foamWords, foamLayer);
    cleanDead(surfaceWords, surfaceLayer);

    updatePoem(t);

    requestAnimationFrame(tick);
  }

  // Interaction: hovering over the SVG creates a gentle "disturbance"
  const scene = document.getElementById('scene');
  let mouseX = 600, mouseY = 400;

  scene.addEventListener('mousemove', (e) => {
    const rect = scene.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * 1200;
    const svgY = ((e.clientY - rect.top) / rect.height) * 800;
    mouseX = svgX;
    mouseY = svgY;

    // Push nearby deep words away gently
    for (const w of words) {
      const dx = w.x - svgX;
      const dy = w.y - svgY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 120) {
        const force = (120 - dist) / 120;
        w.baseX += (dx / dist) * force * 2;
        w.baseY += (dy / dist) * force * 2;
      }
    }
  });

  // Touch support
  scene.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const rect = scene.getBoundingClientRect();
    const svgX = ((touch.clientX - rect.left) / rect.width) * 1200;
    const svgY = ((touch.clientY - rect.top) / rect.height) * 800;

    for (const w of words) {
      const dx = w.x - svgX;
      const dy = w.y - svgY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 120) {
        const force = (120 - dist) / 120;
        w.baseX += (dx / dist) * force * 2;
        w.baseY += (dy / dist) * force * 2;
      }
    }
  }, { passive: false });

  // Click/tap spawns a burst of words
  scene.addEventListener('click', (e) => {
    const rect = scene.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * 1200;
    const svgY = ((e.clientY - rect.top) / rect.height) * 800;

    for (let i = 0; i < 5; i++) {
      const word = pick([...NOUNS, ...VERBS, ...ADJECTIVES]);
      const el = createWordElement(word, 'deep');
      el.setAttribute('x', svgX + rand(-60, 60));
      el.setAttribute('y', svgY + rand(-40, 40));
      wordLayer.appendChild(el);
      const tw = new TidalWord(word, 'deep', el);
      tw.amplitude = rand(20, 60);
      tw.lifespan = rand(4000, 10000);
      words.push(tw);
    }
  });

  // Initial burst
  for (let i = 0; i < 15; i++) spawnWord('deep');
  for (let i = 0; i < 8; i++) spawnWord('foam');
  for (let i = 0; i < 6; i++) spawnWord('surface');

  currentPoem = generatePoem();
  poemText.textContent = currentPoem;

  requestAnimationFrame(tick);
})();
