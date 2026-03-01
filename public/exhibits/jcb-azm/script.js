const canvas = document.getElementById('gridCanvas');
const ctx = canvas.getContext('2d', { alpha: false });
const playPauseBtn = document.getElementById('playPauseBtn');
const clearBtn = document.getElementById('clearBtn');
const randomizeBtn = document.getElementById('randomizeBtn');
const speedRange = document.getElementById('speedRange');
const volumeRange = document.getElementById('volumeRange');
const startBtn = document.getElementById('startBtn');
const overlay = document.getElementById('overlay');
const statusDiv = document.getElementById('status');

const CELL_SIZE = 10;
let gridWidth = 0;
let gridHeight = 0;
let grid = [];
let nextGrid = [];
let isPlaying = false;
let animationId;
let lastFrameTime = 0;
let generation = 0;
let speed = 10; 
let audioContext;
let masterGain;

// Audio Setup
function initAudio() {
    if (audioContext) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioContext = new AudioContext();
    masterGain = audioContext.createGain();
    masterGain.gain.value = parseFloat(volumeRange.value);
    masterGain.connect(audioContext.destination);
}

function playSound(x, y) {
    if (!audioContext || audioContext.state === 'suspended') {
        if(audioContext) audioContext.resume();
        return;
    }

    const osc = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    // Mapping Y position to frequency (pentatonic scale)
    // Lower Y (top of screen) = higher pitch? Or reverse?
    // Let's make higher Y (bottom) lower pitch.
    // Base frequency 220Hz
    const baseFreq = 220;
    // Pentatonic scale intervals
    const scale = [0, 2, 4, 7, 9]; 
    const noteIndex = (gridHeight - y) % scale.length;
    const octave = Math.floor((gridHeight - y) / scale.length);
    
    // Frequency calculation
    const frequency = baseFreq * Math.pow(2, (octave * 12 + scale[noteIndex]) / 12);
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, audioContext.currentTime);

    // Envelope
    const now = audioContext.currentTime;
    const volume = 0.3 / (isPlaying ? 5 : 1); // Reduce volume if many might play
    
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(volume, now + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gainNode);
    gainNode.connect(masterGain);

    osc.start(now);
    osc.stop(now + 0.15);
}

// Grid Logic
function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const newGridWidth = Math.ceil(canvas.width / CELL_SIZE);
    const newGridHeight = Math.ceil(canvas.height / CELL_SIZE);

    if (newGridWidth !== gridWidth || newGridHeight !== gridHeight) {
        gridWidth = newGridWidth;
        gridHeight = newGridHeight;
        initGrid();
        randomize(); // Start with random on resize/init
    }
    draw();
}

function initGrid() {
    grid = new Uint8Array(gridWidth * gridHeight);
    nextGrid = new Uint8Array(gridWidth * gridHeight);
}

function getIndex(x, y) {
    return y * gridWidth + x;
}

function randomize() {
    for (let i = 0; i < grid.length; i++) {
        grid[i] = Math.random() > 0.85 ? 1 : 0;
    }
    generation = 0;
    draw();
    updateStatus();
}

function clear() {
    grid.fill(0);
    generation = 0;
    draw();
    updateStatus();
}

function updateStatus() {
    statusDiv.textContent = `Generation: ${generation}`;
}

function update() {
    let hasChanges = false;
    let birthCount = 0;

    // We can optimize neighbor counting but simple loop is fine for this scale
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            const index = getIndex(x, y);
            const state = grid[index];
            let neighbors = 0;

            // Check 8 neighbors
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    
                    // Wrap around
                    const nx = (x + dx + gridWidth) % gridWidth;
                    const ny = (y + dy + gridHeight) % gridHeight;
                    
                    neighbors += grid[ny * gridWidth + nx];
                }
            }

            // Game of Life Rules
            if (state === 0 && neighbors === 3) {
                nextGrid[index] = 1;
                hasChanges = true;
                // Chance to play sound on birth
                if (Math.random() > 0.95 && birthCount < 5) {
                    playSound(x, y);
                    birthCount++;
                }
            } else if (state === 1 && (neighbors < 2 || neighbors > 3)) {
                nextGrid[index] = 0;
                hasChanges = true;
            } else {
                nextGrid[index] = state;
            }
        }
    }

    // Swap buffers
    const temp = grid;
    grid = nextGrid;
    nextGrid = temp;
    
    if (hasChanges) {
        generation++;
        updateStatus();
    }
}

function draw() {
    // Clear background
    ctx.fillStyle = '#0d0d0d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw live cells
    ctx.fillStyle = '#00ffcc';
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            if (grid[getIndex(x, y)] === 1) {
                ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE - 1, CELL_SIZE - 1);
            }
        }
    }
}

function loop(timestamp) {
    if (!isPlaying) return;

    const interval = 1000 / speed;
    const elapsed = timestamp - lastFrameTime;

    if (elapsed > interval) {
        update();
        draw();
        lastFrameTime = timestamp - (elapsed % interval);
    }

    animationId = requestAnimationFrame(loop);
}

function togglePlay() {
    if (!isPlaying) {
        isPlaying = true;
        playPauseBtn.textContent = 'Pause';
        if (!audioContext) initAudio();
        if (audioContext.state === 'suspended') audioContext.resume();
        lastFrameTime = performance.now();
        loop(lastFrameTime);
    } else {
        isPlaying = false;
        playPauseBtn.textContent = 'Play';
        cancelAnimationFrame(animationId);
    }
}

function handleInteraction(e) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / CELL_SIZE);
    const y = Math.floor((e.clientY - rect.top) / CELL_SIZE);
    
    if (x >= 0 && x < gridWidth && y >= 0 && y < gridHeight) {
        const index = getIndex(x, y);
        // Toggle cell
        grid[index] = grid[index] ? 0 : 1;
        draw();
        if (grid[index]) playSound(x, y);
    }
}

// Event Listeners
window.addEventListener('resize', resize);

playPauseBtn.addEventListener('click', togglePlay);

clearBtn.addEventListener('click', () => {
    clear();
    if (isPlaying) togglePlay();
});

randomizeBtn.addEventListener('click', randomize);

speedRange.addEventListener('input', (e) => {
    speed = parseInt(e.target.value);
});

volumeRange.addEventListener('input', (e) => {
    if (masterGain) {
        masterGain.gain.setTargetAtTime(parseFloat(e.target.value), audioContext.currentTime, 0.1);
    }
});

canvas.addEventListener('mousedown', (e) => {
    handleInteraction(e);
    canvas.addEventListener('mousemove', handleInteraction);
});

canvas.addEventListener('mouseup', () => {
    canvas.removeEventListener('mousemove', handleInteraction);
});

canvas.addEventListener('mouseleave', () => {
    canvas.removeEventListener('mousemove', handleInteraction);
});

startBtn.addEventListener('click', () => {
    overlay.classList.add('hidden');
    initAudio();
    resize();
    // Don't randomize here, rely on initial resize or user interaction
    // Actually, user expects something to happen
    randomize(); 
    togglePlay();
});

// Initial setup
resize();
