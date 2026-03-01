// Echo Weave - A generative textile simulation
// bn6-5bp

const canvas = document.getElementById('weave');
const ctx = canvas.getContext('2d');
const container = document.getElementById('container');
const resetButton = document.getElementById('reset');

let width, height;
let cols, rows;
const cellSize = 10; // Finer weave
let grid = [];
let nextGrid = [];
let audioCtx;
let lastSoundTime = 0;
let animationId;
let lastTime = 0;
let updateInterval = 80; // ms between updates

// Colors
const colors = {
    warp: '#d4a373', // Light, warm (Vertical)
    weft: '#2a3b4c', // Dark, cool (Horizontal)
    bg: '#1a1a1a',
    highlight: 'rgba(255, 255, 255, 0.2)'
};

function init() {
    resize();
    
    window.addEventListener('resize', resize);
    resetButton.addEventListener('click', () => {
        resetGrid();
        if (audioCtx && audioCtx.state === 'running') playChord();
    });
    
    // Mouse/Touch
    canvas.addEventListener('mousemove', handleInteraction);
    canvas.addEventListener('touchmove', handleInteraction);
    canvas.addEventListener('click', handleClick);
    
    requestAnimationFrame(loop);
}

function resize() {
    width = container.clientWidth;
    height = container.clientHeight;
    canvas.width = width;
    canvas.height = height;
    
    const newCols = Math.ceil(width / cellSize);
    const newRows = Math.ceil(height / cellSize);
    
    if (newCols !== cols || newRows !== rows) {
        cols = newCols;
        rows = newRows;
        resetGrid();
    }
}

function resetGrid() {
    grid = new Uint8Array(cols * rows);
    nextGrid = new Uint8Array(cols * rows);
    
    // Initial pattern: Random noise
    for (let i = 0; i < cols * rows; i++) {
        grid[i] = Math.random() > 0.5 ? 1 : 0;
    }
}

function getIndex(x, y) {
    const wx = (x + cols) % cols;
    const wy = (y + rows) % rows;
    return wy * cols + wx;
}

function update() {
    // Cellular Automaton Rule
    // "Textile" Rule: adjusted for stability/oscillation
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            let neighbors = 0;
            
            // Moore neighborhood
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    const idx = getIndex(x + dx, y + dy);
                    if (grid[idx] === 1) neighbors++;
                }
            }
            
            const idx = y * cols + x;
            const state = grid[idx];
            
            // Maze / Anneal rules tend to look like fabric
            // Rule B3/S12345 (Maze)
            // Rule B4678/S35678 (Anneal)
            
            // Let's use a "Woven" rule (custom)
            // Survive: 2, 3, 4, 5
            // Born: 3, 6, 8
            if (state === 1) {
                if (neighbors >= 2 && neighbors <= 5) nextGrid[idx] = 1;
                else nextGrid[idx] = 0;
            } else {
                if (neighbors === 3 || neighbors === 6 || neighbors === 8) nextGrid[idx] = 1;
                else nextGrid[idx] = 0;
            }
        }
    }
    
    // Swap buffers
    [grid, nextGrid] = [nextGrid, grid];
}

function draw() {
    // Fill background with WEFT color (Horizontal threads)
    ctx.fillStyle = colors.weft;
    ctx.fillRect(0, 0, width, height);
    
    // Draw shading for weft threads (horizontal lines) to give texture
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    for (let y = 0; y < rows; y++) {
        // Shadow line at bottom of each row
        ctx.fillRect(0, y * cellSize + cellSize - 2, width, 2);
    }

    // Draw WARP threads (Vertical) where grid is 1
    // Batch drawing? No, just iterate.
    ctx.fillStyle = colors.warp;
    
    // We can draw all rects in one path? No, fillRect is fast enough usually.
    // Optimization: Use a Path2D if needed, but for < 10k items, direct canvas calls are usually fine.
    // Actually, let's just draw.
    
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            if (grid[y * cols + x] === 1) {
                // Vertical thread
                const cx = x * cellSize;
                const cy = y * cellSize;
                
                // Main thread body
                ctx.fillRect(cx, cy, cellSize, cellSize); 
                
                // Highlight (left edge for cylindrical look)
                // We'll simulate this by not drawing the full width or drawing a highlight
            }
        }
    }
    
    // Add texture overlay (highlights)
    ctx.fillStyle = colors.highlight;
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
             if (grid[y * cols + x] === 1) {
                 // Warp highlight (vertical)
                 ctx.fillRect(x * cellSize + 2, y * cellSize, 2, cellSize);
             } else {
                 // Weft highlight (horizontal) - implicit since weft is background
                 // But we want to make it look like a thread
                 ctx.fillRect(x * cellSize, y * cellSize + 2, cellSize, 2);
             }
        }
    }
}

function loop(timestamp) {
    if (timestamp - lastTime > updateInterval) {
        update();
        lastTime = timestamp;
        draw();
    }
    
    animationId = requestAnimationFrame(loop);
}

// Interaction
function handleInteraction(e) {
    if (!grid.length) return;
    
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    
    // Normalized coordinates
    const x = Math.floor((clientX - rect.left) / cellSize);
    const y = Math.floor((clientY - rect.top) / cellSize);
    
    // Disturbance Radius
    const r = 3;
    let played = false;

    for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
            if (dx*dx + dy*dy <= r*r) {
                // Check bounds
                const tx = x + dx; 
                const ty = y + dy;
                if (tx >= 0 && tx < cols && ty >= 0 && ty < rows) {
                     const idx = ty * cols + tx;
                     // Invert state
                     if (Math.random() > 0.5) {
                         grid[idx] = 1 - grid[idx];
                         played = true;
                     }
                }
            }
        }
    }
    
    if (played) playPluck();
}

function handleClick(e) {
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    
    // "Explosion" of life
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / cellSize);
    const y = Math.floor((e.clientY - rect.top) / cellSize);
    
    const r = 10;
    for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
            if (Math.random() > 0.5) {
                const idx = getIndex(x + dx, y + dy);
                grid[idx] = 1;
            }
        }
    }
    
    playChord();
}

// Audio
function initAudio() {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}

function playPluck() {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    if (now - lastSoundTime < 0.05) return;
    lastSoundTime = now;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    // Random frequency from scale
    const scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25];
    const freq = scale[Math.floor(Math.random() * scale.length)];
    
    osc.frequency.value = freq * (0.5 + Math.random()); // Detune slightly
    osc.type = 'triangle';
    
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
}

function playChord() {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    // C Major Add 9
    const chord = [130.81, 196.00, 246.94, 261.63, 293.66]; 
    
    chord.forEach((f, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.frequency.value = f;
        osc.type = 'sine';
        
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.1, now + 0.05 + i*0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
        
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 2.0);
    });
}

init();
