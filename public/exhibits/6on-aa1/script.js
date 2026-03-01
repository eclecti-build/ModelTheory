// Configuration
const CELL_SIZE = 15;
const COLOR_ALIVE = '#00ffcc';
const COLOR_DEAD = '#111';
const GRID_COLOR = '#222';

// State
let grid = [];
let nextGrid = [];
let cols, rows;
let isPlaying = false;
let animationId;
let lastTick = 0;
let tickInterval = 100; // ms

// Audio
let audioCtx;
let masterGain;
const scale = [261.63, 293.66, 329.63, 349.23, 392.00, 440.00, 493.88, 523.25]; // C major

// DOM Elements
const canvas = document.getElementById('gridCanvas');
const ctx = canvas.getContext('2d');
const playBtn = document.getElementById('playPauseBtn');
const clearBtn = document.getElementById('clearBtn');
const randomBtn = document.getElementById('randomBtn');
const speedRange = document.getElementById('speedRange');
const volumeRange = document.getElementById('volumeRange');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('startBtn');

// Initialization
function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Controls
    playBtn.addEventListener('click', togglePlay);
    clearBtn.addEventListener('click', clear);
    randomBtn.addEventListener('click', randomize);
    speedRange.addEventListener('input', updateSpeed);
    volumeRange.addEventListener('input', updateVolume);
    startBtn.addEventListener('click', startExperience);

    // Canvas Interaction
    let isDrawing = false;
    canvas.addEventListener('mousedown', (e) => {
        isDrawing = true;
        handleInput(e);
    });
    window.addEventListener('mouseup', () => isDrawing = false);
    canvas.addEventListener('mousemove', (e) => {
        if (isDrawing) handleInput(e);
    });

    // Touch support
    canvas.addEventListener('touchstart', (e) => {
        isDrawing = true;
        handleInput(e.touches[0]);
        e.preventDefault();
    });
    canvas.addEventListener('touchmove', (e) => {
        if (isDrawing) handleInput(e.touches[0]);
        e.preventDefault();
    });

    draw();
}

function startExperience() {
    overlay.style.opacity = '0';
    setTimeout(() => overlay.remove(), 500);
    
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = volumeRange.value;
        masterGain.connect(audioCtx.destination);
    }
    
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    randomize();
    togglePlay();
}

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    cols = Math.ceil(canvas.width / CELL_SIZE);
    rows = Math.ceil(canvas.height / CELL_SIZE);
    
    // Create new grids
    const newGrid = new Array(cols).fill(0).map(() => new Array(rows).fill(0));
    const newNextGrid = new Array(cols).fill(0).map(() => new Array(rows).fill(0));
    
    // Copy existing state if possible
    for (let i = 0; i < Math.min(cols, grid.length || 0); i++) {
        for (let j = 0; j < Math.min(rows, grid[0].length || 0); j++) {
            newGrid[i][j] = grid[i][j];
        }
    }
    
    grid = newGrid;
    nextGrid = newNextGrid;
    draw();
}

function handleInput(e) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / CELL_SIZE);
    const y = Math.floor((e.clientY - rect.top) / CELL_SIZE);
    
    if (x >= 0 && x < cols && y >= 0 && y < rows) {
        grid[x][y] = 1;
        drawCell(x, y);
        playTone(y);
    }
}

function togglePlay() {
    isPlaying = !isPlaying;
    playBtn.textContent = isPlaying ? 'Pause' : 'Play';
    if (isPlaying) {
        lastTick = performance.now();
        loop();
    } else {
        cancelAnimationFrame(animationId);
    }
}

function clear() {
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j] = 0;
        }
    }
    draw();
}

function randomize() {
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j] = Math.random() > 0.85 ? 1 : 0;
        }
    }
    draw();
}

function updateSpeed(e) {
    // Map 1-60 to 1000ms-16ms
    // Value 1 = 1000ms
    // Value 60 = 16ms
    const val = parseInt(e.target.value);
    tickInterval = 1000 / val; 
}

function updateVolume(e) {
    if (masterGain) {
        masterGain.gain.setTargetAtTime(parseFloat(e.target.value), audioCtx.currentTime, 0.1);
    }
}

function playTone(row) {
    if (!audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    // Map row to scale
    // Lower rows (higher Y) = lower pitch? 
    // Let's map Y to scale index
    const noteIndex = Math.floor((rows - row) / rows * (scale.length * 2)) % scale.length;
    const freq = scale[noteIndex] * (Math.random() > 0.5 ? 1 : 2); // Random octave
    
    osc.frequency.value = freq;
    osc.type = 'sine';
    
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(0.1, audioCtx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 0.2);
}

function computeNextGen() {
    let births = 0;
    
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const state = grid[i][j];
            
            // Count neighbors
            let neighbors = 0;
            for (let dx = -1; dx <= 1; dx++) {
                for (let dy = -1; dy <= 1; dy++) {
                    if (dx === 0 && dy === 0) continue;
                    
                    const ni = (i + dx + cols) % cols;
                    const nj = (j + dy + rows) % rows;
                    
                    neighbors += grid[ni][nj];
                }
            }
            
            // Rules
            if (state === 0 && neighbors === 3) {
                nextGrid[i][j] = 1;
                // Only play tone for a subset of births to avoid chaos
                if (Math.random() > 0.7) playTone(j); 
                births++;
            } else if (state === 1 && (neighbors < 2 || neighbors > 3)) {
                nextGrid[i][j] = 0;
            } else {
                nextGrid[i][j] = state;
            }
        }
    }
    
    // Swap
    [grid, nextGrid] = [nextGrid, grid];
}

function drawCell(x, y) {
    ctx.fillStyle = COLOR_ALIVE;
    // Add some variation based on position
    const hue = (x / cols) * 360;
    ctx.fillStyle = `hsl(${hue}, 80%, 60%)`;
    ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE - 1, CELL_SIZE - 1);
}

function draw() {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            if (grid[i][j]) {
                drawCell(i, j);
            }
        }
    }
}

function loop(timestamp) {
    if (!isPlaying) return;
    
    if (timestamp - lastTick >= tickInterval) {
        computeNextGen();
        draw();
        lastTick = timestamp;
    }
    
    animationId = requestAnimationFrame(loop);
}

// Start
init();
