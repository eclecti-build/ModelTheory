// Configuration
const GRID_SIZE = 256;
const DIFFUSION_A = 1.0;
const DIFFUSION_B = 0.5;

// Initial Gray-Scott parameters (Mitosis-like)
let FEED = 0.0367;
let KILL = 0.0649;

// State
let gridA = new Float32Array(GRID_SIZE * GRID_SIZE);
let gridB = new Float32Array(GRID_SIZE * GRID_SIZE);
let nextA = new Float32Array(GRID_SIZE * GRID_SIZE);
let nextB = new Float32Array(GRID_SIZE * GRID_SIZE);

// DOM
const canvas = document.getElementById('display');
const ctx = canvas.getContext('2d', { alpha: false }); // Optimization
const intro = document.getElementById('intro');
const startBtn = document.getElementById('start');
const feedVal = document.getElementById('feed-val');
const killVal = document.getElementById('kill-val');
const entropyVal = document.getElementById('entropy-val');

// Audio
let audioCtx;
let noiseNode;
let filterNode;
let oscillator;
let gainNode;
let isRunning = false;
let animationFrameId;

// Resolution
canvas.width = GRID_SIZE;
canvas.height = GRID_SIZE;

function initGrid() {
    for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
        gridA[i] = 1.0;
        gridB[i] = 0.0;
    }
    
    // Multiple random seeds
    for(let k=0; k<5; k++) {
        const cx = Math.floor(Math.random() * GRID_SIZE);
        const cy = Math.floor(Math.random() * GRID_SIZE);
        const r = 5 + Math.random() * 5;
        
        for (let x = cx - r; x < cx + r; x++) {
            for (let y = cy - r; y < cy + r; y++) {
                const tx = (x + GRID_SIZE) % GRID_SIZE;
                const ty = (y + GRID_SIZE) % GRID_SIZE;
                const idx = tx + ty * GRID_SIZE;
                gridB[idx] = 1.0;
            }
        }
    }
}

// Inlined Laplacian for performance
function update() {
    let totalB = 0;

    for (let y = 0; y < GRID_SIZE; y++) {
        // Pre-calculate Y offsets
        const y0 = y * GRID_SIZE;
        const yMinus = ((y - 1 + GRID_SIZE) % GRID_SIZE) * GRID_SIZE;
        const yPlus = ((y + 1) % GRID_SIZE) * GRID_SIZE;

        for (let x = 0; x < GRID_SIZE; x++) {
            const i = x + y0;
            
            // X Neighbors
            const xMinus = (x - 1 + GRID_SIZE) % GRID_SIZE;
            const xPlus = (x + 1) % GRID_SIZE;
            
            // Laplacian Kernel
            // 0.05  0.2  0.05
            // 0.2  -1.0  0.2
            // 0.05  0.2  0.05
            
            const idxL = xMinus + y0;
            const idxR = xPlus + y0;
            const idxU = x + yMinus;
            const idxD = x + yPlus;
            
            const idxUL = xMinus + yMinus;
            const idxUR = xPlus + yMinus;
            const idxDL = xMinus + yPlus;
            const idxDR = xPlus + yPlus;

            const a = gridA[i];
            const b = gridB[i];
            
            // Calculate Laplacian A
            let lapA = (gridA[idxL] + gridA[idxR] + gridA[idxU] + gridA[idxD]) * 0.2 +
                       (gridA[idxUL] + gridA[idxUR] + gridA[idxDL] + gridA[idxDR]) * 0.05 -
                       a;

            // Calculate Laplacian B
            let lapB = (gridB[idxL] + gridB[idxR] + gridB[idxU] + gridB[idxD]) * 0.2 +
                       (gridB[idxUL] + gridB[idxUR] + gridB[idxDL] + gridB[idxDR]) * 0.05 -
                       b;

            // Reaction
            const reaction = a * b * b;
            
            // Update
            let newA = a + (DIFFUSION_A * lapA - reaction + FEED * (1 - a));
            let newB = b + (DIFFUSION_B * lapB + reaction - (KILL + FEED) * b);
            
            // Clamp
            newA = Math.max(0, Math.min(1, newA));
            newB = Math.max(0, Math.min(1, newB));
            
            nextA[i] = newA;
            nextB[i] = newB;
            
            totalB += newB;
        }
    }
    
    // Swap
    let tempA = gridA; gridA = nextA; nextA = tempA;
    let tempB = gridB; gridB = nextB; nextB = tempB;
    
    return totalB;
}

