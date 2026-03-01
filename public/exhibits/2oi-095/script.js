// Neural Bloom Simulation
// A continuous cellular automaton simulating neural activation waves.

const canvas = document.getElementById('simulationCanvas');
const ctx = canvas.getContext('2d', { alpha: false }); 
const brushSizeInput = document.getElementById('brushSize');
const decayRateInput = document.getElementById('decayRate');
const clearBtn = document.getElementById('clearBtn');
const randomizeBtn = document.getElementById('randomizeBtn');

// State
let width, height;
const SCALE = 4; // 1 simulation pixel = 4 screen pixels
let gridWidth, gridHeight;
let gridA, gridB; // Float32Arrays
let currentIdx = 0; // 0 means gridA is source, 1 means gridB is source

// Parameters
let brushSize = 20;
let decayRate = 0.05;

// Input state
let isPointerDown = false;
let pointerX = 0;
let pointerY = 0;

// Offscreen buffer
let bufferCanvas = document.createElement('canvas');
let bufferCtx = bufferCanvas.getContext('2d');
let bufferImgData;

function init() {
    brushSize = parseInt(brushSizeInput.value, 10);
    decayRate = parseFloat(decayRateInput.value);

    // Resize handler
    window.addEventListener('resize', resize);
    resize(); // Initial resize
    
    // Mouse Events
    canvas.addEventListener('mousedown', (e) => { 
        isPointerDown = true; 
        updatePointer(e.clientX, e.clientY); 
    });
    window.addEventListener('mouseup', () => isPointerDown = false);
    window.addEventListener('mousemove', (e) => { 
        if(isPointerDown) updatePointer(e.clientX, e.clientY); 
    });
    
    // Touch Events
    canvas.addEventListener('touchstart', (e) => { 
        e.preventDefault(); 
        isPointerDown = true; 
        updatePointer(e.touches[0].clientX, e.touches[0].clientY); 
    }, {passive: false});
    window.addEventListener('touchend', () => isPointerDown = false);
    canvas.addEventListener('touchmove', (e) => { 
        e.preventDefault(); 
        if(isPointerDown) updatePointer(e.touches[0].clientX, e.touches[0].clientY); 
    }, {passive: false});

    // Controls
    brushSizeInput.addEventListener('input', (e) => brushSize = parseInt(e.target.value, 10));
    decayRateInput.addEventListener('input', (e) => decayRate = parseFloat(e.target.value));
    
    clearBtn.addEventListener('click', () => {
        gridA.fill(0);
        gridB.fill(0);
    });
    
    randomizeBtn.addEventListener('click', () => {
        // Randomly activate 0.5% of cells
        const target = currentIdx === 0 ? gridA : gridB;
        for(let i=0; i<target.length; i++) {
            if(Math.random() > 0.995) target[i] = 1.0;
        }
    });

    // Start loop
    requestAnimationFrame(loop);
}

function updatePointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointerX = Math.floor((clientX - rect.left) / SCALE);
    pointerY = Math.floor((clientY - rect.top) / SCALE);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    gridWidth = Math.ceil(width / SCALE);
    gridHeight = Math.ceil(height / SCALE);
    
    const size = gridWidth * gridHeight;
    gridA = new Float32Array(size);
    gridB = new Float32Array(size);
    
    // Re-init buffer
    bufferCanvas.width = gridWidth;
    bufferCanvas.height = gridHeight;
    bufferImgData = bufferCtx.createImageData(gridWidth, gridHeight);
}

function step() {
    const src = currentIdx === 0 ? gridA : gridB;
    const dest = currentIdx === 0 ? gridB : gridA;
    
    const activationThresh = 0.4; 
    
    // Optimization: Pre-calculate constants
    const w = gridWidth;
    const h = gridHeight;
    
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            
            // Sum neighbors
            let sum = 0;
            let count = 0;
            
            // Clamp coordinates for neighbors
            const yMin = y > 0 ? y - 1 : 0;
            const yMax = y < h - 1 ? y + 1 : h - 1;
            const xMin = x > 0 ? x - 1 : 0;
            const xMax = x < w - 1 ? x + 1 : w - 1;

            for (let ny = yMin; ny <= yMax; ny++) {
                for (let nx = xMin; nx <= xMax; nx++) {
                    if (nx === x && ny === y) continue;
                    sum += src[ny * w + nx];
                    count++;
                }
            }
            
            const avg = count > 0 ? sum / count : 0;
            const val = src[idx];
            
            let nextVal = val;
            
            // Activation Logic
            if (val > 0.9) {
                // Refractory period - sharp decay
                nextVal -= 0.3; 
            } else if (val > 0.1) {
                // Active decay
                nextVal -= decayRate;
                // Sustained by neighbors?
                if (avg > activationThresh) nextVal += 0.1;
            } else {
                // Resting
                if (avg > activationThresh) {
                    // Ignite
                    nextVal += 0.4; 
                } else {
                    nextVal -= decayRate;
                }
            }

            // Input interaction
            if (isPointerDown) {
                const r = brushSize / SCALE; // Radius in grid units
                const dx = x - pointerX;
                const dy = y - pointerY;
                if (dx*dx + dy*dy < r*r) {
                    nextVal = 1.0;
                }
            }

            // Clamp
            if (nextVal < 0) nextVal = 0;
            if (nextVal > 1) nextVal = 1;
            
            dest[idx] = nextVal;
        }
    }
    
    // Swap buffers
    currentIdx = 1 - currentIdx;
}

function draw() {
    // Determine which grid to draw. 
    // After step(), currentIdx points to the NEW source (which was the destination).
    // So we read from currentIdx.
    const src = currentIdx === 0 ? gridA : gridB;
    
    // We reuse the bufferImgData every frame
    const pixels = bufferImgData.data;
    
    // Pixel manipulation
    for (let i = 0; i < src.length; i++) {
        const val = src[i];
        const pIdx = i * 4;
        
        // Render: Electric Blue Palette
        // 0 -> Black
        // 1 -> White/Cyan
        
        if (val < 0.05) {
            // Background
            pixels[pIdx] = 13;    // R #0d
            pixels[pIdx+1] = 13;  // G #0d
            pixels[pIdx+2] = 13;  // B #0d
            pixels[pIdx+3] = 255; // Alpha
        } else {
            // Foreground
            // R: 20 -> 100
            // G: 20 -> 255
            // B: 100 -> 255
            const intensity = val;
            
            pixels[pIdx] = Math.floor(20 + intensity * 80);
            pixels[pIdx+1] = Math.floor(20 + intensity * 235);
            pixels[pIdx+2] = Math.floor(100 + intensity * 155);
            pixels[pIdx+3] = 255;
        }
    }
    
    bufferCtx.putImageData(bufferImgData, 0, 0);
    
    // Draw scaled up to main canvas
    // Use nearest-neighbor for "pixel art" look, or allow default smoothing for blur
    ctx.imageSmoothingEnabled = false; 
    ctx.drawImage(bufferCanvas, 0, 0, width, height);
}

function loop() {
    step();
    draw();
    requestAnimationFrame(loop);
}

init();
