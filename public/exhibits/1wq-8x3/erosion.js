(function () {
  'use strict';

  var terrainCanvas = document.getElementById('terrain');
  var waterCanvas = document.getElementById('water');
  var terrainCtx = terrainCanvas.getContext('2d');
  var waterCtx = waterCanvas.getContext('2d');

  var info = document.getElementById('info');
  var btnReset = document.getElementById('btn-reset');
  var btnPause = document.getElementById('btn-pause');
  var btnSpeed = document.getElementById('btn-speed');
  var statAge = document.getElementById('stat-age');
  var statRain = document.getElementById('stat-rain');
  var statSediment = document.getElementById('stat-sediment');

  var W = 300;
  var H = 300;

  terrainCanvas.width = W;
  terrainCanvas.height = H;
  waterCanvas.width = W;
  waterCanvas.height = H;

  var heightMap, waterMap, sedimentMap, fluxMap;
  var paused = false;
  var speed = 1;
  var age = 0;
  var totalSedimentMoved = 0;
  var rainIntensity = 0.5;
  var mouseDown = false;
  var mouseGX = -1, mouseGY = -1;
  var hasInteracted = false;

  var terrainImgData = terrainCtx.createImageData(W, H);
  var waterImgData = waterCtx.createImageData(W, H);

  // Color stops for terrain (height 0..1)
  var tColors = [
    [0.00, 18, 25, 40],
    [0.08, 25, 40, 38],
    [0.18, 38, 62, 42],
    [0.30, 55, 82, 48],
    [0.42, 78, 100, 55],
    [0.54, 110, 115, 70],
    [0.65, 138, 128, 88],
    [0.75, 155, 142, 115],
    [0.84, 175, 165, 148],
    [0.92, 205, 200, 192],
    [1.00, 235, 232, 228],
  ];

  function colorAtHeight(h) {
    if (h <= 0) return [tColors[0][1], tColors[0][2], tColors[0][3]];
    if (h >= 1) {
      var last = tColors[tColors.length - 1];
      return [last[1], last[2], last[3]];
    }
    for (var i = 0; i < tColors.length - 1; i++) {
      if (h <= tColors[i + 1][0]) {
        var a = tColors[i], b = tColors[i + 1];
        var t = (h - a[0]) / (b[0] - a[0]);
        return [
          a[1] + (b[1] - a[1]) * t,
          a[2] + (b[2] - a[2]) * t,
          a[3] + (b[3] - a[3]) * t,
        ];
      }
    }
    var end = tColors[tColors.length - 1];
    return [end[1], end[2], end[3]];
  }

  // Simplex 2D noise
  function makeNoise2D() {
    var perm = new Uint8Array(512);
    var p = new Uint8Array(256);
    for (var i = 0; i < 256; i++) p[i] = i;
    for (var i = 255; i > 0; i--) {
      var j = (Math.random() * (i + 1)) | 0;
      var tmp = p[i]; p[i] = p[j]; p[j] = tmp;
    }
    for (var i = 0; i < 512; i++) perm[i] = p[i & 255];

    var G = [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
    var F2 = 0.5 * (Math.sqrt(3) - 1);
    var G2 = (3 - Math.sqrt(3)) / 6;

    return function (x, y) {
      var s = (x + y) * F2;
      var i = Math.floor(x + s), j = Math.floor(y + s);
      var t = (i + j) * G2;
      var x0 = x - (i - t), y0 = y - (j - t);
      var i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
      var x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
      var x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
      var ii = i & 255, jj = j & 255;
      var g0 = G[perm[ii + perm[jj]] & 7];
      var g1 = G[perm[ii + i1 + perm[jj + j1]] & 7];
      var g2 = G[perm[ii + 1 + perm[jj + 1]] & 7];
      var n0 = 0, n1 = 0, n2 = 0;
      var t0 = 0.5 - x0*x0 - y0*y0;
      if (t0 > 0) { t0 *= t0; n0 = t0 * t0 * (g0[0]*x0 + g0[1]*y0); }
      var t1 = 0.5 - x1*x1 - y1*y1;
      if (t1 > 0) { t1 *= t1; n1 = t1 * t1 * (g1[0]*x1 + g1[1]*y1); }
      var t2 = 0.5 - x2*x2 - y2*y2;
      if (t2 > 0) { t2 *= t2; n2 = t2 * t2 * (g2[0]*x2 + g2[1]*y2); }
      return 70 * (n0 + n1 + n2);
    };
  }

  function fbm(noiseFn, x, y, octaves, lac, gain) {
    var sum = 0, amp = 1, freq = 1, maxAmp = 0;
    for (var o = 0; o < octaves; o++) {
      sum += amp * noiseFn(x * freq, y * freq);
      maxAmp += amp;
      amp *= gain;
      freq *= lac;
    }
    return (sum / maxAmp + 1) * 0.5;
  }

  function generateTerrain() {
    var n1 = makeNoise2D();
    var n2 = makeNoise2D();
    heightMap = new Float32Array(W * H);
    waterMap = new Float32Array(W * H);
    sedimentMap = new Float32Array(W * H);
    fluxMap = new Float32Array(W * H * 4);

    var cx = W * 0.5, cy = H * 0.5;

    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var idx = y * W + x;
        var nx = x / W, ny = y / H;

        var h = fbm(n1, nx * 4.5, ny * 4.5, 6, 2.0, 0.52);

        var ridge = fbm(n2, nx * 3.2, ny * 3.2, 4, 2.0, 0.55);
        ridge = 1.0 - Math.abs(ridge * 2 - 1);
        ridge *= ridge;
        h = h * 0.6 + ridge * 0.4;

        var dx = (x - cx) / cx, dy = (y - cy) / cy;
        var dist = Math.sqrt(dx * dx + dy * dy);
        var falloff = 1.0 - Math.pow(Math.min(dist / 1.05, 1), 3);
        h *= falloff;

        var terraces = 14;
        var ht = h * terraces;
        var fl = Math.floor(ht);
        var fr = ht - fl;
        h = (fl + fr * fr * (3 - 2 * fr)) / terraces;

        heightMap[idx] = Math.max(0, h);
      }
    }

    waterMap.fill(0);
    sedimentMap.fill(0);
    fluxMap.fill(0);
    age = 0;
    totalSedimentMoved = 0;
  }

  function simulateStep() {
    var dt = 0.025;
    var gravity = 25.0;
    var evapRate = 0.006;
    var solubility = 0.005;
    var depositionRate = 0.003;
    var minSlope = 0.0008;
    var capacityK = 0.025;
    var rain = rainIntensity * 0.025 * dt;

    // Rain
    for (var i = 0, len = W * H; i < len; i++) {
      waterMap[i] += rain;
    }

    // Add water at cursor
    if (mouseDown && mouseGX >= 2 && mouseGX < W - 2 && mouseGY >= 2 && mouseGY < H - 2) {
      var rad = 10;
      for (var dy = -rad; dy <= rad; dy++) {
        for (var dx = -rad; dx <= rad; dx++) {
          var px = mouseGX + dx, py = mouseGY + dy;
          if (px >= 0 && px < W && py >= 0 && py < H) {
            var d = Math.sqrt(dx * dx + dy * dy);
            if (d <= rad) {
              waterMap[py * W + px] += (1 - d / rad) * 0.2;
            }
          }
        }
      }
    }

    // Pipe-model flux
    var newFlux = new Float32Array(W * H * 4);
    for (var y = 1; y < H - 1; y++) {
      for (var x = 1; x < W - 1; x++) {
        var i = y * W + x;
        var th = heightMap[i] + waterMap[i];
        var fi = i << 2;

        var fL = Math.max(0, fluxMap[fi]     + dt * gravity * (th - heightMap[i - 1] - waterMap[i - 1]));
        var fR = Math.max(0, fluxMap[fi + 1] + dt * gravity * (th - heightMap[i + 1] - waterMap[i + 1]));
        var fU = Math.max(0, fluxMap[fi + 2] + dt * gravity * (th - heightMap[i - W] - waterMap[i - W]));
        var fD = Math.max(0, fluxMap[fi + 3] + dt * gravity * (th - heightMap[i + W] - waterMap[i + W]));

        var total = fL + fR + fU + fD;
        if (total > 0) {
          var scale = Math.min(1, waterMap[i] / (total * dt + 1e-6));
          fL *= scale; fR *= scale; fU *= scale; fD *= scale;
        }

        newFlux[fi]     = fL;
        newFlux[fi + 1] = fR;
        newFlux[fi + 2] = fU;
        newFlux[fi + 3] = fD;
      }
    }
    fluxMap = newFlux;

    // Water transport
    var newWater = new Float32Array(W * H);
    for (var y = 1; y < H - 1; y++) {
      for (var x = 1; x < W - 1; x++) {
        var i = y * W + x;
        var fi = i << 2;
        var outF = fluxMap[fi] + fluxMap[fi+1] + fluxMap[fi+2] + fluxMap[fi+3];
        var inF = fluxMap[((i-1) << 2) + 1] +
                  fluxMap[((i+1) << 2)] +
                  fluxMap[((i-W) << 2) + 3] +
                  fluxMap[((i+W) << 2) + 2];
        newWater[i] = Math.max(0, waterMap[i] + (inF - outF) * dt);
      }
    }
    waterMap = newWater;

    // Erosion/deposition
    for (var y = 1; y < H - 1; y++) {
      for (var x = 1; x < W - 1; x++) {
        var i = y * W + x;
        if (waterMap[i] < 1e-5) continue;

        var slopeX = Math.abs(heightMap[i + 1] - heightMap[i - 1]);
        var slopeY = Math.abs(heightMap[i + W] - heightMap[i - W]);
        var slope = Math.max(slopeX, slopeY, minSlope);
        var cap = capacityK * slope * waterMap[i];

        if (sedimentMap[i] < cap) {
          var amt = Math.min(solubility * (cap - sedimentMap[i]), heightMap[i] * 0.08);
          heightMap[i] -= amt;
          sedimentMap[i] += amt;
          totalSedimentMoved += amt;
        } else {
          var amt = depositionRate * (sedimentMap[i] - cap);
          heightMap[i] += amt;
          sedimentMap[i] -= amt;
        }
      }
    }

    // Sediment advection
    var newSed = new Float32Array(W * H);
    for (var y = 1; y < H - 1; y++) {
      for (var x = 1; x < W - 1; x++) {
        var i = y * W + x;
        var fi = i << 2;
        var tf = fluxMap[fi] + fluxMap[fi+1] + fluxMap[fi+2] + fluxMap[fi+3];
        if (tf < 1e-5 || sedimentMap[i] < 1e-6) {
          newSed[i] += sedimentMap[i];
          continue;
        }
        var dist = 0;
        var ratios = [
          fluxMap[fi] / tf,
          fluxMap[fi+1] / tf,
          fluxMap[fi+2] / tf,
          fluxMap[fi+3] / tf
        ];
        var targets = [i - 1, i + 1, i - W, i + W];
        for (var d = 0; d < 4; d++) {
          var a = sedimentMap[i] * ratios[d] * 0.45;
          newSed[targets[d]] += a;
          dist += a;
        }
        newSed[i] += sedimentMap[i] - dist;
      }
    }
    sedimentMap = newSed;

    // Evaporation + boundary drain
    for (var i = 0, len = W * H; i < len; i++) {
      waterMap[i] *= (1 - evapRate);
      if (waterMap[i] < 1e-5) waterMap[i] = 0;
    }
    for (var x = 0; x < W; x++) {
      waterMap[x] = 0;
      waterMap[(H-1)*W + x] = 0;
      sedimentMap[x] *= 0.3;
      sedimentMap[(H-1)*W + x] *= 0.3;
    }
    for (var y = 0; y < H; y++) {
      waterMap[y*W] = 0;
      waterMap[y*W + W-1] = 0;
      sedimentMap[y*W] *= 0.3;
      sedimentMap[y*W + W-1] *= 0.3;
    }

    age++;
  }

  function renderTerrain() {
    var data = terrainImgData.data;
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var i = y * W + x;
        var h = heightMap[i];

        var shade = 1.0;
        if (x > 0 && x < W-1 && y > 0 && y < H-1) {
          var dzdx = (heightMap[i+1] - heightMap[i-1]) * 10;
          var dzdy = (heightMap[i+W] - heightMap[i-W]) * 10;
          var nx = -dzdx, ny = -dzdy, nz = 1;
          var nLen = Math.sqrt(nx*nx + ny*ny + nz*nz);
          // light from upper-left
          shade = (-0.45*nx - 0.6*ny + 1.0*nz) / (nLen * 1.24);
          shade = shade * 0.65 + 0.5;
          if (shade < 0.22) shade = 0.22;
          if (shade > 1.15) shade = 1.15;
        }

        var c = colorAtHeight(h);
        var pi = i << 2;
        data[pi]     = Math.min(255, (c[0] * shade) | 0);
        data[pi + 1] = Math.min(255, (c[1] * shade) | 0);
        data[pi + 2] = Math.min(255, (c[2] * shade) | 0);
        data[pi + 3] = 255;
      }
    }
    terrainCtx.putImageData(terrainImgData, 0, 0);
  }

  function renderWater() {
    var data = waterImgData.data;
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var i = y * W + x;
        var w = waterMap[i];
        var s = sedimentMap[i];
        var pi = i << 2;

        if (w < 0.0008 && s < 0.0008) {
          data[pi] = 0; data[pi+1] = 0; data[pi+2] = 0; data[pi+3] = 0;
          continue;
        }

        var alpha = Math.min(210, w * 2800);
        var sedTint = Math.min(1, s * 35);

        data[pi]     = (28 + sedTint * 95) | 0;
        data[pi + 1] = (55 + sedTint * 35 - Math.min(20, w * 80)) | 0;
        data[pi + 2] = (145 - sedTint * 60) | 0;
        data[pi + 3] = alpha | 0;
      }
    }
    waterCtx.putImageData(waterImgData, 0, 0);
  }

  function formatNumber(n) {
    if (n < 1000) return n.toFixed(1);
    if (n < 1e6) return (n / 1000).toFixed(1) + 'k';
    return (n / 1e6).toFixed(1) + 'M';
  }

  function updateStats() {
    statAge.textContent = 'Age: ' + age;
    statRain.textContent = 'Rain: ' + Math.round(rainIntensity * 100) + '%';
    statSediment.textContent = 'Eroded: ' + formatNumber(totalSedimentMoved);
  }

  // Main loop
  var lastRender = 0;
  function frame(now) {
    requestAnimationFrame(frame);

    if (!paused) {
      for (var s = 0; s < speed; s++) {
        simulateStep();
      }
    }

    if (now - lastRender > 40) {
      renderTerrain();
      renderWater();
      updateStats();
      lastRender = now;
    }
  }

  // Input
  function screenToGrid(clientX, clientY) {
    var rect = waterCanvas.getBoundingClientRect();
    return {
      x: Math.floor((clientX - rect.left) / rect.width * W),
      y: Math.floor((clientY - rect.top) / rect.height * H),
    };
  }

  waterCanvas.addEventListener('mousedown', function (e) {
    mouseDown = true;
    var g = screenToGrid(e.clientX, e.clientY);
    mouseGX = g.x; mouseGY = g.y;
    if (!hasInteracted) { hasInteracted = true; info.classList.add('faded'); }
  });
  waterCanvas.addEventListener('mousemove', function (e) {
    if (mouseDown) {
      var g = screenToGrid(e.clientX, e.clientY);
      mouseGX = g.x; mouseGY = g.y;
    }
  });
  waterCanvas.addEventListener('mouseup', function () { mouseDown = false; });
  waterCanvas.addEventListener('mouseleave', function () { mouseDown = false; });

  waterCanvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    mouseDown = true;
    var t = e.touches[0];
    var g = screenToGrid(t.clientX, t.clientY);
    mouseGX = g.x; mouseGY = g.y;
    if (!hasInteracted) { hasInteracted = true; info.classList.add('faded'); }
  }, { passive: false });
  waterCanvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    if (e.touches.length > 0) {
      var t = e.touches[0];
      var g = screenToGrid(t.clientX, t.clientY);
      mouseGX = g.x; mouseGY = g.y;
    }
  }, { passive: false });
  waterCanvas.addEventListener('touchend', function () { mouseDown = false; });

  waterCanvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    rainIntensity += (e.deltaY > 0 ? -0.05 : 0.05);
    if (rainIntensity < 0) rainIntensity = 0;
    if (rainIntensity > 1) rainIntensity = 1;
    if (!hasInteracted) { hasInteracted = true; info.classList.add('faded'); }
  }, { passive: false });

  document.addEventListener('keydown', function (e) {
    if (e.code === 'Space') { e.preventDefault(); togglePause(); }
  });

  function togglePause() {
    paused = !paused;
    btnPause.innerHTML = paused ? '&#x25b6;' : '&#x23f8;';
  }

  btnPause.addEventListener('click', togglePause);
  btnReset.addEventListener('click', function () { generateTerrain(); });

  var speeds = [1, 2, 4, 8];
  var speedIdx = 0;
  btnSpeed.addEventListener('click', function () {
    speedIdx = (speedIdx + 1) % speeds.length;
    speed = speeds[speedIdx];
    btnSpeed.textContent = speed + '\u00d7';
  });

  setTimeout(function () {
    if (!hasInteracted) info.classList.add('faded');
  }, 7000);

  // Init
  generateTerrain();
  requestAnimationFrame(frame);
})();
