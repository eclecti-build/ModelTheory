// Configuration
const config = {
    cellSize: 10,
    speed: 5, // 1-10 range
    density: 0.2,
    colors: {
        active: '#4a90e2',
        inactive: '#2c3e50',
        background: '#1a1a1a',
        grid: '#333'
    },
    audio: {
        minFreq: 220,
        maxFreq: 880,
        gain: 0.1
    }
};

let grid = [];
let nextGrid = [];
let rows = 0;
let cols = 0;
let isPlaying = false;
let animationId;
let lastFrameTime = 0;
let rule = 'conway';

// DOM Elements
const canvas = document.getElementById('gridCanvas');
const ctx = canvas.getContext('2d');
const playPauseBtn = document.getElementById('playPauseBtn');
const resetBtn = document.getElementById('resetBtn');
const speedRange = document.getElementById('speedRange');
const densityRange = document.getElementById('densityRange');
const ruleSelect = document.getElementById('ruleSelect');

// Audio Context
let audioCtx;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function playSound(activeCount) {
    if (!audioCtx) return;

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    // Map active count to a pentatonic scale
    const scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25];
    const noteIndex = activeCount % scale.length;
    const freq = scale[noteIndex] * (1 + Math.floor(activeCount / 100) % 2); // Octave shift

    osc.frequency.value = freq;
    osc.type = 'sine';

    const now = audioCtx.currentTime;
    gainNode.gain.setValueAtTime(0.1, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.start(now);
    osc.stop(now + 0.3);
}

function resizeCanvas() {
    const container = document.getElementById('container');
    // Maintain aspect ratio or fill available space
    const width = Math.min(window.innerWidth * 0.95, 800);
    const height = Math.min(window.innerHeight * 0.8, 600);
    
    canvas.width = width;
    canvas.height = height;

    cols = Math.floor(width / config.cellSize);
    rows = Math.floor(height / config.cellSize);
    
    initGrid();
    drawGrid();
}

function initGrid() {
    grid = new Array(cols).fill(null).map(() => new Array(rows).fill(false));
    nextGrid = new Array(cols).fill(null).map(() => new Array(rows).fill(false));
    randomizeGrid();
}

function randomizeGrid() {
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j] = Math.random() < config.density;
        }
    }
}

function drawGrid() {
    ctx.fillStyle = config.colors.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            if (grid[i][j]) {
                ctx.fillStyle = config.colors.active;
                ctx.fillRect(
                    i * config.cellSize, 
                    j * config.cellSize, 
                    config.cellSize - 1, 
                    config.cellSize - 1
                );
            }
        }
    }
}

function countNeighbors(x, y) {
    let sum = 0;
    for (let i = -1; i < 2; i++) {
        for (let j = -1; j < 2; j++) {
            let col = (x + i + cols) % cols;
            let row = (y + j + rows) % rows;
            sum += grid[col][row] ? 1 : 0;
        }
    }
    sum -= grid[x][y] ? 1 : 0;
    return sum;
}

function updateGrid() {
    let activeCells = 0;
    let changes = false;

    // We need to write to nextGrid based on grid
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            let state = grid[i][j];
            let neighbors = countNeighbors(i, j);
            let nextState = state;

            if (rule === 'conway') {
                if (state && (neighbors < 2 || neighbors > 3)) nextState = false;
                else if (!state && neighbors === 3) nextState = true;
            } else if (rule === 'highlife') {
                if (state && (neighbors < 2 || neighbors > 3)) nextState = false;
                else if (!state && (neighbors === 3 || neighbors === 6)) nextState = true;
            } else if (rule === 'daynight') {
                 if (state && ![3, 4, 6, 7, 8].includes(neighbors)) nextState = false;
                 else if (!state && [3, 6, 7, 8].includes(neighbors)) nextState = true;
            }

            nextGrid[i][j] = nextState;
            if (nextState) activeCells++;
            if (nextState !== state) changes = true;
        }
    }

    if (changes) {
        // Only play sound if things are changing to avoid annoyance
        // Throttling sound to not be overwhelming
        if (Math.random() < 0.3) playSound(activeCells); 
    }
    
    // Swap grids
    // We can't just swap references because nextGrid needs to be the buffer for the NEXT frame
    // But since we overwrite nextGrid completely in the loop, swapping references is actually fine and O(1)
    let temp = grid;
    grid = nextGrid;
    nextGrid = temp;
}

function loop(timestamp) {
    if (!isPlaying) return;

    // Use speed range value directly as "updates per second" roughly
    // Speed range 1-60
    const interval = 1000 / config.speed;
    
    if (timestamp - lastFrameTime > interval) {
        updateGrid();
        drawGrid();
        lastFrameTime = timestamp;
    }
    
    animationId = requestAnimationFrame(loop);
}

function togglePlay() {
    isPlaying = !isPlaying;
    playPauseBtn.textContent = isPlaying ? 'Pause' : 'Play';
    if (isPlaying) {
        initAudio();
        lastFrameTime = performance.now();
        loop(lastFrameTime);
    } else {
        cancelAnimationFrame(animationId);
    }
}

function reset() {
    isPlaying = false;
    playPauseBtn.textContent = 'Play';
    cancelAnimationFrame(animationId);
    initGrid();
    drawGrid();
}

// Event Listeners
playPauseBtn.addEventListener('click', togglePlay);
resetBtn.addEventListener('click', reset);

speedRange.addEventListener('input', (e) => {
    config.speed = parseInt(e.target.value);
});

densityRange.addEventListener('input', (e) => {
    config.density = parseInt(e.target.value) / 100;
    reset(); // Reset to apply new density
});

ruleSelect.addEventListener('change', (e) => {
    rule = e.target.value;
    reset(); // Reset to apply new rule cleanly
});

canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const i = Math.floor(x / config.cellSize);
    const j = Math.floor(y / config.cellSize);
    
    if (i >= 0 && i < cols && j >= 0 && j < rows) {
        grid[i][j] = !grid[i][j];
        drawGrid();
        initAudio();
        playSound(1);
    }
});

window.addEventListener('resize', () => {
    // Debounce resize
    clearTimeout(window.resizeTimer);
    window.resizeTimer = setTimeout(() => {
        resizeCanvas();
    }, 250);
});

// Init
resizeCanvas();