const imageData = ctx.createImageData(GRID_SIZE, GRID_SIZE);
const buf = new Uint32Array(imageData.data.buffer);

function draw(totalB) {
    // Direct pixel manipulation using Uint32 for speed
    // Format is ABGR (little endian)
    
    for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
        const a = gridA[i];
        const b = gridB[i];
        
        // Coloring:
        // A is substrate (white-ish)
        // B is life (color)
        
        let c = 0;
        if (b > 0.1) {
            // Active cells
            const val = Math.floor(b * 255);
            // Cyan/Teal palette
            // R=0, G=val, B=255, A=255
            c = (255 << 24) | (255 << 16) | (val << 8) | 0;
        } else {
            // Background / Dead substrate
            const val = Math.floor(a * 50);
            c = (255 << 24) | (val << 16) | (val << 8) | val;
        }
        buf[i] = c;
    }
    
    ctx.putImageData(imageData, 0, 0);

    // Update UI
    feedVal.textContent = FEED.toFixed(4);
    killVal.textContent = KILL.toFixed(4);
    
    const entropy = totalB / (GRID_SIZE * GRID_SIZE);
    entropyVal.textContent = (entropy * 100).toFixed(1) + "%";

    updateAudio(entropy);
}

function updateAudio(entropy) {
    if (!audioCtx) return;
    
    const now = audioCtx.currentTime;
    
    // Map entropy (0-1 approx, usually low like 0.2) to audio params
    const freq = 50 + (entropy * 500);
    oscillator.frequency.setTargetAtTime(freq, now, 0.1);
    
    const vol = Math.min(0.3, entropy * 2.0);
    gainNode.gain.setTargetAtTime(vol, now, 0.1);
    
    const filterFreq = 100 + (entropy * 2000);
    filterNode.frequency.setTargetAtTime(filterFreq, now, 0.1);
}

// Controls
function handleInput(x, y) {
    // Map 0-1 input to Gray-Scott parameter space
    // Feed: 0.01 - 0.1
    // Kill: 0.045 - 0.07
    FEED = 0.01 + (x * 0.09);
    KILL = 0.045 + (y * 0.025);
}

window.addEventListener('mousemove', e => {
    if (isRunning) handleInput(e.clientX/window.innerWidth, e.clientY/window.innerHeight);
});

window.addEventListener('touchmove', e => {
    if (isRunning) handleInput(e.touches[0].clientX/window.innerWidth, e.touches[0].clientY/window.innerHeight);
});

// Init Audio
function initAudioSystem() {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    
    // Background rumble (Brown noise approx)
    const bufferSize = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + (0.02 * white)) / 1.02;
        lastOut = data[i];
        data[i] *= 3.5; 
    }
    
    noiseNode = audioCtx.createBufferSource();
    noiseNode.buffer = buffer;
    noiseNode.loop = true;
    
    filterNode = audioCtx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.value = 200;
    
    const noiseGain = audioCtx.createGain();
    noiseGain.gain.value = 0.5;
    
    noiseNode.connect(filterNode);
    filterNode.connect(noiseGain);
    noiseGain.connect(audioCtx.destination);
    
    // Drone
    oscillator = audioCtx.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = 60;
    
    gainNode = audioCtx.createGain();
    gainNode.gain.value = 0;
    
    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    noiseNode.start();
    oscillator.start();
}

function loop() {
    let totalB = 0;
    // 8 steps per frame for speed
    for(let i=0; i<8; i++) totalB = update();
    draw(totalB);
    animationFrameId = requestAnimationFrame(loop);
}

startBtn.addEventListener('click', () => {
    initGrid();
    initAudioSystem();
    intro.classList.add('hidden');
    isRunning = true;
    loop();
});

// Resize handler
window.addEventListener('resize', () => {
    // Canvas is fixed resolution, CSS handles display size
});
