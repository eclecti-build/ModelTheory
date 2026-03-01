/**
 * Veins of Noise - Physarum Simulation
 * A lightweight implementation of Jones' Physarum Transport Network model.
 * Optimized for Canvas 2D performance using a downsampled pheromone grid.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });

// Configuration
const CONFIG = {
    particleCount: 4000,
    sensorAngle: 0.6, // Radians
    turnSpeed: 0.2,   // Radians
    sensorDist: 12,   // Pixels
    speed: 2,         // Pixels per frame
    decay: 0.9,       // Multiplicative decay (0-1)
    gridScale: 4      // Downsampling factor (higher = faster but blockier sensors)
};

// State
let width, height;
let gridWidth, gridHeight;
let particles; // Float32Array: [x, y, angle]
const P_STRIDE = 3;
let pheromoneGrid; // Float32Array for continuous values
let mouse = { x: -1000, y: -1000, active: false };

function init() {
    window.addEventListener('resize', resize);
    resize();
    
    // UI Bindings
    document.getElementById('decay').addEventListener('input', (e) => CONFIG.decay = 1 - parseFloat(e.target.value));
    document.getElementById('sensorAngle').addEventListener('input', (e) => CONFIG.sensorAngle = parseFloat(e.target.value));
    document.getElementById('turnSpeed').addEventListener('input', (e) => CONFIG.turnSpeed = parseFloat(e.target.value));

    const updateMouse = (e) => {
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        mouse.x = clientX - rect.left;
        mouse.y = clientY - rect.top;
        mouse.active = true;
    };

    const endMouse = () => { mouse.active = false; mouse.x = -1000; };

    canvas.addEventListener('mousedown', updateMouse);
    canvas.addEventListener('mousemove', (e) => { if(mouse.active) updateMouse(e); });
    canvas.addEventListener('mouseup', endMouse);
    canvas.addEventListener('touchstart', updateMouse);
    canvas.addEventListener('touchmove', (e) => { if(mouse.active) updateMouse(e); });
    canvas.addEventListener('touchend', endMouse);

    requestAnimationFrame(loop);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    gridWidth = Math.ceil(width / CONFIG.gridScale);
    gridHeight = Math.ceil(height / CONFIG.gridScale);
    pheromoneGrid = new Float32Array(gridWidth * gridHeight);
    
    initParticles();
    
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);
}

function initParticles() {
    particles = new Float32Array(CONFIG.particleCount * P_STRIDE);
    for (let i = 0; i < CONFIG.particleCount; i++) {
        const idx = i * P_STRIDE;
        // Start in a circle
        const angle = Math.random() * Math.PI * 2;
        const r = Math.random() * (Math.min(width, height) * 0.2);
        particles[idx] = width/2 + Math.cos(angle) * r;
        particles[idx+1] = height/2 + Math.sin(angle) * r;
        particles[idx+2] = Math.random() * Math.PI * 2; // Random heading
    }
}

function getSensorValue(x, y) {
    // Map to grid coordinates
    let gx = Math.floor(x / CONFIG.gridScale);
    let gy = Math.floor(y / CONFIG.gridScale);
    
    // Wrap grid coordinates
    if (gx < 0) gx += gridWidth;
    if (gx >= gridWidth) gx -= gridWidth;
    if (gy < 0) gy += gridHeight;
    if (gy >= gridHeight) gy -= gridHeight;
    
    return pheromoneGrid[gy * gridWidth + gx];
}

function deposit(x, y) {
    let gx = Math.floor(x / CONFIG.gridScale);
    let gy = Math.floor(y / CONFIG.gridScale);
    
    if (gx < 0) gx += gridWidth;
    if (gx >= gridWidth) gx -= gridWidth;
    if (gy < 0) gy += gridHeight;
    if (gy >= gridHeight) gy -= gridHeight;
    
    // Deposit value
    const index = gy * gridWidth + gx;
    pheromoneGrid[index] = Math.min(pheromoneGrid[index] + 0.5, 1.0); // Cap at 1.0
}

function loop() {
    // 1. Decay the grid
    // Iterating gridWidth * gridHeight (e.g. 480 * 270 = ~130k) is very fast
    for (let i = 0; i < pheromoneGrid.length; i++) {
        pheromoneGrid[i] *= CONFIG.decay;
    }

    // 2. Clear canvas with fade for visual trails
    ctx.fillStyle = 'rgba(5, 5, 5, 0.1)';
    ctx.fillRect(0, 0, width, height);
    
    // 3. Update Particles
    ctx.fillStyle = '#eee';
    
    for (let i = 0; i < CONFIG.particleCount; i++) {
        const idx = i * P_STRIDE;
        let x = particles[idx];
        let y = particles[idx+1];
        let angle = particles[idx+2];
        
        // Sensing (scale sensor dist relative to grid?)
        // Actually we sense in pixel space, mapped to grid space
        const sensorR = CONFIG.sensorDist;
        
        const rX = x + Math.cos(angle - CONFIG.sensorAngle) * sensorR;
        const rY = y + Math.sin(angle - CONFIG.sensorAngle) * sensorR;
        const cX = x + Math.cos(angle) * sensorR;
        const cY = y + Math.sin(angle) * sensorR;
        const lX = x + Math.cos(angle + CONFIG.sensorAngle) * sensorR;
        const lY = y + Math.sin(angle + CONFIG.sensorAngle) * sensorR;
        
        const rVal = getSensorValue(rX, rY);
        const cVal = getSensorValue(cX, cY);
        const lVal = getSensorValue(lX, lY);
        
        // Steering: Turn towards highest concentration
        if (cVal > lVal && cVal > rVal) {
            // Straight
        } else if (cVal < lVal && cVal < rVal) {
            angle += (Math.random() - 0.5) * 2 * CONFIG.turnSpeed;
        } else if (lVal > rVal) {
            angle -= CONFIG.turnSpeed;
        } else if (rVal > lVal) {
            angle += CONFIG.turnSpeed;
        }
        
        // Mouse Repulsion
        if (mouse.active) {
            const dx = x - mouse.x;
            const dy = y - mouse.y;
            const d2 = dx*dx + dy*dy;
            if (d2 < 10000) { // 100px radius
                const aToMouse = Math.atan2(dy, dx);
                // Turn away
                // Simple: set angle to away
                angle = aToMouse + Math.PI + (Math.random()-0.5);
            }
        }

        // Move
        x += Math.cos(angle) * CONFIG.speed;
        y += Math.sin(angle) * CONFIG.speed;
        
        // Wrap
        if (x < 0) x = width - 1;
        if (x >= width) x = 0;
        if (y < 0) y = height - 1;
        if (y >= height) y = 0;
        
        particles[idx] = x;
        particles[idx+1] = y;
        particles[idx+2] = angle;
        
        // Deposit Pheromone
        deposit(x, y);
        
        // Draw Particle
        ctx.fillRect(Math.floor(x), Math.floor(y), 1.5, 1.5);
    }
    
    requestAnimationFrame(loop);
}

// Start
init();
