/**
 * Echoes of the Algorithm
 * 
 * A generative simulation of Physarum transport networks.
 * Agents deposit pheromones which diffuse and decay, creating a feedback loop
 * that forms organic, vein-like structures.
 */

const canvas = document.getElementById('simulation');
const ctx = canvas.getContext('2d', { alpha: false });

// Configuration
const CONFIG = {
    agentCount: 2000,
    sensorAngle: Math.PI / 4,
    sensorDist: 9,
    turnAngle: Math.PI / 4,
    decayRate: 0.96, // Slower decay for longer trails
    diffuseWeight: 0.1, // How much neighbor influence
    speed: 1.5,
    resolution: 4 // Higher number = lower res (chunkier pixels)
};

let width, height;
let simWidth, simHeight;
let agents = [];
let trailMap; 
let nextMap; // Double buffer

// Color Palette
let PALETTE = { r: 0, g: 255, b: 200 };

// Offscreen buffer for rendering simulation
let offscreenCanvas;
let offCtx;
let imgData;

class Agent {
    constructor(x, y) {
        this.x = x || Math.random() * simWidth;
        this.y = y || Math.random() * simHeight;
        this.angle = Math.random() * Math.PI * 2;
    }

    update() {
        const sensAngle = CONFIG.sensorAngle;
        const sensDist = CONFIG.sensorDist;
        
        const r = this.sense(this.angle + sensAngle, sensDist);
        const c = this.sense(this.angle, sensDist);
        const l = this.sense(this.angle - sensAngle, sensDist);

        const randomSteer = (Math.random() - 0.5) * 0.2;

        if (c > l && c > r) {
            this.angle += randomSteer;
        } else if (c < l && c < r) {
            this.angle += (Math.random() - 0.5) * 2 * CONFIG.turnAngle;
        } else if (l > r) {
            this.angle -= CONFIG.turnAngle + randomSteer;
        } else if (r > l) {
            this.angle += CONFIG.turnAngle + randomSteer;
        }

        this.x += Math.cos(this.angle) * CONFIG.speed;
        this.y += Math.sin(this.angle) * CONFIG.speed;

        // Wrap coordinates
        if (this.x < 0) this.x += simWidth;
        if (this.x >= simWidth) this.x -= simWidth;
        if (this.y < 0) this.y += simHeight;
        if (this.y >= simHeight) this.y -= simHeight;

        // Deposit trail
        const ix = Math.floor(this.x);
        const iy = Math.floor(this.y);
        
        // Safety check
        if (ix >= 0 && ix < simWidth && iy >= 0 && iy < simHeight) {
            const idx = iy * simWidth + ix;
            trailMap[idx] = Math.min(trailMap[idx] + 0.8, 1.0); // Cap at 1.0
        }
    }

    sense(angle, dist) {
        let x = this.x + Math.cos(angle) * dist;
        let y = this.y + Math.sin(angle) * dist;
        
        // Wrap sensing coords
        if (x < 0) x += simWidth;
        if (x >= simWidth) x -= simWidth;
        if (y < 0) y += simHeight;
        if (y >= simHeight) y -= simHeight;

        const ix = Math.floor(x);
        const iy = Math.floor(y);
        
        return trailMap[iy * simWidth + ix];
    }
}

function init() {
    window.addEventListener('resize', resize);
    resize();
    requestAnimationFrame(loop);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    simWidth = Math.ceil(width / CONFIG.resolution);
    simHeight = Math.ceil(height / CONFIG.resolution);

    trailMap = new Float32Array(simWidth * simHeight).fill(0);
    nextMap = new Float32Array(simWidth * simHeight).fill(0);

    // Setup offscreen canvas for pixel manipulation
    offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = simWidth;
    offscreenCanvas.height = simHeight;
    offCtx = offscreenCanvas.getContext('2d');
    imgData = offCtx.createImageData(simWidth, simHeight);

    // Spawn initial agents
    agents = [];
    for (let i = 0; i < CONFIG.agentCount; i++) {
        agents.push(new Agent());
    }
}

function loop() {
    // 1. Update Agents
    for (let i = 0; i < agents.length; i++) {
        agents[i].update();
    }

    // 2. Diffuse and Decay
    // Optimized 3x3 box blur
    const w = simWidth;
    const h = simHeight;
    
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const i = y * w + x;
            
            // Get neighbors (wrapping)
            const nN = ((y - 1 + h) % h) * w + x;
            const nS = ((y + 1) % h) * w + x;
            const nW = y * w + ((x - 1 + w) % w);
            const nE = y * w + ((x + 1) % w);
            const nNW = ((y - 1 + h) % h) * w + ((x - 1 + w) % w);
            const nNE = ((y - 1 + h) % h) * w + ((x + 1) % w);
            const nSW = ((y + 1) % h) * w + ((x - 1 + w) % w);
            const nSE = ((y + 1) % h) * w + ((x + 1) % w);
            
            const sum = trailMap[i] + 
                        trailMap[nN] + trailMap[nS] + trailMap[nW] + trailMap[nE] +
                        trailMap[nNW] + trailMap[nNE] + trailMap[nSW] + trailMap[nSE];
            
            const blurred = sum / 9;
            nextMap[i] = blurred * CONFIG.decayRate;
        }
    }

    // Swap buffers
    let temp = trailMap;
    trailMap = nextMap;
    nextMap = temp;

    // 3. Render to Offscreen Canvas
    const data = imgData.data;
    for (let i = 0; i < trailMap.length; i++) {
        const val = trailMap[i]; // 0.0 to 1.0
        const idx = i * 4;
        
        // Color mapping
        if (val > 0.01) {
            // Intensity curve
            const intensity = Math.pow(val, 0.4); // Gamma correct-ish
            
            data[idx] = intensity * PALETTE.r;     // R
            data[idx + 1] = intensity * PALETTE.g; // G
            data[idx + 2] = intensity * PALETTE.b; // B
            data[idx + 3] = 255; // Alpha
        } else {
            data[idx] = 0;
            data[idx + 1] = 0;
            data[idx + 2] = 0;
            data[idx + 3] = 255;
        }
    }

    offCtx.putImageData(imgData, 0, 0);

    // 4. Upscale to Main Canvas
    ctx.imageSmoothingEnabled = false; // Nearest-neighbor scaling for retro look
    ctx.drawImage(offscreenCanvas, 0, 0, width, height);

    requestAnimationFrame(loop);
}

// Interaction
canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / CONFIG.resolution;
    const y = (e.clientY - rect.top) / CONFIG.resolution;
    
    // Spawn agents
    for (let i = 0; i < 50; i++) {
        agents.push(new Agent(x, y));
    }

    // Shift color
    PALETTE = {
        r: Math.random() * 255,
        g: Math.random() * 255,
        b: Math.random() * 255
    };
    
    // Limit agent count
    if (agents.length > 5000) {
        agents.splice(0, 100);
    }
});

init();
