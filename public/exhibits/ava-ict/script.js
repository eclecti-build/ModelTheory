(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const canvas = $('#c');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });

  const el = {
    msg: $('#msg'),
    send: $('#send'),
    noise: $('#noise'),
    noiseOut: $('#noiseOut'),
    redundancy: $('#redundancy'),
    redOut: $('#redOut'),
    bps: $('#bps'),
    bpsOut: $('#bpsOut'),
    speed: $('#speed'),
    speedOut: $('#speedOut'),
    audio: $('#audio'),
    pause: $('#pause'),
    reset: $('#reset'),
    sent: $('#sent'),
    arrived: $('#arrived'),
    flips: $('#flips'),
    errors: $('#errors'),
    decoded: $('#decoded'),
    quality: $('#quality'),
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash32(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function fmt(n) {
    return String(n | 0);
  }

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    paused: false,
    sender: { x: Number.NaN, y: Number.NaN },
    receiver: { x: 0, y: 0 },
    nodes: [],
    edges: [],
    nextHop: [],
    packets: [],
    messageBits: [],
    messageBytes: new Uint8Array(0),
    targetText: '',
    sendBit: 0,
    sendRep: 0,
    sendFrac: 0,
    redundancy: 3,
    noise: 0.06,
    bps: 60,
    speed: 1.0,
    sent: 0,
    arrived: 0,
    flips: 0,
    errors: 0,
    votes: [],
    needVotes: 0,
    lastDecoded: '',
    audioEnabled: false,
    audioCtx: null,
    master: null,
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, rect.width);
    state.h = Math.max(1, rect.height);
    state.dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    state.receiver.x = state.w - 26;
    state.receiver.y = state.h * 0.5;
    if (!Number.isFinite(state.sender.x)) {
      state.sender.x = state.w * 0.22;
      state.sender.y = state.h * 0.6;
    } else {
      state.sender.x = clamp(state.sender.x, 24, state.w - 60);
      state.sender.y = clamp(state.sender.y, 24, state.h - 24);
    }
  }

  function seededLayout(seedText) {
    const seed = hash32(seedText);
    const rand = mulberry32(seed);
    const n = clamp(Math.floor((state.w * state.h) / 16500), 42, 95);
    const margin = 34;

    const nodes = [];
    const tries = n * 80;
    const minD = Math.max(22, Math.min(52, Math.sqrt((state.w * state.h) / n) * 0.48));
    const minD2 = minD * minD;

    for (let i = 0; i < tries && nodes.length < n; i++) {
      const x = margin + rand() * (state.w - margin * 2 - 40);
      const y = margin + rand() * (state.h - margin * 2);
      let ok = true;
      for (let k = 0; k < nodes.length; k++) {
        if (dist2(x, y, nodes[k].x, nodes[k].y) < minD2) {
          ok = false;
          break;
        }
      }
      if (ok) nodes.push({ x, y, glow: 0 });
    }

    while (nodes.length < n) {
      nodes.push({
        x: margin + rand() * (state.w - margin * 2 - 40),
        y: margin + rand() * (state.h - margin * 2),
        glow: 0,
      });
    }

    const edges = new Array(nodes.length);
    for (let i = 0; i < edges.length; i++) edges[i] = [];

    const k = 3;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const nearest = [];
      for (let j = 0; j < nodes.length; j++) {
        if (i === j) continue;
        const b = nodes[j];
        nearest.push([j, dist2(a.x, a.y, b.x, b.y)]);
      }
      nearest.sort((p, q) => p[1] - q[1]);
      for (let m = 0; m < k; m++) {
        const j = nearest[m][0];
        edges[i].push(j);
        edges[j].push(i);
      }
    }

    const receiverIndex = (() => {
      let best = 0;
      let bestX = -1e9;
      for (let i = 0; i < nodes.length; i++) {
        if (nodes[i].x > bestX) {
          bestX = nodes[i].x;
          best = i;
        }
      }
      return best;
    })();

    const nextHop = computeNextHop(nodes, edges, receiverIndex);

    state.nodes = nodes;
    state.edges = edges;
    state.nextHop = nextHop;
    state.receiver.nodeIndex = receiverIndex;
    state.receiver.x = state.w - 26;
    state.receiver.y = nodes[receiverIndex].y;
  }

  function computeNextHop(nodes, edges, receiverIndex) {
    const n = nodes.length;
    const dist = new Float64Array(n);
    const used = new Uint8Array(n);
    const prev = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      dist[i] = Infinity;
      prev[i] = -1;
    }
    dist[receiverIndex] = 0;

    for (let iter = 0; iter < n; iter++) {
      let v = -1;
      let best = Infinity;
      for (let i = 0; i < n; i++) {
        if (used[i]) continue;
        if (dist[i] < best) {
          best = dist[i];
          v = i;
        }
      }
      if (v === -1) break;
      used[v] = 1;

      const ax = nodes[v].x;
      const ay = nodes[v].y;
      const list = edges[v];
      for (let k = 0; k < list.length; k++) {
        const u = list[k];
        if (used[u]) continue;
        const bx = nodes[u].x;
        const by = nodes[u].y;
        const w = Math.sqrt(dist2(ax, ay, bx, by));
        const nd = dist[v] + w;
        if (nd < dist[u]) {
          dist[u] = nd;
          prev[u] = v;
        }
      }
    }

    const nextHop = new Int32Array(n);
    for (let i = 0; i < n; i++) nextHop[i] = -1;
    nextHop[receiverIndex] = receiverIndex;

    for (let i = 0; i < n; i++) {
      if (i === receiverIndex) continue;
      let p = i;
      let last = -1;
      for (let step = 0; step < 128; step++) {
        const q = prev[p];
        if (q === -1) break;
        last = p;
        p = q;
        if (p === receiverIndex) {
          nextHop[i] = last;
          break;
        }
      }
    }
    return nextHop;
  }

  function closestNode(x, y) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < state.nodes.length; i++) {
      const n = state.nodes[i];
      const d = dist2(x, y, n.x, n.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function encodeMessage(text) {
    const enc = new TextEncoder();
    const bytes = enc.encode(text);
    const bits = [];
    for (let i = 0; i < bytes.length; i++) {
      for (let b = 7; b >= 0; b--) bits.push((bytes[i] >> b) & 1);
    }
    return { bytes, bits };
  }

  function resetStats() {
    state.sent = 0;
    state.arrived = 0;
    state.flips = 0;
    state.errors = 0;
    state.packets.length = 0;
    state.sendBit = 0;
    state.sendRep = 0;
    state.sendFrac = 0;
    state.votes = state.messageBits.map(() => ({ a: 0, b: 0 }));
    state.needVotes = state.redundancy;
    state.lastDecoded = '';
    updateHud();
    updateDecoded(true);
  }

  function updateHud() {
    el.sent.textContent = fmt(state.sent);
    el.arrived.textContent = fmt(state.arrived);
    el.flips.textContent = fmt(state.flips);
    el.errors.textContent = fmt(state.errors);
  }

  function estimateQuality() {
    const n = state.messageBits.length;
    if (!n) return 'Waiting';
    const filled = state.votes.reduce((acc, v) => acc + (v.a + v.b >= state.needVotes ? 1 : 0), 0);
    const pct = Math.round((filled / n) * 100);
    if (pct < 2) return 'Waiting';
    if (pct < 25) return `Partial (${pct}%)`;
    if (pct < 80) return `Decoding (${pct}%)`;
    return `Near complete (${pct}%)`;
  }

  function decodeSoFar() {
    const nBits = state.messageBits.length;
    if (!nBits) return '';
    const outBits = new Array(nBits);
    for (let i = 0; i < nBits; i++) {
      const v = state.votes[i];
      if (v.a + v.b < state.needVotes) {
        outBits[i] = null;
      } else {
        outBits[i] = v.b >= v.a ? 1 : 0;
      }
    }

    const bytes = [];
    for (let i = 0; i + 7 < nBits; i += 8) {
      let ok = true;
      let val = 0;
      for (let b = 0; b < 8; b++) {
        const bit = outBits[i + b];
        if (bit === null) {
          ok = false;
          break;
        }
        val = (val << 1) | bit;
      }
      if (!ok) break;
      bytes.push(val);
    }
    if (!bytes.length) return '';
    try {
      return new TextDecoder().decode(new Uint8Array(bytes));
    } catch {
      return String.fromCharCode(...bytes);
    }
  }

  function updateDecoded(force = false) {
    const q = estimateQuality();
    el.quality.textContent = q;
    const text = decodeSoFar();
    if (force || text !== state.lastDecoded) {
      state.lastDecoded = text;
      el.decoded.textContent = text || '';
    }
  }

  function schedulePing(kind, energy) {
    if (!state.audioEnabled || !state.audioCtx || !state.master) return;
    const t0 = state.audioCtx.currentTime;
    const osc = state.audioCtx.createOscillator();
    const g = state.audioCtx.createGain();
    const base = kind === 1 ? 540 : 360;
    const det = (Math.random() - 0.5) * 30;
    osc.frequency.setValueAtTime(base + det, t0);
    osc.type = kind === 1 ? 'triangle' : 'sine';
    const a = clamp(energy, 0.02, 0.18);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(a, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.09);
    osc.connect(g);
    g.connect(state.master);
    osc.start(t0);
    osc.stop(t0 + 0.11);
  }

  async function enableAudio() {
    if (state.audioEnabled) return;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const master = ac.createGain();
      master.gain.value = 0.28;
      master.connect(ac.destination);
      state.audioCtx = ac;
      state.master = master;
      state.audioEnabled = true;
      el.audio.setAttribute('aria-pressed', 'true');
      el.audio.textContent = 'Audio enabled';
      if (ac.state === 'suspended') await ac.resume();
      schedulePing(1, 0.10);
    } catch {
      state.audioEnabled = false;
      el.audio.setAttribute('aria-pressed', 'false');
      el.audio.textContent = 'Audio unavailable';
    }
  }

  function disableAudio() {
    state.audioEnabled = false;
    el.audio.setAttribute('aria-pressed', 'false');
    el.audio.textContent = 'Enable audio';
    try {
      if (state.audioCtx) state.audioCtx.close();
    } catch {}
    state.audioCtx = null;
    state.master = null;
  }

  function startMessage(text) {
    const clean = (text || '').trim();
    const msg = clean || '...';
    const { bytes, bits } = encodeMessage(msg);
    state.targetText = msg;
    state.messageBytes = bytes;
    state.messageBits = bits;
    resetStats();
  }

  function emitOnePacket(bitIndex, repIndex) {
    const b = state.messageBits[bitIndex] | 0;
    const startNode = closestNode(state.sender.x, state.sender.y);
    const next = state.nextHop[startNode];
    if (next === -1) return;
    const a = state.nodes[startNode];
    const p = {
      bitIndex,
      repIndex,
      bit: b,
      flipped: false,
      from: startNode,
      to: next,
      x: a.x,
      y: a.y,
      u: 0,
      life: 0,
    };
    state.packets.push(p);
    state.sent++;
  }

  function stepSend(dt) {
    const nBits = state.messageBits.length;
    if (!nBits) return;
    const perSecond = state.bps;
    state.sendFrac += dt * perSecond;
    while (state.sendFrac >= 1) {
      state.sendFrac -= 1;
      const bitIndex = state.sendBit | 0;
      if (bitIndex >= nBits) break;
      const repIndex = state.sendRep | 0;
      emitOnePacket(bitIndex, repIndex);
      state.sendRep++;
      if (state.sendRep >= state.redundancy) {
        state.sendRep = 0;
        state.sendBit++;
      }
    }
  }

  function roundRectPath(c2d, x, y, w, h, r) {
    const rr = clamp(r, 0, Math.min(w, h) * 0.5);
    if (typeof c2d.roundRect === 'function') {
      c2d.roundRect(x, y, w, h, rr);
      return;
    }
    const x2 = x + w;
    const y2 = y + h;
    c2d.moveTo(x + rr, y);
    c2d.arcTo(x2, y, x2, y2, rr);
    c2d.arcTo(x2, y2, x, y2, rr);
    c2d.arcTo(x, y2, x, y, rr);
    c2d.arcTo(x, y, x2, y, rr);
    c2d.closePath();
  }

  function routeAdvance(packet) {
    const rx = state.receiver.nodeIndex;
    if (packet.to === rx) return;
    const next = state.nextHop[packet.to];
    if (next === -1) return;
    packet.from = packet.to;
    packet.to = next;
    packet.u = 0;
  }

  function deliver(packet) {
    state.arrived++;

    const idx = packet.bitIndex;
    const v = state.votes[idx];
    if (packet.bit) v.b++;
    else v.a++;

    const original = state.messageBits[idx] | 0;
    if (packet.bit !== original) state.errors++;

    if (packet.flipped) schedulePing(0, 0.07);
    else schedulePing(packet.bit, 0.06);

    updateHud();
    updateDecoded();
  }

  function maybeFlip(packet) {
    if (Math.random() < state.noise) {
      packet.bit ^= 1;
      if (!packet.flipped) {
        packet.flipped = true;
        state.flips++;
      }
      return true;
    }
    return false;
  }

  function stepPackets(dt) {
    const nodes = state.nodes;
    const rx = state.receiver.nodeIndex;
    const speed = state.speed;
    const base = 0.72 * speed;

    for (let i = state.packets.length - 1; i >= 0; i--) {
      const p = state.packets[i];
      p.life += dt;
      const a = nodes[p.from];
      const b = nodes[p.to];
      const seg = Math.sqrt(dist2(a.x, a.y, b.x, b.y));
      const adv = (dt * base * 110) / Math.max(28, seg);
      p.u += adv;
      if (p.u >= 1) {
        p.u = 1;
        p.x = b.x;
        p.y = b.y;
        b.glow = Math.min(1, b.glow + 0.55);
        maybeFlip(p);
        if (p.to === rx) {
          deliver(p);
          state.packets.splice(i, 1);
          continue;
        }
        routeAdvance(p);
      } else {
        p.x = lerp(a.x, b.x, p.u);
        p.y = lerp(a.y, b.y, p.u);
      }
      if (p.life > 8) {
        state.packets.splice(i, 1);
      }
    }
  }

  function draw(t, dt) {
    const w = state.w;
    const h = state.h;

    ctx.fillStyle = '#070913';
    ctx.fillRect(0, 0, w, h);

    const nodes = state.nodes;
    const edges = state.edges;
    const rx = state.receiver.nodeIndex;

    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const list = edges[i];
      for (let k = 0; k < list.length; k++) {
        const j = list[k];
        if (j < i) continue;
        const b = nodes[j];
        const d = Math.sqrt(dist2(a.x, a.y, b.x, b.y));
        const alpha = clamp(1 - d / 240, 0.06, 0.22);
        ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const bend = (i + j) % 2 ? 1 : -1;
        const nx = (b.y - a.y) / Math.max(1, d);
        const ny = (a.x - b.x) / Math.max(1, d);
        ctx.quadraticCurveTo(mx + nx * 10 * bend, my + ny * 10 * bend, b.x, b.y);
        ctx.stroke();
      }
    }

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const g = n.glow;
      n.glow = Math.max(0, n.glow - 0.9 * dt);
      const r = i === rx ? 5.8 : 3.6;
      const hot = i === rx ? 'rgba(168,255,239,.95)' : 'rgba(255,255,255,.75)';
      ctx.fillStyle = hot;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (g > 0.001) {
        ctx.fillStyle = `rgba(168,255,239,${0.18 * g})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 10 * g, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.save();
    ctx.translate(state.sender.x, state.sender.y);
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(14, 0);
    ctx.moveTo(0, -14);
    ctx.lineTo(0, 14);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(state.receiver.x, state.receiver.y);
    ctx.strokeStyle = 'rgba(168,255,239,.85)';
    ctx.fillStyle = 'rgba(0,0,0,.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    roundRectPath(ctx, -10, -10, 20, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.lineTo(6, 0);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(168,255,239,.9)';
    ctx.fill();
    ctx.restore();

    for (let i = 0; i < state.packets.length; i++) {
      const p = state.packets[i];
      const col = p.bit ? 'rgba(255,126,230,0.95)' : 'rgba(114,167,255,0.95)';
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.3, 0, Math.PI * 2);
      ctx.fill();
      if (p.flipped) {
        ctx.strokeStyle = 'rgba(255,211,107,.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    const hint = state.messageBits.length
      ? `bits ${state.sendBit}/${state.messageBits.length}  redundancy ${state.redundancy}  noise ${state.noise.toFixed(3)}`
      : 'type a message and press Send';

    ctx.font = '12px ' + getComputedStyle(document.documentElement).getPropertyValue('--mono');
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255,255,255,.62)';
    ctx.fillText(hint, 14, h - 18 - 12);
  }

  function frame(ts) {
    const t = ts * 0.001;
    const dt = clamp(t - state.t, 0, 0.05);
    state.t = t;

    if (!state.paused) {
      stepSend(dt);
      stepPackets(dt);
    }

    draw(t, dt);
    requestAnimationFrame(frame);
  }

  function setSenderFromEvent(ev) {
    const r = canvas.getBoundingClientRect();
    const x = clamp(ev.clientX - r.left, 18, state.w - 68);
    const y = clamp(ev.clientY - r.top, 18, state.h - 18);
    state.sender.x = x;
    state.sender.y = y;
    if (!state.audioEnabled) return;
    schedulePing(1, 0.07);
  }

  function wireControls() {
    const setOut = (rangeEl, outEl, formatter) => {
      const v = Number(rangeEl.value);
      outEl.textContent = formatter ? formatter(v) : String(v);
      return v;
    };

    const pull = () => {
      state.noise = setOut(el.noise, el.noiseOut, (v) => v.toFixed(3));
      state.redundancy = setOut(el.redundancy, el.redOut, (v) => String(v | 0));
      state.bps = setOut(el.bps, el.bpsOut, (v) => String(v | 0));
      state.speed = setOut(el.speed, el.speedOut, (v) => v.toFixed(2));
      state.needVotes = state.redundancy;
    };
    pull();

    el.noise.addEventListener('input', () => {
      pull();
      updateDecoded(true);
    });
    el.redundancy.addEventListener('input', () => {
      pull();
      resetStats();
    });
    el.bps.addEventListener('input', pull);
    el.speed.addEventListener('input', pull);

    el.send.addEventListener('click', () => {
      startMessage(el.msg.value);
    });
    el.msg.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') startMessage(el.msg.value);
    });

    el.reset.addEventListener('click', () => {
      seededLayout(String(Date.now()));
      resetStats();
    });

    el.pause.addEventListener('click', () => {
      state.paused = !state.paused;
      el.pause.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
      el.pause.textContent = state.paused ? 'Resume' : 'Pause';
    });

    el.audio.addEventListener('click', () => {
      if (state.audioEnabled) disableAudio();
      else enableAudio();
    });

    canvas.addEventListener('pointerdown', (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      setSenderFromEvent(ev);
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (ev.buttons) setSenderFromEvent(ev);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        el.pause.click();
      }
      if (e.key.toLowerCase() === 'a') el.audio.click();
      if (e.key.toLowerCase() === 'r') el.reset.click();
    });
  }

  function init() {
    resize();
    seededLayout('ava-ict');
    wireControls();
    startMessage(el.msg.value);
    window.addEventListener('resize', () => {
      const old = { x: state.sender.x / state.w, y: state.sender.y / state.h };
      resize();
      state.sender.x = clamp(old.x * state.w, 18, state.w - 68);
      state.sender.y = clamp(old.y * state.h, 18, state.h - 18);
      seededLayout('ava-ict');
      resetStats();
    });
    requestAnimationFrame(frame);
  }

  init();
})();
