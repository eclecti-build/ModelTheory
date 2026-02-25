/**
 * Latent Topography
 * A visualization of a shifting landscape of model weights.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let mouseX = 0;
let mouseY = 0;
let targetMouseX = 0;
let targetMouseY = 0;

const noiseScale = 0.005;
const gridSpacing = 20;
const layers = 15;
let time = 0;

// Simple pseudo-random hash generator for deterministic noise
const hash = (n) => {
    n = Math.sin(n) * 10000;
    return n - Math.floor(n);
};

const lerp = (a, b, t) => a + (b - a) * t;

// 1D Perlin-like noise
const noise = (x, y, z) => {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    const Z = Math.floor(z);
    
    // Simple 3D hash noise
    const h = (ix, iy, iz) => hash(ix * 13 + iy * 57 + iz * 91);
    
    const fx = x - X;
    const fy = y - Y;
    const fz = z - Z;
    
    const v000 = h(X, Y, Z);
    const v100 = h(X + 1, Y, Z);
    const v010 = h(X, Y + 1, Z);
    const v110 = h(X + 1, Y + 1, Z);
    const v001 = h(X, Y, Z + 1);
    const v101 = h(X + 1, Y, Z + 1);
    const v011 = h(X, Y + 1, Z + 1);
    const v111 = h(X + 1, Y + 1, Z + 1);
    
    const i1 = lerp(v000, v100, fx);
    const i2 = lerp(v010, v110, fx);
    const i3 = lerp(v001, v101, fx);
    const i4 = lerp(v011, v111, fx);
    
    const j1 = lerp(i1, i2, fy);
    const j2 = lerp(i3, i4, fy);
    
    return lerp(j1, j2, fz);
};

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    mouseX = width / 2;
    mouseY = height / 2;
}

function handleMouseMove(e) {
    targetMouseX = e.clientX;
    targetMouseY = e.clientY;
}

function update() {
    time += 0.005;
    
    // Smooth mouse movement
    mouseX += (targetMouseX - mouseX) * 0.05;
    mouseY += (targetMouseY - mouseY) * 0.05;
}

function draw() {
    ctx.clearRect(0, 0, width, height);
    
    // Background gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#050510');
    gradient.addColorStop(1, '#0a0a15');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    
    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 1;
    
    const centerX = width / 2;
    const centerY = height / 2;
    
    for (let layer = 0; layer < layers; layer++) {
        const layerRatio = layer / layers;
        const alpha = 0.1 + (1 - layerRatio) * 0.4;
        const color = `rgba(232, 232, 237, ${alpha})`;
        
        ctx.beginPath();
        ctx.strokeStyle = color;
        
        const yOffset = height * 0.3 + (layerRatio * height * 0.5);
        
        for (let x = -50; x <= width + 50; x += gridSpacing) {
            // Noise sampling
            const nx = x * noiseScale;
            const ny = layer * 0.1;
            const nz = time;
            
            let n = noise(nx, ny, nz);
            
            // Interaction with mouse
            const dx = x - mouseX;
            const dy = yOffset - mouseY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const influence = Math.max(0, 1 - dist / 300);
            
            const amplitude = 100 + (layerRatio * 50) + (influence * 100);
            const y = yOffset - (n * amplitude);
            
            if (x === -50) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }
        
        ctx.stroke();
    }
    
    // Subtle glow at mouse
    const mouseGlow = ctx.createRadialGradient(mouseX, mouseY, 0, mouseX, mouseY, 300);
    mouseGlow.addColorStop(0, 'rgba(232, 232, 237, 0.05)');
    mouseGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = mouseGlow;
    ctx.fillRect(0, 0, width, height);
    
    requestAnimationFrame(animate);
}

function animate() {
    update();
    draw();
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', handleMouseMove);

resize();
animate();
