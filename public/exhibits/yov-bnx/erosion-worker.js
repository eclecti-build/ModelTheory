// Hydraulic erosion simulation running in a Web Worker.
// Uses a particle-based approach: virtual raindrops roll downhill,
// picking up sediment and depositing it as they slow down.

let width, height;
let terrain, water, sediment, hardness;
let stepCount = 0;

function idx(x, y) {
  return y * width + x;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function initTerrain() {
  terrain = new Float32Array(width * height);
  water = new Float32Array(width * height);
  sediment = new Float32Array(width * height);
  hardness = new Float32Array(width * height);

  // Multi-octave simplex-like noise using sin combinations
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = idx(x, y);
      const nx = x / width;
      const ny = y / height;

      let h = 0;
      h += 0.5 * fbm(nx * 3, ny * 3, 0);
      h += 0.25 * fbm(nx * 6 + 5.3, ny * 6 + 9.1, 1);
      h += 0.125 * fbm(nx * 12 + 17.8, ny * 12 + 23.4, 2);
      h += 0.0625 * fbm(nx * 24 + 43.1, ny * 24 + 67.2, 3);

      // Ridge effect in some areas
      const ridge = Math.abs(fbm(nx * 4 + 100, ny * 4 + 200, 4));
      h += 0.3 * (1 - ridge);

      // Gentle bowl shape to collect water
      const cx = nx - 0.5;
      const cy = ny - 0.5;
      const dist = Math.sqrt(cx * cx + cy * cy);
      h += 0.15 * dist;

      terrain[i] = clamp(h, 0, 1);
      hardness[i] = 0.3 + 0.7 * clamp(fbm(nx * 8 + 300, ny * 8 + 400, 5), 0, 1);
    }
  }
}

// Simple pseudo-random hash-based noise
function hash(x, y, seed) {
  let h = seed + x * 374761393 + y * 668265263;
  h = (h ^ (h >> 13)) * 1274126177;
  h = h ^ (h >> 16);
  return (h & 0x7fffffff) / 0x7fffffff;
}

function smoothNoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash(ix, iy, seed);
  const n10 = hash(ix + 1, iy, seed);
  const n01 = hash(ix, iy + 1, seed);
  const n11 = hash(ix + 1, iy + 1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;

  return nx0 + (nx1 - nx0) * sy;
}

function fbm(x, y, seed) {
  return smoothNoise(x, y, seed * 1000) * 2 - 1;
}

// Get terrain gradient at a point using bilinear interpolation
function getGradient(px, py) {
  const ix = Math.floor(px);
  const iy = Math.floor(py);

  if (ix < 1 || ix >= width - 2 || iy < 1 || iy >= height - 2) {
    return { gx: 0, gy: 0, h: 0 };
  }

  const h = terrain[idx(ix, iy)] + water[idx(ix, iy)];
  const hR = terrain[idx(ix + 1, iy)] + water[idx(ix + 1, iy)];
  const hL = terrain[idx(ix - 1, iy)] + water[idx(ix - 1, iy)];
  const hD = terrain[idx(ix, iy + 1)] + water[idx(ix, iy + 1)];
  const hU = terrain[idx(ix, iy - 1)] + water[idx(ix, iy - 1)];

  return {
    gx: (hR - hL) * 0.5,
    gy: (hD - hU) * 0.5,
    h: h
  };
}

const INERTIA = 0.3;
const CAPACITY_FACTOR = 8.0;
const DEPOSITION_RATE = 0.02;
const EROSION_RATE = 0.01;
const EVAPORATION = 0.02;
const GRAVITY = 4.0;
const MIN_SLOPE = 0.01;
const MAX_LIFETIME = 80;
const RAIN_RATE = 0.0003;
const WATER_DECAY = 0.985;

