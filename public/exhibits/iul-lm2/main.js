import { Simulation } from './simulation.js';
import { Renderer } from './renderer.js';
import { AudioEngine } from './audio.js';

const canvas = document.getElementById('canvas');
const audioBtn = document.getElementById('audio-start');

// Initialize modules
const sim = new Simulation(128, 128); // Grid size
const renderer = new Renderer(canvas, sim);
let audio = null;

// Audio context requires user interaction
audioBtn.addEventListener('click', async () => {
    if (!audio) {
        audio = new AudioEngine();
        await audio.init();
        audioBtn.textContent = 'Audio Active';
        audioBtn.disabled = true;
        audioBtn.style.opacity = 0.5;
    }
});

// Resize handler
window.addEventListener('resize', () => {
    renderer.resize();
});

// Interaction
let isDragging = false;
const mouse = { x: 0, y: 0 };

canvas.addEventListener('mousedown', (e) => {
    isDragging = true;
    updateMouse(e);
});

window.addEventListener('mouseup', () => {
    isDragging = false;
});

canvas.addEventListener('mousemove', (e) => {
    updateMouse(e);
});

// Touch support
canvas.addEventListener('touchstart', (e) => {
    isDragging = true;
    updateMouse(e.touches[0]);
    e.preventDefault();
}, { passive: false });

canvas.addEventListener('touchend', () => {
    isDragging = false;
});

canvas.addEventListener('touchmove', (e) => {
    updateMouse(e.touches[0]);
    e.preventDefault();
}, { passive: false });

function updateMouse(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) / rect.width;
    mouse.y = (e.clientY - rect.top) / rect.height;
}

// Main Loop
function loop() {
    // Apply interaction
    if (isDragging) {
        sim.uplift(mouse.x, mouse.y, 0.05, 0.1); // amount, radius
    }

    // Step simulation
    sim.update();

    // Render
    renderer.draw();

    // Update audio based on simulation state
    if (audio) {
        const stats = sim.getStats();
        audio.update(stats);
    }

    requestAnimationFrame(loop);
}

// Start
loop();
