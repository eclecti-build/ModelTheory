const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const ui = document.getElementById('ui');
const startBtn = document.getElementById('start-btn');

// Configuration
const CELL_SIZE = 4; // Visual scaling factor (handled by CSS)
let GRID_W, GRID_H;
let grid = [];
let nextGrid = [];
let isPaused = false;
let audioContext = null;
let oscillatorNode = null;
let gainNode = null;
let filterNode = null;
let isMouseDown = false;
let frameCount = 0;

// Resize handling
function resize() {
    // Canvas resolution matches the grid resolution
    // CSS handles the scaling up to window size
    canvas.width = Math.ceil(window.innerWidth / CELL_SIZE);
    canvas.height = Math.ceil(window.innerHeight / CELL_SIZE);
    GRID_W = canvas.width;
    GRID_H = canvas.height;
    initGrid();
}

function initGrid() {
    grid = new Float32Array(GRID_W * GRID_H); // 0 = dead, >0 = age/heat
    nextGrid = new Float32Array(GRID_W * GRID_H);
    
    // Random initialization
    for (let i = 0; i < grid.length; i++) {
        if (Math.random() > 0.85) {
            grid[i] = 1.0;
        }
    }
}

function getIdx(x, y) {
    // Wrap around coordinates
    const wx = (x + GRID_W) % GRID_W;
    const wy = (y + GRID_H) % GRID_H;
    return wy * GRID_W + wx;
}

function countNeighbors(x, y) {
    let sum = 0;
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const idx = getIdx(x + dx, y + dy);
            if (grid[idx] > 0) sum++;
        }
    }
    return sum;
}

function update() {
    if (isPaused) return;

    let activeCount = 0;
    let totalHeat = 0;

    for (let y = 0; y < GRID_H; y++) {
        for (let x = 0; x < GRID_W; x++) {
            const idx = y * GRID_W + x;
            const neighbors = countNeighbors(x, y);
            const state = grid[idx];

            // Game of Life rules
            if (state > 0) {
                // Currently alive
                if (neighbors < 2 || neighbors > 3) {
                    nextGrid[idx] = 0; // Die
                } else {
                    nextGrid[idx] = Math.min(state + 0.05, 10.0); // Survive & heat up
                    activeCount++;
                    totalHeat += nextGrid[idx];
                }
            } else {
                // Currently dead
                if (neighbors === 3) {
                    nextGrid[idx] = 1.0; // Born
                    activeCount++;
                    totalHeat += 1.0;
                } else {
                    nextGrid[idx] = 0; // Stay dead
                }
            }
        }
    }

    // Swap grids
    const temp = grid;
    grid = nextGrid;
    nextGrid = temp;

    // Update Audio
    if (audioContext && activeCount > 0) {
        const density = activeCount / (GRID_W * GRID_H);
        const avgHeat = totalHeat / activeCount;
        
        // Modulate filter based on density
        // More life = brighter sound
        const targetFreq = 200 + (density * 5000);
        filterNode.frequency.setTargetAtTime(targetFreq, audioContext.currentTime, 0.1);
        
        // Modulate pitch based on heat
        // Hotter = higher base pitch harmonic
        const targetPitch = 100 + (avgHeat * 20);
        oscillatorNode.frequency.setTargetAtTime(targetPitch, audioContext.currentTime, 0.1);

        // Volume control
        gainNode.gain.setTargetAtTime(Math.min(0.2, density * 2.0), audioContext.currentTime, 0.1);
    }
}

function draw() {
    // Create ImageData buffer
    const imgData = ctx.createImageData(GRID_W, GRID_H);
    const data = imgData.data;

    // Direct pixel manipulation
    for (let i = 0; i < grid.length; i++) {
        const val = grid[i];
        const p = i * 4;

        if (val > 0) {
            let r, g, b;
            
            if (val < 3.0) {
                // Cold / New (Blue-ish)
                const t = (val - 1.0) / 2.0;
                r = 0;
                g = Math.floor(100 + t * 155);
                b = 255;
            } else if (val < 7.0) {
                // Warm (Orange-ish)
                const t = (val - 3.0) / 4.0;
                r = Math.floor(t * 255);
                g = Math.floor(255 - t * 100);
                b = Math.floor(255 - t * 255);
            } else {
                // Hot (White)
                const t = (val - 7.0) / 3.0;
                r = 255;
                g = Math.floor(155 + t * 100);
                b = Math.floor(t * 255);
            }

            data[p] = r;
            data[p + 1] = g;
            data[p + 2] = b;
            data[p + 3] = 255; // Alpha
        } else {
            // Background color #050505
            data[p] = 5;
            data[p + 1] = 5;
            data[p + 2] = 5;
            data[p + 3] = 255;
        }
    }

    ctx.putImageData(imgData, 0, 0);
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

// Interaction
function handleInput(e) {
    if (!isMouseDown) return;
    
    // Coordinates need to be mapped to the low-res canvas
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;
    
    const gx = Math.floor(cx);
    const gy = Math.floor(cy);
    
    // Draw a cluster
    const brushSize = 2;
    for(let dy = -brushSize; dy <= brushSize; dy++) {
        for(let dx = -brushSize; dx <= brushSize; dx++) {
            if (Math.random() > 0.5) {
                const idx = getIdx(gx + dx, gy + dy);
                grid[idx] = 1.0;
            }
        }
    }
}

canvas.addEventListener('mousedown', (e) => {
    isMouseDown = true;
    handleInput(e);
});
canvas.addEventListener('mousemove', handleInput);
canvas.addEventListener('mouseup', () => isMouseDown = false);
canvas.addEventListener('mouseleave', () => isMouseDown = false);

window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        isPaused = !isPaused;
    }
    if (e.code === 'KeyC') {
        grid.fill(0);
        nextGrid.fill(0);
    }
});

// Audio
function initAudio() {
    if (audioContext) return;
    
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioContext = new AudioContext();
    
    oscillatorNode = audioContext.createOscillator();
    oscillatorNode.type = 'sawtooth';
    oscillatorNode.frequency.value = 100;
    
    filterNode = audioContext.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.Q.value = 1;
    
    gainNode = audioContext.createGain();
    gainNode.gain.value = 0.0;
    
    oscillatorNode.connect(filterNode);
    filterNode.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillatorNode.start();
    
    startBtn.style.display = 'none';
}

startBtn.addEventListener('click', initAudio);

// Init
window.addEventListener('resize', resize);
resize();
loop();
