/**
 * Primordial Automata
 * A generative life simulation where colors evolve through inheritance and mutation.
 * Inspired by Conway's Game of Life but with genetic drift.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const generationSpan = document.getElementById('generation');
const populationSpan = document.getElementById('population');

// Simulation settings
const cellSize = 4;
let cols, rows;
let grid = [];
let nextGrid = [];
let generation = 0;
let population = 0;
let isRunning = true;

// Grid cell class
class Cell {
    constructor(alive = false, hue = 0) {
        this.alive = alive;
        this.hue = hue;
        this.nextAlive = alive;
        this.nextHue = hue;
    }
}

function init() {
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', handleKeyDown);
    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('mousemove', handleMouseMove);

    resize();
    reset();
    requestAnimationFrame(loop);
}

function resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    
    cols = Math.floor(canvas.width / (cellSize * dpr));
    rows = Math.floor(canvas.height / (cellSize * dpr));
    
    // Maintain grid state during resize if possible, or reset
    reset();
}

function reset() {
    grid = [];
    nextGrid = [];
    generation = 0;
    population = 0;
    
    for (let i = 0; i < cols; i++) {
        grid[i] = [];
        nextGrid[i] = [];
        for (let j = 0; j < rows; j++) {
            // Start with some random life
            const alive = Math.random() > 0.9;
            const hue = Math.random() * 360;
            grid[i][j] = new Cell(alive, hue);
            nextGrid[i][j] = new Cell(false, 0);
            if (alive) population++;
        }
    }
    
    updateStats();
}

function handleKeyDown(e) {
    if (e.code === 'Space') {
        reset();
    }
}

function handleMouseDown(e) {
    seedAt(e.clientX, e.clientY);
}

function handleMouseMove(e) {
    if (e.buttons === 1) {
        seedAt(e.clientX, e.clientY);
    }
}

function seedAt(x, y) {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const col = Math.floor((x - rect.left) * dpr / (cellSize * dpr));
    const row = Math.floor((y - rect.top) * dpr / (cellSize * dpr));
    
    if (col >= 0 && col < cols && row >= 0 && row < rows) {
        const cell = grid[col][row];
        if (!cell.alive) {
            cell.alive = true;
            cell.hue = Math.random() * 360;
            population++;
            updateStats();
        }
    }
}

function update() {
    let nextPopulation = 0;
    
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const cell = grid[i][j];
            const neighbors = getNeighbors(i, j);
            const liveNeighbors = neighbors.filter(n => n.alive);
            const numLive = liveNeighbors.length;
            
            if (cell.alive) {
                if (numLive < 2 || numLive > 3) {
                    nextGrid[i][j].alive = false;
                } else {
                    nextGrid[i][j].alive = true;
                    nextGrid[i][j].hue = cell.hue; // Maintain color
                }
            } else {
                if (numLive === 3) {
                    nextGrid[i][j].alive = true;
                    // Inherit color with mutation
                    // Average hue of parents with small drift
                    let avgHue = liveNeighbors.reduce((acc, n) => acc + n.hue, 0) / 3;
                    avgHue += (Math.random() - 0.5) * 10; // Mutation
                    nextGrid[i][j].hue = (avgHue + 360) % 360;
                } else {
                    nextGrid[i][j].alive = false;
                }
            }
            
            if (nextGrid[i][j].alive) nextPopulation++;
        }
    }
    
    // Swap grids
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j].alive = nextGrid[i][j].alive;
            grid[i][j].hue = nextGrid[i][j].hue;
        }
    }
    
    generation++;
    population = nextPopulation;
    updateStats();
}

function getNeighbors(x, y) {
    const neighbors = [];
    for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
            if (i === 0 && j === 0) continue;
            
            // Toroidal wrap
            const nx = (x + i + cols) % cols;
            const ny = (y + j + rows) % rows;
            neighbors.push(grid[nx][ny]);
        }
    }
    return neighbors;
}

function updateStats() {
    generationSpan.innerText = `Gen: ${generation}`;
    populationSpan.innerText = `Pop: ${population}`;
}

function draw() {
    const dpr = window.devicePixelRatio || 1;
    const actualCellSize = cellSize * dpr;
    
    ctx.fillStyle = '#050510'; // Matching bg-color
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const cell = grid[i][j];
            if (cell.alive) {
                // Luminous color scheme
                ctx.fillStyle = `hsl(${cell.hue}, 70%, 50%)`;
                ctx.fillRect(i * actualCellSize, j * actualCellSize, actualCellSize - 1, actualCellSize - 1);
            }
        }
    }
}

let lastUpdate = 0;
const frameRate = 15; // Slow down for better observation

function loop(timestamp) {
    if (isRunning) {
        if (timestamp - lastUpdate > 1000 / frameRate) {
            update();
            lastUpdate = timestamp;
        }
    }
    draw();
    requestAnimationFrame(loop);
}

// Start simulation
init();
