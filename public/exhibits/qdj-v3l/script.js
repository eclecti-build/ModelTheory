const canvas = document.getElementById('lifeCanvas');
const ctx = canvas.getContext('2d');

let width, height;
let cols, rows;
const resolution = 8;
let grid = [];
let drawing = false;

// Colors based on age
const colors = [
    '#201530', // Dead (not actually used since dead is not drawn)
    '#00ffcc', // Age 1
    '#00ccff', // Age 2
    '#0066ff', // Age 3
    '#6600ff', // Age 4
    '#cc00ff', // Age 5
    '#ff00cc', // Age 6+
];

function init() {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    
    canvas.addEventListener('mousedown', startDrawing);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', stopDrawing);
    canvas.addEventListener('mouseleave', stopDrawing);
    canvas.addEventListener('touchstart', handleTouch, {passive: false});
    canvas.addEventListener('touchmove', handleTouch, {passive: false});
    canvas.addEventListener('touchend', stopDrawing);

    document.getElementById('clearBtn').addEventListener('click', clearGrid);
    document.getElementById('randomizeBtn').addEventListener('click', randomizeGrid);

    randomizeGrid();
    requestAnimationFrame(update);
}

function resizeCanvas() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    
    const newCols = Math.ceil(width / resolution);
    const newRows = Math.ceil(height / resolution);
    
    const newGrid = createGrid(newCols, newRows);
    
    // Copy old grid if it exists
    if (grid.length > 0) {
        for (let i = 0; i < Math.min(cols, newCols); i++) {
            for (let j = 0; j < Math.min(rows, newRows); j++) {
                newGrid[i][j] = grid[i][j];
            }
        }
    }
    
    cols = newCols;
    rows = newRows;
    grid = newGrid;
}

function createGrid(c, r) {
    return new Array(c).fill(null).map(() => new Array(r).fill(0));
}

function randomizeGrid() {
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j] = Math.random() > 0.85 ? 1 : 0;
        }
    }
}

function clearGrid() {
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j] = 0;
        }
    }
}

function startDrawing(e) {
    drawing = true;
    draw(e);
}

function stopDrawing() {
    drawing = false;
}

function draw(e) {
    if (!drawing) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const col = Math.floor(x / resolution);
    const row = Math.floor(y / resolution);
    
    // Draw a small brush
    const brushSize = 2;
    for (let i = -brushSize; i <= brushSize; i++) {
        for (let j = -brushSize; j <= brushSize; j++) {
            const c = col + i;
            const r = row + j;
            if (c >= 0 && c < cols && r >= 0 && r < rows) {
                if (Math.random() > 0.3) {
                    grid[c][r] = 1;
                }
            }
        }
    }
}

function handleTouch(e) {
    e.preventDefault();
    if (e.touches.length > 0) {
        drawing = true;
        const touch = e.touches[0];
        draw({ clientX: touch.clientX, clientY: touch.clientY });
    }
}

let lastTime = 0;
const fps = 20;
const interval = 1000 / fps;

function update(time) {
    requestAnimationFrame(update);
    
    if (time - lastTime < interval) return;
    lastTime = time;

    const nextGrid = createGrid(cols, rows);

    // Render current and compute next
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const age = grid[i][j];
            
            if (age > 0) {
                ctx.fillStyle = colors[Math.min(age, colors.length - 1)];
                ctx.fillRect(i * resolution, j * resolution, resolution - 1, resolution - 1);
            }

            // Compute next state
            const neighbors = countNeighbors(grid, i, j);
            
            if (age > 0 && (neighbors === 2 || neighbors === 3)) {
                nextGrid[i][j] = age + 1; // Survive and age
            } else if (age === 0 && neighbors === 3) {
                nextGrid[i][j] = 1; // Born
            } else {
                nextGrid[i][j] = 0; // Die
            }
        }
    }
    
    grid = nextGrid;
}

function countNeighbors(g, x, y) {
    let sum = 0;
    for (let i = -1; i < 2; i++) {
        for (let j = -1; j < 2; j++) {
            if (i === 0 && j === 0) continue;
            
            // Wrap around
            const col = (x + i + cols) % cols;
            const row = (y + j + rows) % rows;
            
            if (g[col][row] > 0) sum++;
        }
    }
    return sum;
}

init();