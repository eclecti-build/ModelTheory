// Configuration
const GRID_SIZE = 128; 
const FEED = 0.055;
const KILL = 0.062;
const DIFFUSION_A = 1.0;
const DIFFUSION_B = 0.5;
const TIMESTEP = 1.0;

// State
let gridA = new Float32Array(GRID_SIZE * GRID_SIZE).fill(1.0);
let gridB = new Float32Array(GRID_SIZE * GRID_SIZE).fill(0.0);
let nextA = new Float32Array(GRID_SIZE * GRID_SIZE);
let nextB = new Float32Array(GRID_SIZE * GRID_SIZE);

// Canvas
const canvas = document.getElementById('simulation');
const ctx = canvas.getContext('2d', { alpha: false });
canvas.width = GRID_SIZE;
canvas.height = GRID_SIZE;

const imgData = ctx.createImageData(GRID_SIZE, GRID_SIZE);
const pixels = imgData.data;

// Audio
let audioCtx;
let masterGain;
let filter;
let osc1, osc2, osc3;
let isAudioInit = false;

// Interaction
let mouseX = 0;
let mouseY = 0;
let isMouseDown = false;

// UI
const statusText = document.getElementById('status-text');
const energyVal = document.getElementById('energy-val');
const freqVal = document.getElementById('freq-val');
const startBtn = document.getElementById('start-btn');
const uiControls = document.querySelector('.controls');

function init() {
    seed(GRID_SIZE / 2, GRID_SIZE / 2, 5);
    
    window.addEventListener('resize', handleResize);
    handleResize();

    // Mouse/Touch
    const updatePos = (e) => {
        const rect = canvas.getBoundingClientRect();
        // Calculate scale based on the visual size vs grid size
        const visualWidth = rect.width;
        const visualHeight = rect.height;
        
        // Map client coordinates to grid coordinates (0 to GRID_SIZE)
        const x = (e.clientX - rect.left) / visualWidth * GRID_SIZE;
        const y = (e.clientY - rect.top) / visualHeight * GRID_SIZE;
        
        mouseX = Math.floor(x);
        mouseY = Math.floor(y);

        if (isAudioInit && audioCtx) {
            // Audio feedback
            const freq = 100 + (x / GRID_SIZE) * 1000;
            const q = (y / GRID_SIZE) * 20;
            if (filter) {
                filter.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.1);
                filter.Q.setTargetAtTime(q, audioCtx.currentTime, 0.1);
            }
            freqVal.innerText = Math.round(freq);
        }
    };

    document.addEventListener('mousemove', updatePos);
    document.addEventListener('touchmove', (e) => {
        e.preventDefault();
        updatePos(e.touches[0]);
    }, { passive: false });

    const down = () => isMouseDown = true;
    const up = () => isMouseDown = false;

    document.addEventListener('mousedown', down);
    document.addEventListener('mouseup', up);
    document.addEventListener('touchstart', down);
    document.addEventListener('touchend', up);

    startBtn.addEventListener('click', startAudio);

    requestAnimationFrame(loop);
}

function handleResize() {
    // Canvas CSS handles the scaling
}

function seed(x, y, radius) {
    for (let i = Math.max(0, x - radius); i < Math.min(GRID_SIZE, x + radius); i++) {
        for (let j = Math.max(0, y - radius); j < Math.min(GRID_SIZE, y + radius); j++) {
            const dx = i - x;
            const dy = j - y;
            if (dx*dx + dy*dy < radius*radius) {
                const idx = Math.floor(i) + Math.floor(j) * GRID_SIZE;
                gridB[idx] = 1.0;
            }
        }
    }
}

