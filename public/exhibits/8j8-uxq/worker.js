/* eslint-disable no-restricted-globals */

// A tiny worker that estimates field "coherence" by sampling nearest-ish neighbors.
// It avoids quadratic work by hashing positions into a grid.

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function coherenceFromPositions(points, w, h) {
  if (!points || points.length < 8 || !w || !h) return 0;

  const cellSize = Math.max(14, Math.min(w, h) / 24);
  const cols = Math.max(4, Math.floor(w / cellSize));
  const rows = Math.max(4, Math.floor(h / cellSize));
  const buckets = new Map();

  function key(cx, cy) {
    return cx + "," + cy;
  }

  for (let i = 0; i < points.length; i += 2) {
    const x = points[i];
    const y = points[i + 1];
    const cx = Math.max(0, Math.min(cols - 1, (x / w) * cols | 0));
    const cy = Math.max(0, Math.min(rows - 1, (y / h) * rows | 0));
    const k = key(cx, cy);
    let arr = buckets.get(k);
    if (!arr) {
      arr = [];
      buckets.set(k, arr);
    }
    arr.push(x, y);
  }

  let acc = 0;
  let n = 0;

  function scanCell(cx, cy, x, y) {
    const arr = buckets.get(key(cx, cy));
    if (!arr) return Infinity;
    let best = Infinity;
    for (let j = 0; j < arr.length; j += 2) {
      const dx = arr[j] - x;
      const dy = arr[j + 1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.0001 && d2 < best) best = d2;
    }
    return best;
  }

  const sampleCount = Math.min(160, Math.floor(points.length / 2));
  for (let s = 0; s < sampleCount; s++) {
    const i = ((s * 37) % (points.length / 2)) * 2;
    const x = points[i];
    const y = points[i + 1];
    const cx = Math.max(0, Math.min(cols - 1, (x / w) * cols | 0));
    const cy = Math.max(0, Math.min(rows - 1, (y / h) * rows | 0));

    let best = Infinity;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const d2 = scanCell(nx, ny, x, y);
        if (d2 < best) best = d2;
      }
    }
    if (best < Infinity) {
      acc += Math.sqrt(best);
      n++;
    }
  }

  if (!n) return 0;
  const mean = acc / n;
  const target = cellSize * 0.62;
  const c = 1 - Math.abs(mean - target) / (target * 1.2);
  return clamp01(c);
}

self.onmessage = (ev) => {
  const { points, w, h } = ev.data || {};
  const coherence = coherenceFromPositions(points, w, h);
  self.postMessage({ coherence });
};

