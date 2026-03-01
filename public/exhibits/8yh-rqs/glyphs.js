// Procedural SVG glyph generator
// Creates abstract letter-like forms from curves and strokes
(function(global) {
  'use strict';

  var SVGNS = 'http://www.w3.org/2000/svg';

  // Each glyph is built from a small vocabulary of strokes
  // chosen by a seeded RNG, giving the feel of a written alphabet
  function seededRandom(seed) {
    var s = seed;
    return function() {
      s = (s * 16807 + 0) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function lerp(a, b, t) { return a + (b - a) * t; }

  // Generate an SVG path string for one glyph
  function generateGlyphPath(seed, size) {
    var rng = seededRandom(seed);
    var s = size || 30;
    var half = s * 0.5;
    var strokes = 2 + Math.floor(rng() * 3); // 2-4 strokes per glyph
    var d = '';

    for (var i = 0; i < strokes; i++) {
      var type = Math.floor(rng() * 5);

      // All coordinates relative to glyph center
      var x1 = (rng() - 0.5) * s;
      var y1 = (rng() - 0.5) * s;
      var x2 = (rng() - 0.5) * s;
      var y2 = (rng() - 0.5) * s;

      if (type === 0) {
        // Simple line
        d += 'M' + x1.toFixed(1) + ',' + y1.toFixed(1);
        d += 'L' + x2.toFixed(1) + ',' + y2.toFixed(1);
      } else if (type === 1) {
        // Quadratic curve
        var cx = (rng() - 0.5) * s;
        var cy = (rng() - 0.5) * s;
        d += 'M' + x1.toFixed(1) + ',' + y1.toFixed(1);
        d += 'Q' + cx.toFixed(1) + ',' + cy.toFixed(1) + ' ' + x2.toFixed(1) + ',' + y2.toFixed(1);
      } else if (type === 2) {
        // Cubic curve
        var c1x = (rng() - 0.5) * s;
        var c1y = (rng() - 0.5) * s;
        var c2x = (rng() - 0.5) * s;
        var c2y = (rng() - 0.5) * s;
        d += 'M' + x1.toFixed(1) + ',' + y1.toFixed(1);
        d += 'C' + c1x.toFixed(1) + ',' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ',' + c2y.toFixed(1) + ' ' + x2.toFixed(1) + ',' + y2.toFixed(1);
      } else if (type === 3) {
        // Arc segment
        var rx = rng() * half * 0.6 + 4;
        var ry = rng() * half * 0.6 + 4;
        var rot = Math.floor(rng() * 180);
        var large = rng() > 0.5 ? 1 : 0;
        var sweep = rng() > 0.5 ? 1 : 0;
        d += 'M' + x1.toFixed(1) + ',' + y1.toFixed(1);
        d += 'A' + rx.toFixed(1) + ',' + ry.toFixed(1) + ' ' + rot + ' ' + large + ' ' + sweep + ' ' + x2.toFixed(1) + ',' + y2.toFixed(1);
      } else {
        // Dot (small circle approximation via arc)
        var dotR = rng() * 3 + 1.5;
        d += 'M' + (x1 - dotR).toFixed(1) + ',' + y1.toFixed(1);
        d += 'A' + dotR.toFixed(1) + ',' + dotR.toFixed(1) + ' 0 1 0 ' + (x1 + dotR).toFixed(1) + ',' + y1.toFixed(1);
        d += 'A' + dotR.toFixed(1) + ',' + dotR.toFixed(1) + ' 0 1 0 ' + (x1 - dotR).toFixed(1) + ',' + y1.toFixed(1);
        d += 'Z';
      }
    }

    return d;
  }

  // Generate an alphabet of N unique glyph paths
  function generateAlphabet(count, baseSeed, size) {
    var glyphs = [];
    for (var i = 0; i < count; i++) {
      glyphs.push(generateGlyphPath(baseSeed + i * 7919, size));
    }
    return glyphs;
  }

  // Create an SVG <path> element for a glyph
  function createGlyphElement(pathData, color, strokeWidth) {
    var path = document.createElementNS(SVGNS, 'path');
    path.setAttribute('d', pathData);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', color);
    path.setAttribute('stroke-width', strokeWidth || 1.8);
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    return path;
  }

  global.GlyphGen = {
    generateAlphabet: generateAlphabet,
    createGlyphElement: createGlyphElement,
    generateGlyphPath: generateGlyphPath
  };
})(window);
