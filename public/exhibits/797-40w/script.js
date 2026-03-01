// Configuration
const GRID_SIZE = 64; 
let width, height;
let ctx;
let imageData;
let animationId;
let lastTime = 0;

// Simulation State
let cells = new Float32Array(GRID_SIZE * GRID_SIZE);
let nextCells = new Float32Array(GRID_SIZE * GRID_SIZE);

// Controls
const controls = {
    coupling: 0.1,
    speed: 0.05,
    noise: 0.01
};

// Audio State
let audioCtx;
let oscillators = []; // Array of { oscNode, gainNode }
let masterGain;
let filterNode;
let isAudioEnabled = false;

// DOM Elements
const canvas = document.getElementById('grid-canvas');
const couplingInput = document.getElementById('coupling');
const speedInput = document.getElementById('speed');
const noiseInput = document.getElementById('noise');
const audioToggle = document.getElementById('audio-toggle');

// Initialize
function init() {
    resize();
    initGrid();
    setupControls();
    lastTime = performance.now();
    animationId = requestAnimationFrame(loop);
}

function resize() {
    canvas.width = GRID_SIZE;
    canvas.height = GRID_SIZE;
    
    ctx = canvas.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = false;
    
    imageData = ctx.createImageData(GRID_SIZE, GRID_SIZE);
}

function initGrid() {
    for (let i = 0; i < cells.length; i++) {
        cells[i] = Math.random() * Math.PI * 2;
    }
}

function getIndex(x, y) {
    x = (x + GRID_SIZE) % GRID_SIZE;
    y = (y + GRID_SIZE) % GRID_SIZE;
    return y * GRID_SIZE + x;
}

function update(dt) {
    const K = controls.coupling;
    const omega = controls.speed;
    const noiseLevel = controls.noise;

    for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
            const idx = y * GRID_SIZE + x;
            const theta = cells[idx];
            
            let interaction = 0;
            
            // Neighbors (Moore neighborhood)
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    
                    const neighborIdx = getIndex(x + dx, y + dy);
                    const neighborTheta = cells[neighborIdx];
                    
                    interaction += Math.sin(neighborTheta - theta);
                }
            }
            
            interaction /= 8;
            
            const noise = (Math.random() - 0.5) * noiseLevel;
            
            // Update phase: Kuramoto-like
            let newTheta = theta + omega + (K * interaction * 5.0) + noise;
            
            // Normalize to [0, 2π]
            if (newTheta > Math.PI * 2) newTheta -= Math.PI * 2;
            if (newTheta < 0) newTheta += Math.PI * 2;
            
            nextCells[idx] = newTheta;
        }
    }

    // Swap buffers
    const temp = cells;
    cells = nextCells;
    nextCells = temp;

    if (isAudioEnabled && audioCtx) {
        updateAudio();
    }
}

function draw() {
    const data = imageData.data;

    for (let i = 0; i < cells.length; i++) {
        const theta = cells[i];
        
        // Cyclic RGB mapping
        // R = sin(theta)
        // G = sin(theta + 2π/3)
        // B = sin(theta + 4π/3)
        
        const r = (Math.sin(theta) + 1) * 127.5;
        const g = (Math.sin(theta + 2.094) + 1) * 127.5; 
        const b = (Math.sin(theta + 4.188) + 1) * 127.5;
        
        const pixelIdx = i * 4;
        data[pixelIdx] = r;
        data[pixelIdx + 1] = g;
        data[pixelIdx + 2] = b;
        data[pixelIdx + 3] = 255;
    }
    
    ctx.putImageData(imageData, 0, 0);
}

function loop(timestamp) {
    const dt = timestamp - lastTime;
    lastTime = timestamp;

    update(dt);
    draw();
    
    animationId = requestAnimationFrame(loop);
}

function setupControls() {
    couplingInput.addEventListener('input', (e) => controls.coupling = parseFloat(e.target.value));
    speedInput.addEventListener('input', (e) => controls.speed = parseFloat(e.target.value));
    noiseInput.addEventListener('input', (e) => controls.noise = parseFloat(e.target.value));
    
    audioToggle.addEventListener('click', toggleAudio);

    canvas.addEventListener('mousemove', handleInteraction);
    canvas.addEventListener('touchmove', handleInteraction);
    canvas.addEventListener('click', handleInteraction);
}

function handleInteraction(e) {
    // Disturbance on click/drag
    if (e.buttons === 0 && e.type !== 'click') return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const gridX = Math.floor((x / rect.width) * GRID_SIZE);
    const gridY = Math.floor((y / rect.height) * GRID_SIZE);
    
    const radius = 3;
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            if (dx*dx + dy*dy <= radius*radius) {
                const gx = gridX + dx;
                const gy = gridY + dy;
                const idx = getIndex(gx, gy);
                
                cells[idx] += Math.PI / 2; // Phase shift
            }
        }
    }
}

// Audio
function initAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.2;
    
    filterNode = audioCtx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.value = 500;
    
    masterGain.connect(filterNode);
    filterNode.connect(audioCtx.destination);

    // Pentatonic scale frequencies (A minor pentatonic)
    const freqs = [220, 261.63, 293.66, 329.63, 392.00]; 
    
    oscillators = freqs.map(f => {
        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        
        const oscGain = audioCtx.createGain();
        oscGain.gain.value = 0; // Start silent
        
        osc.connect(oscGain);
        oscGain.connect(masterGain);
        osc.start();
        
        return { oscNode: osc, gainNode: oscGain };
    });
}

function toggleAudio() {
    if (!isAudioEnabled) {
        if (!audioCtx) initAudio();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        
        isAudioEnabled = true;
        audioToggle.innerText = "Disable Audio";
        audioToggle.style.backgroundColor = "#4a9";
    } else {
        if (audioCtx) audioCtx.suspend();
        isAudioEnabled = false;
        audioToggle.innerText = "Enable Audio";
        audioToggle.style.backgroundColor = "#333";
    }
}

function updateAudio() {
    // Calculate global order parameter R
    let sumCos = 0;
    let sumSin = 0;
    const step = 8; // Downsample for performance
    let count = 0;

    for (let i = 0; i < cells.length; i += step) {
        sumCos += Math.cos(cells[i]);
        sumSin += Math.sin(cells[i]);
        count++;
    }

    const R = Math.sqrt(sumCos*sumCos + sumSin*sumSin) / count; // 0.0 to 1.0
    
    // Map R to filter cutoff
    // High sync -> bright sound
    const targetFreq = 200 + (R * 2000);
    filterNode.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.1);

    // Modulate individual oscillators
    oscillators.forEach((osc, i) => {
        // Create a moving wave of volume across the oscillators
        const time = performance.now() / 1000;
        const wave = Math.sin(time * 0.5 + i); 
        
        // Volume depends on R (sync) and wave
        // More sync = simpler, purer tone
        // Less sync = more chaotic, lower volume
        const targetVol = 0.1 + (R * 0.2) + (wave * 0.05);
        osc.gainNode.gain.setTargetAtTime(targetVol, audioCtx.currentTime, 0.1);
        
        // Detune based on lack of sync
        // Less sync = more detuned (chaotic)
        const detune = (1 - R) * 20; 
        osc.oscNode.detune.setTargetAtTime(detune * (i % 2 === 0 ? 1 : -1), audioCtx.currentTime, 0.1);
    });
}

init();