function update() {
    let avgB = 0;

    for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
            const i = x + y * GRID_SIZE;
            
            const a = gridA[i];
            const b = gridB[i];

            // Toroidal wrap
            const xm1 = (x - 1 + GRID_SIZE) % GRID_SIZE;
            const xp1 = (x + 1) % GRID_SIZE;
            const ym1 = (y - 1 + GRID_SIZE) % GRID_SIZE;
            const yp1 = (y + 1) % GRID_SIZE;

            // Neighbors
            // Center is at (x, y)
            const n_xm1_y = gridB[xm1 + y*GRID_SIZE]; // Left
            const n_xp1_y = gridB[xp1 + y*GRID_SIZE]; // Right
            const n_x_ym1 = gridB[x + ym1*GRID_SIZE]; // Up
            const n_x_yp1 = gridB[x + yp1*GRID_SIZE]; // Down
            
            // Diagonals
            const n_xm1_ym1 = gridB[xm1 + ym1*GRID_SIZE];
            const n_xp1_ym1 = gridB[xp1 + ym1*GRID_SIZE];
            const n_xm1_yp1 = gridB[xm1 + yp1*GRID_SIZE];
            const n_xp1_yp1 = gridB[xp1 + yp1*GRID_SIZE];

            // Reuse neighbor lookups for A to save ops? No, distinct arrays.
            // But we can optimize by only calculating indices once.
            
            // Laplacian B
            const lapB = (
                n_xm1_y * 0.2 + n_xp1_y * 0.2 + n_x_ym1 * 0.2 + n_x_yp1 * 0.2 +
                n_xm1_ym1 * 0.05 + n_xp1_ym1 * 0.05 + n_xm1_yp1 * 0.05 + n_xp1_yp1 * 0.05
            ) - b;

            // Laplacian A
            const lapA = (
                gridA[xm1 + y*GRID_SIZE] * 0.2 + 
                gridA[xp1 + y*GRID_SIZE] * 0.2 + 
                gridA[x + ym1*GRID_SIZE] * 0.2 + 
                gridA[x + yp1*GRID_SIZE] * 0.2 + 
                gridA[xm1 + ym1*GRID_SIZE] * 0.05 + 
                gridA[xp1 + ym1*GRID_SIZE] * 0.05 + 
                gridA[xm1 + yp1*GRID_SIZE] * 0.05 + 
                gridA[xp1 + yp1*GRID_SIZE] * 0.05
            ) - a;

            // Reaction-Diffusion
            const abb = a * b * b;
            
            let nA = a + (DIFFUSION_A * lapA - abb + FEED * (1 - a)) * TIMESTEP;
            let nB = b + (DIFFUSION_B * lapB + abb - (KILL + FEED) * b) * TIMESTEP;

            if (nA < 0) nA = 0; if (nA > 1) nA = 1;
            if (nB < 0) nB = 0; if (nB > 1) nB = 1;

            nextA[i] = nA;
            nextB[i] = nB;
            
            avgB += nB;
        }
    }

    // Input Injection
    if (isMouseDown) {
        const r = 2;
        for (let i = -r; i <= r; i++) {
            for (let j = -r; j <= r; j++) {
                const px = (mouseX + i + GRID_SIZE) % GRID_SIZE;
                const py = (mouseY + j + GRID_SIZE) % GRID_SIZE;
                if (i*i + j*j <= r*r) {
                    nextB[px + py * GRID_SIZE] = 0.9;
                }
            }
        }
    }

    // Swap
    let temp = gridA; gridA = nextA; nextA = temp;
    temp = gridB; gridB = nextB; nextB = temp;

    // Render
    for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
        const b = gridB[i];
        const val = Math.floor(b * 255);
        
        const pxIdx = i * 4;
        
        // Toxic Green Palette
        // Dark regions are black
        // Active regions go from dark green to bright neon green to white
        
        let r, g, bl;
        
        if (b < 0.2) {
            r = 0; g = val; bl = 0;
        } else if (b < 0.4) {
            r = 0; g = val * 2; bl = val * 0.5;
        } else {
            r = (b - 0.4) * 255 * 2;
            g = 255;
            bl = (b - 0.4) * 255;
        }

        pixels[pxIdx] = r;
        pixels[pxIdx+1] = g;
        pixels[pxIdx+2] = bl;
        pixels[pxIdx+3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    // Update UI Stats
    const energy = Math.floor(avgB);
    energyVal.innerText = energy;

    // Audio Modulation
    if (isAudioInit && audioCtx) {
        // Slow amplitude modulation based on total B
        const targetGain = Math.min(0.05 + (energy / 500), 0.4);
        masterGain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.1);
    }
}

function loop() {
    update();
    requestAnimationFrame(loop);
}

function startAudio() {
    if (isAudioInit) return;
    
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.0;
    
    filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1000;
    filter.Q.value = 5;

    // Drone
    osc1 = audioCtx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 55; // A1
    
    osc2 = audioCtx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 110.00; // A2

    osc3 = audioCtx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.value = 164.81; // E3
    
    osc1.connect(filter);
    osc2.connect(filter);
    osc3.connect(filter);
    
    filter.connect(masterGain);
    masterGain.connect(audioCtx.destination);
    
    osc1.start();
    osc2.start();
    osc3.start();

    // Fade in
    masterGain.gain.linearRampToValueAtTime(0.2, audioCtx.currentTime + 2);

    isAudioInit = true;
    uiControls.classList.add('hidden');
    statusText.innerText = "ACTIVE";
    statusText.style.color = "#00ff41";
}

init();
