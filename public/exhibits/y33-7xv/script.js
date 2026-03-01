const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');

let width, height;
const cellSize = 14;
let cols, rows;
let grid = [];

const PALETTE = {
    background: '#0d1117',
    text: ['#79c0ff', '#d2a8ff', '#ff7b72', '#a5d6ff', '#f0f6fc', '#8b949e']
};

const CHARS = [
    '{', '}', '(', ')', '[', ']', '<', '>',
    'function', 'var', 'let', 'const', 'if', 'else', 'return',
    '=', '+', '-', '*', '/', '=>', '::', '..',
    '0', '1', 'true', 'false', 'null', 'undefined',
    'void', 'int', 'char', 'float', 'double', 'struct'
];

class Cell {
    constructor(x, y, char, color, life) {
        this.x = x;
        this.y = y;
        this.char = char;
        this.color = color;
        this.life = life;
        this.active = true;
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    cols = Math.ceil(width / cellSize);
    rows = Math.ceil(height / cellSize);
    // Preserve existing grid if possible, or reset
    // For simplicity, reset on resize
    grid = new Array(cols * rows).fill(null);
    
    // Plant initial seeds
    plantSeed(Math.floor(cols / 2), rows - 1);
    plantSeed(Math.floor(cols / 4), rows - 1);
    plantSeed(Math.floor(3 * cols / 4), rows - 1);
}

function getIndex(x, y) {
    return y * cols + x;
}

function plantSeed(x, y) {
    if (x >= 0 && x < cols && y >= 0 && y < rows) {
        const idx = getIndex(x, y);
        if (!grid[idx]) {
            grid[idx] = new Cell(
                x, 
                y, 
                CHARS[Math.floor(Math.random() * CHARS.length)], 
                PALETTE.text[Math.floor(Math.random() * PALETTE.text.length)],
                Math.floor(Math.random() * 50) + 20 // Life determines height
            );
        }
    }
}

function update() {
    // We need to process active cells. 
    // To avoid double-processing, we can iterate a snapshot or use a "next" buffer.
    // But since we only grow into empty spaces, iterating carefully is enough.
    // Random order prevents bias.
    
    const activeCells = grid.filter(c => c && c.active);
    
    // Shuffle active cells
    for (let i = activeCells.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [activeCells[i], activeCells[j]] = [activeCells[j], activeCells[i]];
    }

    activeCells.forEach(cell => {
        if (cell.life <= 0) {
            cell.active = false;
            return;
        }

        // Growth rules
        // Bias upwards
        const dirs = [
            { dx: 0, dy: -1 }, // Up
            { dx: -1, dy: -1 }, // Up-Left
            { dx: 1, dy: -1 },  // Up-Right
            { dx: -1, dy: 0 },  // Left
            { dx: 1, dy: 0 }    // Right
        ];
        
        // Pick a random direction
        const dir = dirs[Math.floor(Math.random() * dirs.length)];
        const nx = cell.x + dir.dx;
        const ny = cell.y + dir.dy;

        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
            const nIdx = getIndex(nx, ny);
            if (!grid[nIdx]) {
                // Grow
                const newChar = CHARS[Math.floor(Math.random() * CHARS.length)];
                // Mutate color slightly or keep same
                const newColor = Math.random() > 0.8 ? 
                    PALETTE.text[Math.floor(Math.random() * PALETTE.text.length)] : 
                    cell.color;

                const newCell = new Cell(nx, ny, newChar, newColor, cell.life - 1);
                grid[nIdx] = newCell;
                
                // Parent stops growing if it branches (sometimes)
                if (Math.random() > 0.7) {
                    cell.active = false;
                }
            }
        } else {
            // Hit wall
            cell.active = false;
        }
    });
}

function draw() {
    ctx.fillStyle = PALETTE.background;
    ctx.fillRect(0, 0, width, height);

    ctx.font = `${cellSize}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    grid.forEach(cell => {
        if (cell) {
            ctx.fillStyle = cell.color;
            ctx.globalAlpha = cell.active ? 1.0 : 0.6;
            ctx.fillText(cell.char, cell.x * cellSize + cellSize/2, cell.y * cellSize + cellSize/2);
        }
    });
    ctx.globalAlpha = 1.0;
}

let lastTime = 0;
const interval = 1000 / 15; // 15 fps for retro feel

function loop(time) {
    requestAnimationFrame(loop);
    if (time - lastTime < interval) return;
    lastTime = time;

    update();
    draw();
}

window.addEventListener('resize', resize);
window.addEventListener('mousedown', e => {
    const x = Math.floor(e.clientX / cellSize);
    const y = Math.floor(e.clientY / cellSize);
    plantSeed(x, y);
});
window.addEventListener('touchstart', e => {
    e.preventDefault();
    for (let i=0; i<e.touches.length; i++) {
        const x = Math.floor(e.touches[i].clientX / cellSize);
        const y = Math.floor(e.touches[i].clientY / cellSize);
        plantSeed(x, y);
    }
}, {passive: false});

resize();
loop(0);
