// Spectral Conway Sequencer
// A cellular automaton where the grid acts as a musical sequencer.
// The scan line reads the state of cells to generate sound.

const canvas = document.getElementById('grid');
const ctx = canvas.getContext('2d', { alpha: false });
const playPauseBtn = document.getElementById('play-pause');
const clearBtn = document.getElementById('clear');
const randomizeBtn = document.getElementById('randomize');
const speedSlider = document.getElementById('speed');

// Audio setup
let audioCtx;
let masterGain;
const PENTATONIC_SCALE = [
    130.81, 146.83, 164.81, 196.00, 220.00, // C3 - A3
    261.63, 293.66, 329.63, 392.00, 440.00, // C4 - A4
    523.25, 587.33, 659.25, 783.99, 880.00  // C5 - A5
];
const REVERB_SECONDS = 2;

// Game parameters
const CELL_SIZE = 12; // Larger cells for better sequencing
let COLS, ROWS;
let grid = [];
let nextGrid = [];
let isPlaying = false;
let animationId;
let lastUpdate = 0;
let simulationSpeed = 100; // ms between generations
let scanLineX = 0;
let lastScanTime = 0;
let scanSpeed = 30; // Columns per second (approx tempo)
let mouseIsDown = false;

// Initialize
function init() {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    
    // Controls
    playPauseBtn.addEventListener('click', togglePlay);
    clearBtn.addEventListener('click', clearGrid);
    randomizeBtn.addEventListener('click', randomizeGrid);
    speedSlider.addEventListener('input', (e) => simulationSpeed = 1000 / parseInt(e.target.value)); // Value 1-60 -> interval
    
    // Mouse Interaction
    canvas.addEventListener('mousedown', handleInput);
    canvas.addEventListener('mousemove', handleInput);
    window.addEventListener('mouseup', () => mouseIsDown = false);
    
    // Touch Interaction
    canvas.addEventListener('touchstart', handleInput, {passive: false});
    canvas.addEventListener('touchmove', handleInput, {passive: false});
    window.addEventListener('touchend', () => mouseIsDown = false);

    // Initial random state
    randomizeGrid();
    draw();
    
    requestAnimationFrame(loop);
}

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    const oldGrid = grid;
    const oldCols = COLS;
    const oldRows = ROWS;

    COLS = Math.ceil(canvas.width / CELL_SIZE);
    ROWS = Math.ceil(canvas.height / CELL_SIZE);
    
    grid = createGrid(COLS, ROWS);
    nextGrid = createGrid(COLS, ROWS);

    // Copy old state
    if (oldGrid && oldGrid.length > 0) {
        for (let x = 0; x < Math.min(oldCols, COLS); x++) {
            for (let y = 0; y < Math.min(oldRows, ROWS); y++) {
                grid[x][y] = oldGrid[x][y];
            }
        }
    }
}

function createGrid(cols, rows) {
    let arr = new Array(cols);
    for (let i = 0; i < cols; i++) {
        arr[i] = new Uint8Array(rows).fill(0);
    }
    return arr;
}

function randomizeGrid() {
    for (let x = 0; x < COLS; x++) {
        for (let y = 0; y < ROWS; y++) {
            grid[x][y] = Math.random() > 0.85 ? 1 : 0;
        }
    }
    draw();
}

function clearGrid() {
    grid = createGrid(COLS, ROWS);
    scanLineX = 0;
    draw();
}

function togglePlay() {
    isPlaying = !isPlaying;
    playPauseBtn.textContent = isPlaying ? "Pause" : "Play";
    if (isPlaying && !audioCtx) initAudio();
}

// Game Logic
function updateSimulation() {
    for (let x = 0; x < COLS; x++) {
        for (let y = 0; y < ROWS; y++) {
            const state = grid[x][y];
            let neighbors = 0;
            
            // Count neighbors with wrap-around
            for (let i = -1; i < 2; i++) {
                for (let j = -1; j < 2; j++) {
                    if (i === 0 && j === 0) continue;
                    const col = (x + i + COLS) % COLS;
                    const row = (y + j + ROWS) % ROWS;
                    if (grid[col][row] > 0) neighbors++;
                }
            }
            
            if (state > 0) {
                if (neighbors < 2 || neighbors > 3) {
                    nextGrid[x][y] = 0;
                } else {
                    nextGrid[x][y] = Math.min(state + 1, 255); // Age
                }
            } else {
                if (neighbors === 3) {
                    nextGrid[x][y] = 1; // Born
                } else {
                    nextGrid[x][y] = 0;
                }
            }
        }
    }

    // Swap
    let temp = grid;
    grid = nextGrid;
    nextGrid = temp;
}

