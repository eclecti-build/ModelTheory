(function () {
  'use strict';

  var svg = document.getElementById('field');
  var info = document.getElementById('info');
  var NS = 'http://www.w3.org/2000/svg';

  var palette = [
    '#b8860b', '#7c6e5a', '#a0522d', '#6b8e7b',
    '#8b7355', '#5f7a6e', '#c19a6b', '#7d8471',
    '#9e7b5b', '#4a6858', '#b5946d', '#6a7f6e'
  ];

  var sources = [];
  var nextId = 0;
  var maxSources = 8;
  var userHasClicked = false;

  function viewDiag() {
    return Math.sqrt(window.innerWidth * window.innerWidth + window.innerHeight * window.innerHeight);
  }

  function resize() {
    svg.setAttribute('viewBox', '0 0 ' + window.innerWidth + ' ' + window.innerHeight);
  }

  function pickColor() {
    return palette[Math.floor(Math.random() * palette.length)];
  }

  function createRipple(cx, cy, color, maxR, duration) {
    var circle = document.createElementNS(NS, 'circle');
    circle.classList.add('ripple');
    circle.setAttribute('cx', cx);
    circle.setAttribute('cy', cy);
    circle.setAttribute('r', '0');
    circle.setAttribute('stroke', color);
    circle.setAttribute('stroke-width', '1.8');
    circle.setAttribute('opacity', '0.6');

    svg.appendChild(circle);

    var startTime = null;
    var durationMs = duration * 1000;

    function animate(timestamp) {
      if (!startTime) startTime = timestamp;
      var elapsed = timestamp - startTime;
      var t = Math.min(elapsed / durationMs, 1);

      var eased = 1 - (1 - t) * (1 - t);

      var r = eased * maxR;
      var opacity = 0.6 * (1 - t);
      var strokeWidth = 1.8 - 1.6 * t;

      circle.setAttribute('r', r);
      circle.setAttribute('opacity', opacity);
      circle.setAttribute('stroke-width', Math.max(strokeWidth, 0.1));

      if (t < 1) {
        requestAnimationFrame(animate);
      } else {
        circle.remove();
      }
    }

    requestAnimationFrame(animate);
  }

  function addSource(x, y) {
    if (sources.length >= maxSources) {
      var oldest = sources.shift();
      oldest.alive = false;
    }

    var id = nextId++;
    var color = pickColor();
    var diag = viewDiag();
    var maxR = diag * (0.6 + Math.random() * 0.5);
    var ringCount = 6 + Math.floor(Math.random() * 6);
    var baseDuration = 4 + Math.random() * 4;
    var ringSpacing = 0.6 + Math.random() * 0.4;

    var source = {
      id: id,
      x: x,
      y: y,
      color: color,
      alive: true,
      ringIndex: 0,
      ringCount: ringCount,
      maxR: maxR,
      baseDuration: baseDuration,
      ringSpacing: ringSpacing
    };

    sources.push(source);
    emitRings(source);
  }

  function emitRings(source) {
    function emitOne() {
      if (!source.alive || source.ringIndex >= source.ringCount) {
        return;
      }

      var jitterX = source.x + (Math.random() - 0.5) * 3;
      var jitterY = source.y + (Math.random() - 0.5) * 3;
      var duration = source.baseDuration + (Math.random() - 0.5) * 1.5;
      createRipple(jitterX, jitterY, source.color, source.maxR, duration);

      source.ringIndex++;

      if (source.ringIndex < source.ringCount) {
        setTimeout(emitOne, source.ringSpacing * 1000);
      }
    }

    emitOne();
  }

  function autoSeed() {
    var margin = 80;
    var x = margin + Math.random() * (window.innerWidth - margin * 2);
    var y = margin + Math.random() * (window.innerHeight - margin * 2);
    addSource(x, y);
  }

  function startAutoSeeding() {
    autoSeed();
    setTimeout(autoSeed, 800);
    setTimeout(autoSeed, 2200);

    setInterval(function () {
      if (sources.length < 4) {
        autoSeed();
      }
    }, 5000);
  }

  function handleClick(e) {
    if (!userHasClicked) {
      userHasClicked = true;
      info.classList.add('hidden');
    }
    addSource(e.clientX, e.clientY);
  }

  function handleTouch(e) {
    e.preventDefault();
    var touch = e.changedTouches[0];
    if (!userHasClicked) {
      userHasClicked = true;
      info.classList.add('hidden');
    }
    addSource(touch.clientX, touch.clientY);
  }

  resize();
  window.addEventListener('resize', resize);
  svg.addEventListener('click', handleClick);
  svg.addEventListener('touchstart', handleTouch, { passive: false });

  startAutoSeeding();

  setInterval(function () {
    if (Math.random() < 0.3 && sources.length < maxSources) {
      autoSeed();
    }
  }, 3500);
})();
