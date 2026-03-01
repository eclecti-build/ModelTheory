/**
 * Neural Static
 * An integrate-and-fire neural network simulation on a grid.
 * 
 * Each cell accumulates potential from neighbors and external input (mouse).
 * When potential exceeds threshold, it spikes, flashes, and distributes 
 * signal to neighbors, then enters a refractory period.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const uiCount = document.getElementById('count');

// Configuration
const CONFIG = {
    gridSize: 20, // Pixel size of each cell
    decay: 0.92, // Voltage decay per frame
    threshold: 1.0, // Firing threshold
    spikeTransfer: 0.4, // How much voltage to send to neighbors
    refractoryPeriod: 10, // Frames before can fire again
    inputStrength: 2.5, // Mouse input strength
    noiseFloor: 0.001, // Random background noise
    colors: {
        bg: '#050505',
        low: [10, 20, 30], // r, g, b
        high: [0, 255, 200], // Cyan
        spike: [255, 255, 255] // White flash
    }
};

let width, height;
let cols, rows;
let grid = [];
let mouse = { x: -1, y: -1, active: false };
let frame = 0;

class Cell {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.voltage = 0;
        this.refractory = 0;
        this.spikeFrame = -1;
    }

    update(neighbors) {
        // Refractory period
        if (this.refractory > 0) {
            this.refractory--;
            this.voltage = 0;
            return false;
        }

        // Decay
        this.voltage *= CONFIG.decay;

        // Noise
        if (Math.random() < CONFIG.noiseFloor) {
            this.voltage += 0.1;
        }

        // Fire?
        if (this.voltage >= CONFIG.threshold) {
            this.fire(neighbors);
            return true;
        }
        return false;
    }

    fire(neighbors) {
        this.voltage = 0;
        this.refractory = CONFIG.refractoryPeriod;
        this.spikeFrame = frame;

        // Distribute to neighbors
        const amount = CONFIG.spikeTransfer / neighbors.length;
        for (let n of neighbors) {
            if (n.refractory === 0) {
                n.voltage += amount;
            }
        }
    }

    draw(ctx, px, py, size) {
        let r, g, b;

        if (frame - this.spikeFrame < 2) {
            // Flash white on spike
            [r, g, b] = CONFIG.colors.spike;
        } else {
            // Gradient based on voltage
            const v = Math.min(this.voltage, 1);
            // Non-linear visual mapping for "glow" effect
            const intensity = Math.pow(v, 2); 
            
            r = CONFIG.colors.low[0] + (CONFIG.colors.high[0] - CONFIG.colors.low[0]) * intensity;
            g = CONFIG.colors.low[1] + (CONFIG.colors.high[1] - CONFIG.colors.low[1]) * intensity;
            b = CONFIG.colors.low[2] + (CONFIG.colors.high[2] - CONFIG.colors.low[2]) * intensity;
        }

        ctx.fillStyle = `rgb(${Math.floor(r)},${Math.floor(g)},${Math.floor(b)})`;
        ctx.fillRect(px, py, size - 1, size - 1);
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    initGrid();
}

function initGrid() {
    cols = Math.ceil(width / CONFIG.gridSize);
    rows = Math.ceil(height / CONFIG.gridSize);
    
    grid = new Array(cols * rows);
    for (let i = 0; i < grid.length; i++) {
        grid[i] = new Cell(i % cols, Math.floor(i / cols));
    }
    
    if (uiCount) uiCount.innerText = grid.length.toLocaleString();
}

function getNeighbors(index) {
    const neighbors = [];
    const x = index % cols;
    const y = Math.floor(index / cols);

    // 4-connectivity (von Neumann)
    const dirs = [
        { dx: 0, dy: -1 },
        { dx: 1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: -1, dy: 0 }
    ];

    for (let d of dirs) {
        const nx = x + d.dx;
        const ny = y + d.dy;
        
        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
            neighbors.push(grid[ny * cols + nx]);
        }
    }
    return neighbors;
}

function interact() {
    if (!mouse.active) return;
    
    const mx = Math.floor(mouse.x / CONFIG.gridSize);
    const my = Math.floor(mouse.y / CONFIG.gridSize);
    
    // Inject into a radius
    const radius = 2;
    
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const nx = mx + dx;
            const ny = my + dy;
            
            if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
                // Distance falloff
                const dist = Math.sqrt(dx*dx + dy*dy);
                if (dist <= radius) {
                    const idx = ny * cols + nx;
                    grid[idx].voltage = Math.min(grid[idx].voltage + (CONFIG.inputStrength * (1 - dist/radius) * 0.1), 1.2);
                }
            }
        }
    }
}

function loop() {
    frame++;
    
    // Fill background with slight fade trail? No, clear logic is simpler for grid
    ctx.fillStyle = CONFIG.colors.bg;
    ctx.fillRect(0, 0, width, height);
    
    interact();

    // Two-pass update to prevent propagation bias?
    // Actually, synchronous update (snapshot) is better for cellular automata stability,
    // but asynchronous (immediate) feels more "organic" and fluid for this.
    // Let's stick to immediate for the "propagation wave" effect, but randomize order?
    // Or just iterate standard. Standard order with top-left to bottom-right bias is fine for this style.
    // Actually, to make it propagate in all directions, let's just accept the bias or use a buffer.
    // Let's use immediate update, it makes "lightning" effects easier.
    
    // Wait, immediate update means a spike travels instantly through the whole array if not careful.
    // We update voltages based on CURRENT state, then apply changes.
    
    // Simulation Step
    // 1. Calculate inputs from currently spiking neighbors (from previous frame logic)
    // Actually, simpler:
    // Just iterate. If a cell fired LAST frame, it adds to neighbors THIS frame.
    // So we need to track `spikeFrame`.
    
    // Correct logic for "Integrate and Fire":
    // 1. Decay all cells.
    // 2. Add input from mouse.
    // 3. Add input from neighbors that fired LAST frame.
    // 4. Check if firing.
    
    // We need a way to know who fired last frame efficiently.
    // We can just scan the grid.
    
    const firedLastFrameIndices = [];
    
    for (let i = 0; i < grid.length; i++) {
        if (grid[i].spikeFrame === frame - 1) {
            firedLastFrameIndices.push(i);
        }
    }
    
    // Propagate from last frame's spikes
    for (let idx of firedLastFrameIndices) {
        const neighbors = getNeighbors(idx);
        const cell = grid[idx];
        // Distribute logic was in Cell.fire, but we need to move the *effect* here 
        // OR have Cell.fire apply immediately but rely on order. 
        // Let's change Cell logic to be cleaner.
        
        const amount = CONFIG.spikeTransfer / neighbors.length;
        for (let n of neighbors) {
            n.voltage += amount;
        }
    }
    
    // Update and Draw
    for (let i = 0; i < grid.length; i++) {
        const cell = grid[i];
        const x = cell.x * CONFIG.gridSize;
        const y = cell.y * CONFIG.gridSize;
        
        // Internal update (decay, check threshold)
        // Pass empty neighbors array because we handled propagation above
        cell.update([]); 
        
        cell.draw(ctx, x, y, CONFIG.gridSize);
    }
    
    requestAnimationFrame(loop);
}

// Events
window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('mousedown', () => {
    CONFIG.inputStrength = 5.0; // Boost on click
});
window.addEventListener('mouseup', () => {
    CONFIG.inputStrength = 2.5;
});
window.addEventListener('mouseleave', () => {
    mouse.active = false;
});

// Init
resize();
loop();
