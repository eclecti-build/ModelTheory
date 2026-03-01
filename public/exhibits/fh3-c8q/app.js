(() => {
  const $ = (sel) => document.querySelector(sel);
  const srcEl = $('#src');
  const maxNEl = $('#maxN');
  const goalEl = $('#goal');
  const runEl = $('#run');
  const stopEl = $('#stop');
  const statusEl = $('#status');
  const resultEl = $('#result');
  const canvas = $('#canvas');
  const ctx = canvas.getContext('2d');

  const examples = {
    ex0: `exists x (P(x) & forall y (~P(y) | y = x))`,
    ex1: `forall x exists y E(x,y)`,
    ex2: `forall x forall y (E(x,y) -> ~E(y,x))`,
  };

  srcEl.value = examples.ex0;

  for (const btn of document.querySelectorAll('.chip')) {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-ex');
      if (key && examples[key]) srcEl.value = examples[key];
    });
  }

  const view = {
    dpr: 1,
    w: 0,
    h: 0,
  };

  function resizeCanvas() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(r.width));
    const h = Math.max(1, Math.floor(r.height));
    view.dpr = dpr;
    view.w = w;
    view.h = h;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', resizeCanvas, { passive: true });
  resizeCanvas();

  function setStatus(s) {
    statusEl.textContent = s;
  }

  function setResult(s) {
    resultEl.textContent = s;
  }

  function clearViz() {
    ctx.clearRect(0, 0, view.w, view.h);
    ctx.fillStyle = '#07080c';
    ctx.fillRect(0, 0, view.w, view.h);
  }

  clearViz();

  function bit(maskBig, i) {
    return ((maskBig >> BigInt(i)) & 1n) === 1n;
  }

  function drawArrowhead(x, y, ang, size) {
    const a1 = ang + Math.PI * 0.86;
    const a2 = ang - Math.PI * 0.86;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a1) * size, y + Math.sin(a1) * size);
    ctx.lineTo(x + Math.cos(a2) * size, y + Math.sin(a2) * size);
    ctx.closePath();
    ctx.fill();
  }

  function drawModel(model) {
    clearViz();

    const n = model.n;
    if (!n || n < 1) return;

    const eMask = BigInt(model.eMask);
    const pMask = BigInt(model.pMask);

    const cx = view.w / 2;
    const cy = view.h / 2;
    const R = Math.min(view.w, view.h) * 0.33;
    const nodeR = Math.max(10, Math.min(18, Math.min(view.w, view.h) * 0.028));

    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R });
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(120, 170, 255, 0.35)';
    ctx.fillStyle = 'rgba(120, 170, 255, 0.25)';

    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (!bit(eMask, a * n + b)) continue;
        const A = pts[a];
        const B = pts[b];

        if (a === b) {
          ctx.beginPath();
          ctx.arc(A.x + nodeR * 0.9, A.y - nodeR * 0.9, nodeR * 0.75, 0, Math.PI * 2);
          ctx.stroke();
          continue;
        }

        const dx = B.x - A.x;
        const dy = B.y - A.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;

        const sx = A.x + ux * (nodeR + 2);
        const sy = A.y + uy * (nodeR + 2);
        const ex = B.x - ux * (nodeR + 6);
        const ey = B.y - uy * (nodeR + 6);

        const nx = -uy;
        const ny = ux;
        const bend = Math.min(34, 10 + dist * 0.12);
        const cpx = (sx + ex) / 2 + nx * bend;
        const cpy = (sy + ey) / 2 + ny * bend;

        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(cpx, cpy, ex, ey);
        ctx.stroke();

        const t = 0.92;
        const qx = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cpx + t * t * ex;
        const qy = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cpy + t * t * ey;
        const tx = 2 * (1 - t) * (cpx - sx) + 2 * t * (ex - cpx);
        const ty = 2 * (1 - t) * (cpy - sy) + 2 * t * (ey - cpy);
        const ang = Math.atan2(ty, tx);

        ctx.fillStyle = 'rgba(120, 170, 255, 0.55)';
        drawArrowhead(qx, qy, ang, 7);
        ctx.fillStyle = 'rgba(120, 170, 255, 0.25)';
      }
    }

    ctx.restore();

    for (let i = 0; i < n; i++) {
      const P = bit(pMask, i);
      const { x, y } = pts[i];

      ctx.beginPath();
      ctx.arc(x, y, nodeR + 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, nodeR, 0, Math.PI * 2);
      ctx.fillStyle = P ? 'rgba(255, 210, 110, 0.92)' : 'rgba(220, 235, 255, 0.82)';
      ctx.fill();

      ctx.strokeStyle = P ? 'rgba(255, 220, 150, 0.55)' : 'rgba(160, 200, 255, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = P ? 'rgba(20, 18, 8, 0.9)' : 'rgba(10, 14, 22, 0.9)';
      ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i), x, y + 0.5);
    }
  }

  let worker = null;
  let running = false;

  function setRunning(on) {
    running = on;
    runEl.disabled = on;
    stopEl.disabled = !on;
  }

  function stopWorker() {
    if (worker) {
      try {
        worker.postMessage({ type: 'cancel' });
      } catch {}
      worker.terminate();
      worker = null;
    }
    setRunning(false);
  }

  stopEl.addEventListener('click', () => {
    stopWorker();
    setStatus('Stopped.');
  });

  runEl.addEventListener('click', () => {
    stopWorker();
    clearViz();
    setResult('No structure yet.');

    const src = srcEl.value || '';
    const maxN = Math.max(1, Math.min(4, Number(maxNEl.value || 4) | 0));
    maxNEl.value = String(maxN);
    const goal = goalEl.value === 'countermodel' ? 'countermodel' : 'model';

    worker = new Worker('./worker.js');
    setRunning(true);
    const t0 = performance.now();

    setStatus('Parsing.');
    worker.postMessage({ type: 'run', src, maxN, goal });

    worker.onmessage = (ev) => {
      const msg = ev.data || {};
      if (msg.type === 'progress') {
        const ms = Math.max(0, performance.now() - t0);
        setStatus(
          `Searching size ${msg.n}. Tested ${msg.tested.toLocaleString()} structures. ${ms.toFixed(0)} ms.`,
        );
        return;
      }
      if (msg.type === 'error') {
        setStatus('Error.');
        setResult(msg.message || 'Unknown error.');
        setRunning(false);
        return;
      }
      if (msg.type === 'done') {
        setStatus('Done.');
        if (!msg.found) setResult(msg.message || 'No structure found up to the max size.');
        setRunning(false);
        return;
      }
      if (msg.type === 'found') {
        setStatus('Found.');
        drawModel(msg.model);
        const m = msg.model;
        const note = msg.note ? `\n\n${msg.note}` : '';
        setResult(
          `Goal: ${msg.goal}\nSize: ${m.n}\nTested: ${msg.tested.toLocaleString()}\nTime: ${msg.ms.toFixed(
            1,
          )} ms\nEdges: ${m.eCount}\nMarked: ${m.pCount}${note}`,
        );
        setRunning(false);
      }
    };

    worker.onerror = () => {
      setStatus('Worker crashed.');
      setRunning(false);
    };
  });
})();

