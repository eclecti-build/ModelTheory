const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let cols, rows;
const cellSize = 8;
let grid = [];
let nextGrid = [];

let mouseX = -1000;
let mouseY = -1000;
let time = 0;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    cols = Math.ceil(width / cellSize);
    rows = Math.ceil(height / cellSize);
    grid = new Float32Array(cols * rows).fill(0);
    nextGrid = new Float32Array(cols * rows).fill(0);
    
    // Seed random noise
    for(let i=0; i<grid.length; i++) {
        if(Math.random() < 0.1) grid[i] = 1;
    }
}

function getIndex(x, y) {
    if (x < 0) x = cols - 1;
    if (x >= cols) x = 0;
    if (y < 0) y = rows - 1;
    if (y >= rows) y = 0;
    return y * cols + x;
}

function update() {
    // Fade effect for trails
    ctx.fillStyle = 'rgba(5, 5, 5, 0.3)';
    ctx.fillRect(0, 0, width, height);

    time += 0.05;
    
    // Oscillating rules
    // Birth around 3, Survival around 2-3
    const survivalMin = 1.8 + Math.sin(time * 0.2) * 0.4; // 1.4 to 2.2
    const survivalMax = 3.2 + Math.cos(time * 0.3) * 0.4; // 2.8 to 3.6
    const birthTarget = 3 + Math.sin(time * 0.5) * 0.2;   // 2.8 to 3.2

    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const idx = y * cols + x;
            const state = grid[idx];
            
            // Mouse interaction
            const dx = x * cellSize - mouseX;
            const dy = y * cellSize - mouseY;
            const distSq = dx*dx + dy*dy;
            
            if (distSq < 2500 && Math.random() < 0.2) {
                nextGrid[idx] = 1;
                // Draw white flash immediately
                ctx.fillStyle = '#fff';
                ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
                continue;
            }

            // Count neighbors
            let neighbors = 0;
            for (let i = -1; i <= 1; i++) {
                for (let j = -1; j <= 1; j++) {
                    if (i === 0 && j === 0) continue;
                    // Count only active (>0.1) neighbors
                    if (grid[getIndex(x + i, y + j)] > 0.1) neighbors++;
                }
            }

            let nextState = state;

            if (state > 0.1) {
                // Survival
                if (neighbors < survivalMin || neighbors > survivalMax) {
                    nextState *= 0.9; // Decay
                    if (nextState < 0.1) nextState = 0;
                } else {
                    nextState = Math.min(state + 0.01, 1); // Age/Strengthen
                }
            } else {
                // Birth
                // Allow fuzzy birth
                if (Math.abs(neighbors - birthTarget) < 0.5) {
                     if (Math.random() < 0.1) nextState = 1;
                }
            }
            
            nextGrid[idx] = nextState;

            if (nextState > 0.1) {
                const hue = (time * 5 + x + y) % 360;
                const sat = 70;
                const light = 30 + (nextState * 40); 
                ctx.fillStyle = `hsl(${hue}, ${sat}%, ${light}%)`;
                ctx.fillRect(x * cellSize, y * cellSize, cellSize - 1, cellSize - 1);
            }
        }
    }

    // Swap buffers
    const temp = grid;
    grid = nextGrid;
    nextGrid = temp;

    requestAnimationFrame(update);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
});
window.addEventListener('touchmove', e => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.touches[0].clientX - rect.left;
    mouseY = e.touches[0].clientY - rect.top;
    e.preventDefault(); // Prevent scrolling
}, { passive: false });

resize();
update();
