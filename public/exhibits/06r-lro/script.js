const canvas = document.getElementById('dish');
const ctx = canvas.getContext('2d');

let width, height;
let cols, rows;
const resolution = 8;
let grid = [];
let nextGrid = [];
let playing = true;
let speed = 30;
let lastTime = 0;
let isDrawing = false;

// UI Elements
const btnPlay = document.getElementById('btn-play');
const btnClear = document.getElementById('btn-clear');
const btnRandom = document.getElementById('btn-random');
const speedSlider = document.getElementById('speed');

// Colors
const colors = [
    '#0f172a', // 0: dead
    '#38bdf8', // 1: newborn
    '#818cf8', // 2: young
    '#c084fc', // 3: adult
    '#f472b6', // 4: old
    '#fb7185'  // 5: dying
];

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Initial random state
    randomize();

    // Controls
    btnPlay.addEventListener('click', togglePlay);
    btnClear.addEventListener('click', clear);
    btnRandom.addEventListener('click', randomize);
    speedSlider.addEventListener('input', (e) => {
        speed = parseInt(e.target.value);
    });

    // Drawing interaction
    canvas.addEventListener('mousedown', startDrawing);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', stopDrawing);
    canvas.addEventListener('mouseleave', stopDrawing);
    
    // Touch support
    canvas.addEventListener('touchstart', handleTouch, {passive: false});
    canvas.addEventListener('touchmove', handleTouch, {passive: false});
    canvas.addEventListener('touchend', stopDrawing);

    requestAnimationFrame(update);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    const newCols = Math.ceil(width / resolution);
    const newRows = Math.ceil(height / resolution);
    
    let newGrid = make2DArray(newCols, newRows);
    let newNextGrid = make2DArray(newCols, newRows);
    
    // Copy old data if exists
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
    nextGrid = newNextGrid;
    
    if (!playing) {
        render();
    }
}

function make2DArray(c, r) {
    let arr = new Array(c);
    for (let i = 0; i < arr.length; i++) {
        arr[i] = new Array(r).fill(0);
    }
    return arr;
}

function randomize() {
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j] = Math.random() > 0.85 ? 1 : 0;
        }
    }
    if (!playing) render();
}

function clear() {
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j] = 0;
        }
    }
    if (!playing) render();
}

function togglePlay() {
    playing = !playing;
    btnPlay.textContent = playing ? 'Pause' : 'Play';
    if (playing) {
        btnPlay.style.background = 'var(--accent)';
        btnPlay.style.color = '#0f172a';
    } else {
        btnPlay.style.background = 'var(--border)';
        btnPlay.style.color = 'var(--text-primary)';
    }
}

function startDrawing(e) {
    isDrawing = true;
    draw(e);
}

function stopDrawing() {
    isDrawing = false;
}

function draw(e) {
    if (!isDrawing) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const col = Math.floor(x / resolution);
    const row = Math.floor(y / resolution);
    
    // Draw a small brush instead of single pixel
    const brushSize = 2;
    for (let i = -brushSize; i <= brushSize; i++) {
        for (let j = -brushSize; j <= brushSize; j++) {
            if (i*i + j*j <= brushSize*brushSize) {
                const c = col + i;
                const r = row + j;
                if (c >= 0 && c < cols && r >= 0 && r < rows) {
                    if (Math.random() > 0.3) { // Make brush slightly scattered
                        grid[c][r] = 1;
                    }
                }
            }
        }
    }
    
    if (!playing) render();
}

function handleTouch(e) {
    e.preventDefault();
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent(
        e.type === 'touchstart' ? 'mousedown' : 'mousemove',
        {
            clientX: touch.clientX,
            clientY: touch.clientY
        }
    );
    if (e.type === 'touchstart') {
        startDrawing(mouseEvent);
    } else {
        draw(mouseEvent);
    }
}

function countNeighbors(grid, x, y) {
    let sum = 0;
    for (let i = -1; i < 2; i++) {
        for (let j = -1; j < 2; j++) {
            let col = (x + i + cols) % cols;
            let row = (y + j + rows) % rows;
            // Only count if cell is alive (any state > 0)
            sum += grid[col][row] > 0 ? 1 : 0;
        }
    }
    sum -= grid[x][y] > 0 ? 1 : 0;
    return sum;
}

function computeNextGen() {
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            let state = grid[i][j];
            let neighbors = countNeighbors(grid, i, j);

            if (state === 0 && neighbors === 3) {
                nextGrid[i][j] = 1; // born
            } else if (state > 0 && (neighbors < 2 || neighbors > 3)) {
                nextGrid[i][j] = 0; // die
            } else if (state > 0) {
                nextGrid[i][j] = Math.min(state + 1, colors.length - 1); // age
            } else {
                nextGrid[i][j] = 0; // stay dead
            }
        }
    }

    // Swap grids
    let temp = grid;
    grid = nextGrid;
    nextGrid = temp;
}

function render() {
    ctx.fillStyle = colors[0];
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            let state = grid[i][j];
            if (state > 0) {
                ctx.fillStyle = colors[state];
                ctx.fillRect(i * resolution, j * resolution, resolution - 1, resolution - 1);
            }
        }
    }
}

function update(time) {
    requestAnimationFrame(update);
    
    if (!playing) return;
    
    // FPS control based on speed slider
    const fps = speed;
    const interval = 1000 / fps;
    const delta = time - lastTime;
    
    if (delta > interval) {
        lastTime = time - (delta % interval);
        computeNextGen();
        render();
    }
}

init();
