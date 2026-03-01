// Configuration
const GRID_COLS = 32;
const GRID_ROWS = 32;
const CELL_SIZE = 20; // Base size, will scale
const SCALE_ROOT = 110; // Hz (A2) - Lowered for better range
// Pentatonic Minor: A C D E G
const SCALES = [
    1, 
    1.2, // C
    1.333, // D
    1.5, // E
    1.666, // G
    2 // A (octave)
];

// State
let grid = [];
let nextGrid = [];
let isPlaying = false;
let intervalId = null;
let speed = 200;
let generation = 0;

// Audio Context
let audioCtx;
let masterGain;
let compressor;

// DOM Elements
const canvas = document.getElementById('gridCanvas');
const ctx = canvas.getContext('2d');
const playPauseBtn = document.getElementById('playPauseBtn');
const randomizeBtn = document.getElementById('randomizeBtn');
const clearBtn = document.getElementById('clearBtn');
const speedSlider = document.getElementById('speedSlider');

// Initialize
function init() {
    createGrid();
    randomizeGrid();
    resizeCanvas(); // Draw happens here
    
    window.addEventListener('resize', resizeCanvas);
    canvas.addEventListener('click', handleCanvasClick);
    playPauseBtn.addEventListener('click', togglePlay);
    randomizeBtn.addEventListener('click', () => {
        randomizeGrid();
        draw();
    });
    clearBtn.addEventListener('click', () => {
        clearGrid();
        draw();
    });
    speedSlider.addEventListener('input', (e) => {
        speed = parseInt(e.target.value);
        if (isPlaying) {
            stopGame();
            startGame();
        }
    });
}

function initAudio() {
    if (audioCtx) return;
    
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.3;
    
    compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 40;
    compressor.ratio.value = 12;
    compressor.attack.value = 0;
    compressor.release.value = 0.25;
    
    masterGain.connect(compressor);
    compressor.connect(audioCtx.destination);
}

function createGrid() {
    grid = new Array(GRID_COLS).fill(0).map(() => new Array(GRID_ROWS).fill(0));
    nextGrid = new Array(GRID_COLS).fill(0).map(() => new Array(GRID_ROWS).fill(0));
}

function randomizeGrid() {
    for (let x = 0; x < GRID_COLS; x++) {
        for (let y = 0; y < GRID_ROWS; y++) {
            grid[x][y] = Math.random() > 0.8 ? 1 : 0;
        }
    }
}

function clearGrid() {
    for (let x = 0; x < GRID_COLS; x++) {
        for (let y = 0; y < GRID_ROWS; y++) {
            grid[x][y] = 0;
        }
    }
}

function resizeCanvas() {
    const container = document.getElementById('container');
    const controls = document.getElementById('controls');
    if (!container || !controls) return;

    const controlsHeight = controls.offsetHeight;
    const availableWidth = container.clientWidth; // Use full width minus padding handled by CSS
    const availableHeight = container.clientHeight - controlsHeight - 20; // Some gap
    
    canvas.width = availableWidth;
    canvas.height = availableHeight;
    draw();
}

function draw() {
    if (!ctx) return;
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    const cellWidth = canvas.width / GRID_COLS;
    const cellHeight = canvas.height / GRID_ROWS;
    
    for (let x = 0; x < GRID_COLS; x++) {
        for (let y = 0; y < GRID_ROWS; y++) {
            if (grid[x][y]) {
                // Alive color based on position
                const hue = (x / GRID_COLS) * 300; // 0-300 hue range
                const sat = 70;
                const light = 50;
                
                ctx.fillStyle = `hsl(${hue}, ${sat}%, ${light}%)`;
                
                // Glow
                ctx.shadowBlur = 10;
                ctx.shadowColor = `hsl(${hue}, ${sat}%, ${light}%)`;
                
                ctx.fillRect(x * cellWidth, y * cellHeight, cellWidth - 1, cellHeight - 1);
                
                ctx.shadowBlur = 0;
            } else {
                // Dead cells (faint grid)
                ctx.fillStyle = '#222';
                ctx.fillRect(x * cellWidth, y * cellHeight, cellWidth - 1, cellHeight - 1);
            }
        }
    }
}

