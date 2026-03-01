const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let grid = [];
let nextGrid = [];
let cols, rows;
const cellSize = 10;
let isPaused = false;
let animationId;

// Audio context
const AudioContext = window.AudioContext || window.webkitAudioContext;
let audioCtx;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new AudioContext();
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    cols = Math.ceil(width / cellSize);
    rows = Math.ceil(height / cellSize);
    
    // Initialize grid if not already valid
    if (grid.length !== cols || grid[0].length !== rows) {
        grid = new Array(cols).fill(0).map(() => new Array(rows).fill(0));
        nextGrid = new Array(cols).fill(0).map(() => new Array(rows).fill(0));
        seed();
    }
}

function seed() {
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j] = Math.random() > 0.85 ? 1 : 0;
        }
    }
}

function draw() {
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#4a90e2';
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            if (grid[i][j]) {
                ctx.fillRect(i * cellSize, j * cellSize, cellSize - 1, cellSize - 1);
            }
        }
    }
}

function update() {
    if (isPaused) return;

    let activeCount = 0;

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const state = grid[i][j];
            const neighbors = countNeighbors(grid, i, j);

            if (state === 0 && neighbors === 3) {
                nextGrid[i][j] = 1;
            } else if (state === 1 && (neighbors < 2 || neighbors > 3)) {
                nextGrid[i][j] = 0;
            } else {
                nextGrid[i][j] = state;
            }

            if (nextGrid[i][j]) activeCount++;
        }
    }

    // Swap grids
    [grid, nextGrid] = [nextGrid, grid];

    if (activeCount > 0 && audioCtx) {
        playTone(activeCount);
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

function playTone(activeCount) {
    if (Math.random() > 0.1) return; // Don't play every frame

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    // Map active count to frequency
    const freq = 200 + (activeCount % 50) * 10;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.type = 'sine';

    gainNode.gain.setValueAtTime(0.01, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);

    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.5);
}

function loop() {
    update();
    draw();
    animationId = requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);
window.addEventListener('mousedown', () => {
    initAudio();
    seed();
});
window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        isPaused = !isPaused;
    }
});

resize();
loop();
