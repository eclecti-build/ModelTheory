const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const offCanvas = document.createElement('canvas');
const offCtx = offCanvas.getContext('2d', { alpha: false });

let width, height;
let cols, rows;
const scale = 4;
let grid, nextGrid;
let imgData, buf32;
const numStates = 16;
let mouseX = 0.5;
let mouseY = 0.5;
let palette = new Uint32Array(numStates);

function initPalette() {
    for (let i = 0; i < numStates; i++) {
        // HSL to RGB conversion approximation for interesting colors
        // Hue rotates based on state
        const h = (i / numStates) * 360;
        const s = 50 + (i % 2) * 50; // 50% or 100%
        const l = 40 + (i % 3) * 20; // 40, 60, 80%
        
        // CSS string for easy conversion (lazy but runs once)
        offCtx.fillStyle = `hsl(${h}, ${s}%, ${l}%)`;
        offCtx.fillRect(0,0,1,1);
        const data = offCtx.getImageData(0,0,1,1).data;
        
        // ABGR for little-endian Uint32
        palette[i] = (255 << 24) | (data[2] << 16) | (data[1] << 8) | data[0];
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Pixelated scaling
    ctx.imageSmoothingEnabled = false;

    cols = Math.ceil(width / scale);
    rows = Math.ceil(height / scale);
    
    offCanvas.width = cols;
    offCanvas.height = rows;

    grid = new Uint8Array(cols * rows);
    nextGrid = new Uint8Array(cols * rows);
    
    // Initialize with random states
    for (let i = 0; i < cols * rows; i++) {
        grid[i] = Math.floor(Math.random() * numStates);
    }
    
    imgData = offCtx.createImageData(cols, rows);
    buf32 = new Uint32Array(imgData.data.buffer);
    
    initPalette();
}

function update() {
    const threshold = mouseX < 0.2 ? 1 : (mouseX > 0.8 ? 3 : 2); // 1 (chaotic) to 3 (stable)
    const randomness = mouseY * 0.01;
    
    // Optimization: local variables
    const w = cols;
    const h = rows;
    const g = grid;
    const ng = nextGrid;
    
    for (let y = 0; y < h; y++) {
        // Pre-calculate Y offsets
        const yOffset = y * w;
        const prevYOffset = ((y - 1 + h) % h) * w;
        const nextYOffset = ((y + 1) % h) * w;
        
        for (let x = 0; x < w; x++) {
            const idx = yOffset + x;
            const state = g[idx];
            const nextState = (state + 1) % numStates;
            
            // Neighbor X offsets
            const lx = (x - 1 + w) % w;
            const rx = (x + 1) % w;
            
            let count = 0;
            
            // Count neighbors with nextState
            if (g[prevYOffset + lx] === nextState) count++;
            if (g[prevYOffset + x]  === nextState) count++;
            if (g[prevYOffset + rx] === nextState) count++;
            
            if (g[yOffset + lx] === nextState) count++;
            if (g[yOffset + rx] === nextState) count++;
            
            if (g[nextYOffset + lx] === nextState) count++;
            if (g[nextYOffset + x]  === nextState) count++;
            if (g[nextYOffset + rx] === nextState) count++;
            
            // Apply rule
            if (count >= threshold) {
                ng[idx] = nextState;
            } else {
                ng[idx] = state;
            }
            
            // Random noise
            if (Math.random() < randomness) {
                ng[idx] = Math.floor(Math.random() * numStates);
            }
        }
    }
    
    // Swap
    grid = ng;
    nextGrid = g;
}

function draw() {
    // Write to buffer
    const len = cols * rows;
    for (let i = 0; i < len; i++) {
        buf32[i] = palette[grid[i]];
    }
    
    offCtx.putImageData(imgData, 0, 0);
    ctx.drawImage(offCanvas, 0, 0, width, height);
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouseX = e.clientX / window.innerWidth;
    mouseY = e.clientY / window.innerHeight;
});

// Start
resize();
loop();
