const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d', { alpha: false });
const ui = document.getElementById('ui');
const title = ui.querySelector('h1');
const description = ui.querySelector('p');

let width, height;
let grid, nextGrid;
let cols, rows;
const cellSize = 5; // Balanced size
let animationId;
let generation = 0;
let isRunning = false;

// Rules - Start with Standard Life
let survival = [2, 3];
let birth = [3];
let currentRuleName = "Life";

// Audio
let audioCtx;
let oscillator;
let gainNode;
let filterNode;
let isAudioInit = false;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    cols = Math.ceil(width / cellSize);
    rows = Math.ceil(height / cellSize);
    
    // Re-init grids
    grid = new Uint8Array(cols * rows);
    nextGrid = new Uint8Array(cols * rows);
    
    // Seed center with noise
    seed(0.15);
    
    if (!isRunning) {
        isRunning = true;
        evolve();
    }
}

function seed(density) {
    for (let i = 0; i < cols * rows; i++) {
        grid[i] = Math.random() < density ? 1 : 0;
    }
}

function getIndex(x, y) {
    return ((y + rows) % rows) * cols + ((x + cols) % cols);
}

function countNeighbors(x, y) {
    let sum = 0;
    // Unrolled for slight perf gain
    const xm1 = ((x - 1 + cols) % cols);
    const xp1 = ((x + 1 + cols) % cols);
    const ym1 = ((y - 1 + rows) % rows) * cols;
    const yp1 = ((y + 1 + rows) % rows) * cols;
    const yc = y * cols;
    
    sum += grid[ym1 + xm1] + grid[ym1 + x] + grid[ym1 + xp1] +
           grid[yc + xm1] + grid[yc + xp1] +
           grid[yp1 + xm1] + grid[yp1 + x] + grid[yp1 + xp1];
           
    return sum;
}

function evolve() {
    let activeCells = 0;
    
    // Process grid
    for (let y = 0; y < rows; y++) {
        const yOffset = y * cols;
        for (let x = 0; x < cols; x++) {
            const idx = yOffset + x;
            const neighbors = countNeighbors(x, y);
            const state = grid[idx];
            
            let nextState = 0;
            
            if (state === 1) {
                if (survival.includes(neighbors)) nextState = 1;
            } else {
                if (birth.includes(neighbors)) nextState = 1;
            }
            
            // Random mutation (entropy)
            if (Math.random() < 0.0001) {
                nextState = 1 - nextState;
            }
            
            nextGrid[idx] = nextState;
            if (nextState) activeCells++;
        }
    }

    // Swap
    let temp = grid;
    grid = nextGrid;
    nextGrid = temp;
    
    generation++;
    
    // Mutate rules occasionally
    if (generation % 600 === 0) {
        changeRules();
    }
    
    draw(activeCells);
    updateAudio(activeCells);
    
    animationId = requestAnimationFrame(evolve);
}

function changeRules() {
    const rulesets = [
        { s: [2, 3], b: [3], name: "Life" },
        { s: [2, 3], b: [3, 6], name: "HighLife" },
        { s: [3, 4, 5], b: [2], name: "Assimilation" }, // 345/2
        { s: [1, 2, 3, 4, 5], b: [3], name: "Maze" }, // 12345/3
        { s: [2, 3], b: [3, 6, 7, 8], name: "Day & Night" },
        { s: [1, 3, 5, 7], b: [1, 3, 5, 7], name: "Replicator" },
        { s: [5, 6, 7, 8], b: [3, 5, 6, 7, 8], name: "Diamoeba" }
    ];
    
    // Pick a new rule that isn't the current one
    let newRule;
    do {
        newRule = rulesets[Math.floor(Math.random() * rulesets.length)];
    } while (newRule.name === currentRuleName);
    
    survival = newRule.s;
    birth = newRule.b;
    currentRuleName = newRule.name;
    
    description.textContent = `System: ${currentRuleName} | Gen: ${generation}`;
    
    // Visual flash
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
}

function draw(activeCount) {
    // Fade trail
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)';
    ctx.fillRect(0, 0, width, height);
    
    // Color cycling
    const hue = (Date.now() * 0.02) % 360;
    ctx.fillStyle = `hsl(${hue}, 70%, 60%)`;
    
    for (let i = 0; i < grid.length; i++) {
        if (grid[i] === 1) {
            const x = (i % cols) * cellSize;
            const y = Math.floor(i / cols) * cellSize;
            ctx.fillRect(x, y, cellSize, cellSize);
        }
    }
}

// Interaction
canvas.addEventListener('mousedown', handleInput);
canvas.addEventListener('mousemove', (e) => {
    if (e.buttons === 1) handleInput(e);
});
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    handleInput(e.touches[0]);
});
canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    handleInput(e.touches[0]);
});

function handleInput(e) {
    if (!isAudioInit) initAudio();
    
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / cellSize);
    const y = Math.floor((e.clientY - rect.top) / cellSize);
    
    const radius = 5; // Brush size
    
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            if (dx*dx + dy*dy <= radius*radius) {
                // Wrap coordinates for painting
                const nx = (x + dx + cols) % cols;
                const ny = (y + dy + rows) % rows;
                const idx = ny * cols + nx;
                
                // Add noise instead of solid block
                if (Math.random() > 0.3) {
                    grid[idx] = 1;
                    nextGrid[idx] = 1; // Update both to prevent flickering
                }
            }
        }
    }
}

// Audio
function initAudio() {
    if (isAudioInit) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    // Master gain
    gainNode = audioCtx.createGain();
    gainNode.gain.value = 0.05;
    
    // Filter
    filterNode = audioCtx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.value = 1000;
    
    // Oscillator (Drone)
    oscillator = audioCtx.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = 60; // Low drone
    
    oscillator.connect(filterNode);
    filterNode.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    oscillator.start();
    isAudioInit = true;
}

function updateAudio(activeCells) {
    if (!isAudioInit) return;
    
    const density = activeCells / (cols * rows);
    
    // Map density to filter cutoff
    // More activity = brighter sound
    const targetFreq = 200 + (density * 5000);
    filterNode.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.1);
    
    // Map density to volume
    // Too much activity = quieter (overcrowding), optimized spot = loud
    let targetVol = 0.05;
    if (density > 0.5) targetVol = 0.02;
    else if (density < 0.01) targetVol = 0.0;
    else targetVol = 0.1;
    
    gainNode.gain.setTargetAtTime(targetVol, audioCtx.currentTime, 0.1);
}

// Init
window.addEventListener('resize', resize);
resize();