function handleCanvasClick(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const cellWidth = canvas.width / GRID_COLS;
    const cellHeight = canvas.height / GRID_ROWS;
    
    const gridX = Math.floor(x / cellWidth);
    const gridY = Math.floor(y / cellHeight);
    
    if (gridX >= 0 && gridX < GRID_COLS && gridY >= 0 && gridY < GRID_ROWS) {
        grid[gridX][gridY] = !grid[gridX][gridY];
        
        // Trigger sound immediately on manual interaction
        if (grid[gridX][gridY]) {
            initAudio(); // Ensure audio is ready on user gesture
            if (audioCtx.state === 'suspended') audioCtx.resume();
            playNote(gridX, gridY);
        }
        
        draw();
    }
}

function togglePlay() {
    if (isPlaying) {
        stopGame();
        playPauseBtn.textContent = 'Start';
    } else {
        initAudio(); // Ensure audio context is started
        if (audioCtx.state === 'suspended') audioCtx.resume();
        startGame();
        playPauseBtn.textContent = 'Stop';
    }
    isPlaying = !isPlaying;
}

function startGame() {
    if (intervalId) return;
    intervalId = setInterval(step, speed); 
}

function stopGame() {
    if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
    }
}

function step() {
    let births = [];
    let livingCells = 0;

    // Helper to wrap indices
    const wrap = (i, max) => (i % max + max) % max;

    for (let x = 0; x < GRID_COLS; x++) {
        for (let y = 0; y < GRID_ROWS; y++) {
            // Count neighbors
            let neighbors = 0;
            for (let i = -1; i <= 1; i++) {
                for (let j = -1; j <= 1; j++) {
                    if (i === 0 && j === 0) continue;
                    const col = wrap(x + i, GRID_COLS);
                    const row = wrap(y + j, GRID_ROWS);
                    neighbors += grid[col][row];
                }
            }

            const isAlive = grid[x][y];
            
            if (isAlive) {
                if (neighbors < 2 || neighbors > 3) {
                    nextGrid[x][y] = 0;
                } else {
                    nextGrid[x][y] = 1;
                    livingCells++;
                }
            } else {
                if (neighbors === 3) {
                    nextGrid[x][y] = 1;
                    births.push({x, y});
                    livingCells++;
                } else {
                    nextGrid[x][y] = 0;
                }
            }
        }
    }
    
    // Swap grids
    let temp = grid;
    grid = nextGrid;
    nextGrid = temp;
    
    // Clear nextGrid for next step? 
    // Actually, in the loop above we overwrite EVERY cell of nextGrid, 
    // so we don't need to clear it explicitly.
    
    generation++;
    draw();
    
    // Auto-restart if dead
    if (livingCells === 0 && isPlaying) {
        randomizeGrid();
    }
    
    // Play sounds for births
    if (births.length > 0) {
        // Limit voices to prevent chaos
        const maxVoices = 8;
        if (births.length > maxVoices) {
            // Pick random subset
            for (let i = births.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [births[i], births[j]] = [births[j], births[i]];
            }
            births = births.slice(0, maxVoices);
        }
        
        births.forEach(b => playNote(b.x, b.y));
    }
}

function playNote(x, y) {
    if (!audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const panner = audioCtx.createStereoPanner();
    
    // Map Y to Pitch
    // Bottom (High Y) = Low Pitch
    const invertedY = GRID_ROWS - 1 - y;
    const octave = Math.floor(invertedY / SCALES.length);
    const noteIndex = invertedY % SCALES.length;
    // Lower the base pitch calculation
    const freq = SCALE_ROOT * SCALES[noteIndex] * Math.pow(2, octave); 
    
    osc.frequency.value = freq;
    osc.type = 'sine'; // Pure tone
    
    // Map X to Pan
    const pan = (x / GRID_COLS) * 2 - 1; // -1 to 1
    panner.pan.value = pan;
    
    // Envelope
    const now = audioCtx.currentTime;
    const attack = 0.02;
    const release = 0.4;
    
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.15, now + attack); // Lower volume per voice
    gain.gain.exponentialRampToValueAtTime(0.001, now + release);
    
    osc.connect(panner);
    panner.connect(gain);
    gain.connect(masterGain);
    
    osc.start(now);
    osc.stop(now + release + 0.1);
}

// Start
init();
