/**
 * GLOSSOLALIA
 * A generative study of emergent semiotics.
 * 
 * The system attempts to form coherence from noise.
 * Interaction: Move cursor to focus the lens, collapsing the entropy of local glyphs.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let time = 0;

// Mouse state
const mouse = { x: -1000, y: -1000, active: false };

// Configuration
const CONFIG = {
  gridSize: 40,
  noiseScale: 0.005,
  evolutionSpeed: 0.002,
  interactionRadius: 200,
  baseColor: { r: 100, g: 120, b: 140 }, // Muted blue-grey
  activeColor: { r: 220, g: 230, b: 240 } // Bright white-blue
};

// PRNG for consistent chaos
function hash(n) {
  return Math.abs(Math.sin(n * 12.9898 + 78.233) * 43758.5453) % 1;
}

// Simple noise function (value noise)
function noise(x, y, z) {
  return (Math.sin(x) + Math.cos(y) + Math.sin(z)) / 3;
}

class Glyph {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.seed = Math.random() * 1000;
    this.phase = Math.random() * Math.PI * 2;
    this.chaos = 1.0; // 1.0 = pure noise, 0.0 = structured
    this.opacity = 0;
  }

  update() {
    // Calculate distance to mouse
    const dx = this.x - mouse.x;
    const dy = this.y - mouse.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Target chaos level based on mouse proximity
    let targetChaos = 1.0;
    if (dist < CONFIG.interactionRadius) {
      targetChaos = Math.max(0, (dist / CONFIG.interactionRadius) - 0.2);
    }

    // Smoothly interpolate current chaos towards target
    this.chaos += (targetChaos - this.chaos) * 0.05;

    // Time-based oscillation
    this.phase += 0.01;
    
    // Appear/disappear logic based on screen position or randomness
    this.opacity = Math.min(1, Math.max(0.2, 1 - this.chaos));
  }

  draw() {
    const size = CONFIG.gridSize * 0.8;
    const half = size / 2;
    
    ctx.save();
    ctx.translate(this.x, this.y);
    
    // Color interpolation
    const r = CONFIG.baseColor.r + (CONFIG.activeColor.r - CONFIG.baseColor.r) * (1 - this.chaos);
    const g = CONFIG.baseColor.g + (CONFIG.activeColor.g - CONFIG.baseColor.g) * (1 - this.chaos);
    const b = CONFIG.baseColor.b + (CONFIG.activeColor.b - CONFIG.baseColor.b) * (1 - this.chaos);
    
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${this.opacity})`;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();

    // The glyph structure depends on chaos level
    
    if (this.chaos > 0.8) {
      // MODE 1: Noise / Static
      // Draw random disconnected dots/lines
      for (let i = 0; i < 3; i++) {
        const nx = (hash(this.seed + time + i) - 0.5) * size;
        const ny = (hash(this.seed + time + i + 100) - 0.5) * size;
        ctx.moveTo(nx, ny);
        ctx.lineTo(nx + 1, ny + 1);
      }
    } else if (this.chaos > 0.4) {
      // MODE 2: Geometric Primitives
      // Angled lines, rigid structures
      const n = Math.floor(hash(this.seed) * 4) + 2; // 2-5 segments
      const angleStep = (Math.PI * 2) / n;
      const rotation = time * 0.5 + this.seed;
      
      for (let i = 0; i < n; i++) {
        const rad = size * 0.4;
        const a1 = i * angleStep + rotation;
        const a2 = (i + 1) * angleStep + rotation;
        
        // Jitter points based on chaos
        const jx = (Math.random() - 0.5) * size * this.chaos;
        const jy = (Math.random() - 0.5) * size * this.chaos;

        if (i === 0) ctx.moveTo(Math.cos(a1) * rad + jx, Math.sin(a1) * rad + jy);
        else ctx.lineTo(Math.cos(a1) * rad + jx, Math.sin(a1) * rad + jy);
      }
      ctx.closePath();
    } else {
      // MODE 3: Fluent Script
      // Smooth Bezier curves, language-like
      const t = time * 0.5 + this.seed;
      
      // Control points driven by smooth noise
      const cp1x = Math.sin(t) * half;
      const cp1y = Math.cos(t * 1.3) * half;
      const cp2x = Math.sin(t * 0.7 + 2) * half;
      const cp2y = Math.cos(t * 1.1 + 1) * half;
      
      const startX = -half * 0.5;
      const startY = half * 0.5;
      const endX = half * 0.5;
      const endY = -half * 0.5;

      ctx.moveTo(startX, startY);
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);
      
      // Secondary stroke for complexity
      ctx.moveTo(-half * 0.2, -half * 0.2);
      ctx.lineTo(half * 0.2, half * 0.2);
    }

    ctx.stroke();
    ctx.restore();
  }
}

function init() {
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
  });
  
  // Touch support
  window.addEventListener('touchmove', e => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
    e.preventDefault();
  }, { passive: false });
}

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
  
  createGrid();
}

function createGrid() {
  particles = [];
  const cols = Math.ceil(width / CONFIG.gridSize);
  const rows = Math.ceil(height / CONFIG.gridSize);
  
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      // Offset every other row for hexagonal packing feel
      const xOffset = (y % 2 === 0) ? 0 : CONFIG.gridSize / 2;
      particles.push(new Glyph(
        x * CONFIG.gridSize + xOffset + CONFIG.gridSize/2, 
        y * CONFIG.gridSize + CONFIG.gridSize/2
      ));
    }
  }
}

function animate() {
  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, width, height);
  
  time += CONFIG.evolutionSpeed;
  
  // Optional: drift mouse influence center if idle
  if (!mouse.active) {
    mouse.x = width/2 + Math.sin(time) * 200;
    mouse.y = height/2 + Math.cos(time * 0.7) * 150;
  }

  particles.forEach(p => {
    p.update();
    p.draw();
  });
  
  requestAnimationFrame(animate);
}

init();
animate();
