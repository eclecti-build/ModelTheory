(function () {
  'use strict';

  // --- Configuration ---
  const NODE_COUNT = 48;
  const EDGE_DISTANCE = 0.18;
  const PROPAGATION_RATE = 0.025;
  const DECAY_RATE = 0.008;
  const SPONTANEOUS_RATE = 0.0008;
  const BASE_RADIUS = 5;
  const ACTIVE_RADIUS = 14;

  const PALETTE = [
    [0.84, 0.42, 0.32],  // warm coral
    [0.36, 0.58, 0.68],  // dusty blue
    [0.72, 0.62, 0.38],  // golden ochre
    [0.48, 0.68, 0.48],  // sage green
    [0.68, 0.44, 0.62],  // muted mauve
    [0.56, 0.72, 0.64],  // seafoam
    [0.82, 0.56, 0.42],  // terracotta
  ];

  // --- Graph generation ---
  function generateGraph(w, h) {
    const nodes = [];
    const edges = [];
    const margin = 0.08;

    // Place nodes with Poisson-disc-like distribution via Mitchell's best-candidate
    for (let i = 0; i < NODE_COUNT; i++) {
      let bestX = 0, bestY = 0, bestDist = 0;
      const candidates = i === 0 ? 1 : 30;
      for (let c = 0; c < candidates; c++) {
        const cx = margin + Math.random() * (1 - 2 * margin);
        const cy = margin + Math.random() * (1 - 2 * margin);
        let minDist = Infinity;
        for (let j = 0; j < nodes.length; j++) {
          const dx = cx - nodes[j].x;
          const dy = cy - nodes[j].y;
          minDist = Math.min(minDist, Math.sqrt(dx * dx + dy * dy));
        }
        if (minDist > bestDist) {
          bestDist = minDist;
          bestX = cx;
          bestY = cy;
        }
      }
      const colorIdx = Math.floor(Math.random() * PALETTE.length);
      nodes.push({
        x: bestX,
        y: bestY,
        energy: 0,
        color: colorIdx,
        targetColor: colorIdx,
        phase: Math.random() * Math.PI * 2,
        breathSpeed: 0.5 + Math.random() * 0.5,
      });
    }

    // Connect nearby nodes (Delaunay-like neighborhood)
    for (let i = 0; i < nodes.length; i++) {
      const dists = [];
      for (let j = 0; j < nodes.length; j++) {
        if (i === j) continue;
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        dists.push({ j, d: Math.sqrt(dx * dx + dy * dy) });
      }
      dists.sort((a, b) => a.d - b.d);
      const maxEdges = 2 + Math.floor(Math.random() * 3);
      let edgeCount = 0;
      for (let k = 0; k < dists.length && edgeCount < maxEdges; k++) {
        if (dists[k].d < EDGE_DISTANCE) {
          const a = Math.min(i, dists[k].j);
          const b = Math.max(i, dists[k].j);
          const key = a + ',' + b;
          if (!edges.find(e => e.key === key)) {
            edges.push({ a, b, key, strength: 0 });
          }
          edgeCount++;
        }
      }
    }

    // Build adjacency list
    const adj = nodes.map(() => []);
    for (const e of edges) {
      adj[e.a].push(e.b);
      adj[e.b].push(e.a);
    }

    return { nodes, edges, adj };
  }

  // --- WebGL Background ---
  function initBackground(container) {
    const canvas = document.createElement('canvas');
    container.appendChild(canvas);
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) return null;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(container.clientWidth * dpr);
      canvas.height = Math.floor(container.clientHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    resize();
    window.addEventListener('resize', resize);

    const vsrc = `
      attribute vec2 a_pos;
      void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
    `;

    const fsrc = `
      precision mediump float;
      uniform float u_time;
      uniform vec2 u_resolution;
      uniform vec3 u_hotspots[8];

      // Simplex-ish noise via hash
      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = rot * p * 2.0;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_resolution;
        vec2 p = uv * 4.0;

        float t = u_time * 0.12;

        float n1 = fbm(p + vec2(t, t * 0.7));
        float n2 = fbm(p * 1.5 + vec2(-t * 0.5, t * 0.3) + n1 * 0.5);
        float n3 = fbm(p * 0.8 + vec2(t * 0.3, -t * 0.6) + n2 * 0.3);

        // Warm parchment base
        vec3 base = vec3(0.96, 0.94, 0.91);
        vec3 warm = vec3(0.94, 0.88, 0.82);
        vec3 cool = vec3(0.90, 0.93, 0.95);
        vec3 accent = vec3(0.92, 0.86, 0.80);

        vec3 col = mix(base, warm, n1 * 0.4);
        col = mix(col, cool, n2 * 0.25);
        col = mix(col, accent, n3 * 0.2);

        // Hotspot glow from active nodes
        for (int i = 0; i < 8; i++) {
          vec3 hs = u_hotspots[i];
          if (hs.z > 0.01) {
            vec2 diff = uv - hs.xy;
            float dist = length(diff);
            float glow = hs.z * 0.06 / (dist * dist + 0.01);
            glow = min(glow, 0.15);

            // Tint based on index
            vec3 tint = vec3(0.84, 0.42, 0.32);
            if (i == 1) tint = vec3(0.36, 0.58, 0.68);
            if (i == 2) tint = vec3(0.72, 0.62, 0.38);
            if (i == 3) tint = vec3(0.48, 0.68, 0.48);
            if (i == 4) tint = vec3(0.68, 0.44, 0.62);
            if (i == 5) tint = vec3(0.56, 0.72, 0.64);
            if (i == 6) tint = vec3(0.82, 0.56, 0.42);
            if (i == 7) tint = vec3(0.60, 0.50, 0.70);

            col = mix(col, tint, glow);
          }
        }

        // Subtle vignette
        float vig = 1.0 - 0.3 * length(uv - 0.5);
        col *= vig;

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    function compile(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    }

    const vs = compile(gl.VERTEX_SHADER, vsrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsrc);
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(prog));
      return null;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1, 1, -1, -1, 1, 1, 1
    ]), gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uRes = gl.getUniformLocation(prog, 'u_resolution');
    const uHotspots = gl.getUniformLocation(prog, 'u_hotspots');

    return {
      render(time, hotspots) {
        gl.useProgram(prog);
        gl.uniform1f(uTime, time);
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform3fv(uHotspots, hotspots);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
      resize,
    };
  }

  // --- SVG Graph rendering ---
  function initSVG(svg, graph) {
    const ns = 'http://www.w3.org/2000/svg';

    // Defs for glow filter
    const defs = document.createElementNS(ns, 'defs');
    const filter = document.createElementNS(ns, 'filter');
    filter.setAttribute('id', 'glow');
    filter.setAttribute('x', '-50%');
    filter.setAttribute('y', '-50%');
    filter.setAttribute('width', '200%');
    filter.setAttribute('height', '200%');
    const blur = document.createElementNS(ns, 'feGaussianBlur');
    blur.setAttribute('stdDeviation', '3');
    blur.setAttribute('result', 'blur');
    const merge = document.createElementNS(ns, 'feMerge');
    const mn1 = document.createElementNS(ns, 'feMergeNode');
    mn1.setAttribute('in', 'blur');
    const mn2 = document.createElementNS(ns, 'feMergeNode');
    mn2.setAttribute('in', 'SourceGraphic');
    merge.appendChild(mn1);
    merge.appendChild(mn2);
    filter.appendChild(blur);
    filter.appendChild(merge);
    defs.appendChild(filter);
    svg.appendChild(defs);

    // Edge group
    const edgeGroup = document.createElementNS(ns, 'g');
    edgeGroup.setAttribute('class', 'edges');
    svg.appendChild(edgeGroup);

    // Node group
    const nodeGroup = document.createElementNS(ns, 'g');
    nodeGroup.setAttribute('class', 'nodes');
    svg.appendChild(nodeGroup);

    const edgeEls = [];
    const nodeEls = [];

    for (const edge of graph.edges) {
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('class', 'edge-line');
      line.setAttribute('stroke', 'rgba(80, 70, 60, 0.08)');
      line.setAttribute('stroke-width', '1');
      line.setAttribute('stroke-linecap', 'round');
      edgeGroup.appendChild(line);
      edgeEls.push(line);
    }

    for (let i = 0; i < graph.nodes.length; i++) {
      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('class', 'node-circle');
      circle.setAttribute('r', BASE_RADIUS);
      circle.setAttribute('fill', nodeColor(graph.nodes[i].color, 0));
      circle.setAttribute('filter', 'url(#glow)');
      circle.dataset.index = i;
      nodeGroup.appendChild(circle);
      nodeEls.push(circle);
    }

    return { edgeEls, nodeEls };
  }

  function nodeColor(colorIdx, energy) {
    const c = PALETTE[colorIdx % PALETTE.length];
    const base = [0.78, 0.74, 0.70];
    const t = Math.min(energy, 1);
    const r = Math.round((base[0] + (c[0] - base[0]) * t) * 255);
    const g = Math.round((base[1] + (c[1] - base[1]) * t) * 255);
    const b = Math.round((base[2] + (c[2] - base[2]) * t) * 255);
    return `rgb(${r},${g},${b})`;
  }

  function edgeColor(strength) {
    const alpha = 0.06 + strength * 0.2;
    return `rgba(80, 70, 60, ${alpha.toFixed(3)})`;
  }

  // --- Main ---
  const container = document.getElementById('gl-bg');
  const svg = document.getElementById('graph');
  const w = window.innerWidth;
  const h = window.innerHeight;

  const graph = generateGraph(w, h);
  const bg = initBackground(container);
  const { edgeEls, nodeEls } = initSVG(svg, graph);

  // Click handler
  svg.addEventListener('click', function (e) {
    const target = e.target;
    if (target.classList.contains('node-circle')) {
      const idx = parseInt(target.dataset.index, 10);
      graph.nodes[idx].energy = Math.min(graph.nodes[idx].energy + 1.0, 1.5);
      graph.nodes[idx].targetColor = Math.floor(Math.random() * PALETTE.length);
    }
  });

  // Touch support
  svg.addEventListener('touchstart', function (e) {
    const touch = e.touches[0];
    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    if (el && el.classList.contains('node-circle')) {
      const idx = parseInt(el.dataset.index, 10);
      graph.nodes[idx].energy = Math.min(graph.nodes[idx].energy + 1.0, 1.5);
      graph.nodes[idx].targetColor = Math.floor(Math.random() * PALETTE.length);
    }
  });

  // Simulation step
  function simulate() {
    const newEnergies = graph.nodes.map(n => n.energy);

    for (let i = 0; i < graph.nodes.length; i++) {
      const node = graph.nodes[i];

      // Decay
      newEnergies[i] -= DECAY_RATE;

      // Spontaneous activation
      if (node.energy < 0.1 && Math.random() < SPONTANEOUS_RATE) {
        newEnergies[i] = 0.3 + Math.random() * 0.3;
        node.targetColor = Math.floor(Math.random() * PALETTE.length);
      }

      // Propagation from neighbors
      const neighbors = graph.adj[i];
      for (const j of neighbors) {
        const neighbor = graph.nodes[j];
        if (neighbor.energy > node.energy + 0.05) {
          const transfer = (neighbor.energy - node.energy) * PROPAGATION_RATE;
          newEnergies[i] += transfer;
          // Color influence
          if (Math.random() < transfer * 2) {
            node.targetColor = neighbor.targetColor;
          }
        }
      }

      newEnergies[i] = Math.max(0, Math.min(1.5, newEnergies[i]));
    }

    // Apply
    for (let i = 0; i < graph.nodes.length; i++) {
      graph.nodes[i].energy = newEnergies[i];
      // Smooth color transition
      if (graph.nodes[i].color !== graph.nodes[i].targetColor && Math.random() < 0.05) {
        graph.nodes[i].color = graph.nodes[i].targetColor;
      }
    }

    // Edge strengths
    for (const edge of graph.edges) {
      const ea = graph.nodes[edge.a].energy;
      const eb = graph.nodes[edge.b].energy;
      edge.strength = Math.min(ea, eb);
    }
  }

  // Render loop
  let startTime = performance.now();

  function render() {
    const now = performance.now();
    const time = (now - startTime) / 1000;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    simulate();

    // Update SVG positions
    for (let i = 0; i < graph.nodes.length; i++) {
      const node = graph.nodes[i];
      const px = node.x * vw;
      const py = node.y * vh;
      const breath = Math.sin(time * node.breathSpeed + node.phase) * 0.5 + 0.5;
      const r = BASE_RADIUS + (ACTIVE_RADIUS - BASE_RADIUS) * node.energy + breath * 1.5;

      nodeEls[i].setAttribute('cx', px);
      nodeEls[i].setAttribute('cy', py);
      nodeEls[i].setAttribute('r', r);
      nodeEls[i].setAttribute('fill', nodeColor(node.color, node.energy));
      nodeEls[i].setAttribute('opacity', (0.5 + node.energy * 0.5).toFixed(2));
    }

    for (let i = 0; i < graph.edges.length; i++) {
      const edge = graph.edges[i];
      const a = graph.nodes[edge.a];
      const b = graph.nodes[edge.b];
      edgeEls[i].setAttribute('x1', a.x * vw);
      edgeEls[i].setAttribute('y1', a.y * vh);
      edgeEls[i].setAttribute('x2', b.x * vw);
      edgeEls[i].setAttribute('y2', b.y * vh);
      edgeEls[i].setAttribute('stroke', edgeColor(edge.strength));
      edgeEls[i].setAttribute('stroke-width', (0.5 + edge.strength * 2).toFixed(1));
    }

    // Collect top 8 hotspots for WebGL background
    const hotspots = new Float32Array(24);
    const sorted = graph.nodes
      .map((n, i) => ({ i, e: n.energy }))
      .sort((a, b) => b.e - a.e)
      .slice(0, 8);

    for (let i = 0; i < 8; i++) {
      if (i < sorted.length) {
        const n = graph.nodes[sorted[i].i];
        hotspots[i * 3] = n.x;
        hotspots[i * 3 + 1] = 1.0 - n.y; // flip Y for GL
        hotspots[i * 3 + 2] = n.energy;
      }
    }

    if (bg) {
      bg.render(time, hotspots);
    }

    requestAnimationFrame(render);
  }

  // Seed a few initial activations
  for (let i = 0; i < 5; i++) {
    const idx = Math.floor(Math.random() * graph.nodes.length);
    graph.nodes[idx].energy = 0.5 + Math.random() * 0.5;
  }

  requestAnimationFrame(render);
})();
