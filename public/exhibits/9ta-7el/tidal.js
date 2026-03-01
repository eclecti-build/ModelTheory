(function () {
  'use strict';

  var turbulence = document.getElementById('turbulence');
  var rippleTurb = document.getElementById('ripple-turb');
  var deepTurb = document.getElementById('deep-turb');
  var startTime = performance.now();

  // Animate SVG filter turbulence baseFrequency over time
  // to create the sense of flowing, shifting water
  function animateFilters(now) {
    var elapsed = (now - startTime) / 1000;

    if (turbulence) {
      var bfx = 0.015 + Math.sin(elapsed * 0.1) * 0.005;
      var bfy = 0.025 + Math.cos(elapsed * 0.08) * 0.008;
      turbulence.setAttribute('baseFrequency', bfx + ' ' + bfy);
    }

    if (rippleTurb) {
      var rx = 0.03 + Math.sin(elapsed * 0.15 + 1) * 0.008;
      var ry = 0.06 + Math.cos(elapsed * 0.12 + 2) * 0.01;
      rippleTurb.setAttribute('baseFrequency', rx + ' ' + ry);
    }

    if (deepTurb) {
      var dx = 0.008 + Math.sin(elapsed * 0.06 + 3) * 0.003;
      var dy = 0.012 + Math.cos(elapsed * 0.05 + 1) * 0.004;
      deepTurb.setAttribute('baseFrequency', dx + ' ' + dy);
    }

    requestAnimationFrame(animateFilters);
  }

  requestAnimationFrame(animateFilters);

  // Parallax-style mouse interaction
  // Move tide layers slightly based on pointer position
  var layers = document.querySelectorAll('.tide-layer');
  var lastMx = 0.5;
  var lastMy = 0.5;
  var currentMx = 0.5;
  var currentMy = 0.5;

  document.addEventListener('mousemove', function (e) {
    lastMx = e.clientX / window.innerWidth;
    lastMy = e.clientY / window.innerHeight;
  });

  document.addEventListener('touchmove', function (e) {
    if (e.touches.length > 0) {
      lastMx = e.touches[0].clientX / window.innerWidth;
      lastMy = e.touches[0].clientY / window.innerHeight;
    }
  }, { passive: true });

  function updateParallax() {
    // Smooth interpolation toward target
    currentMx += (lastMx - currentMx) * 0.03;
    currentMy += (lastMy - currentMy) * 0.03;

    var offsetX = (currentMx - 0.5) * 2;
    var offsetY = (currentMy - 0.5) * 2;

    for (var i = 0; i < layers.length; i++) {
      var depth = (i + 1) / layers.length;
      var tx = offsetX * depth * 15;
      var ty = offsetY * depth * 8;
      layers[i].style.transform = 'translate(' + tx + 'px, ' + ty + 'px)';
    }

    requestAnimationFrame(updateParallax);
  }

  requestAnimationFrame(updateParallax);

  // Subtle color cycling via CSS custom property on the root
  // The ::before pseudo-element on .ocean reads --hue-shift
  function cycleHue() {
    var hueShift = Math.sin(performance.now() / 30000) * 5;
    document.documentElement.style.setProperty('--hue-shift', hueShift + 'deg');
    requestAnimationFrame(cycleHue);
  }
  requestAnimationFrame(cycleHue);

  // Stagger glyph entrance animations
  var glyphs = document.querySelectorAll('.glyph, .shore-glyph');
  for (var g = 0; g < glyphs.length; g++) {
    glyphs[g].style.opacity = '0';
    glyphs[g].style.transform = 'translateY(20px)';
    glyphs[g].style.transition = 'opacity 2s ease ' + (g * 0.3) + 's, transform 2s ease ' + (g * 0.3) + 's';
  }

  // Trigger entrance after a brief delay
  setTimeout(function () {
    for (var g = 0; g < glyphs.length; g++) {
      var el = glyphs[g];
      // Restore target opacity from CSS classes
      if (el.classList.contains('glyph--small')) {
        el.style.opacity = '0.6';
      } else if (el.classList.contains('glyph--medium')) {
        el.style.opacity = '0.75';
      } else if (el.classList.contains('glyph--large')) {
        el.style.opacity = '0.85';
      } else if (el.classList.contains('glyph--xlarge')) {
        el.style.opacity = '0.9';
      } else if (el.classList.contains('shore-glyph--faint')) {
        el.style.opacity = '0.4';
      } else if (el.classList.contains('shore-glyph')) {
        el.style.opacity = '0.7';
      }
      el.style.transform = 'translateY(0)';
    }
  }, 100);

  // Click interaction: clicking a word causes a momentary "splash"
  // by briefly increasing displacement scale on its parent layer's filter
  document.addEventListener('click', function (e) {
    var glyph = e.target.closest('.glyph, .shore-glyph');
    if (!glyph) return;

    glyph.style.transition = 'transform 0.2s ease, text-shadow 0.2s ease';
    glyph.style.transform = 'scale(1.15) translateY(-8px)';
    glyph.style.textShadow = '0 8px 30px rgba(42, 92, 106, 0.35)';

    setTimeout(function () {
      glyph.style.transition = 'transform 1.5s ease, text-shadow 1.5s ease, opacity 2s ease';
      glyph.style.transform = 'translateY(0) scale(1)';
      glyph.style.textShadow = 'none';
    }, 300);
  });

})();
