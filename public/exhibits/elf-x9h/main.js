(function () {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('tree-svg');

  const palette = {
    branches: ['#b8a090', '#c4a98e', '#a89080', '#d4bca8', '#9a8878'],
    leaves: ['#d4c4a0', '#c8b890', '#e0d0b0', '#baa880', '#c0b098'],
    accents: ['#e8c8a0', '#d0b888', '#c8a878', '#dcc0a0', '#b8a080'],
    rings: ['#d8c8b4', '#c8b8a4', '#e0d0c0', '#b8a898', '#ccc0b0'],
    glyphs: ['#a89888', '#b8a898', '#988878', '#c0b0a0', '#a09080'],
  };

  const words = [
    'NP', 'VP', 'Det', 'N', 'V', 'PP', 'Adj', 'Adv',
    'S', 'CP', 'IP', 'DP', 'TP', 'vP', 'AgrP',
    'the', 'a', 'of', 'in', 'to', 'is', 'was',
    'light', 'wave', 'form', 'tree', 'root', 'leaf',
    'syntax', 'merge', 'move', 'bind', 'agree',
    'phase', 'edge', 'spec', 'head', 'comp',
  ];

  let W, H;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function createEl(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    return el;
  }

  // Generate a branching syntax-tree-like structure
  function generateTree(cx, cy, angle, depth, maxDepth, branchLen, group) {
    if (depth > maxDepth) return;

    const rad = (angle * Math.PI) / 180;
    const ex = cx + Math.cos(rad) * branchLen;
    const ey = cy + Math.sin(rad) * branchLen;

    const midX = (cx + ex) / 2 + rand(-10, 10);
    const midY = (cy + ey) / 2 + rand(-10, 10);

    const sw = Math.max(0.5, 3.5 - depth * 0.6);

    const path = createEl('path', {
      d: `M ${cx} ${cy} Q ${midX} ${midY} ${ex} ${ey}`,
      class: 'branch branch-line',
      stroke: pick(palette.branches),
      'stroke-width': sw,
      style: `animation-delay: ${depth * 0.4 + rand(0, 0.3)}s`,
    });
    group.appendChild(path);

    // Leaf nodes at tips or mid-depth
    if (depth >= maxDepth - 1 || (depth > 1 && Math.random() > 0.6)) {
      const leafR = rand(3, 8);
      const leaf = createEl('circle', {
        cx: ex,
        cy: ey,
        r: leafR,
        fill: pick(palette.leaves),
        class: 'leaf-node',
        style: `animation-delay: ${depth * 0.5 + 1}s`,
      });
      group.appendChild(leaf);

      // Syntax label at some leaves
      if (Math.random() > 0.4) {
        const txt = createEl('text', {
          x: ex + rand(-12, 12),
          y: ey + rand(-14, -6),
          'font-size': rand(8, 13),
          class: 'glyph-text',
          style: `animation-delay: ${depth * 0.6 + 1.5}s`,
        });
        txt.textContent = pick(words);
        group.appendChild(txt);
      }
    }

    // Branch out
    const branches = depth === 0 ? Math.floor(rand(2, 4)) : (Math.random() > 0.4 ? 2 : 1);
    const spread = depth === 0 ? rand(30, 60) : rand(20, 50);

    for (let i = 0; i < branches; i++) {
      const childAngle = angle - spread / 2 + (spread * i) / Math.max(1, branches - 1) + rand(-8, 8);
      const childLen = branchLen * rand(0.6, 0.85);
      generateTree(ex, ey, childAngle, depth + 1, maxDepth, childLen, group);
    }
  }

  // Background wave lines (tidal forms)
  function generateWaves() {
    const waveGroup = createEl('g', { class: 'wave-group' });

    for (let i = 0; i < 12; i++) {
      const y = H * 0.3 + i * (H * 0.05);
      const amplitude = rand(15, 40);
      const freq = rand(0.003, 0.008);
      const phase = rand(0, Math.PI * 2);

      let d = `M 0 ${y}`;
      for (let x = 0; x <= W; x += 8) {
        const yOff = Math.sin(x * freq + phase) * amplitude +
                     Math.sin(x * freq * 2.3 + phase * 0.7) * amplitude * 0.3;
        d += ` L ${x} ${y + yOff}`;
      }

      const path = createEl('path', {
        d,
        fill: 'none',
        stroke: pick(palette.rings),
        'stroke-width': rand(0.4, 1.5),
        opacity: rand(0.1, 0.3),
        style: `animation-delay: ${i * 0.8}s`,
      });
      waveGroup.appendChild(path);
    }

    svg.appendChild(waveGroup);
  }

  // Concentric rings (like tide pools)
  function generateRings() {
    const numClusters = Math.floor(rand(3, 6));

    for (let c = 0; c < numClusters; c++) {
      const cx = rand(W * 0.1, W * 0.9);
      const cy = rand(H * 0.15, H * 0.85);
      const numRings = Math.floor(rand(3, 7));
      const baseR = rand(20, 60);

      const g = createEl('g', {
        class: 'pulse-ring',
        style: `animation-delay: ${c * 1.2}s; animation-duration: ${rand(5, 9)}s`,
      });

      for (let r = 0; r < numRings; r++) {
        const radius = baseR + r * rand(8, 16);
        const circle = createEl('ellipse', {
          cx,
          cy,
          rx: radius,
          ry: radius * rand(0.7, 1),
          fill: 'none',
          stroke: pick(palette.rings),
          'stroke-width': rand(0.3, 1.2),
          opacity: rand(0.08, 0.2),
        });
        g.appendChild(circle);
      }

      svg.appendChild(g);
    }
  }

  // Scattered glyph/word fragments
  function generateScatteredGlyphs() {
    const count = Math.floor(rand(15, 30));
    for (let i = 0; i < count; i++) {
      const txt = createEl('text', {
        x: rand(W * 0.05, W * 0.95),
        y: rand(H * 0.05, H * 0.95),
        'font-size': rand(9, 18),
        class: 'glyph-text',
        style: `animation-delay: ${rand(1, 5)}s; animation-duration: ${rand(3, 7)}s`,
        transform: `rotate(${rand(-15, 15)} ${rand(0, W)} ${rand(0, H)})`,
      });
      txt.textContent = pick(words);
      svg.appendChild(txt);
    }
  }

  // Main composition
  function build() {
    resize();
    svg.innerHTML = '';

    // Layer 1: tidal wave lines
    generateWaves();

    // Layer 2: concentric rings
    generateRings();

    // Layer 3: syntax trees
    const numTrees = Math.floor(rand(3, 6));
    for (let t = 0; t < numTrees; t++) {
      const treeGroup = createEl('g', {
        class: 'sway',
        style: `animation-delay: ${t * 1.5}s; animation-duration: ${rand(10, 18)}s`,
      });

      const cx = W * (0.15 + t * (0.7 / (numTrees - 1 || 1)));
      const cy = H * rand(0.55, 0.75);
      const startAngle = -90 + rand(-15, 15);
      const maxDepth = Math.floor(rand(4, 6));
      const startLen = rand(40, 80);

      generateTree(cx, cy, startAngle, 0, maxDepth, startLen, treeGroup);
      svg.appendChild(treeGroup);
    }

    // Layer 4: scattered glyphs
    generateScatteredGlyphs();

    // Add connecting arcs between some tree roots (like dependency arcs)
    addDependencyArcs();
  }

  function addDependencyArcs() {
    const trees = svg.querySelectorAll('.sway');
    if (trees.length < 2) return;

    for (let i = 0; i < trees.length - 1; i++) {
      if (Math.random() > 0.5) continue;

      const pathsA = trees[i].querySelectorAll('.branch-line');
      const pathsB = trees[i + 1].querySelectorAll('.branch-line');
      if (!pathsA.length || !pathsB.length) continue;

      // Get approximate positions from first path's starting point
      const dA = pathsA[0].getAttribute('d');
      const dB = pathsB[0].getAttribute('d');

      const matchA = dA.match(/M\s+([\d.]+)\s+([\d.]+)/);
      const matchB = dB.match(/M\s+([\d.]+)\s+([\d.]+)/);
      if (!matchA || !matchB) continue;

      const x1 = parseFloat(matchA[1]);
      const y1 = parseFloat(matchA[2]);
      const x2 = parseFloat(matchB[1]);
      const y2 = parseFloat(matchB[2]);

      const midX = (x1 + x2) / 2;
      const arcHeight = rand(30, 80);

      const arc = createEl('path', {
        d: `M ${x1} ${y1} Q ${midX} ${y1 - arcHeight} ${x2} ${y2}`,
        fill: 'none',
        stroke: pick(palette.accents),
        'stroke-width': rand(0.5, 1.5),
        'stroke-dasharray': '4 6',
        opacity: rand(0.15, 0.35),
        class: 'branch-line',
        style: `animation-delay: ${3 + i * 0.5}s; animation-duration: 4s`,
      });
      svg.appendChild(arc);
    }
  }

  // Slow regeneration cycle
  let cycleTimer;
  function startCycle() {
    clearTimeout(cycleTimer);
    cycleTimer = setTimeout(() => {
      // Fade out, rebuild, fade in
      svg.style.transition = 'opacity 2s ease';
      svg.style.opacity = '0';
      setTimeout(() => {
        build();
        svg.style.opacity = '1';
        startCycle();
      }, 2500);
    }, 25000 + Math.random() * 15000);
  }

  // Mouse/touch interaction: gentle ripple
  function addRipple(x, y) {
    const g = createEl('g', {});
    for (let i = 0; i < 3; i++) {
      const circle = createEl('circle', {
        cx: x,
        cy: y,
        r: 4,
        fill: 'none',
        stroke: pick(palette.accents),
        'stroke-width': '0.8',
        opacity: '0.4',
      });

      const animR = createEl('animate', {
        attributeName: 'r',
        from: '4',
        to: `${30 + i * 20}`,
        dur: `${1.5 + i * 0.5}s`,
        begin: `${i * 0.3}s`,
        fill: 'freeze',
      });
      const animO = createEl('animate', {
        attributeName: 'opacity',
        from: '0.4',
        to: '0',
        dur: `${1.5 + i * 0.5}s`,
        begin: `${i * 0.3}s`,
        fill: 'freeze',
      });

      circle.appendChild(animR);
      circle.appendChild(animO);
      g.appendChild(circle);
    }

    svg.appendChild(g);
    setTimeout(() => g.remove(), 4000);
  }

  document.addEventListener('click', (e) => {
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    addRipple(x, y);
  });

  window.addEventListener('resize', () => {
    clearTimeout(cycleTimer);
    build();
    startCycle();
  });

  // Load font, then build
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      build();
      startCycle();
    });
  } else {
    window.addEventListener('load', () => {
      build();
      startCycle();
    });
  }
})();
