(function() {
  'use strict';

  var SVGNS = 'http://www.w3.org/2000/svg';
  var svg = document.getElementById('stage');

  // Palette: warm sand, terracotta, slate, rust, warm gray
  var PALETTE = {
    bg: '#f0e6d3',
    colors: [
      '#8b5e3c',  // dark sienna
      '#c4764e',  // terracotta
      '#6b7b6e',  // sage
      '#a05a3c',  // burnt umber
      '#9b8b78',  // warm stone
      '#5c6b5e',  // dark sage
      '#d4956a',  // sandy coral
      '#786458',  // driftwood
    ],
    tideLines: '#c9b99a',
    foam: 'rgba(255, 248, 238, 0.5)'
  };

  var noise = new SimplexNoise(42);
  var noise2 = new SimplexNoise(137);

  var W, H;
  var glyphs = []; // active glyph instances
  var alphabet = [];
  var tidePhase = 0;
  var time = 0;
  var GLYPH_COUNT;

  // Tide zone: a band that sweeps back and forth vertically
  var tideY = 0;
  var tideHeight = 0;
  var tideDirection = 1;
  var tideSpeed = 0.0003;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    tideHeight = H * 0.35;
    GLYPH_COUNT = Math.max(30, Math.floor((W * H) / 12000));
  }

  function init() {
    resize();
    window.addEventListener('resize', function() {
      resize();
      rebuildScene();
    });

    // Generate a procedural alphabet of 26 distinct forms
    alphabet = GlyphGen.generateAlphabet(26, 2026, 28);

    buildBackground();
    spawnGlyphs();
    requestAnimationFrame(tick);
  }

  // Background: subtle layered grain and horizontal tide marks via SVG
  function buildBackground() {
    // Gradient base
    var defs = document.createElementNS(SVGNS, 'defs');

    // Subtle vertical gradient to suggest horizon / sand wetness
    var grad = document.createElementNS(SVGNS, 'linearGradient');
    grad.setAttribute('id', 'bgGrad');
    grad.setAttribute('x1', '0'); grad.setAttribute('y1', '0');
    grad.setAttribute('x2', '0'); grad.setAttribute('y2', '1');
    var stop1 = document.createElementNS(SVGNS, 'stop');
    stop1.setAttribute('offset', '0%');
    stop1.setAttribute('stop-color', '#f4ece0');
    var stop2 = document.createElementNS(SVGNS, 'stop');
    stop2.setAttribute('offset', '100%');
    stop2.setAttribute('stop-color', '#e6d5bc');
    grad.appendChild(stop1);
    grad.appendChild(stop2);
    defs.appendChild(grad);

    // Grain filter for texture
    var filter = document.createElementNS(SVGNS, 'filter');
    filter.setAttribute('id', 'grain');
    filter.setAttribute('x', '0'); filter.setAttribute('y', '0');
    filter.setAttribute('width', '100%'); filter.setAttribute('height', '100%');
    var turb = document.createElementNS(SVGNS, 'feTurbulence');
    turb.setAttribute('type', 'fractalNoise');
    turb.setAttribute('baseFrequency', '0.65');
    turb.setAttribute('numOctaves', '4');
    turb.setAttribute('stitchTiles', 'stitch');
    turb.setAttribute('result', 'noise');
    filter.appendChild(turb);
    var colorMatrix = document.createElementNS(SVGNS, 'feColorMatrix');
    colorMatrix.setAttribute('type', 'saturate');
    colorMatrix.setAttribute('values', '0');
    colorMatrix.setAttribute('in', 'noise');
    colorMatrix.setAttribute('result', 'grayNoise');
    filter.appendChild(colorMatrix);
    var blend = document.createElementNS(SVGNS, 'feBlend');
    blend.setAttribute('in', 'SourceGraphic');
    blend.setAttribute('in2', 'grayNoise');
    blend.setAttribute('mode', 'multiply');
    filter.appendChild(blend);
    defs.appendChild(filter);

    // Glow filter for glyphs
    var glow = document.createElementNS(SVGNS, 'filter');
    glow.setAttribute('id', 'glyphGlow');
    glow.setAttribute('x', '-20%'); glow.setAttribute('y', '-20%');
    glow.setAttribute('width', '140%'); glow.setAttribute('height', '140%');
    var blur = document.createElementNS(SVGNS, 'feGaussianBlur');
    blur.setAttribute('in', 'SourceGraphic');
    blur.setAttribute('stdDeviation', '1.5');
    blur.setAttribute('result', 'blurred');
    glow.appendChild(blur);
    var merge = document.createElementNS(SVGNS, 'feMerge');
    var mn1 = document.createElementNS(SVGNS, 'feMergeNode');
    mn1.setAttribute('in', 'blurred');
    merge.appendChild(mn1);
    var mn2 = document.createElementNS(SVGNS, 'feMergeNode');
    mn2.setAttribute('in', 'SourceGraphic');
    merge.appendChild(mn2);
    glow.appendChild(merge);
    defs.appendChild(glow);

    svg.appendChild(defs);

    // Background rect with gradient
    var bg = document.createElementNS(SVGNS, 'rect');
    bg.setAttribute('x', '0'); bg.setAttribute('y', '0');
    bg.setAttribute('width', '100%'); bg.setAttribute('height', '100%');
    bg.setAttribute('fill', 'url(#bgGrad)');
    svg.appendChild(bg);

    // Grain overlay
    var grainRect = document.createElementNS(SVGNS, 'rect');
    grainRect.setAttribute('x', '0'); grainRect.setAttribute('y', '0');
    grainRect.setAttribute('width', '100%'); grainRect.setAttribute('height', '100%');
    grainRect.setAttribute('fill', 'url(#bgGrad)');
    grainRect.setAttribute('filter', 'url(#grain)');
    grainRect.setAttribute('opacity', '0.4');
    svg.appendChild(grainRect);

    // Tide mark lines (static, decorative)
    var tideGroup = document.createElementNS(SVGNS, 'g');
    tideGroup.setAttribute('id', 'tideMarks');
    tideGroup.setAttribute('opacity', '0.25');
    for (var i = 0; i < 8; i++) {
      var y = H * 0.2 + (H * 0.6) * (i / 7);
      var line = document.createElementNS(SVGNS, 'path');
      var d = 'M0,' + y.toFixed(0);
      var segments = 12;
      for (var j = 1; j <= segments; j++) {
        var x = (W / segments) * j;
        var wave = noise.noise2D(j * 0.3, i * 1.5) * 8;
        d += ' L' + x.toFixed(0) + ',' + (y + wave).toFixed(1);
      }
      line.setAttribute('d', d);
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', PALETTE.tideLines);
      line.setAttribute('stroke-width', (0.5 + Math.random() * 1).toFixed(1));
      line.setAttribute('stroke-dasharray', (4 + Math.random() * 8).toFixed(0) + ' ' + (6 + Math.random() * 12).toFixed(0));
      tideGroup.appendChild(line);
    }
    svg.appendChild(tideGroup);

    // Glyph container group
    var glyphLayer = document.createElementNS(SVGNS, 'g');
    glyphLayer.setAttribute('id', 'glyphLayer');
    svg.appendChild(glyphLayer);

    // Foam / wash overlay group (animated)
    var washLayer = document.createElementNS(SVGNS, 'g');
    washLayer.setAttribute('id', 'washLayer');
    washLayer.setAttribute('opacity', '0.15');
    svg.appendChild(washLayer);
  }

  function spawnGlyphs() {
    glyphs = [];
    var layer = document.getElementById('glyphLayer');

    for (var i = 0; i < GLYPH_COUNT; i++) {
      var g = createGlyph(i);
      glyphs.push(g);
      layer.appendChild(g.el);
    }
  }

  function createGlyph(index) {
    var letterIndex = index % alphabet.length;
    var color = PALETTE.colors[index % PALETTE.colors.length];
    var pathData = alphabet[letterIndex];

    var group = document.createElementNS(SVGNS, 'g');
    var pathEl = GlyphGen.createGlyphElement(pathData, color, 1.5 + Math.random() * 1);
    pathEl.setAttribute('filter', 'url(#glyphGlow)');
    group.appendChild(pathEl);

    var x = Math.random() * W;
    var y = Math.random() * H;
    var scale = 0.7 + Math.random() * 0.8;
    var rotation = Math.random() * 360;
    var baseOpacity = 0.3 + Math.random() * 0.5;

    group.setAttribute('transform',
      'translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ') ' +
      'scale(' + scale.toFixed(2) + ') ' +
      'rotate(' + rotation.toFixed(0) + ')');
    group.setAttribute('opacity', baseOpacity.toFixed(2));

    return {
      el: group,
      x: x, y: y,
      homeX: x, homeY: y,
      vx: 0, vy: 0,
      scale: scale,
      rotation: rotation,
      baseOpacity: baseOpacity,
      opacity: baseOpacity,
      letterIndex: letterIndex,
      noiseOffsetX: Math.random() * 1000,
      noiseOffsetY: Math.random() * 1000,
      age: 0,
      driftSpeed: 0.3 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
      inTide: false
    };
  }

  function rebuildScene() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    buildBackground();
    spawnGlyphs();
  }

  function tick(timestamp) {
    time = timestamp * 0.001;
    tidePhase += tideSpeed;

    // Tide band sweeps with slow sine
    var tideCenterNorm = 0.5 + 0.35 * Math.sin(tidePhase * 2);
    tideY = H * tideCenterNorm - tideHeight * 0.5;

    updateWash();
    updateGlyphs();

    requestAnimationFrame(tick);
  }

  function updateWash() {
    var washLayer = document.getElementById('washLayer');
    // Remove old wash elements periodically
    while (washLayer.children.length > 5) {
      washLayer.removeChild(washLayer.firstChild);
    }

    // Spawn a new wash line occasionally
    if (Math.random() < 0.015) {
      var washY = tideY + Math.random() * tideHeight;
      var washPath = document.createElementNS(SVGNS, 'path');
      var d = 'M-20,' + washY.toFixed(0);
      var segments = 20;
      for (var j = 1; j <= segments; j++) {
        var x = (W + 40) * (j / segments) - 20;
        var wave = noise.noise2D(j * 0.2 + time * 0.5, washY * 0.01) * 12;
        d += ' L' + x.toFixed(0) + ',' + (washY + wave).toFixed(1);
      }
      washPath.setAttribute('d', d);
      washPath.setAttribute('fill', 'none');
      washPath.setAttribute('stroke', '#f8f0e4');
      washPath.setAttribute('stroke-width', (1 + Math.random() * 3).toFixed(1));
      washPath.setAttribute('opacity', '1');
      washLayer.appendChild(washPath);

      // Fade out over 4 seconds via CSS transition
      requestAnimationFrame(function() {
        washPath.style.transition = 'opacity 4s ease-out';
        washPath.style.opacity = '0';
        setTimeout(function() {
          if (washPath.parentNode) washPath.parentNode.removeChild(washPath);
        }, 4200);
      });
    }
  }

  function updateGlyphs() {
    var tideBottom = tideY + tideHeight;

    for (var i = 0; i < glyphs.length; i++) {
      var g = glyphs[i];
      g.age += 0.016;

      // Is this glyph in the tide zone?
      g.inTide = (g.y > tideY && g.y < tideBottom);

      // Noise-driven drift
      var nx = noise.noise2D(g.noiseOffsetX + time * 0.08, g.y * 0.003);
      var ny = noise2.noise2D(g.x * 0.003, g.noiseOffsetY + time * 0.06);

      // Base wandering force
      var fx = nx * g.driftSpeed * 0.5;
      var fy = ny * g.driftSpeed * 0.3;

      // Tidal force: glyphs in tide zone get pushed laterally
      if (g.inTide) {
        var tideFraction = (g.y - tideY) / tideHeight; // 0 at top, 1 at bottom
        var tideForce = Math.sin(tideFraction * Math.PI); // strongest in center
        fx += tideForce * 1.2 * Math.sin(time * 0.3 + g.phase);
        fy += tideForce * 0.4 * Math.cos(time * 0.2);

        // Opacity fluctuates near the wash
        g.opacity = g.baseOpacity * (0.4 + 0.6 * (1 - tideForce));
      } else {
        // Gentle return toward home position
        fx += (g.homeX - g.x) * 0.001;
        fy += (g.homeY - g.y) * 0.001;
        g.opacity += (g.baseOpacity - g.opacity) * 0.02;
      }

      // Apply forces with damping
      g.vx = g.vx * 0.96 + fx * 0.04;
      g.vy = g.vy * 0.96 + fy * 0.04;
      g.x += g.vx;
      g.y += g.vy;

      // Gentle rotation drift
      g.rotation += noise.noise2D(g.noiseOffsetX + time * 0.05, 100) * 0.3;

      // Wrap around edges with margin
      var margin = 40;
      if (g.x < -margin) g.x = W + margin;
      if (g.x > W + margin) g.x = -margin;
      if (g.y < -margin) g.y = H + margin;
      if (g.y > H + margin) g.y = -margin;

      // Scale breathing
      var breathe = g.scale + Math.sin(time * 0.5 + g.phase) * 0.04;

      g.el.setAttribute('transform',
        'translate(' + g.x.toFixed(1) + ',' + g.y.toFixed(1) + ') ' +
        'scale(' + breathe.toFixed(3) + ') ' +
        'rotate(' + g.rotation.toFixed(1) + ')');
      g.el.setAttribute('opacity', Math.max(0.05, g.opacity).toFixed(3));
    }
  }

  // Initialize on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
