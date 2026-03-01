const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const startBtn = document.getElementById('start-btn');
const intro = document.getElementById('intro');

let audioCtx;
let isRunning = false;
let animationId;

// Grid settings
const CELL_SIZE = 20;
let cols, rows;
let grid = [];
let nextGrid = [];

// Color palettes
const colors = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEEAD',
    '#D4A5A5', '#9B59B6', '#3498DB', '#E74C3C', '#2ECC71'
];

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    cols = Math.ceil(canvas.width / CELL_SIZE);
    rows = Math.ceil(canvas.height / CELL_SIZE);
    initGrid();
}

function initGrid() {
    grid = new Array(cols).fill(null).map(() => new Array(rows).fill(0));
    nextGrid = new Array(cols).fill(null).map(() => new Array(rows).fill(0));
}

function draw() {
    ctx.fillStyle = 'rgba(5, 5, 5, 0.3)'; // Trail effect
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            if (grid[i][j] === 1) {
                const x = i * CELL_SIZE;
                const y = j * CELL_SIZE;
                
                // Color based on position
                const colorIdx = (i + j) % colors.length;
                ctx.fillStyle = colors[colorIdx];
                
                ctx.beginPath();
                ctx.arc(x + CELL_SIZE/2, y + CELL_SIZE/2, CELL_SIZE/2 - 2, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
}

function countNeighbors(grid, x, y) {
    let sum = 0;
    for (let i = -1; i < 2; i++) {
        for (let j = -1; j < 2; j++) {
            const col = (x + i + cols) % cols;
            const row = (y + j + rows) % rows;
            sum += grid[col][row];
        }
    }
    sum -= grid[x][y];
    return sum;
}

function update() {
    let birthCount = 0;
    let deathCount = 0;

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const state = grid[i][j];
            const neighbors = countNeighbors(grid, i, j);

            if (state === 0 && neighbors === 3) {
                nextGrid[i][j] = 1;
                birthCount++;
                if (Math.random() > 0.95) playTone(i, j, 'birth');
            } else if (state === 1 && (neighbors < 2 || neighbors > 3)) {
                nextGrid[i][j] = 0;
                deathCount++;
                if (Math.random() > 0.98) playTone(i, j, 'death');
            } else {
                nextGrid[i][j] = state;
            }
        }
    }

    [grid, nextGrid] = [nextGrid, grid];
    draw();
    animationId = requestAnimationFrame(update);
}

// Audio
function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
}

function playTone(x, y, type) {
    if (!audioCtx || audioCtx.state === 'suspended') return;

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    // Frequency mapped to x position (pentatonic scaleish)
    const baseFreq = 220;
    const scale = [1, 1.125, 1.25, 1.5, 1.66]; // Approx ratios
    const octave = Math.floor(x / (cols / 4)) + 1;
    const note = Math.floor((x % (cols / 4)) / ((cols / 4) / 5));
    const freq = baseFreq * octave * (scale[note] || 1);

    osc.type = type === 'birth' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

    // Pan based on x position
    let source = osc;
    if (audioCtx.createStereoPanner) {
        const panner = audioCtx.createStereoPanner();
        panner.pan.value = (x / cols) * 2 - 1;
        osc.connect(panner);
        source = panner;
    }

    // Volume/Envelope
    const vol = type === 'birth' ? 0.05 : 0.03;
    gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
    gainNode.gain.linearRampToValueAtTime(vol, audioCtx.currentTime + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);

    source.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.3);
}

// Interaction
function handleInteraction(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const col = Math.floor(x / CELL_SIZE);
    const row = Math.floor(y / CELL_SIZE);

    if (col >= 0 && col < cols && row >= 0 && row < rows) {
        // Glider gun or simple pattern
        grid[col][row] = 1;
        // Add a few neighbors for stability
        if (col+1 < cols) grid[col+1][row] = 1;
        if (row+1 < rows) grid[col][row+1] = 1;
        if (col-1 >= 0) grid[col-1][row] = 1;
        
        playTone(col, row, 'birth');
    }
}

canvas.addEventListener('mousemove', (e) => {
    if (e.buttons === 1) handleInteraction(e);
});

canvas.addEventListener('click', handleInteraction);

window.addEventListener('resize', resize);

startBtn.addEventListener('click', () => {
    if (isRunning) return;
    
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    
    intro.classList.add('hidden');
    isRunning = true;
    
    // Clear grid first
    for(let i=0; i<cols; i++) grid[i].fill(0);
    
    // Random seed
    for(let i=0; i<cols*rows/4; i++) {
        const x = Math.floor(Math.random() * cols);
        const y = Math.floor(Math.random() * rows);
        grid[x][y] = 1;
    }

    draw();
    update();
});

// Initial setup
resize();
draw();
