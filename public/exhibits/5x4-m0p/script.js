const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false }); // Optimize for no transparency

// Configuration
const CHAR_SIZE = 14;
const FONT = `${CHAR_SIZE}px monospace`;
const UPDATE_INTERVAL = 50; // ms

// Colors
const BG_COLOR = '#050505';
const EMPTY_COLOR = '#111';
const FOOD_COLOR = '#0f0';
const PREDATOR_COLOR_BASE = [255, 50, 50]; // RGB

// State
let cols, rows;
let grid = [];
let nextGrid = [];
let mouse = { x: -1, y: -1, active: false };
let lastTime = 0;

// Cell Types
const TYPE_EMPTY = 0;
const TYPE_FOOD = 1;
const TYPE_PREDATOR = 2;

class Cell {
    constructor(type = TYPE_EMPTY) {
        this.type = type;
        this.energy = 0;
        this.age = 0;
        if (type === TYPE_PREDATOR) this.energy = 100;
    }
}

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    ctx.font = FONT;
    ctx.textBaseline = 'top';
    
    cols = Math.ceil(canvas.width / (CHAR_SIZE * 0.6)); // Approx width aspect ratio
    rows = Math.ceil(canvas.height / CHAR_SIZE);
    
    // Re-initialize grid but try to preserve center if possible? 
    // Easier to just reset for this demo
    initGrid();
}

function initGrid() {
    grid = new Array(cols * rows).fill(null).map(() => new Cell(TYPE_EMPTY));
    nextGrid = new Array(cols * rows).fill(null).map(() => new Cell(TYPE_EMPTY));
    
    // Seed predators
    for (let i = 0; i < cols * rows * 0.005; i++) {
        const idx = Math.floor(Math.random() * grid.length);
        grid[idx] = new Cell(TYPE_PREDATOR);
    }
}

function getIdx(x, y) {
    // Wrap around
    if (x < 0) x = cols - 1;
    if (x >= cols) x = 0;
    if (y < 0) y = rows - 1;
    if (y >= rows) y = 0;
    return y * cols + x;
}

function update() {
    // Reset next grid - copy structure
    for(let i=0; i<grid.length; i++) {
        // Default: decay food/empty
        if (grid[i].type === TYPE_FOOD) {
            // Food stays unless eaten
            // Random chance to decay?
            if (Math.random() < 0.01) {
                 nextGrid[i] = new Cell(TYPE_EMPTY);
            } else {
                 nextGrid[i] = grid[i]; // Copy object ref is fine if we don't mutate it in place immediately
                 // Actually safe to clone
                 nextGrid[i] = new Cell(TYPE_FOOD);
                 nextGrid[i].age = grid[i].age + 1;
            }
        } else {
            nextGrid[i] = new Cell(TYPE_EMPTY);
        }
    }

    // Process Predators
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const idx = y * cols + x;
            const cell = grid[idx];

            if (cell.type === TYPE_PREDATOR) {
                // Logic: 
                // 1. Lose energy
                // 2. Scan neighbors (Moore neighborhood)
                // 3. Move to food, or move to empty, or stay
                
                cell.energy -= 2;
                if (cell.energy <= 0) continue; // Die

                // Find neighbors
                let potentialMoves = [];
                let foodMoves = [];

                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        if (dx === 0 && dy === 0) continue;
                        
                        const nIdx = getIdx(x + dx, y + dy);
                        const neighbor = grid[nIdx];
                        
                        // Look at nextGrid to see if spot is taken by another predator THIS TURN?
                        // Simple CA approach: race condition is acceptable or resolved by order
                        // Better: check if nextGrid[nIdx] is empty
                        
                        if (neighbor.type === TYPE_FOOD) {
                            foodMoves.push(nIdx);
                        } else if (neighbor.type === TYPE_EMPTY) {
                            potentialMoves.push(nIdx);
                        }
                    }
                }

                let targetIdx = idx; // Default stay
                let ate = false;

                if (foodMoves.length > 0) {
                    // Move to food
                    targetIdx = foodMoves[Math.floor(Math.random() * foodMoves.length)];
                    ate = true;
                } else if (potentialMoves.length > 0) {
                    // Wander
                    targetIdx = potentialMoves[Math.floor(Math.random() * potentialMoves.length)];
                }

                // Check collision in nextGrid (simple resolution: first come first served)
                if (nextGrid[targetIdx].type === TYPE_PREDATOR) {
                    // Spot taken, stay put or try another?
                    // Just stay put for simplicity
                    targetIdx = idx; 
                }

                // Apply move
                const newPred = new Cell(TYPE_PREDATOR);
                newPred.energy = cell.energy;
                if (ate) newPred.energy += 30; // Gain energy
                if (newPred.energy > 150) newPred.energy = 150; // Cap

                // Reproduce?
                if (newPred.energy > 120 && potentialMoves.length > 0) {
                    newPred.energy -= 60;
                    const childIdx = potentialMoves[Math.floor(Math.random() * potentialMoves.length)];
                    if (nextGrid[childIdx].type !== TYPE_PREDATOR) {
                         const child = new Cell(TYPE_PREDATOR);
                         child.energy = 60;
                         nextGrid[childIdx] = child;
                    }
                }

                nextGrid[targetIdx] = newPred;
            }
        }
    }
    
    // Inject food from mouse
    if (mouse.active) {
        const radius = 2;
        const mx = Math.floor(mouse.x / (CHAR_SIZE * 0.6));
        const my = Math.floor(mouse.y / CHAR_SIZE);
        
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                if (dx*dx + dy*dy <= radius*radius) {
                     const idx = getIdx(mx + dx, my + dy);
                     if (nextGrid[idx].type === TYPE_EMPTY) {
                         nextGrid[idx] = new Cell(TYPE_FOOD);
                     }
                }
            }
        }
    }

    grid = nextGrid;
}

function draw() {
    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.font = FONT;
    const cw = CHAR_SIZE * 0.6;
    
    // Optimization: Batch drawing by color?
    // Or just iterate once.
    
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const idx = y * cols + x;
            const cell = grid[idx];
            
            const px = x * cw;
            const py = y * CHAR_SIZE;

            if (cell.type === TYPE_EMPTY) {
                if (Math.random() > 0.95) { // Flickering dust
                    ctx.fillStyle = EMPTY_COLOR;
                    ctx.fillText('.', px, py);
                }
            } else if (cell.type === TYPE_FOOD) {
                ctx.fillStyle = FOOD_COLOR;
                ctx.fillText('+', px, py); // + for food
            } else if (cell.type === TYPE_PREDATOR) {
                // Color based on energy
                const r = PREDATOR_COLOR_BASE[0];
                const g = Math.min(255, PREDATOR_COLOR_BASE[1] + (100 - cell.energy));
                const b = PREDATOR_COLOR_BASE[2];
                ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
                
                // Character based on energy?
                const char = cell.energy > 80 ? 'X' : (cell.energy > 40 ? 'x' : 'v');
                ctx.fillText(char, px, py);
            }
        }
    }
}

function loop(time) {
    if (time - lastTime > UPDATE_INTERVAL) {
        update();
        draw();
        lastTime = time;
    }
    requestAnimationFrame(loop);
}

// Input handling
window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('mouseout', () => { mouse.active = false; });
window.addEventListener('touchmove', e => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
});

// Start
resize();
requestAnimationFrame(loop);
