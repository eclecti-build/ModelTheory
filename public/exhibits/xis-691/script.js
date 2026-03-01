const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });

// Configuration
const GRID_SIZE = 16; // Size of each micro-model (16x16 cells)
const INDEX_COLS = 32; // Number of models horizontally in background
const INDEX_ROWS = 18; // Number of models vertically
const LIMIT_SCALE = 20; // Scale multiplier for the central Limit Model

let width, height;
let indexModels = []; // Array of arrays (flattened 2D grids)
let limitModel = new Array(GRID_SIZE * GRID_SIZE).fill(0);
let mouseX = 0, mouseY = 0, isMouseDown = false;

// Cell states: 0 (dead), 1 (alive)
// Rule: Simple Life-like or just noise + consensus
// We use a custom "Glitch Life" rule for visual interest
// B3/S23 (Conway)

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    initIndexSet();
}

function initIndexSet() {
    indexModels = [];
    const totalModels = INDEX_COLS * INDEX_ROWS;
    for (let m = 0; m < totalModels; m++) {
        const grid = new Uint8Array(GRID_SIZE * GRID_SIZE);
        // Random initialization
        for (let i = 0; i < grid.length; i++) {
            grid[i] = Math.random() > 0.5 ? 1 : 0;
        }
        indexModels.push(grid);
    }
}

function getCell(grid, x, y) {
    if (x < 0 || x >= GRID_SIZE || y < 0 || y >= GRID_SIZE) return 0;
    return grid[y * GRID_SIZE + x];
}

function updateModel(grid) {
    const next = new Uint8Array(GRID_SIZE * GRID_SIZE);
    for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
            let neighbors = 0;
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    neighbors += getCell(grid, x + dx, y + dy);
                }
            }
            const state = getCell(grid, x, y);
            // Conway's Game of Life Rules
            if (state === 1 && (neighbors === 2 || neighbors === 3)) {
                next[y * GRID_SIZE + x] = 1;
            } else if (state === 0 && neighbors === 3) {
                next[y * GRID_SIZE + x] = 1;
            } else {
                next[y * GRID_SIZE + x] = 0;
            }
            
            // Random mutation (entropy)
            if (Math.random() < 0.001) next[y * GRID_SIZE + x] = 1 - next[y * GRID_SIZE + x];
        }
    }
    return next;
}

function update() {
    // 1. Update all index models
    for (let m = 0; m < indexModels.length; m++) {
        indexModels[m] = updateModel(indexModels[m]);
    }

    // 2. Interaction: Perturb models near mouse
    if (isMouseDown) {
        const cellW = width / INDEX_COLS;
        const cellH = height / INDEX_ROWS;
        const mCol = Math.floor(mouseX / cellW);
        const mRow = Math.floor(mouseY / cellH);
        
        // Affect a radius of models
        const radius = 2;
        for (let r = -radius; r <= radius; r++) {
            for (let c = -radius; c <= radius; c++) {
                const targetRow = mRow + r;
                const targetCol = mCol + c;
                if (targetRow >= 0 && targetRow < INDEX_ROWS && targetCol >= 0 && targetCol < INDEX_COLS) {
                    const idx = targetRow * INDEX_COLS + targetCol;
                    // Invert random cells in this model
                    const grid = indexModels[idx];
                    for(let k=0; k<10; k++) {
                        const cellIdx = Math.floor(Math.random() * grid.length);
                        grid[cellIdx] = 1 - grid[cellIdx];
                    }
                }
            }
        }
    }

    // 3. Compute Ultraproduct (Limit Model)
    // The Limit State of cell (x,y) is 1 if > 50% of index models have (x,y) as 1
    // This is a simplified "Filter"
    for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
        let sum = 0;
        for (let m = 0; m < indexModels.length; m++) {
            sum += indexModels[m][i];
        }
        // Threshold voting
        limitModel[i] = (sum / indexModels.length) > 0.5 ? 1 : 0;
    }
}

function draw() {
    // Clear Background
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, width, height);

    // 1. Draw Index Set (Background)
    const cellW = width / INDEX_COLS; // Width of one model
    const cellH = height / INDEX_ROWS; // Height of one model
    const pixelW = cellW / GRID_SIZE; // Width of one cell in a model
    const pixelH = cellH / GRID_SIZE;

    for (let r = 0; r < INDEX_ROWS; r++) {
        for (let c = 0; c < INDEX_COLS; c++) {
            const idx = r * INDEX_COLS + c;
            const grid = indexModels[idx];
            const offsetX = c * cellW;
            const offsetY = r * cellH;

            ctx.fillStyle = 'rgba(0, 128, 128, 0.15)'; // Faint Teal
            
            for (let y = 0; y < GRID_SIZE; y++) {
                for (let x = 0; x < GRID_SIZE; x++) {
                    if (getCell(grid, x, y)) {
                        ctx.fillRect(offsetX + x * pixelW, offsetY + y * pixelH, pixelW, pixelH); // Draw only live cells
                    }
                }
            }
        }
    }

    // 2. Draw Limit Model (Foreground)
    // Centered, Large
    const limitSize = Math.min(width, height) * 0.5;
    const limitX = (width - limitSize) / 2;
    const limitY = (height - limitSize) / 2;
    const limitPixelSize = limitSize / GRID_SIZE;

    // Glow effect
    ctx.shadowBlur = 20;
    ctx.shadowColor = 'rgba(255, 215, 0, 0.5)';

    for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
            if (getCell(limitModel, x, y)) {
                ctx.fillStyle = '#FFD700'; // Gold
                ctx.fillRect(limitX + x * limitPixelSize, limitY + y * limitPixelSize, limitPixelSize - 1, limitPixelSize - 1);
            } else {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.05)'; // Faint ghost for dead cells
                ctx.fillRect(limitX + x * limitPixelSize, limitY + y * limitPixelSize, limitPixelSize - 1, limitPixelSize - 1);
            }
        }
    }
    
    // Reset shadow
    ctx.shadowBlur = 0;

    // Border for Limit Model
    ctx.strokeStyle = 'rgba(255, 215, 0, 0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(limitX - 5, limitY - 5, limitSize + 10, limitSize + 10);

    requestAnimationFrame(() => {
        update();
        draw();
    });
}

// Events
window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});
window.addEventListener('mousedown', () => isMouseDown = true);
window.addEventListener('mouseup', () => isMouseDown = false);

// Start
resize();
draw();
