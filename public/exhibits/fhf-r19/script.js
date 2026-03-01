const canvas = document.getElementById('grid');
const ctx = canvas.getContext('2d', { alpha: false }); // Optimize for no alpha
const overlay = document.getElementById('overlay');
const controls = document.getElementById('controls');
const resetButton = document.getElementById('reset');
const speedInput = document.getElementById('speed');
const volumeInput = document.getElementById('volume');

// Offscreen canvas for low-res rendering
const offscreen = document.createElement('canvas');
const offCtx = offscreen.getContext('2d', { alpha: false });

let width, height;
const cellSize = 4;
let gridWidth, gridHeight;
let grid = [];
let nextGrid = [];
const states = 16;
const threshold = 3; // Cyclic CA parameter
let isRunning = false;
let audioCtx;
let oscillators = []; // Array of { osc, gain }
let masterGain;
let animationId;
let lastTime = 0;
let speed = 10; // Updates per second target
let hueMap = []; // Precomputed RGB integer values for 32-bit writes

function initColors() {
    hueMap = new Uint32Array(states);
    for (let i = 0; i < states; i++) {
        const hue = i / states;
        const sat = 0.6;
        const lig = 0.5;
        
        // HSL to RGB
        let r, g, b;
        if (sat === 0) {
            r = g = b = lig; 
        } else {
            const hue2rgb = (p, q, t) => {
                if (t < 0) t += 1;
                if (t > 1) t -= 1;
                if (t < 1/6) return p + (q - p) * 6 * t;
                if (t < 1/2) return q;
                if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
                return p;
            };
            const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
            const p = 2 * lig - q;
            r = hue2rgb(p, q, hue + 1/3);
            g = hue2rgb(p, q, hue);
            b = hue2rgb(p, q, hue - 1/3);
        }
        
        // ABGR order for little-endian 32-bit writes
        const rVal = Math.round(r * 255);
        const gVal = Math.round(g * 255);
        const bVal = Math.round(b * 255);
        
        // 0xAABBGGRR
        hueMap[i] = (255 << 24) | (bVal << 16) | (gVal << 8) | rVal;
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Disable smoothing for crisp pixels
    ctx.imageSmoothingEnabled = false;
    
    gridWidth = Math.ceil(width / cellSize);
    gridHeight = Math.ceil(height / cellSize);
    
    offscreen.width = gridWidth;
    offscreen.height = gridHeight;
    
    initGrid();
}

function initGrid() {
    grid = new Uint8Array(gridWidth * gridHeight);
    nextGrid = new Uint8Array(gridWidth * gridHeight);
    
    for (let i = 0; i < grid.length; i++) {
        grid[i] = Math.floor(Math.random() * states);
    }
}

function update() {
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            const idx = y * gridWidth + x;
            const state = grid[idx];
            const nextState = (state + 1) % states;
            let count = 0;
            
            // Moore neighborhood with wrap-around
            for (let dy = -1; dy <= 1; dy++) {
                const ny = (y + dy + gridHeight) % gridHeight;
                const yOffset = ny * gridWidth;
                
                for (let dx = -1; dx <= 1; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    
                    const nx = (x + dx + gridWidth) % gridWidth;
                    if (grid[yOffset + nx] === nextState) {
                        count++;
                    }
                }
            }
            
            if (count >= threshold) {
                nextGrid[idx] = nextState;
            } else {
                nextGrid[idx] = state;
            }
        }
    }
    
    // Swap
    [grid, nextGrid] = [nextGrid, grid];
}

function draw() {
    // Write directly to offscreen canvas imageData
    const imgData = offCtx.createImageData(gridWidth, gridHeight);
    const buf = new Uint32Array(imgData.data.buffer);
    
    // Copy grid states to pixel buffer using precomputed colors
    for (let i = 0; i < grid.length; i++) {
        buf[i] = hueMap[grid[i]];
    }
    
    offCtx.putImageData(imgData, 0, 0);
    
    // Scale up to main canvas
    ctx.drawImage(offscreen, 0, 0, gridWidth, gridHeight, 0, 0, width, height);
}

function initAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.5;
    masterGain.connect(audioCtx.destination);
    
    // Create oscillator bank
    // Using a pentatonic scale for pleasant harmony
    // C4, D4, E4, G4, A4, C5, D5, E5
    const freqs = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25];
    
    freqs.forEach(f => {
        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        
        const gain = audioCtx.createGain();
        gain.gain.value = 0;
        
        osc.connect(gain);
        gain.connect(masterGain);
        
        oscillators.push({ osc, gain, freq: f });
        osc.start();
    });
}

function updateAudio() {
    if (!audioCtx || audioCtx.state === 'suspended') return;
    
    const now = audioCtx.currentTime;
    const zoneWidth = Math.floor(gridWidth / oscillators.length);
    
    // Map each oscillator to a vertical slice of the grid
    for (let i = 0; i < oscillators.length; i++) {
        const startX = i * zoneWidth;
        const endX = startX + zoneWidth;
        
        // Sample activity in this zone
        let sum = 0;
        let samples = 0;
        
        // Random sampling for performance
        for (let k = 0; k < 50; k++) {
            const rx = startX + Math.floor(Math.random() * (endX - startX));
            const ry = Math.floor(Math.random() * gridHeight);
            const idx = ry * gridWidth + rx;
            sum += grid[idx];
            samples++;
        }
        
        const avgState = sum / samples;
        const normalized = avgState / states; // 0.0 to 1.0
        
        // Volume based on state value (higher state = louder)
        // This creates a swelling effect as waves pass through
        const targetVol = normalized * 0.25; 
        
        // Smooth transition
        oscillators[i].gain.gain.setTargetAtTime(targetVol, now, 0.2);
        
        // Slight detune based on state for richness
        const detuneAmount = (normalized - 0.5) * 20; // +/- 10 cents
        oscillators[i].osc.detune.setTargetAtTime(detuneAmount, now, 0.2);
    }
}

function loop(time) {
    animationId = requestAnimationFrame(loop);
    
    const elapsed = time - lastTime;
    const interval = 1000 / speed;
    
    if (elapsed > interval) {
        lastTime = time - (elapsed % interval);
        
        if (isRunning) {
            update();
            draw();
            updateAudio();
        }
    }
}

// UI Handlers
overlay.addEventListener('click', () => {
    overlay.style.opacity = 0;
    setTimeout(() => {
        overlay.style.display = 'none';
        controls.classList.remove('hidden');
        controls.classList.add('visible');
    }, 500);
    
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    
    isRunning = true;
    lastTime = performance.now();
    loop(lastTime);
});

resetButton.addEventListener('click', () => {
    initGrid();
    draw();
});

speedInput.addEventListener('input', (e) => {
    speed = parseInt(e.target.value);
});

volumeInput.addEventListener('input', (e) => {
    if (masterGain) {
        masterGain.gain.setTargetAtTime(parseFloat(e.target.value), audioCtx.currentTime, 0.1);
    }
});

window.addEventListener('resize', () => {
    resize();
    draw();
});

// Start
initColors();
resize();
draw();
