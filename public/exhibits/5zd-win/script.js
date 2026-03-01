const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let cols, rows;
const cellSize = 10;
let grid = [];
let mouseX = 0;
let mouseY = 0;
let isMouseMoving = false;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    cols = Math.ceil(width / cellSize);
    rows = Math.ceil(height / cellSize);
    initGrid();
}

function initGrid() {
    grid = new Array(cols * rows).fill(0).map(() => ({
        life: 0,
        type: 'empty' // 'empty', 'alive', 'fossil'
    }));
}

function getIndex(x, y) {
    if (x < 0 || x >= cols || y < 0 || y >= rows) return -1;
    return y * cols + x;
}

function update() {
    // Spawn at mouse
    if (isMouseMoving) {
        const mx = Math.floor(mouseX / cellSize);
        const my = Math.floor(mouseY / cellSize);
        const idx = getIndex(mx, my);
        if (idx !== -1 && grid[idx].type !== 'fossil') {
            grid[idx].type = 'alive';
            grid[idx].life = 100;
        }
    }

    // Automaton rules
    const nextGrid = grid.map(cell => ({ ...cell }));

    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const idx = getIndex(x, y);
            const cell = grid[idx];

            if (cell.type === 'alive') {
                // Decay
                nextGrid[idx].life -= 2;
                if (nextGrid[idx].life <= 0) {
                    nextGrid[idx].type = 'fossil';
                    nextGrid[idx].life = 200; // Fossil duration
                } else {
                    // Spread randomly
                    if (Math.random() < 0.1) {
                        const nx = x + Math.floor(Math.random() * 3) - 1;
                        const ny = y + Math.floor(Math.random() * 3) - 1;
                        const nIdx = getIndex(nx, ny);
                        if (nIdx !== -1 && grid[nIdx].type === 'empty') {
                            nextGrid[nIdx].type = 'alive';
                            nextGrid[nIdx].life = 100;
                        }
                    }
                }
            } else if (cell.type === 'fossil') {
                nextGrid[idx].life -= 0.5;
                if (nextGrid[idx].life <= 0) {
                    nextGrid[idx].type = 'empty';
                }
            }
        }
    }

    grid = nextGrid;
    isMouseMoving = false;
}

function draw() {
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);

    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const idx = getIndex(x, y);
            const cell = grid[idx];

            if (cell.type === 'alive') {
                const alpha = cell.life / 100;
                ctx.fillStyle = `rgba(100, 255, 200, ${alpha})`;
                ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
            } else if (cell.type === 'fossil') {
                const val = Math.floor(cell.life / 2); // 0-100
                ctx.fillStyle = `rgb(${val}, ${val}, ${val})`;
                ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
            }
        }
    }
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    isMouseMoving = true;
});

resize();
loop();
