import { AudioEngine } from './audio.js';

const grid = document.getElementById('grid');
const container = document.querySelector('.container');
const audioToggle = document.getElementById('audio-toggle');
const audioEngine = new AudioEngine();

// Config
const GRID_COLS = 12;
const GRID_ROWS = 12;
const TOTAL_TILES = GRID_COLS * GRID_ROWS;

// State
let tiles = [];
let time = 0;
let driftX = 0;
let driftY = 0;
let targetDriftX = 0;
let targetDriftY = 0;
let isAudioEnabled = false;

// Initialize Grid
function initGrid() {
    grid.style.gridTemplateColumns = `repeat(${GRID_COLS}, 1fr)`;
    grid.style.gridTemplateRows = `repeat(${GRID_ROWS}, 1fr)`;

    for (let i = 0; i < TOTAL_TILES; i++) {
        const x = i % GRID_COLS;
        const y = Math.floor(i / GRID_COLS);
        
        const tile = document.createElement('div');
        tile.classList.add('tile');
        
        // Initial color vars
        const baseHue = (x * 20 + y * 20) % 360;
        tile.style.setProperty('--h', baseHue);
        tile.style.setProperty('--s', '60%');
        tile.style.setProperty('--l', '90%');
        
        grid.appendChild(tile);
        tiles.push({ el: tile, x, y, baseHue });
    }
}

// Animation Loop
function animate() {
    time += 0.01;

    // Smooth drift interpolation
    driftX += (targetDriftX - driftX) * 0.05;
    driftY += (targetDriftY - driftY) * 0.05;

    tiles.forEach((tile, index) => {
        // Calculate new hue based on position, time, and drift
        // Using sine waves for organic movement
        const waveX = Math.sin(tile.x * 0.2 + time + driftX * 0.05);
        const waveY = Math.cos(tile.y * 0.2 + time + driftY * 0.05);
        
        // Hue shift based on wave interaction
        const hueShift = (waveX + waveY) * 20;
        const newHue = (tile.baseHue + hueShift + time * 5) % 360;
        
        // Saturation varies slightly
        const sat = 60 + Math.sin(time * 0.5 + index * 0.1) * 10;
        
        // Lightness varies slightly for depth
        const light = 85 + Math.cos(time * 0.3 + index * 0.1) * 5;

        // Apply via CSS variables
        tile.el.style.setProperty('--h', newHue);
        tile.el.style.setProperty('--s', `${sat}%`);
        tile.el.style.setProperty('--l', `${light}%`);
    });

    requestAnimationFrame(animate);
}

// Interaction - Mouse Move
container.addEventListener('mousemove', (e) => {
    // Normalized coordinates (0 to 1)
    const x = e.clientX / window.innerWidth;
    const y = e.clientY / window.innerHeight;
    
    // Map 0-1 to -10 to 10 drift influence
    targetDriftX = (x - 0.5) * 20;
    targetDriftY = (y - 0.5) * 20;
    
    // Audio feedback on significant movement (throttled/random)
    if (isAudioEnabled && Math.random() > 0.98) {
        // Trigger a note based on mouse X position (frequency)
        const freq = 200 + x * 400; 
        audioEngine.triggerNote(freq, 0.3);
    }
});

// Interaction - Click Ripple
container.addEventListener('click', (e) => {
    if (e.target.closest('.controls')) return; // Ignore clicks on controls

    const rect = grid.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    
    // Approximate grid coordinates
    const tileWidth = rect.width / GRID_COLS;
    const tileHeight = rect.height / GRID_ROWS;
    
    const gridX = Math.floor(clickX / tileWidth);
    const gridY = Math.floor(clickY / tileHeight);

    triggerRipple(gridX, gridY);
    
    if (isAudioEnabled) {
        audioEngine.triggerChord();
    }
});

function triggerRipple(centerX, centerY) {
    tiles.forEach(tile => {
        const dx = tile.x - centerX;
        const dy = tile.y - centerY;
        const distance = Math.sqrt(dx*dx + dy*dy);
        
        // Delay scale transform based on distance from click
        setTimeout(() => {
            tile.el.style.transform = 'scale(0.8)';
            setTimeout(() => {
                tile.el.style.transform = 'scale(1)';
            }, 300);
        }, distance * 50);
    });
}

// Audio Toggle
audioToggle.addEventListener('click', async () => {
    if (!isAudioEnabled) {
        try {
            await audioEngine.init();
            isAudioEnabled = true;
            audioToggle.textContent = "Disable Audio";
            audioToggle.classList.add('active');
        } catch (err) {
            console.error("Audio init failed:", err);
        }
    } else {
        audioEngine.suspend();
        isAudioEnabled = false;
        audioToggle.textContent = "Enable Audio";
        audioToggle.classList.remove('active');
    }
});

// Start
initGrid();
animate();
