// Harmonic Lattice
// A generative musical sequencer based on Conway's Game of Life

const canvas = document.getElementById('gridCanvas');
const ctx = canvas.getContext('2d');
const playPauseBtn = document.getElementById('playPause');
const clearBtn = document.getElementById('clear');
const randomizeBtn = document.getElementById('randomize');
const speedSlider = document.getElementById('speed');

// Audio Context
let audioCtx;
let isPlaying = false;
const lookahead = 25.0; // milliseconds
const scheduleAheadTime = 0.1; // seconds
let nextNoteTime = 0.0; 
let currentCol = 0; 
let tempo = 200; // BPM
let secondsPerBeat = 60.0 / tempo;
let schedulerTimerID;

// Grid Config
const ROWS = 16;
const COLS = 32;
let grid = [];
let nextGrid = [];
let cellSize = 20;

// Scale (C Minor Pentatonic extended)
const SCALE = [
    65.41, 77.78, 87.31, 98.00, 116.54, // C2, Eb2, F2, G2, Bb2
    130.81, 155.56, 174.61, 196.00, 233.08, // C3...
    261.63, 311.13, 349.23, 392.00, 466.16, // C4...
    523.25 // C5
].reverse(); 

function init() {
    createGrid();
    randomizeGrid();
    
    // Resize handling
    window.addEventListener('resize', resize);
    resize(); // initial sizing

    // Controls
    playPauseBtn.addEventListener('click', togglePlay);
    clearBtn.addEventListener('click', () => {
        clearGrid();
        draw();
    });
    randomizeBtn.addEventListener('click', () => {
        randomizeGrid();
        draw();
    });
    speedSlider.addEventListener('input', (e) => {
        tempo = parseInt(e.target.value);
        secondsPerBeat = 60.0 / tempo;
    });

    // Canvas Interaction
    let isDrawing = false;
    canvas.addEventListener('mousedown', (e) => {
        isDrawing = true;
        handleInteraction(e);
    });
    window.addEventListener('mouseup', () => isDrawing = false);
    canvas.addEventListener('mousemove', (e) => {
        if (isDrawing) handleInteraction(e);
    });

    draw();
}

function resize() {
    const container = document.getElementById('container');
    const aspect = COLS / ROWS;
    let w = container.clientWidth;
    // Limit width for large screens
    if (w > 1000) w = 1000;
    
    let h = w / aspect;
    
    canvas.width = w;
    canvas.height = h;
    cellSize = w / COLS;
    draw();
}

function createGrid() {
    grid = new Array(ROWS).fill(0).map(() => new Array(COLS).fill(0));
    nextGrid = new Array(ROWS).fill(0).map(() => new Array(COLS).fill(0));
}

function randomizeGrid() {
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            grid[r][c] = Math.random() > 0.85 ? 1 : 0;
        }
    }
}

function clearGrid() {
    for (let r = 0; r < ROWS; r++) {
        grid[r].fill(0);
    }
}

function handleInteraction(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Adjust for canvas scaling vs CSS size if necessary
    // standard canvas behavior maps 1:1 if width/height match
    // here we set canvas.width/height directly, so map is 1:1
    
    const c = Math.floor(x / cellSize);
    const r = Math.floor(y / cellSize);

    if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
        grid[r][c] = 1;
        draw();
    }
}

// Audio
function initAudio() {
    if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function playNote(freq, time) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.value = freq;
    
    // Short pluck envelope
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.15, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.3);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start(time);
    osc.stop(time + 0.35);
}

function scheduleColumn(colIndex, time) {
    // Play active cells in this column
    for (let r = 0; r < ROWS; r++) {
        if (grid[r][colIndex] === 1) {
            playNote(SCALE[r], time);
        }
    }
}

function nextStep() {
    nextNoteTime += secondsPerBeat;
    currentCol++;
    
    if (currentCol === COLS) {
        currentCol = 0;
        evolveGrid();
    }
}

function scheduler() {
    while (nextNoteTime < audioCtx.currentTime + scheduleAheadTime) {
        scheduleColumn(currentCol, nextNoteTime);
        nextStep();
    }
    schedulerTimerID = window.setTimeout(scheduler, lookahead);
}

function togglePlay() {
    if (isPlaying) {
        isPlaying = false;
        playPauseBtn.textContent = 'Start';
        window.clearTimeout(schedulerTimerID);
    } else {
        initAudio();
        isPlaying = true;
        playPauseBtn.textContent = 'Pause';
        currentCol = 0;
        nextNoteTime = audioCtx.currentTime + 0.1;
        scheduler();
        drawLoop();
    }
}

// Game of Life Logic
function countNeighbors(r, c) {
    let sum = 0;
    for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
            if (i === 0 && j === 0) continue;
            // Wrap around
            let row = (r + i + ROWS) % ROWS;
            let col = (c + j + COLS) % COLS;
            sum += grid[row][col];
        }
    }
    return sum;
}

function evolveGrid() {
    // Create new state in nextGrid
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            let state = grid[r][c];
            let neighbors = countNeighbors(r, c);
            
            if (state === 0 && neighbors === 3) {
                nextGrid[r][c] = 1;
            } else if (state === 1 && (neighbors < 2 || neighbors > 3)) {
                nextGrid[r][c] = 0;
            } else {
                nextGrid[r][c] = state;
            }
        }
    }
    
    // Copy nextGrid to grid
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            grid[r][c] = nextGrid[r][c];
            nextGrid[r][c] = 0; // Clear for next use
        }
    }
}

// Visualization
function draw() {
    // Background
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Grid Lines
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 0; c <= COLS; c++) {
        ctx.moveTo(c * cellSize, 0);
        ctx.lineTo(c * cellSize, ROWS * cellSize);
    }
    for (let r = 0; r <= ROWS; r++) {
        ctx.moveTo(0, r * cellSize);
        ctx.lineTo(COLS * cellSize, r * cellSize);
    }
    ctx.stroke();

    // Active Cells
    ctx.fillStyle = '#4db8ff';
    ctx.shadowBlur = 15;
    ctx.shadowColor = '#4db8ff';
    
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (grid[r][c] === 1) {
                ctx.fillRect(c * cellSize + 1, r * cellSize + 1, cellSize - 2, cellSize - 2);
            }
        }
    }
    ctx.shadowBlur = 0;

    // Playhead
    if (isPlaying) {
        let activeCol = (currentCol - 1 + COLS) % COLS;
        let x = activeCol * cellSize;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.fillRect(x, 0, cellSize, canvas.height);
    }
}

function drawLoop() {
    if (!isPlaying) return;
    draw();
    requestAnimationFrame(drawLoop);
}

// Start
init();
