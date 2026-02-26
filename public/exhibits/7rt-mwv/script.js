const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let cellSize = 40;
let cols, rows;
let grid = [];

class Cell {
    constructor(x, y, col, row) {
        this.x = x;
        this.y = y;
        this.col = col;
        this.row = row;
        this.state = 0;
        this.memory = 0;
        this.neighbors = [];
    }

    setNeighbors() {
        const directions = [
            [-1, 0], [1, 0], [0, -1], [0, 1]
        ];
        directions.forEach(([dc, dr]) => {
            const nc = this.col + dc;
            const nr = this.row + dr;
            if (nc >= 0 && nc < cols && nr >= 0 && nr < rows) {
                this.neighbors.push(grid[nc][nr]);
            }
        });
    }

    update() {
        this.memory *= 0.98; // Decay
        if (this.state > 0.01) {
            this.neighbors.forEach(n => {
                n.memory += this.state * 0.1;
            });
            this.state *= 0.85;
        }
        
        // Sometimes spontaneously trigger
        if (Math.random() < 0.0001) {
            this.state = 1;
        }
    }

    draw() {
        const val = this.memory + this.state;
        if (val < 0.001) return;

        const size = cellSize * 0.95;
        const opacity = Math.min(val, 0.8);
        
        ctx.fillStyle = `rgba(120, 120, 180, ${opacity})`;
        ctx.beginPath();
        ctx.roundRect(this.x + (cellSize - size) / 2, this.y + (cellSize - size) / 2, size, size, 4);
        ctx.fill();
        
        if (this.state > 0.1) {
            ctx.strokeStyle = `rgba(230, 230, 255, ${this.state * 0.5})`;
            ctx.lineWidth = 1;
            ctx.strokeRect(this.x + (cellSize - size) / 2, this.y + (cellSize - size) / 2, size, size);
        }
    }
}

function init() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    cols = Math.ceil(width / cellSize);
    rows = Math.ceil(height / cellSize);
    
    grid = [];
    for (let c = 0; c < cols; c++) {
        grid[c] = [];
        for (let r = 0; r < rows; r++) {
            grid[c][r] = new Cell(c * cellSize, r * cellSize, c, r);
        }
    }

    for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
            grid[c][r].setNeighbors();
        }
    }
}

function animate() {
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, width, height);

    for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
            grid[c][r].update();
            grid[c][r].draw();
        }
    }

    requestAnimationFrame(animate);
}

window.addEventListener('resize', init);

canvas.addEventListener('mousemove', (e) => {
    const c = Math.floor(e.clientX / cellSize);
    const r = Math.floor(e.clientY / cellSize);
    if (grid[c] && grid[c][r]) {
        grid[c][r].state = 1;
    }
});

canvas.addEventListener('mousedown', (e) => {
    const c = Math.floor(e.clientX / cellSize);
    const r = Math.floor(e.clientY / cellSize);
    if (grid[c] && grid[c][r]) {
        grid[c][r].state = 5; // Stronger signal
    }
});

// Touch support
canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const c = Math.floor(touch.clientX / cellSize);
    const r = Math.floor(touch.clientY / cellSize);
    if (grid[c] && grid[c][r]) {
        grid[c][r].state = 1;
    }
}, { passive: false });

init();
animate();
