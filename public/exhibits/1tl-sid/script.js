const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const status = document.getElementById('status');
const container = document.getElementById('container');

let width, height;
let initialized = false;
let audioCtx;
let lastTime = 0;

// Cellular Automata Grid
let cols, rows;
let resolution = 20;
let grid;
let nextGrid;

// Scanner
let scannerX = 0;
let scannerSpeed = 2;

function init() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    cols = Math.ceil(width / resolution);
    rows = Math.ceil(height / resolution);

    grid = createGrid();
    nextGrid = createGrid();

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j] = Math.random() > 0.95 ? 1 : 0;
        }
    }
}

function createGrid() {
    let arr = new Array(cols);
    for (let i = 0; i < arr.length; i++) {
        arr[i] = new Array(rows).fill(0);
    }
    return arr;
}

function startAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}

function playNote(frequency, duration, volume) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);

    gain.gain.setValueAtTime(volume * 0.1, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

function draw(time) {
    const deltaTime = time - lastTime;
    lastTime = time;

    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)';
    ctx.fillRect(0, 0, width, height);

    // Draw grid
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const x = i * resolution;
            const y = j * resolution;
            if (grid[i][j] === 1) {
                const distToScanner = Math.abs(x - scannerX);
                if (distToScanner < resolution * 2) {
                    ctx.fillStyle = '#e8e8ed';
                    ctx.shadowBlur = 10;
                    ctx.shadowColor = 'cyan';
                    ctx.fillRect(x, y, resolution - 1, resolution - 1);
                    ctx.shadowBlur = 0;

                    // Trigger sound when scanner passes active node
                    if (scannerX >= x && scannerX < x + scannerSpeed) {
                        const freq = 200 + (rows - j) * 40;
                        playNote(freq, 0.5, 0.2);
                    }
                } else {
                    ctx.fillStyle = 'rgba(122, 122, 142, 0.3)';
                    ctx.fillRect(x, y, resolution - 1, resolution - 1);
                }
            }
        }
    }

    // Scanner line
    scannerX += scannerSpeed;
    if (scannerX > width) {
        scannerX = 0;
        updateGrid();
    }

    ctx.strokeStyle = 'rgba(0, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(scannerX, 0);
    ctx.lineTo(scannerX, height);
    ctx.stroke();

    requestAnimationFrame(draw);
}

function updateGrid() {
    // Basic Conway-like or custom growth rule
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            let state = grid[i][j];
            let neighbors = countNeighbors(grid, i, j);

            if (state === 0 && neighbors === 3) {
                nextGrid[i][j] = 1;
            } else if (state === 1 && (neighbors < 2 || neighbors > 3)) {
                nextGrid[i][j] = 0;
            } else {
                nextGrid[i][j] = state;
            }

            // Random mutation
            if (Math.random() > 0.999) {
                nextGrid[i][j] = 1;
            }
        }
    }

    let temp = grid;
    grid = nextGrid;
    nextGrid = temp;

    status.innerText = `SIGNAL ACQUISITION: ACTIVE | ENTROPY: ${(Math.random() * 100).toFixed(2)}%`;
}

function countNeighbors(grid, x, y) {
    let sum = 0;
    for (let i = -1; i < 2; i++) {
        for (let j = -1; j < 2; j++) {
            let col = (x + i + cols) % cols;
            let row = (y + j + rows) % rows;
            sum += grid[col][row];
        }
    }
    sum -= grid[x][y];
    return sum;
}

window.addEventListener('resize', init);

document.body.addEventListener('click', () => {
    if (!initialized) {
        initialized = true;
        document.body.classList.add('initialized');
        startAudio();
        requestAnimationFrame(draw);
    }
});

init();
