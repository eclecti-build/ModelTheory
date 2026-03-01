// Configuration
const CELL_SIZE = 10;
const GRID_WIDTH = 64; // cells
const GRID_HEIGHT = 48; // cells
const UPDATE_INTERVAL_MIN = 50;
const UPDATE_INTERVAL_MAX = 500;

let grid = [];
let nextGrid = [];
let isRunning = false;
let updateInterval = 200;
let lastUpdate = 0;
let animationId;
let audioContext = null;
let gainNode = null;

// Scale - Pentatonic C Major: C4, D4, E4, G4, A4
const FREQUENCIES = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25];

function initGrid() {
    grid = new Array(GRID_WIDTH).fill(0).map(() => new Array(GRID_HEIGHT).fill(0));
    nextGrid = new Array(GRID_WIDTH).fill(0).map(() => new Array(GRID_HEIGHT).fill(0));
}

function randomizeGrid() {
    for (let x = 0; x < GRID_WIDTH; x++) {
        for (let y = 0; y < GRID_HEIGHT; y++) {
            grid[x][y] = Math.random() > 0.85 ? 1 : 0; // Sparse random
        }
    }
    draw();
}

function clearGrid() {
    initGrid();
    draw();
}

function countNeighbors(x, y) {
    let sum = 0;
    for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
            if (i === 0 && j === 0) continue;
            const col = (x + i + GRID_WIDTH) % GRID_WIDTH;
            const row = (y + j + GRID_HEIGHT) % GRID_HEIGHT;
            if (grid[col][row] > 0) sum++;
        }
    }
    return sum;
}

function update() {
    let births = 0;
    let birthX = 0;
    let birthY = 0;

    for (let x = 0; x < GRID_WIDTH; x++) {
        for (let y = 0; y < GRID_HEIGHT; y++) {
            const state = grid[x][y];
            const neighbors = countNeighbors(x, y);

            if (state > 0) {
                // Survival
                if (neighbors === 2 || neighbors === 3) {
                    nextGrid[x][y] = Math.min(state + 1, 10); // Age
                } else {
                    nextGrid[x][y] = 0; // Death
                }
            } else {
                // Birth
                if (neighbors === 3) {
                    nextGrid[x][y] = 1;
                    births++;
                    birthX = x; // simplistic "center of mass" tracking
                    birthY = y;
                } else {
                    nextGrid[x][y] = 0;
                }
            }
        }
    }

    // Swap grids
    const temp = grid;
    grid = nextGrid;
    nextGrid = temp;

    if (births > 0) {
        playTone(births, birthX, birthY);
    }

    draw();
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let x = 0; x < GRID_WIDTH; x++) {
        for (let y = 0; y < GRID_HEIGHT; y++) {
            if (grid[x][y] > 0) {
                const age = grid[x][y];
                // New cells are pink/hot, old cells are blue/cold
                if (age === 1) {
                    ctx.fillStyle = '#f72585';
                } else {
                    // Fade to blue
                    const blue = 240;
                    const green = Math.max(50, 200 - age * 20);
                    const red = Math.max(50, 100 - age * 10);
                    ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
                }
                
                ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE - 1, CELL_SIZE - 1);
            }
        }
    }
}

function initAudio() {
    if (audioContext) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioContext = new AudioContext();
        gainNode = audioContext.createGain();
        gainNode.gain.value = 0.1; // Master volume
        gainNode.connect(audioContext.destination);
    } catch (e) {
        console.error("Web Audio API not supported", e);
    }
}

function playTone(intensity, x, y) {
    if (!audioContext || audioContext.state === 'suspended') return;
    
    const now = audioContext.currentTime;
    const osc = audioContext.createOscillator();
    const oscGain = audioContext.createGain();
    
    // Map Y position to pitch index
    const noteIndex = Math.floor((1 - (y / GRID_HEIGHT)) * FREQUENCIES.length) % FREQUENCIES.length;
    const freq = FREQUENCIES[noteIndex];
    
    // Add some detuning based on X for stereo-ish effect or variety
    const detune = (x / GRID_WIDTH) * 20 - 10;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.detune.setValueAtTime(detune, now);
    
    // Envelope
    oscGain.gain.setValueAtTime(0, now);
    oscGain.gain.linearRampToValueAtTime(0.3, now + 0.05);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    osc.connect(oscGain);
    oscGain.connect(gainNode);
    
    osc.start(now);
    osc.stop(now + 0.6);
}

function loop(timestamp) {
    if (!lastUpdate) lastUpdate = timestamp;
    const progress = timestamp - lastUpdate;

    if (progress > updateInterval && isRunning) {
        update();
        lastUpdate = timestamp;
    }
    
    animationId = requestAnimationFrame(loop);
}

function handleResize() {
    // Keep internal resolution but scale via CSS
    canvas.width = GRID_WIDTH * CELL_SIZE;
    canvas.height = GRID_HEIGHT * CELL_SIZE;
    draw();
}

function toggleCell(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    const x = Math.floor((event.clientX - rect.left) * scaleX / CELL_SIZE);
    const y = Math.floor((event.clientY - rect.top) * scaleY / CELL_SIZE);
    
    if (x >= 0 && x < GRID_WIDTH && y >= 0 && y < GRID_HEIGHT) {
        grid[x][y] = grid[x][y] ? 0 : 1;
        draw();
        
        // Interaction enables audio
        if (!audioContext) {
            initAudio();
        } else if (audioContext.state === 'suspended') {
            audioContext.resume();
        }
        
        playTone(1, x, y);
    }
}

// Event Listeners
document.getElementById('playPauseBtn').addEventListener('click', () => {
    isRunning = !isRunning;
    const btn = document.getElementById('playPauseBtn');
    btn.textContent = isRunning ? 'Pause' : 'Play';
    if (isRunning) {
        if (!audioContext) initAudio();
        else if (audioContext.state === 'suspended') audioContext.resume();
    }
});

document.getElementById('randomizeBtn').addEventListener('click', () => {
    randomizeGrid();
    if (!audioContext) initAudio(); // Pre-warm audio on interaction
});

document.getElementById('clearBtn').addEventListener('click', () => {
    clearGrid();
    isRunning = false;
    document.getElementById('playPauseBtn').textContent = 'Play';
});

document.getElementById('speedSlider').addEventListener('input', (e) => {
    // Invert so high value = faster (lower interval)
    // Slider min=50, max=500. 
    // If slider is 500 (fast), interval should be 50.
    // If slider is 50 (slow), interval should be 500.
    updateInterval = 550 - parseInt(e.target.value);
});

canvas.addEventListener('mousedown', toggleCell);

// Initialize
initGrid();
handleResize();
randomizeGrid();
requestAnimationFrame(loop);
