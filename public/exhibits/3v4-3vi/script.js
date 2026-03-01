const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const resetButton = document.getElementById('reset');
const pauseButton = document.getElementById('pause');
const ruleSelect = document.getElementById('rule');

let width, height;
let cellSize = 5;
let grid = [];
let nextGrid = [];
let cols, rows;
let animationId;
let isPaused = false;

const rules = {
    conway: { born: [3], survive: [2, 3] },
    highlife: { born: [3, 6], survive: [2, 3] },
    daynight: { born: [3, 6, 7, 8], survive: [3, 4, 6, 7, 8] }
};

let currentRule = rules.conway;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    cols = Math.ceil(width / cellSize);
    rows = Math.ceil(height / cellSize);
    initGrid();
}

function initGrid() {
    grid = new Uint8Array(cols * rows);
    nextGrid = new Uint8Array(cols * rows);
    randomize();
}

function randomize() {
    for (let i = 0; i < grid.length; i++) {
        grid[i] = Math.random() > 0.85 ? 1 : 0;
    }
}

function getIndex(x, y) {
    return y * cols + x;
}

function countNeighbors(x, y) {
    let sum = 0;
    for (let i = -1; i < 2; i++) {
        for (let j = -1; j < 2; j++) {
            if (i === 0 && j === 0) continue;
            let col = (x + i + cols) % cols;
            let row = (y + j + rows) % rows;
            sum += grid[getIndex(col, row)];
        }
    }
    return sum;
}

function update() {
    if (isPaused) return;

    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const idx = getIndex(x, y);
            const neighbors = countNeighbors(x, y);
            const state = grid[idx];
            
            if (state === 1 && currentRule.survive.includes(neighbors)) {
                nextGrid[idx] = 1;
            } else if (state === 0 && currentRule.born.includes(neighbors)) {
                nextGrid[idx] = 1;
            } else {
                nextGrid[idx] = 0;
            }
        }
    }

    // Swap grids
    let temp = grid;
    grid = nextGrid;
    nextGrid = temp;
}

function draw() {
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#0f0';
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            if (grid[getIndex(x, y)] === 1) {
                ctx.fillRect(x * cellSize, y * cellSize, cellSize - 1, cellSize - 1);
            }
        }
    }
}

function loop() {
    update();
    draw();
    animationId = requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);

resetButton.addEventListener('click', () => {
    randomize();
});

pauseButton.addEventListener('click', () => {
    isPaused = !isPaused;
    pauseButton.textContent = isPaused ? 'Resume' : 'Pause';
});

ruleSelect.addEventListener('change', (e) => {
    currentRule = rules[e.target.value];
    randomize();
});

// Interaction
let isDrawing = false;
canvas.addEventListener('mousedown', () => isDrawing = true);
canvas.addEventListener('mouseup', () => isDrawing = false);
canvas.addEventListener('mousemove', (e) => {
    if (!isDrawing) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / cellSize);
    const y = Math.floor((e.clientY - rect.top) / cellSize);
    if (x >= 0 && x < cols && y >= 0 && y < rows) {
        grid[getIndex(x, y)] = 1;
        draw(); // Immediate feedback
    }
});

resize();
loop();
