const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const CELL_SIZE = 8;
const DECAY = 0.95;
let cols, rows;
let grid, nextGrid;
let trails;
let isPaused = false;
let isDragging = false;

// Buttons
const btnClear = document.getElementById('btn-clear');
const btnRandom = document.getElementById('btn-random');
const btnPause = document.getElementById('btn-pause');

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Interactions
    canvas.addEventListener('mousedown', startDraw);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', stopDraw);
    canvas.addEventListener('mouseleave', stopDraw);
    
    // Touch support
    canvas.addEventListener('touchstart', e => { e.preventDefault(); startDraw(e.touches[0]); }, { passive: false });
    canvas.addEventListener('touchmove', e => { e.preventDefault(); draw(e.touches[0]); }, { passive: false });
    canvas.addEventListener('touchend', stopDraw);
    
    // Controls
    btnClear.addEventListener('click', clearGrid);
    btnRandom.addEventListener('click', randomize);
    btnPause.addEventListener('click', togglePause);
    
    randomize();
    requestAnimationFrame(update);
}

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    const newCols = Math.floor(canvas.width / CELL_SIZE) + 1;
    const newRows = Math.floor(canvas.height / CELL_SIZE) + 1;
    
    const newGrid = create2DArray(newCols, newRows);
    const newTrails = create2DArray(newCols, newRows, 0);
    
    if (grid) {
        // Copy old data
        for (let x = 0; x < Math.min(cols, newCols); x++) {
            for (let y = 0; y < Math.min(rows, newRows); y++) {
                newGrid[x][y] = grid[x][y];
                newTrails[x][y] = trails[x][y];
            }
        }
    }
    
    cols = newCols;
    rows = newRows;
    grid = newGrid;
    nextGrid = create2DArray(cols, rows);
    trails = newTrails;
}

function create2DArray(cols, rows, initVal = 0) {
    let arr = new Array(cols);
    for (let i = 0; i < arr.length; i++) {
        arr[i] = new Array(rows).fill(initVal);
    }
    return arr;
}

function randomize() {
    for (let x = 0; x < cols; x++) {
        for (let y = 0; y < rows; y++) {
            grid[x][y] = Math.random() > 0.8 ? 1 : 0;
            trails[x][y] = 0;
        }
    }
}

function clearGrid() {
    for (let x = 0; x < cols; x++) {
        for (let y = 0; y < rows; y++) {
            grid[x][y] = 0;
            trails[x][y] = 0;
        }
    }
}

function togglePause() {
    isPaused = !isPaused;
    btnPause.innerText = isPaused ? 'Resume' : 'Pause';
}

function startDraw(e) {
    isDragging = true;
    draw(e);
}

function stopDraw() {
    isDragging = false;
}

function draw(e) {
    if (!isDragging) return;
    
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    const gridX = Math.floor(mouseX / CELL_SIZE);
    const gridY = Math.floor(mouseY / CELL_SIZE);
    
    // Draw a small circle of cells
    const brushSize = 2;
    for (let dx = -brushSize; dx <= brushSize; dx++) {
        for (let dy = -brushSize; dy <= brushSize; dy++) {
            const tx = gridX + dx;
            const ty = gridY + dy;
            
            if (tx >= 0 && tx < cols && ty >= 0 && ty < rows && (dx*dx + dy*dy <= brushSize*brushSize)) {
                grid[tx][ty] = 1;
                trails[tx][ty] = 1; // Instant glow
            }
        }
    }
}

function updateLogic() {
    for (let x = 0; x < cols; x++) {
        for (let y = 0; y < rows; y++) {
            let neighbors = 0;
            
            // Count neighbors
            for (let i = -1; i <= 1; i++) {
                for (let j = -1; j <= 1; j++) {
                    if (i === 0 && j === 0) continue;
                    
                    const nx = (x + i + cols) % cols; // Wrap around
                    const ny = (y + j + rows) % rows; // Wrap around
                    
                    neighbors += grid[nx][ny];
                }
            }
            
            // Rules
            let state = grid[x][y];
            if (state === 0 && neighbors === 3) {
                nextGrid[x][y] = 1;
                trails[x][y] = 1;
            } else if (state === 1 && (neighbors < 2 || neighbors > 3)) {
                nextGrid[x][y] = 0;
            } else {
                nextGrid[x][y] = state;
            }
            
            // Decay trails
            if (nextGrid[x][y] === 0) {
                trails[x][y] *= DECAY;
            } else {
                trails[x][y] = 1;
            }
        }
    }
    
    // Swap grids
    let temp = grid;
    grid = nextGrid;
    nextGrid = temp;
}

function render() {
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    for (let x = 0; x < cols; x++) {
        for (let y = 0; y < rows; y++) {
            if (grid[x][y] === 1) {
                ctx.fillStyle = '#fff';
                ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE - 1, CELL_SIZE - 1);
            } else if (trails[x][y] > 0.05) {
                // Neon blue/purple trail
                const intensity = trails[x][y];
                const r = Math.floor(100 * intensity);
                const g = Math.floor(150 * intensity);
                const b = Math.floor(255 * intensity);
                ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
                ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE - 1, CELL_SIZE - 1);
            }
        }
    }
}

let lastTime = 0;
const fps = 20; // 20 updates per second
const interval = 1000 / fps;

function update(time) {
    if (!isPaused && time - lastTime > interval) {
        updateLogic();
        lastTime = time;
    }
    
    render();
    requestAnimationFrame(update);
}

init();