// Rendering
function draw() {
    // Clear with trail effect
    ctx.fillStyle = 'rgba(26, 26, 26, 0.4)'; 
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw cells
    for (let x = 0; x < COLS; x++) {
        for (let y = 0; y < ROWS; y++) {
            if (grid[x][y] > 0) {
                const age = grid[x][y];
                // Color based on age and vertical position
                const hue = (y / ROWS * 60) + (age * 2) + 180; // Blue/Cyan base + position variance
                const sat = 80;
                const light = 50 + (age > 1 ? 0 : 20); // Newborns are brighter
                
                ctx.fillStyle = `hsl(${hue}, ${sat}%, ${light}%)`;
                
                // Draw slightly smaller than cell size for grid effect
                ctx.fillRect(x * CELL_SIZE + 1, y * CELL_SIZE + 1, CELL_SIZE - 2, CELL_SIZE - 2);
            }
        }
    }

    // Draw scan line
    if (isPlaying) {
        ctx.fillStyle = 'rgba(79, 209, 197, 0.3)';
        ctx.fillRect(scanLineX * CELL_SIZE, 0, CELL_SIZE, canvas.height);
    }
}

function loop(timestamp) {
    if (isPlaying) {
        // Update Simulation
        if (timestamp - lastUpdate > simulationSpeed) {
            updateSimulation();
            lastUpdate = timestamp;
        }

        // Advance Scan Line & Play Audio
        // Scan speed depends on tempo (e.g., 8 columns per beat)
        // Let's just advance every few frames for simplicity and smoothness
        if (timestamp - lastScanTime > (1000 / scanSpeed)) {
            scanLineX = (scanLineX + 1) % COLS;
            playColumn(scanLineX);
            lastScanTime = timestamp;
        }
    }
    
    draw();
    animationId = requestAnimationFrame(loop);
}

// Interaction
function handleInput(e) {
    if (e.type === 'mousedown' || e.type === 'touchstart') {
        mouseIsDown = true;
        if (!audioCtx) initAudio();
    }
    
    if (!mouseIsDown) return;
    
    e.preventDefault();
    
    let clientX, clientY;
    if (e.touches) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
    } else {
        clientX = e.clientX;
        clientY = e.clientY;
    }
    
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((clientX - rect.left) / CELL_SIZE);
    const y = Math.floor((clientY - rect.top) / CELL_SIZE);
    
    if (x >= 0 && x < COLS && y >= 0 && y < ROWS) {
        grid[x][y] = 1;
        // Immediate feedback sound
        playNote(y, 0.05, 'triangle'); 
    }
}

// Audio
function initAudio() {
    if (audioCtx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.2;
    masterGain.connect(audioCtx.destination);
}

function playColumn(colIndex) {
    if (!audioCtx) return;
    if (colIndex >= COLS || !grid[colIndex]) return;

    // Check cells in this column
    let activeNotes = [];
    for (let y = 0; y < ROWS; y++) {
        if (grid[colIndex][y] > 0) {
            activeNotes.push(y);
        }
    }

    // Don't play too many notes at once (chaos)
    // Pick a few representative ones if crowded
    if (activeNotes.length > 0) {
        // Play up to 3 notes from the column
        const notesToPlay = activeNotes.sort(() => 0.5 - Math.random()).slice(0, 3);
        notesToPlay.forEach(y => playNote(y, 0.1, 'sine'));
    }
}

function playNote(rowIndex, duration, type) {
    // Map row to pitch (lower rows = lower pitch? No, usually higher y = lower on screen = lower pitch visually?)
    // Let's map Y (0 at top) to high pitch, Y (max) to low pitch.
    // Or map to scale index.
    
    const scaleIndex = Math.floor((1 - (rowIndex / ROWS)) * PENTATONIC_SCALE.length);
    const safeIndex = Math.max(0, Math.min(scaleIndex, PENTATONIC_SCALE.length - 1));
    const freq = PENTATONIC_SCALE[safeIndex];

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    const now = audioCtx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.1);
    
    osc.start(now);
    osc.stop(now + duration + 0.2);
}

init();
