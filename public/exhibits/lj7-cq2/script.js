const canvas = document.getElementById('grid-canvas');
const ctx = canvas.getContext('2d'); // Removed alpha: false to allow trails
const input = document.getElementById('input-trap');
const statusDiv = document.getElementById('status');

// Configuration
const CELL_SIZE = 5;
let cols, rows;
let grid, nextGrid;
let paused = false;

// Typography
let cursorX = 10;
let cursorY = 10;
const CHAR_WIDTH_CELLS = 6;
const CHAR_HEIGHT_CELLS = 8;
const LINE_HEIGHT_CELLS = 10;

// Font Rasterizer
const fontCanvas = document.createElement('canvas');
const fontCtx = fontCanvas.getContext('2d', { willReadFrequently: true });

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    cols = Math.ceil(canvas.width / CELL_SIZE);
    rows = Math.ceil(canvas.height / CELL_SIZE);
    
    grid = new Uint8Array(cols * rows);
    nextGrid = new Uint8Array(cols * rows);
    
    // Reset cursor
    cursorX = Math.floor(cols * 0.1);
    cursorY = Math.floor(rows * 0.2);

    // Setup font canvas once
    fontCanvas.width = CHAR_WIDTH_CELLS * CELL_SIZE * 2; 
    fontCanvas.height = CHAR_HEIGHT_CELLS * CELL_SIZE * 2;
    fontCtx.font = `bold ${CHAR_HEIGHT_CELLS * CELL_SIZE}px monospace`;
    fontCtx.textBaseline = 'top';
    fontCtx.fillStyle = '#fff';
}

window.addEventListener('resize', resize);
resize();

function getIndex(x, y) {
    return y * cols + x;
}

function countNeighbors(x, y) {
    let sum = 0;
    for (let i = -1; i < 2; i++) {
        for (let j = -1; j < 2; j++) {
            if (i === 0 && j === 0) continue;
            
            let nx = x + i;
            let ny = y + j;
            
            // Wrap
            if (nx < 0) nx = cols - 1;
            else if (nx >= cols) nx = 0;
            
            if (ny < 0) ny = rows - 1;
            else if (ny >= rows) ny = 0;
            
            if (grid[ny * cols + nx] === 1) sum++;
        }
    }
    return sum;
}

function updateSimulation() {
    if (paused) return;

    let active = false;

    // We can optimize by tracking active bounds, but full scan is okay for < 1M cells
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const idx = y * cols + x;
            const state = grid[idx];
            const neighbors = countNeighbors(x, y);

            if (state === 1) {
                if (neighbors < 2 || neighbors > 3) nextGrid[idx] = 0;
                else nextGrid[idx] = 1;
            } else {
                if (neighbors === 3) nextGrid[idx] = 1;
                else nextGrid[idx] = 0;
            }
        }
    }

    // Swap
    const temp = grid;
    grid = nextGrid;
    nextGrid = temp;
}

function draw() {
    // Fade out effect
    ctx.fillStyle = 'rgba(15, 16, 18, 0.25)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.fillStyle = '#4a9eff';
    
    // Begin path for batch drawing rects? No, fillRect is better for batching usually if style matches.
    // Actually, creating a Path2D is fastest for many small rects.
    ctx.beginPath();
    
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            if (grid[y * cols + x] === 1) {
                ctx.rect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE - 1, CELL_SIZE - 1);
            }
        }
    }
    
    ctx.fill();
    
    // Draw cursor
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(cursorX * CELL_SIZE, cursorY * CELL_SIZE, CHAR_WIDTH_CELLS * CELL_SIZE, CHAR_HEIGHT_CELLS * CELL_SIZE);
}

function seedChar(char) {
    fontCtx.clearRect(0, 0, fontCanvas.width, fontCanvas.height);
    fontCtx.fillText(char, 0, 0);
    
    const w = Math.ceil(fontCtx.measureText(char).width);
    const h = CHAR_HEIGHT_CELLS * CELL_SIZE;
    
    if (w === 0) return;

    const data = fontCtx.getImageData(0, 0, w, h).data;
    
    for (let y = 0; y < CHAR_HEIGHT_CELLS; y++) {
        for (let x = 0; x < CHAR_WIDTH_CELLS; x++) {
            // Sample center of anticipated cell
            const sx = Math.floor(x * CELL_SIZE + CELL_SIZE/2);
            const sy = Math.floor(y * CELL_SIZE + CELL_SIZE/2);
            
            if (sx < w && sy < h) {
                const alpha = data[(sy * w + sx) * 4 + 3]; // Alpha channel
                if (alpha > 100) {
                    const gx = (cursorX + x) % cols;
                    const gy = (cursorY + y) % rows;
                    grid[gy * cols + gx] = 1;
                }
            }
        }
    }
    
    cursorX += CHAR_WIDTH_CELLS + 1;
    if (cursorX > cols - CHAR_WIDTH_CELLS) {
        cursorX = Math.floor(cols * 0.1);
        cursorY = (cursorY + LINE_HEIGHT_CELLS) % rows;
    }
}

// Input
input.addEventListener('input', (e) => {
    if (e.inputType === 'insertText' && e.data) {
        for (const char of e.data) seedChar(char);
    } else if (e.inputType === 'insertLineBreak') {
        cursorX = Math.floor(cols * 0.1);
        cursorY = (cursorY + LINE_HEIGHT_CELLS) % rows;
    } else if (e.inputType === 'deleteContentBackward') {
        // Just move cursor back, don't clear (let life persist)
         cursorX = Math.max(0, cursorX - (CHAR_WIDTH_CELLS + 1));
    }
});

// Focus trap
document.addEventListener('click', () => input.focus());
input.focus();

// Loop
let lastTime = 0;
const fps = 15;
const interval = 1000 / fps;

function loop(time) {
    requestAnimationFrame(loop);
    
    const delta = time - lastTime;
    if (delta > interval) {
        lastTime = time - (delta % interval);
        updateSimulation();
        draw();
    }
}

requestAnimationFrame(loop);
