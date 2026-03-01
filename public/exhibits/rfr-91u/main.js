(function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const scene = document.getElementById('scene');
  const textGroup = document.getElementById('text-group');
  const waveLinesGroup = document.getElementById('wave-lines');
  const particlesGroup = document.getElementById('particles');
  const turbFilter = document.getElementById('turb');
  const displaceFilter = document.getElementById('displace');

  const poem = [
    'the water remembers',
    'what the shore forgets',
    '',
    'each wave a sentence',
    'half-written then erased',
    '',
    'the tide keeps trying',
    'to finish the thought',
  ];

  let mouseX = 0.5;
  let mouseY = 0.5;
  let targetDisplace = 0;
  let currentDisplace = 0;
  let time = 0;

  const colors = ['#2b6a7a', '#3a8f9c', '#5bb5a2', '#7a4a2b', '#b87333', '#d4a56a', '#6b8e6b', '#4a6670'];

  function createTextLines() {
    const startY = 180;
    const lineHeight = 58;

    poem.forEach(function (line, i) {
      if (line === '') return;

      const textEl = document.createElementNS(SVG_NS, 'text');
      textEl.setAttribute('x', '600');
      textEl.setAttribute('y', String(startY + i * lineHeight));
      textEl.setAttribute('text-anchor', 'middle');
      textEl.setAttribute('font-family', 'Georgia, serif');
      textEl.setAttribute('font-size', '38');
      textEl.setAttribute('fill', 'none');
      textEl.setAttribute('letter-spacing', '2');

      line.split('').forEach(function (char, j) {
        const tspan = document.createElementNS(SVG_NS, 'tspan');
        tspan.textContent = char;

        const colorIndex = (i + j) % colors.length;
        tspan.setAttribute('fill', colors[colorIndex]);
        tspan.setAttribute('opacity', '0');
        tspan.dataset.charIndex = String(j);
        tspan.dataset.lineIndex = String(i);

        textEl.appendChild(tspan);
      });

      textGroup.appendChild(textEl);
    });

    animateTextIn();
  }

  function animateTextIn() {
    const spans = textGroup.querySelectorAll('tspan');
    spans.forEach(function (span, i) {
      const delay = i * 20 + Math.random() * 200;
      setTimeout(function () {
        span.style.transition = 'opacity 0.8s ease';
        span.setAttribute('opacity', String(0.6 + Math.random() * 0.4));
      }, delay);
    });
  }

  function createWaveLines() {
    for (let i = 0; i < 12; i++) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', i % 2 === 0 ? 'url(#wave-line-grad)' : '#b87333');
      path.setAttribute('stroke-width', String(0.5 + Math.random() * 1.5));
      path.setAttribute('stroke-opacity', String(0.1 + Math.random() * 0.2));
      path.dataset.waveIndex = String(i);
      path.dataset.speed = String(0.3 + Math.random() * 0.7);
      path.dataset.amplitude = String(15 + Math.random() * 40);
      path.dataset.baseY = String(80 + i * 60);
      path.dataset.frequency = String(0.003 + Math.random() * 0.005);
      waveLinesGroup.appendChild(path);
    }
  }

  function createParticles() {
    for (let i = 0; i < 40; i++) {
      const circle = document.createElementNS(SVG_NS, 'circle');
      const cx = Math.random() * 1200;
      const cy = Math.random() * 800;
      const r = 1 + Math.random() * 3;

      circle.setAttribute('cx', String(cx));
      circle.setAttribute('cy', String(cy));
      circle.setAttribute('r', String(r));
      circle.setAttribute('fill', colors[Math.floor(Math.random() * colors.length)]);
      circle.setAttribute('opacity', String(0.1 + Math.random() * 0.3));

      circle.dataset.originX = String(cx);
      circle.dataset.originY = String(cy);
      circle.dataset.driftSpeed = String(0.2 + Math.random() * 0.8);
      circle.dataset.driftRange = String(20 + Math.random() * 60);

      particlesGroup.appendChild(circle);
    }
  }

  function updateWaveLines(t) {
    const paths = waveLinesGroup.querySelectorAll('path');
    paths.forEach(function (path) {
      const speed = parseFloat(path.dataset.speed);
      const amp = parseFloat(path.dataset.amplitude);
      const baseY = parseFloat(path.dataset.baseY);
      const freq = parseFloat(path.dataset.frequency);

      const mouseInfluence = (mouseY - 0.5) * 30;
      const mouseFreqShift = (mouseX - 0.5) * 0.002;

      let d = 'M 0 ' + (baseY + Math.sin(t * speed) * amp * 0.5);
      for (let x = 0; x <= 1200; x += 8) {
        const wave1 = Math.sin((x * (freq + mouseFreqShift)) + t * speed) * amp;
        const wave2 = Math.sin((x * freq * 1.7) + t * speed * 0.6) * amp * 0.4;
        const wave3 = Math.cos((x * freq * 0.5) + t * speed * 1.3) * amp * 0.2;
        const y = baseY + wave1 + wave2 + wave3 + mouseInfluence;
        d += ' L ' + x + ' ' + y;
      }
      path.setAttribute('d', d);
    });
  }

  function updateParticles(t) {
    const particles = particlesGroup.querySelectorAll('circle');
    particles.forEach(function (p) {
      const ox = parseFloat(p.dataset.originX);
      const oy = parseFloat(p.dataset.originY);
      const speed = parseFloat(p.dataset.driftSpeed);
      const range = parseFloat(p.dataset.driftRange);

      const dx = Math.sin(t * speed * 0.5 + ox) * range;
      const dy = Math.cos(t * speed * 0.3 + oy * 0.01) * range * 0.6;

      const mousePullX = (mouseX - 0.5) * 40;
      const mousePullY = (mouseY - 0.5) * 40;

      p.setAttribute('cx', String(ox + dx + mousePullX));
      p.setAttribute('cy', String(oy + dy + mousePullY));

      const pulse = 0.15 + Math.sin(t * speed + ox) * 0.1;
      p.setAttribute('opacity', String(Math.max(0.05, pulse)));
    });
  }

  function updateTextDistortion(t) {
    const spans = textGroup.querySelectorAll('tspan');
    spans.forEach(function (span) {
      const ci = parseInt(span.dataset.charIndex);
      const li = parseInt(span.dataset.lineIndex);
      const wobble = Math.sin(t * 0.8 + ci * 0.3 + li * 0.7) * 0.15;
      const baseOpacity = 0.5 + Math.sin(t * 0.4 + ci * 0.2 + li) * 0.2;
      span.setAttribute('opacity', String(Math.max(0.2, baseOpacity + wobble)));
    });
  }

  function updateTurbulence(t) {
    const bfX = 0.012 + Math.sin(t * 0.2) * 0.005 + mouseX * 0.008;
    const bfY = 0.02 + Math.cos(t * 0.15) * 0.005 + mouseY * 0.008;
    turbFilter.setAttribute('baseFrequency', bfX + ' ' + bfY);

    targetDisplace = 8 + Math.abs(mouseX - 0.5) * 40 + Math.abs(mouseY - 0.5) * 30;
    currentDisplace += (targetDisplace - currentDisplace) * 0.05;
    displaceFilter.setAttribute('scale', String(currentDisplace));

    const seed = Math.floor(t * 0.5) % 100;
    if (Math.random() < 0.02) {
      turbFilter.setAttribute('seed', String(seed));
    }
  }

  function animate() {
    time += 0.016;
    updateWaveLines(time);
    updateParticles(time);
    updateTextDistortion(time);
    updateTurbulence(time);
    requestAnimationFrame(animate);
  }

  function handlePointer(e) {
    const rect = scene.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      mouseX = (e.clientX - rect.left) / rect.width;
      mouseY = (e.clientY - rect.top) / rect.height;
    }
  }

  function handleTouch(e) {
    if (e.touches.length > 0) {
      const touch = e.touches[0];
      const rect = scene.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        mouseX = (touch.clientX - rect.left) / rect.width;
        mouseY = (touch.clientY - rect.top) / rect.height;
      }
    }
  }

  document.addEventListener('mousemove', handlePointer);
  document.addEventListener('touchmove', handleTouch, { passive: true });

  createWaveLines();
  createParticles();
  createTextLines();
  animate();
})();
