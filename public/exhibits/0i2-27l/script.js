/**
 * Reaction State
 * A Gray-Scott reaction-diffusion simulation.
 * 
 * Model: Gemini 3 Pro
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// Simulation parameters
// "Mitosis" preset roughly
let DA = 1.0;
let DB = 0.5;
let FEED = 0.0367;
let KILL = 0.062;

// Grid size - kept small for CPU performance, scaled up by CSS
let width = 200;
let height = 112; 

// Arrays
let gridA = [];
let gridB = [];
let nextA = [];
let nextB = [];

// Interaction
const mouse = { x: 0, y: 0, active: false };

function init() {
    resize();
    
    // Initialize grids
    const size = width * height;
    gridA = new Float32Array(size).fill(1.0);
    gridB = new Float32Array(size).fill(0.0);
    nextA = new Float32Array(size).fill(1.0);
    nextB = new Float32Array(size).fill(0.0);

    // Seed center
    seedRect(Math.floor(width/2) - 10, Math.floor(height/2) - 10, 20, 20);

    // Events
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onTouch);
    window.addEventListener('mousedown', () => mouse.active = true);
    window.addEventListener('mouseup', () => mouse.active = false);
    window.addEventListener('touchstart', () => mouse.active = true);
    window.addEventListener('touchend', () => mouse.active = false);
    window.addEventListener('click', onClick); // Use click for clearing/resetting slightly

    requestAnimationFrame(loop);
}

function resize() {
    // Determine aspect ratio based on window
    const aspect = window.innerWidth / window.innerHeight;
    
    // Fix width, adjust height to maintain aspect (or vice versa)
    const targetPixels = 25000; // ~158x158
    
    let newWidth = Math.sqrt(targetPixels * aspect);
    let newHeight = newWidth / aspect;
    
    newWidth = Math.floor(newWidth);
    newHeight = Math.floor(newHeight);

    if (canvas.width === newWidth && canvas.height === newHeight) return;

    width = newWidth;
    height = newHeight;

    canvas.width = width;
    canvas.height = height;

    // Re-init arrays
    const size = width * height;
    gridA = new Float32Array(size).fill(1.0);
    gridB = new Float32Array(size).fill(0.0);
    nextA = new Float32Array(size).fill(1.0);
    nextB = new Float32Array(size).fill(0.0);
    
    seedRect(Math.floor(width/2) - 5, Math.floor(height/2) - 5, 10, 10);
}

function seedRect(x, y, w, h) {
    for (let i = x; i < x + w; i++) {
        for (let j = y; j < y + h; j++) {
            if (i >= 0 && i < width && j >= 0 && j < height) {
                const idx = i + j * width;
                gridB[idx] = 1.0;
            }
        }
    }
}

function onMove(e) {
    const rect = canvas.getBoundingClientRect();
    // Map window coords to grid coords
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    
    mouse.x = (e.clientX - rect.left) * scaleX;
    mouse.y = (e.clientY - rect.top) * scaleY;
    
    if (mouse.active || e.buttons === 1) {
        disturb(mouse.x, mouse.y);
    }
}

function onTouch(e) {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    
    mouse.x = (touch.clientX - rect.left) * scaleX;
    mouse.y = (touch.clientY - rect.top) * scaleY;
    
    disturb(mouse.x, mouse.y);
}

function onClick() {
    // If just a click without drag, maybe reset the simulation parameters slightly or seed a big area
    // seedRect(Math.floor(mouse.x) - 10, Math.floor(mouse.y) - 10, 20, 20);
    // Let's make click clear the screen effectively, creating a "void"
    const r = 20;
    const cx = Math.floor(mouse.x);
    const cy = Math.floor(mouse.y);
    for (let i = cx - r; i < cx + r; i++) {
        for (let j = cy - r; j < cy + r; j++) {
             if (i >= 0 && i < width && j >= 0 && j < height) {
                const idx = i + j * width;
                gridB[idx] = 0; // Kill the reaction
                gridA[idx] = 1; // Restore food
            }
        }
    }
}

function disturb(x, y) {
    const r = 3; // radius
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    
    for (let i = cx - r; i < cx + r; i++) {
        for (let j = cy - r; j < cy + r; j++) {
            if (i >= 0 && i < width && j >= 0 && j < height) {
                const dist = Math.sqrt((i-cx)**2 + (j-cy)**2);
                if (dist < r) {
                    const idx = i + j * width;
                    gridB[idx] = 0.9; // Add activator
                }
            }
        }
    }
}

function getLaplacian(grid, x, y) {
    const idx = x + y * width;
    let sum = 0;
    
    // Convolution kernel:
    // 0.05  0.2  0.05
    // 0.2  -1.0  0.2
    // 0.05  0.2  0.05
    
    const center = grid[idx];
    
    const left = x > 0 ? grid[idx - 1] : center;
    const right = x < width - 1 ? grid[idx + 1] : center;
    const top = y > 0 ? grid[idx - width] : center;
    const bottom = y < height - 1 ? grid[idx + width] : center;
    
    const topLeft = (x > 0 && y > 0) ? grid[idx - 1 - width] : center;
    const topRight = (x < width - 1 && y > 0) ? grid[idx + 1 - width] : center;
    const bottomLeft = (x > 0 && y < height - 1) ? grid[idx - 1 + width] : center;
    const bottomRight = (x < width - 1 && y < height - 1) ? grid[idx + 1 + width] : center;

    sum += center * -1.0;
    sum += (left + right + top + bottom) * 0.2;
    sum += (topLeft + topRight + bottomLeft + bottomRight) * 0.05;
    
    return sum;
}

function update() {
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = x + y * width;
            
            const a = gridA[i];
            const b = gridB[i];
            
            const lapA = getLaplacian(gridA, x, y);
            const lapB = getLaplacian(gridB, x, y);
            
            const reaction = a * b * b;
            
            // Gray-Scott formulas
            let nA = a + (DA * lapA - reaction + FEED * (1 - a));
            let nB = b + (DB * lapB + reaction - (KILL + FEED) * b);
            
            // Clamp
            nA = Math.max(0, Math.min(1, nA));
            nB = Math.max(0, Math.min(1, nB));
            
            nextA[i] = nA;
            nextB[i] = nB;
        }
    }
    
    // Swap
    let tempA = gridA; gridA = nextA; nextA = tempA;
    let tempB = gridB; gridB = nextB; nextB = tempB;
}

function draw() {
    // Create image data
    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;
    
    for (let i = 0; i < width * height; i++) {
        const a = gridA[i];
        const b = gridB[i];
        const val = Math.floor((a - b) * 255);
        
        // Color mapping
        // We want a dark theme. 
        // a=1, b=0 -> Black/Background (or close to it)
        // a=0, b=1 -> Active/White/Cyan
        
        // Let's calculate a simpler value based on B (the activator)
        // High B = Bright color
        // Low B = Dark color
        
        // Smooth step for visualization
        const t = Math.max(0, Math.min(1, b * 3)); // Amplify b
        
        // Background: #050510 (5, 5, 16)
        // Foreground: #50e3c2 (80, 227, 194) - Cyan-ish
        // or #e8e8ed (232, 232, 237) - White-ish
        
        // Interpolate
        const r = 5 + (232 - 5) * t;
        const g = 5 + (232 - 5) * t;
        const b_col = 16 + (237 - 16) * t;
        
        const px = i * 4;
        data[px] = r;
        data[px+1] = g;
        data[px+2] = b_col;
        data[px+3] = 255;
    }
    
    ctx.putImageData(imgData, 0, 0);
}

function loop() {
    // Run multiple simulation steps per frame for speed
    for(let i=0; i<8; i++) {
        update();
    }
    draw();
    requestAnimationFrame(loop);
}

// Start
init();
