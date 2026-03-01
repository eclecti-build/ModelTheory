const canvas = document.getElementById('gridCanvas');
const ctx = canvas.getContext('2d');
const playPauseBtn = document.getElementById('playPause');
const clearBtn = document.getElementById('clear');
const randomizeBtn = document.getElementById('randomize');
const speedInput = document.getElementById('speed');
const volumeInput = document.getElementById('volume');

let cellSize = 20;
let rows, cols;
let grid = [];
let nextGrid = [];
let isPlaying = false;
let animationId;
let lastFrameTime = 0;
let interval = 100;

// Audio context
const AudioContext = window.AudioContext || window.webkitAudioContext;
let audioCtx;
let masterGain;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new AudioContext();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = volumeInput.value;
        masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function resize() {
    canvas.width = canvas.parentElement.clientWidth;
    canvas.height = canvas.parentElement.clientHeight - document.getElementById('controls').offsetHeight;
    
    // Adjust cell size based on screen size, but keep it reasonable
    cellSize = Math.max(10, Math.min(25, Math.floor(Math.min(canvas.width, canvas.height) / 30)));

    cols = Math.ceil(canvas.width / cellSize);
    rows = Math.ceil(canvas.height / cellSize);
    
    // Resizing clears grid, maybe we can preserve it later if needed
    // For now, simple resize
    createGrid();
    draw();
}

function createGrid() {
    grid = new Array(cols).fill(null).map(() => new Array(rows).fill(0));
    nextGrid = new Array(cols).fill(null).map(() => new Array(rows).fill(0));
}

function draw() {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            if (grid[i][j]) {
                // Hue based on position
                const hue = (i / cols) * 360;
                ctx.fillStyle = `hsl(${hue}, 70%, 50%)`;
                ctx.fillRect(i * cellSize, j * cellSize, cellSize - 1, cellSize - 1);
            } else {
                ctx.strokeStyle = '#222';
                ctx.strokeRect(i * cellSize, j * cellSize, cellSize, cellSize);
            }
        }
    }
}

function countNeighbors(grid, x, y) {
    let sum = 0;
    for (let i = -1; i < 2; i++) {
        for (let j = -1; j < 2; j++) {
            let col = (x + i + cols) % cols;
            let row = (y + j + rows) % rows;
            sum += grid[col][row];
        }
    }
    sum -= grid[x][y];
    return sum;
}

function update() {
    let changes = false;
    let activeCount = 0;
    let activeXSum = 0;
    let activeYSum = 0;

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            let state = grid[i][j];
            let neighbors = countNeighbors(grid, i, j);

            if (state == 0 && neighbors == 3) {
                nextGrid[i][j] = 1;
                changes = true;
            } else if (state == 1 && (neighbors < 2 || neighbors > 3)) {
                nextGrid[i][j] = 0;
                changes = true;
            } else {
                nextGrid[i][j] = state;
            }

            if (nextGrid[i][j] === 1) {
                activeCount++;
                activeXSum += i;
                activeYSum += j;
            }
        }
    }

    let temp = grid;
    grid = nextGrid;
    nextGrid = temp;

    if (changes) {
        playSounds(activeCount, activeXSum, activeYSum);
    }
}

function playSounds(activeCount, xSum, ySum) {
    if (!audioCtx || activeCount === 0) return;

    const avgX = xSum / activeCount;
    const avgY = ySum / activeCount;

    // Determine frequencies based on "center of mass" of activity
    // X controls pitch, Y controls modulation or harmony
    const baseFreq = 100 + (avgX / cols) * 800; 
    const detune = (avgY / rows) * 100;

    // Use a few oscillators for a chord-like structure
    const notes = [1, 1.25, 1.5]; // Major triad ratios
    
    notes.forEach((ratio, index) => {
        // Probability to play each note based on density
        if (Math.random() > 0.5) return;

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        osc.type = index % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = baseFreq * ratio;
        osc.detune.value = (Math.random() - 0.5) * detune;

        gain.gain.setValueAtTime(0, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0.1 / notes.length, audioCtx.currentTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);

        osc.connect(gain);
        gain.connect(masterGain);

        osc.start();
        osc.stop(audioCtx.currentTime + 0.3);
    });
}

function loop(timestamp) {
    if (!isPlaying) return;

    if (timestamp - lastFrameTime > interval) {
        update();
        draw();
        lastFrameTime = timestamp;
    }
    animationId = requestAnimationFrame(loop);
}

function togglePlay() {
    isPlaying = !isPlaying;
    playPauseBtn.textContent = isPlaying ? 'Pause' : 'Play';
    if (isPlaying) {
        initAudio();
        loop(0);
    } else {
        cancelAnimationFrame(animationId);
    }
}

function randomize() {
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j] = Math.random() > 0.85 ? 1 : 0;
        }
    }
    draw();
}

function clear() {
    grid = grid.map(col => col.fill(0));
    draw();
    if (isPlaying) togglePlay();
}

// Interaction
let isDrawing = false;

function getCellFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX || e.touches[0].clientX) - rect.left;
    const y = (e.clientY || e.touches[0].clientY) - rect.top;
    const col = Math.floor(x / cellSize);
    const row = Math.floor(y / cellSize);
    return { col, row };
}

function handleInput(e) {
    initAudio(); // Ensure audio starts on interaction
    const { col, row } = getCellFromEvent(e);
    if (col >= 0 && col < cols && row >= 0 && row < rows) {
        grid[col][row] = 1;
        draw();
        
        // Immediate feedback sound
        if (audioCtx) {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.frequency.value = 440 + (col/cols) * 440;
            gain.gain.value = 0.1;
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.1);
            osc.connect(gain);
            gain.connect(masterGain);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.1);
        }
    }
}

canvas.addEventListener('mousedown', (e) => {
    isDrawing = true;
    handleInput(e);
});
canvas.addEventListener('mousemove', (e) => {
    if (isDrawing) handleInput(e);
});
canvas.addEventListener('mouseup', () => isDrawing = false);
canvas.addEventListener('mouseleave', () => isDrawing = false);

canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    isDrawing = true;
    handleInput(e);
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (isDrawing) handleInput(e);
}, { passive: false });
canvas.addEventListener('touchend', () => isDrawing = false);

playPauseBtn.addEventListener('click', togglePlay);
randomizeBtn.addEventListener('click', randomize);
clearBtn.addEventListener('click', clear);

speedInput.addEventListener('input', (e) => {
    interval = parseInt(e.target.value);
});

volumeInput.addEventListener('input', (e) => {
    if (masterGain) {
        masterGain.gain.value = parseFloat(e.target.value);
    }
});

window.addEventListener('resize', resize);

// Init
resize();
randomize();
draw();
