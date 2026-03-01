(function () {
  'use strict';

  const SVGNS = 'http://www.w3.org/2000/svg';
  const stavesSvg = document.getElementById('staves');
  const notesSvg = document.getElementById('notes');
  const overlay = document.getElementById('title-overlay');

  // Warm palette for ink and notation marks
  const INK_COLORS = [
    'rgba(58, 47, 40, 0.25)',   // dark sepia
    'rgba(120, 90, 60, 0.20)',  // brown
    'rgba(90, 70, 80, 0.18)',   // muted plum
    'rgba(70, 90, 100, 0.15)',  // slate blue
    'rgba(140, 100, 60, 0.12)', // golden
  ];

  const NOTE_FILLS = [
    '#5a3e2b', '#7b5e3e', '#4a5a6a',
    '#6b4a5a', '#8a6b4a', '#3a5a4a',
  ];

  let audioCtx = null;
  let running = false;
  let time = 0;
  let W, H;
  let staffLines = [];
  let noteEntities = [];
  let restEntities = [];

  // ---- Utility ----

  function rand(lo, hi) {
    return lo + Math.random() * (hi - lo);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  // Attempt to clean expired notes and rests to avoid SVG bloat
  function prune(arr, limit) {
    while (arr.length > limit) {
      const old = arr.shift();
      if (old.el && old.el.parentNode) {
        old.el.parentNode.removeChild(old.el);
      }
    }
  }

  // ---- Resize ----

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    stavesSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    notesSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  window.addEventListener('resize', resize);
  resize();

  // ---- Staff Lines ----
  // Each staff is a set of 5 wavy lines that undulate over time.

  const STAFF_COUNT = 5;
  const LINES_PER_STAFF = 5;
  const LINE_SPACING = 12;

  function buildStaves() {
    staffLines = [];
    stavesSvg.innerHTML = '';

    for (let s = 0; s < STAFF_COUNT; s++) {
      const baseY = H * (0.12 + (s / (STAFF_COUNT - 1)) * 0.76);
      const group = document.createElementNS(SVGNS, 'g');
      stavesSvg.appendChild(group);

      for (let l = 0; l < LINES_PER_STAFF; l++) {
        const path = document.createElementNS(SVGNS, 'path');
        path.classList.add('staff-line');
        path.setAttribute('stroke', INK_COLORS[l % INK_COLORS.length]);
        path.setAttribute('stroke-width', rand(0.8, 1.6));
        group.appendChild(path);

        staffLines.push({
          el: path,
          staffIndex: s,
          lineIndex: l,
          baseY: baseY + (l - 2) * LINE_SPACING,
          phase: rand(0, Math.PI * 2),
          freq: rand(0.0008, 0.003),
          amp: rand(8, 25),
          drift: rand(-0.02, 0.02),
        });
      }
    }
  }

  function updateStaves(t) {
    const segCount = Math.max(20, Math.floor(W / 40));
    const dx = W / segCount;

    for (const sl of staffLines) {
      let d = '';
      for (let i = 0; i <= segCount; i++) {
        const x = i * dx;
        const wavePhase = sl.phase + x * sl.freq + t * 0.4 + sl.drift * t;
        const y = sl.baseY
          + Math.sin(wavePhase) * sl.amp
          + Math.sin(wavePhase * 0.37 + t * 0.15) * sl.amp * 0.3;
        d += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1);
      }
      sl.el.setAttribute('d', d);
    }
  }

  // Return the Y position of a staff line at a given X and time
  function staffY(staffIndex, lineIndex, x, t) {
    const sl = staffLines[staffIndex * LINES_PER_STAFF + lineIndex];
    if (!sl) return H / 2;
    const wavePhase = sl.phase + x * sl.freq + t * 0.4 + sl.drift * t;
    return sl.baseY
      + Math.sin(wavePhase) * sl.amp
      + Math.sin(wavePhase * 0.37 + t * 0.15) * sl.amp * 0.3;
  }

  // ---- Notes ----

  function spawnNote(t) {
    const staffIdx = Math.floor(Math.random() * STAFF_COUNT);
    const lineIdx = Math.floor(Math.random() * LINES_PER_STAFF);
    const x = rand(W * 0.05, W * 0.95);
    const y = staffY(staffIdx, lineIdx, x, t);

    const isHollow = Math.random() < 0.35;
    const hasFlag = Math.random() < 0.4;
    const hasDot = Math.random() < 0.2;
    const noteColor = pick(NOTE_FILLS);

    const g = document.createElementNS(SVGNS, 'g');
    g.classList.add('note-head');

    // Note head: tilted ellipse
    const ellipse = document.createElementNS(SVGNS, 'ellipse');
    const rx = rand(5, 8);
    const ry = rx * rand(0.6, 0.75);
    ellipse.setAttribute('cx', '0');
    ellipse.setAttribute('cy', '0');
    ellipse.setAttribute('rx', rx);
    ellipse.setAttribute('ry', ry);
    ellipse.setAttribute('transform', `rotate(${rand(-25, -15)})`);
    ellipse.setAttribute('fill', isHollow ? 'none' : noteColor);
    ellipse.setAttribute('stroke', noteColor);
    ellipse.setAttribute('stroke-width', isHollow ? '1.5' : '0.5');
    g.appendChild(ellipse);

    // Stem
    const stemDir = Math.random() < 0.5 ? -1 : 1;
    const stemLen = rand(28, 45);
    const stem = document.createElementNS(SVGNS, 'line');
    stem.classList.add('note-stem');
    stem.setAttribute('x1', stemDir > 0 ? rx * 0.85 : -rx * 0.85);
    stem.setAttribute('y1', '0');
    stem.setAttribute('x2', stemDir > 0 ? rx * 0.85 : -rx * 0.85);
    stem.setAttribute('y2', stemDir * -stemLen);
    stem.setAttribute('stroke', noteColor);
    g.appendChild(stem);

    // Flag
    if (hasFlag) {
      const flagPath = document.createElementNS(SVGNS, 'path');
      const fx = stemDir > 0 ? rx * 0.85 : -rx * 0.85;
      const fy = stemDir * -stemLen;
      const curve = stemDir * 12;
      flagPath.setAttribute('d',
        `M${fx},${fy} q${rand(6, 14)},${curve} ${rand(2, 8)},${curve + stemDir * rand(10, 18)}`
      );
      flagPath.setAttribute('fill', 'none');
      flagPath.setAttribute('stroke', noteColor);
      flagPath.setAttribute('stroke-width', '1.5');
      flagPath.setAttribute('stroke-linecap', 'round');
      g.appendChild(flagPath);
    }

    // Dot
    if (hasDot) {
      const dot = document.createElementNS(SVGNS, 'circle');
      dot.setAttribute('cx', rx + 5);
      dot.setAttribute('cy', '0');
      dot.setAttribute('r', '2');
      dot.setAttribute('fill', noteColor);
      g.appendChild(dot);
    }

    g.setAttribute('transform', `translate(${x}, ${y})`);
    g.style.opacity = '0';
    notesSvg.appendChild(g);

    noteEntities.push({
      el: g,
      x,
      staffIdx,
      lineIdx,
      born: t,
      lifespan: rand(4, 12),
      fadeIn: rand(0.5, 1.5),
      maxOpacity: rand(0.5, 0.95),
      pitch: lineIdx + staffIdx * 5,
    });
  }

  function spawnRest(t) {
    const staffIdx = Math.floor(Math.random() * STAFF_COUNT);
    const x = rand(W * 0.1, W * 0.9);
    const midLine = 2;
    const y = staffY(staffIdx, midLine, x, t);
    const restColor = pick(NOTE_FILLS);
    const restType = Math.floor(Math.random() * 3);

    const g = document.createElementNS(SVGNS, 'g');
    g.classList.add('rest-mark');
    g.setAttribute('transform', `translate(${x}, ${y})`);

    if (restType === 0) {
      // Quarter rest: zigzag
      const p = document.createElementNS(SVGNS, 'path');
      p.setAttribute('d', 'M0,-10 L4,-4 L-3,0 L4,4 L0,10');
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', restColor);
      p.setAttribute('stroke-width', '2');
      p.setAttribute('stroke-linecap', 'round');
      p.setAttribute('stroke-linejoin', 'round');
      g.appendChild(p);
    } else if (restType === 1) {
      // Half rest: rectangle sitting on line
      const r = document.createElementNS(SVGNS, 'rect');
      r.setAttribute('x', '-6');
      r.setAttribute('y', '-6');
      r.setAttribute('width', '12');
      r.setAttribute('height', '5');
      r.setAttribute('fill', restColor);
      g.appendChild(r);
    } else {
      // Whole rest: rectangle hanging from line
      const r = document.createElementNS(SVGNS, 'rect');
      r.setAttribute('x', '-6');
      r.setAttribute('y', '1');
      r.setAttribute('width', '12');
      r.setAttribute('height', '5');
      r.setAttribute('fill', restColor);
      g.appendChild(r);
    }

    g.style.opacity = '0';
    notesSvg.appendChild(g);

    restEntities.push({
      el: g,
      x,
      staffIdx,
      lineIdx: midLine,
      born: t,
      lifespan: rand(3, 8),
      fadeIn: rand(0.4, 1.0),
      maxOpacity: rand(0.4, 0.8),
    });
  }

  function updateNotes(t) {
    for (let i = noteEntities.length - 1; i >= 0; i--) {
      const n = noteEntities[i];
      const age = t - n.born;

      if (age > n.lifespan) {
        if (n.el.parentNode) n.el.parentNode.removeChild(n.el);
        noteEntities.splice(i, 1);
        continue;
      }

      // Fade in, sustain, fade out
      let opacity;
      if (age < n.fadeIn) {
        opacity = (age / n.fadeIn) * n.maxOpacity;
      } else if (age > n.lifespan - 1.5) {
        opacity = ((n.lifespan - age) / 1.5) * n.maxOpacity;
      } else {
        opacity = n.maxOpacity;
      }

      // Follow the staff line as it undulates
      const y = staffY(n.staffIdx, n.lineIdx, n.x, t);
      n.el.setAttribute('transform', `translate(${n.x}, ${y})`);
      n.el.style.opacity = clamp(opacity, 0, 1);
    }

    // Same for rests
    for (let i = restEntities.length - 1; i >= 0; i--) {
      const r = restEntities[i];
      const age = t - r.born;

      if (age > r.lifespan) {
        if (r.el.parentNode) r.el.parentNode.removeChild(r.el);
        restEntities.splice(i, 1);
        continue;
      }

      let opacity;
      if (age < r.fadeIn) {
        opacity = (age / r.fadeIn) * r.maxOpacity;
      } else if (age > r.lifespan - 1.0) {
        opacity = ((r.lifespan - age) / 1.0) * r.maxOpacity;
      } else {
        opacity = r.maxOpacity;
      }

      const y = staffY(r.staffIdx, r.lineIdx, r.x, t);
      r.el.setAttribute('transform', `translate(${r.x}, ${y})`);
      r.el.style.opacity = clamp(opacity, 0, 1);
    }

    prune(noteEntities, 80);
    prune(restEntities, 30);
  }

  // ---- Audio ----
  // Pentatonic scale mapped to staff positions. Gentle sine + filtered noise.

  const SCALE = [0, 2, 4, 7, 9]; // pentatonic intervals

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function pitchToMidi(pitch) {
    // pitch 0-24 mapped across a 3-octave range starting at C3 (MIDI 48)
    const octave = Math.floor(pitch / 5);
    const degree = pitch % 5;
    return 48 + octave * 12 + SCALE[degree];
  }

  function playTone(pitch, duration) {
    if (!audioCtx) return;
    const midi = pitchToMidi(clamp(pitch, 0, 24));
    const freq = midiToFreq(midi);
    const now = audioCtx.currentTime;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.value = freq;

    filter.type = 'lowpass';
    filter.frequency.value = 1200 + Math.random() * 800;
    filter.Q.value = 0.5;

    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.04 + Math.random() * 0.03, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  // Ambient pad: slow evolving chords
  let padOscs = [];

  function startPad() {
    if (!audioCtx) return;
    const chordMidis = [48, 55, 60, 64, 67]; // C3, G3, C4, E4, G4

    for (const midi of chordMidis) {
      const freq = midiToFreq(midi);
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const filter = audioCtx.createBiquadFilter();

      osc.type = 'triangle';
      osc.frequency.value = freq;

      // Slight detuning for warmth
      osc.detune.value = (Math.random() - 0.5) * 8;

      filter.type = 'lowpass';
      filter.frequency.value = 600;
      filter.Q.value = 0.3;

      gain.gain.value = 0.012;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();

      padOscs.push({ osc, gain, filter, baseFreq: freq });
    }
  }

  function updatePad(t) {
    for (const p of padOscs) {
      // Slowly modulate filter cutoff
      p.filter.frequency.value = 400 + Math.sin(t * 0.1 + p.baseFreq * 0.01) * 200;
    }
  }

  // ---- Spawn scheduling ----

  let lastNoteSpawn = 0;
  let lastRestSpawn = 0;
  let lastToneTime = 0;

  function maybeSpawn(t) {
    const noteInterval = rand(0.3, 0.8);
    if (t - lastNoteSpawn > noteInterval) {
      spawnNote(t);
      lastNoteSpawn = t;

      // Occasionally play a tone
      if (t - lastToneTime > 1.2 && Math.random() < 0.5) {
        const latest = noteEntities[noteEntities.length - 1];
        if (latest) {
          playTone(latest.pitch, rand(1.5, 4));
          lastToneTime = t;
        }
      }
    }

    if (t - lastRestSpawn > rand(2, 5)) {
      spawnRest(t);
      lastRestSpawn = t;
    }
  }

  // ---- Barlines & Decorations ----
  // Occasional thin barlines that fade in/out

  let barlines = [];

  function spawnBarline(t) {
    const staffIdx = Math.floor(Math.random() * STAFF_COUNT);
    const x = rand(W * 0.08, W * 0.92);

    const line = document.createElementNS(SVGNS, 'line');
    line.setAttribute('stroke', pick(INK_COLORS));
    line.setAttribute('stroke-width', rand(0.8, 1.8));
    line.setAttribute('stroke-linecap', 'round');
    line.style.opacity = '0';
    notesSvg.appendChild(line);

    barlines.push({
      el: line,
      x,
      staffIdx,
      born: t,
      lifespan: rand(5, 15),
      fadeIn: 1.5,
      maxOpacity: rand(0.15, 0.35),
    });
  }

  function updateBarlines(t) {
    for (let i = barlines.length - 1; i >= 0; i--) {
      const b = barlines[i];
      const age = t - b.born;

      if (age > b.lifespan) {
        if (b.el.parentNode) b.el.parentNode.removeChild(b.el);
        barlines.splice(i, 1);
        continue;
      }

      let opacity;
      if (age < b.fadeIn) {
        opacity = (age / b.fadeIn) * b.maxOpacity;
      } else if (age > b.lifespan - 2) {
        opacity = ((b.lifespan - age) / 2) * b.maxOpacity;
      } else {
        opacity = b.maxOpacity;
      }

      const y1 = staffY(b.staffIdx, 0, b.x, t);
      const y2 = staffY(b.staffIdx, LINES_PER_STAFF - 1, b.x, t);

      b.el.setAttribute('x1', b.x);
      b.el.setAttribute('y1', y1);
      b.el.setAttribute('x2', b.x);
      b.el.setAttribute('y2', y2);
      b.el.style.opacity = clamp(opacity, 0, 1);
    }

    // Prune
    while (barlines.length > 20) {
      const old = barlines.shift();
      if (old.el && old.el.parentNode) old.el.parentNode.removeChild(old.el);
    }
  }

  let lastBarlineSpawn = 0;

  // ---- Clef symbols (decorative) ----

  let clefs = [];

  function spawnClef(t) {
    const staffIdx = Math.floor(Math.random() * STAFF_COUNT);
    const x = rand(W * 0.03, W * 0.15);
    const y = staffY(staffIdx, 2, x, t);
    const color = pick(NOTE_FILLS);

    const g = document.createElementNS(SVGNS, 'g');
    g.setAttribute('transform', `translate(${x}, ${y}) scale(${rand(0.7, 1.1)})`);
    g.style.opacity = '0';

    // Treble clef approximation with a curvy path
    const clefType = Math.random();
    const p = document.createElementNS(SVGNS, 'path');
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', color);
    p.setAttribute('stroke-width', '1.8');
    p.setAttribute('stroke-linecap', 'round');

    if (clefType < 0.5) {
      // Treble clef stylized
      p.setAttribute('d',
        'M0,20 C-4,15 -2,5 0,0 C2,-6 6,-10 4,-16 C2,-20 -2,-18 -4,-14 ' +
        'C-6,-10 -4,-4 0,0 C4,6 6,14 4,22 C2,28 -2,30 -4,28'
      );
    } else {
      // Bass clef stylized
      p.setAttribute('d',
        'M0,0 C-8,-2 -10,-10 -6,-14 C-2,-18 4,-16 6,-12 C8,-8 4,-2 0,0'
      );
      const dot1 = document.createElementNS(SVGNS, 'circle');
      dot1.setAttribute('cx', '10');
      dot1.setAttribute('cy', '-10');
      dot1.setAttribute('r', '2');
      dot1.setAttribute('fill', color);
      g.appendChild(dot1);

      const dot2 = document.createElementNS(SVGNS, 'circle');
      dot2.setAttribute('cx', '10');
      dot2.setAttribute('cy', '-4');
      dot2.setAttribute('r', '2');
      dot2.setAttribute('fill', color);
      g.appendChild(dot2);
    }

    g.appendChild(p);
    notesSvg.appendChild(g);

    clefs.push({
      el: g,
      x,
      staffIdx,
      born: t,
      lifespan: rand(8, 20),
      fadeIn: 2,
      maxOpacity: rand(0.3, 0.7),
    });
  }

  function updateClefs(t) {
    for (let i = clefs.length - 1; i >= 0; i--) {
      const c = clefs[i];
      const age = t - c.born;

      if (age > c.lifespan) {
        if (c.el.parentNode) c.el.parentNode.removeChild(c.el);
        clefs.splice(i, 1);
        continue;
      }

      let opacity;
      if (age < c.fadeIn) {
        opacity = (age / c.fadeIn) * c.maxOpacity;
      } else if (age > c.lifespan - 2.5) {
        opacity = ((c.lifespan - age) / 2.5) * c.maxOpacity;
      } else {
        opacity = c.maxOpacity;
      }

      const y = staffY(c.staffIdx, 2, c.x, t);
      c.el.setAttribute('transform', `translate(${c.x}, ${y}) scale(0.9)`);
      c.el.style.opacity = clamp(opacity, 0, 1);
    }

    while (clefs.length > 10) {
      const old = clefs.shift();
      if (old.el && old.el.parentNode) old.el.parentNode.removeChild(old.el);
    }
  }

  let lastClefSpawn = 0;

  // ---- Dynamic markings (pp, mf, ff, crescendo) ----

  let dynamics = [];

  function spawnDynamic(t) {
    const staffIdx = Math.floor(Math.random() * STAFF_COUNT);
    const x = rand(W * 0.1, W * 0.9);
    const y = staffY(staffIdx, 4, x, t) + rand(15, 30);
    const color = pick(NOTE_FILLS);

    const g = document.createElementNS(SVGNS, 'g');
    g.setAttribute('transform', `translate(${x}, ${y})`);
    g.style.opacity = '0';

    const dynaType = Math.random();
    if (dynaType < 0.4) {
      // Text dynamic: pp, mp, mf, f, ff
      const marks = ['pp', 'mp', 'mf', 'f', 'ff'];
      const txt = document.createElementNS(SVGNS, 'text');
      txt.setAttribute('font-family', 'Georgia, serif');
      txt.setAttribute('font-size', rand(11, 16));
      txt.setAttribute('font-style', 'italic');
      txt.setAttribute('fill', color);
      txt.textContent = pick(marks);
      g.appendChild(txt);
    } else {
      // Crescendo / decrescendo hairpin
      const len = rand(30, 80);
      const height = rand(5, 10);
      const p = document.createElementNS(SVGNS, 'path');
      const decres = Math.random() < 0.5;
      if (decres) {
        p.setAttribute('d', `M0,-${height} L${len},0 M0,${height} L${len},0`);
      } else {
        p.setAttribute('d', `M0,0 L${len},-${height} M0,0 L${len},${height}`);
      }
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', color);
      p.setAttribute('stroke-width', '1.2');
      p.setAttribute('stroke-linecap', 'round');
      g.appendChild(p);
    }

    notesSvg.appendChild(g);

    dynamics.push({
      el: g,
      x,
      staffIdx,
      born: t,
      lifespan: rand(5, 12),
      fadeIn: 1.2,
      maxOpacity: rand(0.3, 0.6),
    });
  }

  function updateDynamics(t) {
    for (let i = dynamics.length - 1; i >= 0; i--) {
      const d = dynamics[i];
      const age = t - d.born;

      if (age > d.lifespan) {
        if (d.el.parentNode) d.el.parentNode.removeChild(d.el);
        dynamics.splice(i, 1);
        continue;
      }

      let opacity;
      if (age < d.fadeIn) {
        opacity = (age / d.fadeIn) * d.maxOpacity;
      } else if (age > d.lifespan - 1.5) {
        opacity = ((d.lifespan - age) / 1.5) * d.maxOpacity;
      } else {
        opacity = d.maxOpacity;
      }

      d.el.style.opacity = clamp(opacity, 0, 1);
    }

    while (dynamics.length > 15) {
      const old = dynamics.shift();
      if (old.el && old.el.parentNode) old.el.parentNode.removeChild(old.el);
    }
  }

  let lastDynamicSpawn = 0;

  // ---- Tie / slur curves between notes ----

  let slurs = [];

  function spawnSlur(t) {
    if (noteEntities.length < 2) return;

    // Pick two nearby notes
    const idx = Math.floor(Math.random() * (noteEntities.length - 1));
    const a = noteEntities[idx];
    const b = noteEntities[idx + 1];
    if (!a || !b) return;

    const ya = staffY(a.staffIdx, a.lineIdx, a.x, t);
    const yb = staffY(b.staffIdx, b.lineIdx, b.x, t);

    const path = document.createElementNS(SVGNS, 'path');
    const mx = (a.x + b.x) / 2;
    const my = Math.min(ya, yb) - rand(15, 35);
    path.setAttribute('d', `M${a.x},${ya} Q${mx},${my} ${b.x},${yb}`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', pick(NOTE_FILLS));
    path.setAttribute('stroke-width', rand(0.8, 1.5));
    path.setAttribute('stroke-linecap', 'round');
    path.style.opacity = '0';
    notesSvg.appendChild(path);

    slurs.push({
      el: path,
      born: t,
      lifespan: rand(3, 8),
      fadeIn: 0.8,
      maxOpacity: rand(0.2, 0.5),
      ax: a.x, bx: b.x,
      aStaff: a.staffIdx, bStaff: b.staffIdx,
      aLine: a.lineIdx, bLine: b.lineIdx,
    });
  }

  function updateSlurs(t) {
    for (let i = slurs.length - 1; i >= 0; i--) {
      const s = slurs[i];
      const age = t - s.born;

      if (age > s.lifespan) {
        if (s.el.parentNode) s.el.parentNode.removeChild(s.el);
        slurs.splice(i, 1);
        continue;
      }

      let opacity;
      if (age < s.fadeIn) {
        opacity = (age / s.fadeIn) * s.maxOpacity;
      } else if (age > s.lifespan - 1) {
        opacity = ((s.lifespan - age) / 1) * s.maxOpacity;
      } else {
        opacity = s.maxOpacity;
      }

      // Update positions as staff lines move
      const ya = staffY(s.aStaff, s.aLine, s.ax, t);
      const yb = staffY(s.bStaff, s.bLine, s.bx, t);
      const mx = (s.ax + s.bx) / 2;
      const my = Math.min(ya, yb) - 25;
      s.el.setAttribute('d', `M${s.ax},${ya} Q${mx},${my} ${s.bx},${yb}`);
      s.el.style.opacity = clamp(opacity, 0, 1);
    }

    while (slurs.length > 12) {
      const old = slurs.shift();
      if (old.el && old.el.parentNode) old.el.parentNode.removeChild(old.el);
    }
  }

  let lastSlurSpawn = 0;

  // ---- Main Loop ----

  let lastFrame = null;

  function loop(ts) {
    if (!running) return;

    if (lastFrame === null) lastFrame = ts;
    const dt = Math.min((ts - lastFrame) / 1000, 0.1);
    lastFrame = ts;
    time += dt;

    updateStaves(time);
    maybeSpawn(time);
    updateNotes(time);
    updateBarlines(time);
    updateClefs(time);
    updateDynamics(time);
    updateSlurs(time);
    updatePad(time);

    // Barlines
    if (time - lastBarlineSpawn > rand(3, 7)) {
      spawnBarline(time);
      lastBarlineSpawn = time;
    }

    // Clefs
    if (time - lastClefSpawn > rand(6, 15)) {
      spawnClef(time);
      lastClefSpawn = time;
    }

    // Dynamics
    if (time - lastDynamicSpawn > rand(4, 10)) {
      spawnDynamic(time);
      lastDynamicSpawn = time;
    }

    // Slurs
    if (time - lastSlurSpawn > rand(2, 5)) {
      spawnSlur(time);
      lastSlurSpawn = time;
    }

    requestAnimationFrame(loop);
  }

  // ---- Start ----

  function start() {
    overlay.classList.add('hidden');

    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      startPad();
    } catch (e) {
      // Audio not available, continue silently
    }

    running = true;
    buildStaves();
    requestAnimationFrame(loop);
  }

  overlay.addEventListener('click', start);
  overlay.addEventListener('touchend', function (e) {
    e.preventDefault();
    start();
  });

  // Rebuild staves on resize
  window.addEventListener('resize', function () {
    if (running) {
      buildStaves();
    }
  });
})();