function simulateDroplet(startX, startY) {
  let px = startX;
  let py = startY;
  let dx = 0;
  let dy = 0;
  let speed = 1;
  let waterAmount = 1;
  let carried = 0;

  for (let life = 0; life < MAX_LIFETIME; life++) {
    const ix = Math.floor(px);
    const iy = Math.floor(py);

    if (ix < 2 || ix >= width - 2 || iy < 2 || iy >= height - 2) break;

    const grad = getGradient(px, py);

    // Update direction with inertia
    dx = dx * INERTIA - grad.gx * (1 - INERTIA);
    dy = dy * INERTIA - grad.gy * (1 - INERTIA);

    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.0001) {
      // Random direction if stuck
      const angle = Math.random() * Math.PI * 2;
      dx = Math.cos(angle);
      dy = Math.sin(angle);
    } else {
      dx /= len;
      dy /= len;
    }

    const newX = px + dx;
    const newY = py + dy;

    const nix = Math.floor(newX);
    const niy = Math.floor(newY);
    if (nix < 1 || nix >= width - 1 || niy < 1 || niy >= height - 1) break;

    const oldH = terrain[idx(ix, iy)];
    const newH = terrain[idx(nix, niy)];
    const heightDiff = newH - oldH;

    const slope = Math.max(Math.abs(heightDiff), MIN_SLOPE);
    const capacity = Math.max(slope * speed * waterAmount * CAPACITY_FACTOR, 0.001);

    // Deposit water trail
    water[idx(ix, iy)] += waterAmount * 0.05;

    if (carried > capacity || heightDiff > 0) {
      // Deposit sediment
      const deposit = (heightDiff > 0)
        ? Math.min(carried, heightDiff)
        : (carried - capacity) * DEPOSITION_RATE;

      const dep = Math.max(deposit, 0);
      terrain[idx(ix, iy)] += dep;
      sediment[idx(ix, iy)] += dep;
      carried -= dep;
    } else {
      // Erode terrain
      const erode = Math.min(
        (capacity - carried) * EROSION_RATE * (1 - hardness[idx(ix, iy)] * 0.5),
        terrain[idx(ix, iy)] * 0.1
      );

      // Erode in a small radius for smoother results
      for (let ey = -1; ey <= 1; ey++) {
        for (let ex = -1; ex <= 1; ex++) {
          const exx = ix + ex;
          const eyy = iy + ey;
          if (exx >= 0 && exx < width && eyy >= 0 && eyy < height) {
            const w = (ex === 0 && ey === 0) ? 0.5 : 0.0625;
            terrain[idx(exx, eyy)] -= erode * w;
            terrain[idx(exx, eyy)] = Math.max(terrain[idx(exx, eyy)], 0);
          }
        }
      }
      carried += erode;
    }

    speed = Math.sqrt(Math.max(speed * speed + heightDiff * GRAVITY, 0.01));
    waterAmount *= (1 - EVAPORATION);

    px = newX;
    py = newY;

    if (waterAmount < 0.01) break;
  }
}

function step() {
  // Rain: add some droplets
  const numDroplets = Math.floor(width * height * RAIN_RATE);
  for (let i = 0; i < numDroplets; i++) {
    const rx = 2 + Math.random() * (width - 4);
    const ry = 2 + Math.random() * (height - 4);
    simulateDroplet(rx, ry);
  }

  // Evaporate water
  for (let i = 0; i < width * height; i++) {
    water[i] *= WATER_DECAY;
    if (water[i] < 0.0001) water[i] = 0;
  }

  stepCount++;
}

function addRainBurst(cx, cy, radius) {
  const numDroplets = 150;
  for (let i = 0; i < numDroplets; i++) {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.random() * radius;
    const rx = clamp(cx + Math.cos(angle) * r, 2, width - 3);
    const ry = clamp(cy + Math.sin(angle) * r, 2, height - 3);
    simulateDroplet(rx, ry);
  }
}

self.onmessage = function(e) {
  const msg = e.data;

  if (msg.type === 'init') {
    width = msg.width;
    height = msg.height;
    initTerrain();
    self.postMessage({
      type: 'terrain',
      terrain: terrain.buffer,
      water: water.buffer,
      sediment: sediment.buffer,
      width, height, stepCount
    }, [terrain.buffer, water.buffer, sediment.buffer]);

    // Re-create arrays since buffers were transferred
    terrain = new Float32Array(width * height);
    water = new Float32Array(width * height);
    sediment = new Float32Array(width * height);
  }

  if (msg.type === 'update') {
    // Receive back the buffers
    terrain = new Float32Array(msg.terrain);
    water = new Float32Array(msg.water);
    sediment = new Float32Array(msg.sediment);

    const stepsPerFrame = msg.stepsPerFrame || 3;
    for (let i = 0; i < stepsPerFrame; i++) {
      step();
    }

    self.postMessage({
      type: 'terrain',
      terrain: terrain.buffer,
      water: water.buffer,
      sediment: sediment.buffer,
      width, height, stepCount
    }, [terrain.buffer, water.buffer, sediment.buffer]);

    terrain = new Float32Array(width * height);
    water = new Float32Array(width * height);
    sediment = new Float32Array(width * height);
  }

  if (msg.type === 'rain') {
    terrain = new Float32Array(msg.terrain);
    water = new Float32Array(msg.water);
    sediment = new Float32Array(msg.sediment);

    addRainBurst(msg.cx, msg.cy, msg.radius);

    self.postMessage({
      type: 'terrain',
      terrain: terrain.buffer,
      water: water.buffer,
      sediment: sediment.buffer,
      width, height, stepCount
    }, [terrain.buffer, water.buffer, sediment.buffer]);

    terrain = new Float32Array(width * height);
    water = new Float32Array(width * height);
    sediment = new Float32Array(width * height);
  }
};
