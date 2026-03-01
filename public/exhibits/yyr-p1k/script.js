const CONFIG = {
    cellSize: 30, // px
    gap: 2, // px
    decay: 0.94,
    flux: 0.05,
    cohesion: 0.2, // Diffusion rate
    interactionRadius: 2,
    interactionStrength: 0.8
};

let grid = [];
let nextGrid = [];
let cols = 0;
let rows = 0;
let isInteracting = false;
let animationId;
let lastTime = 0;

// DOM Elements
const container = document.getElementById('grid-container');
const fluxSlider = document.getElementById('flux-slider');
const cohesionSlider = document.getElementById('cohesion-slider');
let cells = []; // Cache DOM elements

function init() {
    window.addEventListener('resize', handleResize);
    
    // Controls
    if (fluxSlider) {
        fluxSlider.addEventListener('input', (e) => {
            CONFIG.flux = parseFloat(e.target.value) / 1000;
        });
        CONFIG.flux = parseFloat(fluxSlider.value) / 1000;
    }
    
    if (cohesionSlider) {
        cohesionSlider.addEventListener('input', (e) => {
            CONFIG.cohesion = parseFloat(e.target.value) / 200;
        });
        CONFIG.cohesion = parseFloat(cohesionSlider.value) / 200;
    }

    // Interaction
    document.addEventListener('mousemove', handleInput);
    document.addEventListener('touchmove', handleInput, { passive: false });
    document.addEventListener('mousedown', () => isInteracting = true);
    document.addEventListener('mouseup', () => isInteracting = false);
    document.addEventListener('touchstart', () => isInteracting = true, { passive: false });
    document.addEventListener('touchend', () => isInteracting = false);

    handleResize();
    requestAnimationFrame(loop);
}

function handleResize() {
    const width = window.innerWidth * 0.95;
    const height = window.innerHeight * 0.9;
    
    const size = CONFIG.cellSize + CONFIG.gap;
    const newCols = Math.floor(width / size);
    const newRows = Math.floor(height / size);
    
    if (newCols === cols && newRows === rows) return;
    
    cols = newCols;
    rows = newRows;
    
    // Rebuild grid
    container.style.gridTemplateColumns = `repeat(${cols}, ${CONFIG.cellSize}px)`;
    container.style.gridTemplateRows = `repeat(${rows}, ${CONFIG.cellSize}px)`;
    container.innerHTML = '';
    
    grid = new Float32Array(cols * rows);
    nextGrid = new Float32Array(cols * rows);
    cells = [];
    
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < cols * rows; i++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        // Optimize: don't set dataset index unless needed for debugging
        fragment.appendChild(cell);
        cells.push(cell);
        
        // Seed random energy
        if (Math.random() < 0.05) {
            grid[i] = Math.random() * 0.5;
        }
    }
    container.appendChild(fragment);
}

function handleInput(e) {
    if (!isInteracting && e.type !== 'mousemove') return;

    let clientX, clientY;
    if (e.touches && e.touches.length > 0) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
    } else {
        clientX = e.clientX;
        clientY = e.clientY;
    }
    
    const rect = container.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    
    // Check bounds
    if (x < 0 || x > rect.width || y < 0 || y > rect.height) return;
    
    const size = CONFIG.cellSize + CONFIG.gap;
    const col = Math.floor(x / size);
    const row = Math.floor(y / size);
    
    if (col >= 0 && col < cols && row >= 0 && row < rows) {
        addEnergy(col, row, CONFIG.interactionStrength);
    }
}

function addEnergy(c, r, amount) {
    const radius = CONFIG.interactionRadius;
    const rSq = radius * radius;
    
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const distSq = dx*dx + dy*dy;
            if (distSq <= rSq) {
                const nc = c + dx;
                const nr = r + dy;
                
                if (nc >= 0 && nc < cols && nr >= 0 && nr < rows) {
                    const idx = nr * cols + nc;
                    // Add energy, clamp to 1.0
                    grid[idx] = Math.min(1.0, grid[idx] + amount * (1 - Math.sqrt(distSq)/radius));
                }
            }
        }
    }
}

function update() {
    for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
            const idx = i * cols + j;
            
            // Neighbors
            let sum = 0;
            let count = 0;
            
            // 4-neighbor stencil
            if (i > 0) { sum += grid[(i - 1) * cols + j]; count++; }
            if (i < rows - 1) { sum += grid[(i + 1) * cols + j]; count++; }
            if (j > 0) { sum += grid[i * cols + (j - 1)]; count++; }
            if (j < cols - 1) { sum += grid[i * cols + (j + 1)]; count++; }
            
            const avg = count > 0 ? sum / count : 0;
            const current = grid[idx];
            
            // Diffusion: Move towards average
            let nextVal = current + (avg - current) * CONFIG.cohesion;
            
            // Growth / Reaction
            // If neighbors are active, chance to ignite or grow
            if (avg > 0.2 && current < 0.8) {
                nextVal += 0.02 * CONFIG.flux * 10;
            }
            
            // Random Spontaneous Flux
            if (Math.random() < 0.001) {
                nextVal += 0.5 + Math.random() * 0.5;
            }
            
            // Decay
            nextVal *= CONFIG.decay;
            
            // Clamp
            if (nextVal < 0.001) nextVal = 0;
            if (nextVal > 1) nextVal = 1;
            
            nextGrid[idx] = nextVal;
        }
    }
    
    // Swap buffers
    const temp = grid;
    grid = nextGrid;
    nextGrid = temp;
}

function draw() {
    for (let i = 0; i < grid.length; i++) {
        const val = grid[i];
        const cell = cells[i];
        
        if (!cell) continue;

        let newState = 0;
        if (val > 0.8) newState = 4;
        else if (val > 0.6) newState = 3;
        else if (val > 0.3) newState = 2;
        else if (val > 0.05) newState = 1;
        
        if (cell._state !== newState) {
            cell.dataset.energy = newState;
            cell._state = newState;
            
            // Apply rotation transform only for high energy states
            if (newState >= 3) {
                 // Use a consistent rotation for the cell based on its index to avoid jitter
                 const rot = (i * 13) % 90 - 45; 
                 cell.style.transform = `scale(${newState === 4 ? 0.8 : 0.9}) rotate(${rot}deg)`;
            } else {
                 cell.style.transform = ''; 
            }
        }
    }
}

function loop(currentTime) {
    requestAnimationFrame(loop);
    
    // Throttle frame rate for style updates if needed, 
    // but 60fps is usually fine for <1000 simple divs
    update();
    draw();
}

// Start
init();
