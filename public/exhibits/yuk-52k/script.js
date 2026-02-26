const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
let width = window.innerWidth;
let height = window.innerHeight;

canvas.width = width;
canvas.height = height;

// Simulation State
let particles = [];
let decayRate = 0.02;
let windForce = 0.5;
let isDrawing = false;
let lastX = 0;
let lastY = 0;
let hue = 0;

// Audio Context
let audioCtx;
let oscillator;
let gainNode;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        oscillator = audioCtx.createOscillator();
        gainNode = audioCtx.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        oscillator.type = 'sine';
        oscillator.frequency.value = 440;
        gainNode.gain.value = 0;
        oscillator.start();
    }
}

// Particle Class
class Particle {
    constructor(x, y, dx, dy, color) {
        this.x = x;
        this.y = y;
        this.dx = dx;
        this.dy = dy;
        this.color = color;
        this.life = 1.0;
        this.size = Math.random() * 3 + 1;
    }

    update() {
        this.x += this.dx + windForce;
        this.y += this.dy;
        this.life -= decayRate;
        this.size *= 0.98; // Shrink slightly
    }

    draw() {
        ctx.fillStyle = `hsla(${this.color}, 70%, 60%, ${this.life})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

// Event Listeners
canvas.addEventListener('mousedown', (e) => {
    isDrawing = true;
    lastX = e.clientX;
    lastY = e.clientY;
    initAudio();
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    gainNode.gain.setTargetAtTime(0.1, audioCtx.currentTime, 0.01);
});

canvas.addEventListener('mousemove', (e) => {
    if (!isDrawing) return;

    const x = e.clientX;
    const y = e.clientY;
    const speed = Math.sqrt((x - lastX) ** 2 + (y - lastY) ** 2);
    
    // Spawn particles based on speed
    const count = Math.min(speed, 5); 
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const velocity = Math.random() * 2;
        const dx = Math.cos(angle) * velocity;
        const dy = Math.sin(angle) * velocity;
        particles.push(new Particle(x, y, dx, dy, hue));
    }

    // Update audio based on position
    if (oscillator) {
        // Map X to frequency (low to high)
        const freq = 200 + (x / width) * 800;
        oscillator.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.05);
        
        // Map Y to gain/volume (higher is louder)
        const vol = 0.05 + ((height - y) / height) * 0.2;
        gainNode.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.05);
    }

    lastX = x;
    lastY = y;
    hue = (hue + 1) % 360;
});

canvas.addEventListener('mouseup', () => {
    isDrawing = false;
    if (gainNode) {
        gainNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
    }
});

canvas.addEventListener('mouseleave', () => {
    isDrawing = false;
    if (gainNode) {
        gainNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
    }
});

// Touch support
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    isDrawing = true;
    const touch = e.touches[0];
    lastX = touch.clientX;
    lastY = touch.clientY;
    initAudio();
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    gainNode.gain.setTargetAtTime(0.1, audioCtx.currentTime, 0.01);
});

canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!isDrawing) return;
    const touch = e.touches[0];
    
    // Logic similar to mousemove...
    const x = touch.clientX;
    const y = touch.clientY;
    const speed = Math.sqrt((x - lastX) ** 2 + (y - lastY) ** 2);
    
    const count = Math.min(speed, 5); 
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const velocity = Math.random() * 2;
        const dx = Math.cos(angle) * velocity;
        const dy = Math.sin(angle) * velocity;
        particles.push(new Particle(x, y, dx, dy, hue));
    }
    
     if (oscillator) {
        const freq = 200 + (x / width) * 800;
        oscillator.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.05);
        const vol = 0.05 + ((height - y) / height) * 0.2;
        gainNode.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.05);
    }

    lastX = x;
    lastY = y;
    hue = (hue + 1) % 360;
});

canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    isDrawing = false;
    if (gainNode) {
        gainNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
    }
});


// UI Controls
document.getElementById('decay').addEventListener('input', (e) => {
    decayRate = parseFloat(e.target.value);
});

document.getElementById('wind').addEventListener('input', (e) => {
    windForce = parseFloat(e.target.value);
});

// Animation Loop
function animate() {
    // Clear canvas with trail effect
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)'; // Semi-transparent black for trails
    ctx.fillRect(0, 0, width, height);

    for (let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        particles[i].draw();

        if (particles[i].life <= 0) {
            particles.splice(i, 1);
        }
    }

    requestAnimationFrame(animate);
}

// Handle resize
window.addEventListener('resize', () => {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
});

// Start
animate();
