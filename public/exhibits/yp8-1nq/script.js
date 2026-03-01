const canvas = document.getElementById('grid-canvas');
const ctx = canvas.getContext('2d');
const playPauseBtn = document.getElementById('play-pause');
const clearBtn = document.getElementById('clear');
const randomizeBtn = document.getElementById('randomize');
const speedInput = document.getElementById('speed');
const volumeInput = document.getElementById('volume');

// Audio Context
let audioCtx;
let masterGain;
const MAX_VOICES = 8;
let activeVoices = 0;

// Simulation State
let grid = [];
let cols, rows;
const resolution = 20; // Size of each cell
let isPlaying = false;
let lastTime = 0;
let updateInterval = 100; // ms

// Colors
const ALIVE_COLOR = '#00ff00';
const BG_COLOR = 'rgba(0, 0, 0, 0.3)';

// Initialize
function init() {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    
    // Initial random grid
    randomizeGrid();
    
    // Event Listeners
    canvas.addEventListener('click', handleCanvasClick);
    playPauseBtn.addEventListener('click', togglePlay);
    clearBtn.addEventListener('click', clearGrid);
    randomizeBtn.addEventListener('click', randomizeGrid);
    speedInput.addEventListener('input', updateSpeed);
    volumeInput.addEventListener('input', updateVolume);

    // Start loop
    requestAnimationFrame(loop);
}

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    cols = Math.ceil(canvas.width / resolution);
    rows = Math.ceil(canvas.height / resolution);
    
    // Create new grid
    let newGrid = createGrid(cols, rows);
    grid = newGrid;
    randomizeGrid();
    draw();
}

function createGrid(cols, rows) {
    let arr = new Array(cols);
    for (let i = 0; i < arr.length; i++) {
        arr[i] = new Array(rows).fill(0);
    }
    return arr;
}

function randomizeGrid() {
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j] = Math.random() > 0.85 ? 1 : 0;
        }
    }
    draw();
}

function clearGrid() {
    grid = createGrid(cols, rows);
    draw();
}

function handleCanvasClick(e) {
    if (!audioCtx) initAudio();
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const i = Math.floor(x / resolution);
    const j = Math.floor(y / resolution);
    
    if (i >= 0 && i < cols && j >= 0 && j < rows) {
        grid[i][j] = grid[i][j] ? 0 : 1;
        if (grid[i][j]) playSound(i, j);
        draw();
    }
}

function togglePlay() {
    if (!audioCtx) initAudio();
    isPlaying = !isPlaying;
    playPauseBtn.textContent = isPlaying ? "Pause" : "Play";
}

function updateSpeed() {
    // Range 1 (slow) to 60 (fast)
    const val = parseInt(speedInput.value);
    // Map to interval: 1 -> 1000ms, 60 -> 16ms
    // Logarithmic feel might be better but linear is fine
    updateInterval = 1000 / val;
}

function updateVolume() {
    if (masterGain) {
        masterGain.gain.setTargetAtTime(parseFloat(volumeInput.value), audioCtx.currentTime, 0.1);
    }
}

function update() {
    let next = createGrid(cols, rows);
    
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            let state = grid[i][j];
            
            // Count neighbors
            let neighbors = countNeighbors(grid, i, j);

            if (state == 0 && neighbors == 3) {
                next[i][j] = 1;
                // Chance to play sound for birth
                if (Math.random() < 0.15) playSound(i, j);
            } else if (state == 1 && (neighbors < 2 || neighbors > 3)) {
                next[i][j] = 0;
            } else {
                next[i][j] = state;
            }
        }
    }

    grid = next;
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

function draw() {
    // Fade trail effect
    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            if (grid[i][j] == 1) {
                ctx.fillStyle = ALIVE_COLOR;
                ctx.shadowBlur = 15;
                ctx.shadowColor = ALIVE_COLOR;
                ctx.fillRect(i * resolution, j * resolution, resolution - 1, resolution - 1);
                ctx.shadowBlur = 0;
            }
        }
    }
}

function loop(timestamp) {
    if (isPlaying) {
        if (timestamp - lastTime > updateInterval) {
            update();
            draw();
            lastTime = timestamp;
        }
    }
    requestAnimationFrame(loop);
}

// Audio System
function initAudio() {
    if (audioCtx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = parseFloat(volumeInput.value);
    masterGain.connect(audioCtx.destination);
    
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function playSound(x, y) {
    if (!audioCtx) return;
    if (activeVoices >= MAX_VOICES) return;

    activeVoices++;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const panner = audioCtx.createStereoPanner();

    // Frequency based on Y position (higher Y = lower pitch visually, so rows-y is higher pitch)
    // Map 0-rows to 200Hz-800Hz
    const freq = map(rows - y, 0, rows, 150, 600);
    osc.frequency.value = quantizeFrequency(freq);
    
    // Pan based on X position
    const pan = map(x, 0, cols, -0.8, 0.8);
    panner.pan.value = pan;

    osc.type = 'sine';
    
    const now = audioCtx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.3, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    osc.connect(panner);
    panner.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    osc.stop(now + 0.4);

    osc.onended = () => {
        activeVoices--;
        osc.disconnect();
        gain.disconnect();
        panner.disconnect();
    };
}

function map(value, start1, stop1, start2, stop2) {
    return start2 + (stop2 - start2) * ((value - start1) / (stop1 - start1));
}

function quantizeFrequency(freq) {
    // Quantize to C Major Pentatonic
    // C, D, E, G, A
    const baseFreq = 440;
    const note = 12 * Math.log2(freq / baseFreq) + 69;
    const scale = [0, 2, 4, 7, 9]; 
    const octave = Math.floor(note / 12);
    const degree = Math.round(note % 12);
    
    let closest = scale[0];
    let minDiff = Math.abs(degree - scale[0]);
    
    for (let i = 1; i < scale.length; i++) {
        let diff = Math.abs(degree - scale[i]);
        if (diff < minDiff) {
            minDiff = diff;
            closest = scale[i];
        }
    }
    
    const midi = octave * 12 + closest;
    return baseFreq * Math.pow(2, (midi - 69) / 12);
}

// Start
init();
