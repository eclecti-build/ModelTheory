const grid = document.getElementById('grid-container');
const intro = document.getElementById('intro');
let audioCtx;
let isAudioInitialized = false;

// Pentatonic scale (C Major) - extended range for variety
const frequencies = [
    130.81, 146.83, 164.81, 196.00, 220.00, // C3-A3
    261.63, 293.66, 329.63, 392.00, 440.00, // C4-A4
    523.25, 587.33, 659.25, 783.99, 880.00, // C5-A5
    1046.50, 1174.66, 1318.51, 1567.98, 1760.00 // C6-A6
];

const colors = [
    '#FFB7B2', '#FFDAC1', '#E2F0CB', '#B5EAD7', '#C7CEEA', // Pastel Rainbow
    '#f8c471', '#f1948a', '#bb8fce', '#85c1e9', '#76d7c4'
];

let rows = 0;
let cols = 0;
let cells = [];

function initAudio() {
    if (isAudioInitialized) return;
    
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    
    isAudioInitialized = true;
    intro.classList.add('hidden');
    
    // Master compressor to avoid clipping
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-24, audioCtx.currentTime);
    compressor.knee.setValueAtTime(30, audioCtx.currentTime);
    compressor.ratio.setValueAtTime(12, audioCtx.currentTime);
    compressor.attack.setValueAtTime(0.003, audioCtx.currentTime);
    compressor.release.setValueAtTime(0.25, audioCtx.currentTime);
    compressor.connect(audioCtx.destination);
    
    window.masterOutput = compressor;
}

function playTone(row, col) {
    if (!audioCtx || !isAudioInitialized) return;

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    // Create a harmonic progression based on position
    // Use diagonals (row + col) for pitch mapping
    const index = (row + col) % frequencies.length;
    const freq = frequencies[index];
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    // Gentle envelope
    const now = audioCtx.currentTime;
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(0.05, now + 0.05); // Attack
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.8); // Decay
    
    osc.connect(gainNode);
    gainNode.connect(window.masterOutput || audioCtx.destination);
    
    osc.start(now);
    osc.stop(now + 1.0);
}

function triggerCell(index, propagate = false) {
    if (index < 0 || index >= cells.length) return;
    
    const cell = cells[index];
    if (cell.classList.contains('active')) return; // Debounce visual
    
    const row = Math.floor(index / cols);
    const col = index % cols;
    
    // Visual
    cell.classList.add('active');
    const color = colors[(row * 7 + col * 3) % colors.length];
    cell.style.backgroundColor = color;
    
    setTimeout(() => {
        cell.classList.remove('active');
        cell.style.backgroundColor = '#ffffff';
    }, 400);

    // Audio
    if (isAudioInitialized) {
        playTone(row, col);
    }
    
    // Ripple propagation (optional)
    if (propagate) {
        const neighbors = [
            index - 1, index + 1, // Left, Right
            index - cols, index + cols // Up, Down
        ];
        
        neighbors.forEach(nIndex => {
            // Check boundaries
            const nRow = Math.floor(nIndex / cols);
            const nCol = nIndex % cols;
            // Prevent wrapping
            if (Math.abs(nRow - row) + Math.abs(nCol - col) === 1) {
                setTimeout(() => triggerCell(nIndex, false), 100);
            }
        });
    }
}

function initGrid() {
    grid.innerHTML = '';
    cells = [];
    
    const width = window.innerWidth;
    const height = window.innerHeight;
    const cellSize = 60; // Slightly larger for better interaction
    
    cols = Math.ceil(width / cellSize);
    rows = Math.ceil(height / cellSize);
    
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    
    for (let i = 0; i < rows * cols; i++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        grid.appendChild(cell);
        cells.push(cell);
        
        cell.addEventListener('mouseenter', () => {
            triggerCell(i, false);
        });
        
        // Mobile touch support
        cell.addEventListener('touchstart', (e) => {
            e.preventDefault(); // Prevent scroll
            if (!isAudioInitialized) initAudio();
            triggerCell(i, true); // Propagate on tap
        });
    }
}

// Global initialization triggers
['click', 'keydown', 'touchstart'].forEach(evt => {
    document.body.addEventListener(evt, () => {
        if (!isAudioInitialized) initAudio();
    }, { once: true });
});

// Resize handler
let resizeTimeout;
window.addEventListener('resize', () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(initGrid, 200);
});

initGrid();
