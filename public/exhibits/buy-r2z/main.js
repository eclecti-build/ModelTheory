(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var scene = document.getElementById('scene');
  var nodesGroup = document.getElementById('nodes');
  var connectionsGroup = document.getElementById('connections');

  var PALETTE = {
    warm: ['#c0785c', '#d4956b', '#b86b4a', '#a85d3f', '#e8a87c'],
    cool: ['#6b8f9e', '#7fa3b0', '#5a7e8d', '#8bb5c4', '#4d6e7c'],
    earth: ['#8a7b6b', '#a09080', '#6e6256', '#b8a898', '#5c5248'],
    accent: ['#c47d5e', '#7ba4b2', '#9b8a78', '#d4a574', '#5e8a96'],
    connection: ['#c0785c44', '#6b8f9e44', '#8a7b6b44', '#d4956b44', '#7fa3b044'],
  };

  var SHAPES = ['circle', 'diamond', 'hexagon', 'triangle', 'square', 'ring', 'cross', 'petal'];

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function seededNoise(x, y, t) {
    return Math.sin(x * 0.7 + t * 0.3) * Math.cos(y * 0.5 + t * 0.2) * 0.5 + 0.5;
  }

  function generateNodePositions(cols, rows, width, height) {
    var positions = [];
    var marginX = width * 0.08;
    var marginY = height * 0.08;
    var cellW = cols > 1 ? (width - marginX * 2) / (cols - 1) : 0;
    var cellH = rows > 1 ? (height - marginY * 2) / (rows - 1) : 0;

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var jitterX = rand(-cellW * 0.2, cellW * 0.2);
        var jitterY = rand(-cellH * 0.2, cellH * 0.2);
        positions.push({
          x: marginX + c * cellW + jitterX,
          y: marginY + r * cellH + jitterY,
          col: c,
          row: r,
        });
      }
    }
    return positions;
  }

  function createShapeSVG(type, size) {
    var half = size / 2;
    var el;

    switch (type) {
      case 'circle':
        el = document.createElementNS(NS, 'circle');
        el.setAttribute('r', half);
        break;

      case 'diamond': {
        el = document.createElementNS(NS, 'polygon');
        var d = half * 1.1;
        el.setAttribute('points', '0,' + (-d) + ' ' + d + ',0 0,' + d + ' ' + (-d) + ',0');
        break;
      }

      case 'hexagon': {
        el = document.createElementNS(NS, 'polygon');
        var pts = [];
        for (var i = 0; i < 6; i++) {
          var angle = (Math.PI / 3) * i - Math.PI / 6;
          pts.push(Math.cos(angle) * half + ',' + Math.sin(angle) * half);
        }
        el.setAttribute('points', pts.join(' '));
        break;
      }

      case 'triangle': {
        el = document.createElementNS(NS, 'polygon');
        var h = half * 1.15;
        el.setAttribute('points', '0,' + (-h) + ' ' + (h * 0.87) + ',' + (h * 0.5) + ' ' + (-h * 0.87) + ',' + (h * 0.5));
        break;
      }

      case 'square': {
        el = document.createElementNS(NS, 'rect');
        el.setAttribute('x', -half * 0.85);
        el.setAttribute('y', -half * 0.85);
        el.setAttribute('width', half * 1.7);
        el.setAttribute('height', half * 1.7);
        el.setAttribute('rx', half * 0.12);
        break;
      }

      case 'ring': {
        el = document.createElementNS(NS, 'circle');
        el.setAttribute('r', half * 0.85);
        el.setAttribute('fill', 'none');
        el.setAttribute('stroke-width', half * 0.25);
        break;
      }

      case 'cross': {
        el = document.createElementNS(NS, 'path');
        var arm = half * 0.85;
        var thick = half * 0.28;
        el.setAttribute('d',
          'M' + (-thick) + ',' + (-arm) + ' L' + thick + ',' + (-arm) +
          ' L' + thick + ',' + (-thick) + ' L' + arm + ',' + (-thick) +
          ' L' + arm + ',' + thick + ' L' + thick + ',' + thick +
          ' L' + thick + ',' + arm + ' L' + (-thick) + ',' + arm +
          ' L' + (-thick) + ',' + thick + ' L' + (-arm) + ',' + thick +
          ' L' + (-arm) + ',' + (-thick) + ' L' + (-thick) + ',' + (-thick) + ' Z'
        );
        break;
      }

      case 'petal': {
        el = document.createElementNS(NS, 'g');
        for (var pi = 0; pi < 5; pi++) {
          var petal = document.createElementNS(NS, 'ellipse');
          var pAngle = (Math.PI * 2 / 5) * pi - Math.PI / 2;
          var px = Math.cos(pAngle) * half * 0.45;
          var py = Math.sin(pAngle) * half * 0.45;
          petal.setAttribute('cx', px);
          petal.setAttribute('cy', py);
          petal.setAttribute('rx', half * 0.35);
          petal.setAttribute('ry', half * 0.18);
          petal.setAttribute('transform', 'rotate(' + (pAngle * 180 / Math.PI) + ', ' + px + ', ' + py + ')');
          petal.setAttribute('fill', 'inherit');
          petal.setAttribute('opacity', '0.7');
          el.appendChild(petal);
        }
        break;
      }
    }

    return el;
  }

  function buildScene() {
    var w = window.innerWidth;
    var h = window.innerHeight;

    scene.setAttribute('viewBox', '0 0 ' + w + ' ' + h);

    nodesGroup.innerHTML = '';
    connectionsGroup.innerHTML = '';

    var cols = Math.max(4, Math.floor(w / 140));
    var rows = Math.max(3, Math.floor(h / 140));

    var positions = generateNodePositions(cols, rows, w, h);
    var nodes = [];

    positions.forEach(function (pos, i) {
      var shapeType = pick(SHAPES);
      var paletteKey = pick(['warm', 'cool', 'earth', 'accent']);
      var color = pick(PALETTE[paletteKey]);
      var size = rand(14, 32);
      var opacity = rand(0.5, 0.95);

      var g = document.createElementNS(NS, 'g');
      g.setAttribute('transform', 'translate(' + pos.x + ', ' + pos.y + ')');
      g.classList.add('node-shape');

      var shape = createShapeSVG(shapeType, size);
      if (shape) {
        if (shapeType === 'ring') {
          shape.setAttribute('stroke', color);
          shape.setAttribute('fill', 'none');
        } else {
          shape.setAttribute('fill', color);
        }
        shape.setAttribute('opacity', opacity);
        g.appendChild(shape);
      }

      nodesGroup.appendChild(g);
      nodes.push({
        el: g,
        x: pos.x,
        y: pos.y,
        col: pos.col,
        row: pos.row,
        size: size,
        color: color,
        phase: rand(0, Math.PI * 2),
        freq: rand(0.3, 1.2),
        amplitude: rand(2, 8),
        rotSpeed: rand(-0.3, 0.3),
        breathSpeed: rand(0.4, 1.0),
        breathAmp: rand(0.03, 0.12),
        currentX: pos.x,
        currentY: pos.y,
        index: i,
      });
    });

    var connections = [];
    for (var i = 0; i < nodes.length; i++) {
      for (var j = i + 1; j < nodes.length; j++) {
        var dx = nodes[i].x - nodes[j].x;
        var dy = nodes[i].y - nodes[j].y;
        var dist = Math.sqrt(dx * dx + dy * dy);

        var maxDist = Math.min(w, h) * 0.22;
        if (dist < maxDist && Math.random() < 0.55) {
          var path = document.createElementNS(NS, 'path');
          path.classList.add('connection-line');
          path.setAttribute('stroke', pick(PALETTE.connection));
          path.setAttribute('stroke-width', rand(0.8, 2.2));
          path.setAttribute('stroke-linecap', 'round');
          connectionsGroup.appendChild(path);

          connections.push({
            el: path,
            a: nodes[i],
            b: nodes[j],
            dist: dist,
            phase: rand(0, Math.PI * 2),
            waveFreq: rand(0.5, 1.5),
            waveAmp: rand(8, 30),
            pulsePhase: rand(0, Math.PI * 2),
          });
        }
      }
    }

    return { nodes: nodes, connections: connections, w: w, h: h };
  }

  var state = buildScene();

  var pointer = { x: -1000, y: -1000 };

  function updatePointer(e) {
    var rect = scene.getBoundingClientRect();
    var scaleX = (state.w || window.innerWidth) / rect.width;
    var scaleY = (state.h || window.innerHeight) / rect.height;
    pointer.x = (e.clientX - rect.left) * scaleX;
    pointer.y = (e.clientY - rect.top) * scaleY;
  }

  window.addEventListener('mousemove', updatePointer);
  window.addEventListener('touchmove', function (e) {
    if (e.touches.length > 0) {
      updatePointer(e.touches[0]);
    }
  });

  function animate(time) {
    var t = time * 0.001;
    var nodes = state.nodes;
    var connections = state.connections;

    for (var ni = 0; ni < nodes.length; ni++) {
      var node = nodes[ni];
      var offsetX = Math.sin(t * node.freq + node.phase) * node.amplitude;
      var offsetY = Math.cos(t * node.freq * 0.7 + node.phase + 1.3) * node.amplitude * 0.6;
      var scale = 1 + Math.sin(t * node.breathSpeed + node.phase) * node.breathAmp;
      var rotation = t * node.rotSpeed * 15;

      node.currentX = node.x + offsetX;
      node.currentY = node.y + offsetY;

      var dx = node.currentX - pointer.x;
      var dy = node.currentY - pointer.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var influence = Math.max(0, 1 - dist / 130);
      var finalScale = scale * (1 + influence * 0.2);

      node.el.setAttribute('transform',
        'translate(' + node.currentX + ', ' + node.currentY + ') scale(' + finalScale + ') rotate(' + rotation + ')'
      );
    }

    for (var ci = 0; ci < connections.length; ci++) {
      var conn = connections[ci];
      var ax = conn.a.currentX;
      var ay = conn.a.currentY;
      var bx = conn.b.currentX;
      var by = conn.b.currentY;

      var mx = (ax + bx) / 2;
      var my = (ay + by) / 2;
      var ddx = bx - ax;
      var ddy = by - ay;
      var len = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
      var nx = -ddy / len;
      var ny = ddx / len;

      var wave = Math.sin(t * conn.waveFreq + conn.phase) * conn.waveAmp;
      var cx1 = mx + nx * wave;
      var cy1 = my + ny * wave;

      conn.el.setAttribute('d', 'M' + ax + ',' + ay + ' Q' + cx1 + ',' + cy1 + ' ' + bx + ',' + by);

      var pulse = 0.15 + Math.sin(t * 0.8 + conn.pulsePhase) * 0.12;
      conn.el.setAttribute('opacity', Math.max(0.05, pulse));

      var dashLen = 6 + Math.sin(t * 1.2 + conn.phase) * 4;
      var gapLen = 12 + Math.cos(t * 0.9 + conn.phase) * 6;
      var offset = t * 30 + conn.phase * 10;
      conn.el.setAttribute('stroke-dasharray', dashLen + ' ' + gapLen);
      conn.el.setAttribute('stroke-dashoffset', offset);
    }

    var bgNoise = seededNoise(t * 0.1, t * 0.07, t * 0.05);
    var hue = 28 + bgNoise * 12;
    var sat = 30 + bgNoise * 10;
    var light = 90 + bgNoise * 3;
    document.body.style.backgroundColor = 'hsl(' + hue + ', ' + sat + '%, ' + light + '%)';
    document.documentElement.style.backgroundColor = 'hsl(' + hue + ', ' + sat + '%, ' + light + '%)';

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      state = buildScene();
    }, 250);
  });
})();
