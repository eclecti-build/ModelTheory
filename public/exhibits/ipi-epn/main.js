(function () {
  const svg = document.getElementById('field');
  const layerBack = document.getElementById('layer-back');
  const layerMid = document.getElementById('layer-mid');
  const layerFront = document.getElementById('layer-front');

  const gradients = ['grad-warm', 'grad-hot', 'grad-cool', 'grad-ember', 'grad-rose'];
  const solidColors = [
    'rgba(255,107,74,0.35)',
    'rgba(255,184,77,0.3)',
    'rgba(232,71,95,0.3)',
    'rgba(255,140,66,0.25)',
    'rgba(214,69,112,0.25)',
    'rgba(255,165,100,0.2)',
    'rgba(240,100,80,0.3)',
  ];

  let W, H;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function createNS(tag) {
    return document.createElementNS('http://www.w3.org/2000/svg', tag);
  }

  function buildBackLayer() {
    const count = Math.max(8, Math.floor((W * H) / 40000));
    for (let i = 0; i < count; i++) {
      const circle = createNS('circle');
      const cx = rand(0, W);
      const cy = rand(H * 0.3, H * 1.1);
      const baseR = rand(40, 140);
      circle.setAttribute('cx', cx);
      circle.setAttribute('cy', cy);
      circle.setAttribute('r', baseR);
      circle.setAttribute('fill', `url(#${pick(gradients)})`);
      circle.classList.add('thermal-blob');
      circle.style.setProperty('--rise-duration', `${rand(12, 30)}s`);
      circle.style.setProperty('--rise-delay', `${rand(0, 10)}s`);
      circle.style.setProperty('--sway-duration', `${rand(6, 14)}s`);
      circle.style.setProperty('--sway-delay', `${rand(0, 5)}s`);
      layerBack.appendChild(circle);
    }
  }

  function buildMidLayer() {
    const count = Math.max(12, Math.floor((W * H) / 25000));
    for (let i = 0; i < count; i++) {
      const shape = createNS('ellipse');
      const cx = rand(0, W);
      const cy = rand(0, H);
      shape.setAttribute('cx', cx);
      shape.setAttribute('cy', cy);
      shape.setAttribute('rx', rand(30, 100));
      shape.setAttribute('ry', rand(20, 80));
      shape.setAttribute('fill', pick(solidColors));
      shape.classList.add('mid-shape');
      shape.style.setProperty('--swell-duration', `${rand(4, 12)}s`);
      shape.style.setProperty('--swell-delay', `${rand(0, 6)}s`);
      layerMid.appendChild(shape);
    }
  }

  function buildFrontLayer() {
    const count = Math.max(6, Math.floor((W * H) / 60000));
    for (let i = 0; i < count; i++) {
      const circle = createNS('circle');
      const cx = rand(W * 0.1, W * 0.9);
      const cy = rand(H * 0.4, H * 1.2);
      const baseR = rand(15, 60);
      const peakR = baseR * rand(1.2, 1.6);
      circle.setAttribute('cx', cx);
      circle.setAttribute('cy', cy);
      circle.setAttribute('r', baseR);
      circle.setAttribute('fill', `url(#${pick(gradients)})`);
      circle.classList.add('thermal-blob');
      circle.style.setProperty('--rise-duration', `${rand(8, 20)}s`);
      circle.style.setProperty('--rise-delay', `${rand(0, 8)}s`);
      circle.style.setProperty('--sway-duration', `${rand(5, 10)}s`);
      circle.style.setProperty('--sway-delay', `${rand(0, 4)}s`);
      layerFront.appendChild(circle);
    }
  }

  // Periodically refresh blobs to keep the scene alive
  function recycleLayer(layer, builder) {
    while (layer.firstChild) {
      layer.removeChild(layer.firstChild);
    }
    builder();
  }

  // Animate the SVG turbulence filter seed over time for organic motion
  let turbSeed = 2;
  const turbFilter = document.querySelector('#turbulence feTurbulence');
  function animateTurbulence() {
    turbSeed += 0.003;
    if (turbFilter) {
      turbFilter.setAttribute('seed', Math.floor(turbSeed));
    }
    requestAnimationFrame(animateTurbulence);
  }

  // Slowly shift the displacement scale for breathing effect
  const dispMap = document.querySelector('#turbulence feDisplacementMap');
  let dispPhase = 0;
  function animateDisplacement() {
    dispPhase += 0.008;
    const scale = 30 + Math.sin(dispPhase) * 15;
    if (dispMap) {
      dispMap.setAttribute('scale', scale);
    }
    requestAnimationFrame(animateDisplacement);
  }

  // Slowly cycle the background color between warm tones
  const bgColors = [
    [253, 240, 230],  // #FDF0E6
    [255, 235, 220],  // peach
    [250, 228, 215],  // apricot
    [255, 242, 230],  // cream
    [248, 225, 210],  // warm sand
  ];
  let bgIndex = 0;
  let bgProgress = 0;
  function animateBackground() {
    bgProgress += 0.0003;
    if (bgProgress >= 1) {
      bgProgress = 0;
      bgIndex = (bgIndex + 1) % bgColors.length;
    }
    const from = bgColors[bgIndex];
    const to = bgColors[(bgIndex + 1) % bgColors.length];
    const r = Math.round(from[0] + (to[0] - from[0]) * bgProgress);
    const g = Math.round(from[1] + (to[1] - from[1]) * bgProgress);
    const b = Math.round(from[2] + (to[2] - from[2]) * bgProgress);
    document.body.style.backgroundColor = `rgb(${r},${g},${b})`;
    document.documentElement.style.backgroundColor = `rgb(${r},${g},${b})`;
    requestAnimationFrame(animateBackground);
  }

  // Build ambient floating particles (tiny circles with gentle motion)
  function buildAmbientParticles() {
    const count = Math.max(20, Math.floor((W * H) / 15000));
    for (let i = 0; i < count; i++) {
      const circle = createNS('circle');
      const cx = rand(0, W);
      const cy = rand(0, H);
      const baseR = rand(2, 8);
      circle.setAttribute('cx', cx);
      circle.setAttribute('cy', cy);
      circle.setAttribute('r', baseR);
      circle.setAttribute('fill', pick(solidColors));
      circle.classList.add('ambient-circle');
      circle.style.setProperty('--base-r', `${baseR}`);
      circle.style.setProperty('--peak-r', `${baseR * rand(1.5, 2.5)}`);
      circle.style.setProperty('--base-opacity', `${rand(0.3, 0.6)}`);
      circle.style.setProperty('--peak-opacity', `${rand(0.6, 0.9)}`);
      circle.style.setProperty('--pulse-duration', `${rand(3, 8)}s`);
      circle.style.setProperty('--pulse-delay', `${rand(0, 4)}s`);
      layerFront.appendChild(circle);
    }
  }

  function init() {
    resize();
    buildBackLayer();
    buildMidLayer();
    buildFrontLayer();
    buildAmbientParticles();
    animateTurbulence();
    animateDisplacement();
    animateBackground();

    // Recycle back layer every 25s so blobs restart their rise
    setInterval(function () {
      recycleLayer(layerBack, buildBackLayer);
    }, 25000);
  }

  window.addEventListener('resize', function () {
    resize();
    recycleLayer(layerBack, buildBackLayer);
    recycleLayer(layerMid, buildMidLayer);
    recycleLayer(layerFront, function () {
      buildFrontLayer();
      buildAmbientParticles();
    });
  });

  // Add mouse/touch interaction: warm spots follow the pointer
  let pointer = { x: -100, y: -100 };
  let heatSpot = null;

  function onPointerMove(e) {
    const rect = svg.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * W;
    pointer.y = ((e.clientY - rect.top) / rect.height) * H;

    if (!heatSpot) {
      heatSpot = createNS('circle');
      heatSpot.setAttribute('r', 80);
      heatSpot.setAttribute('fill', 'url(#grad-hot)');
      heatSpot.style.opacity = '0.6';
      heatSpot.style.transition = 'cx 0.3s ease-out, cy 0.3s ease-out';
      heatSpot.style.pointerEvents = 'none';
      layerFront.appendChild(heatSpot);
    }
    heatSpot.setAttribute('cx', pointer.x);
    heatSpot.setAttribute('cy', pointer.y);
  }

  function onPointerLeave() {
    if (heatSpot) {
      heatSpot.style.opacity = '0';
      setTimeout(function () {
        if (heatSpot && heatSpot.parentNode) {
          heatSpot.parentNode.removeChild(heatSpot);
        }
        heatSpot = null;
      }, 400);
    }
  }

  svg.addEventListener('mousemove', onPointerMove);
  svg.addEventListener('touchmove', function (e) {
    if (e.touches.length > 0) {
      onPointerMove(e.touches[0]);
    }
  });
  svg.addEventListener('mouseleave', onPointerLeave);
  svg.addEventListener('touchend', onPointerLeave);

  init();
})();
