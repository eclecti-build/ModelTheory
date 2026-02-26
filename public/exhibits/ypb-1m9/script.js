const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let cols, rows;
const spacing = 15; // Increased density slightly
let grid = [];
let mouse = { x: -1000, y: -1000, down: false };
let audioCtx, oscillator, gainNode;

function initAudio() {
    if (audioCtx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    oscillator = audioCtx.createOscillator();
    gainNode = audioCtx.createGain();
    
    oscillator.type = 'sine';
    oscillator.frequency.value = 100;
    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    gainNode.gain.value = 0;
    oscillator.start();
}

class Node {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.z = 0;
        this.vel = 0;
        this.acc = 0;
    }

    draw() {
        const intensity = Math.min(Math.abs(this.z) * 0.5, 1);
        
        if (intensity > 0.02) {
            // Color mapping: Blue -> Cyan -> White
            const r = Math.floor(0 + (255 - 0) * intensity);
            const g = Math.floor(100 + (255 - 100) * intensity);
            const b = Math.floor(255 + (255 - 255) * intensity);
            
            ctx.fillStyle = `rgba(${r},${g},${b}, ${0.5 + intensity * 0.5})`;
            
            const size = 1 + intensity * 4;
            ctx.beginPath();
            ctx.arc(this.x, this.y - this.z, size, 0, Math.PI * 2); // z affects vertical position
            ctx.fill();
        } else {
            ctx.fillStyle = 'rgba(40, 40, 60, 0.15)';
            ctx.fillRect(this.x, this.y, 1.5, 1.5);
        }
    }
}

function init() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    cols = Math.ceil(width / spacing) + 1;
    rows = Math.ceil(height / spacing) + 1;
    
    grid = [];
    for (let i = 0; i < cols; i++) {
        grid[i] = [];
        for (let j = 0; j < rows; j++) {
            grid[i][j] = new Node(i * spacing, j * spacing);
        }
    }
}

function update() {
    // 1. Mouse Interaction
    if (mouse.x > -100 && mouse.y > -100) {
        const i = Math.floor(mouse.x / spacing);
        const j = Math.floor(mouse.y / spacing);
        const r = 5; // Radius of influence
        
        for (let x = i - r; x <= i + r; x++) {
            for (let y = j - r; y <= j + r; y++) {
                if (x >= 0 && x < cols && y >= 0 && y < rows) {
                    const dist = Math.sqrt((x - i) ** 2 + (y - j) ** 2);
                    if (dist < r) {
                        const force = Math.cos((dist / r) * (Math.PI / 2)) * 15;
                        grid[x][y].vel -= force * 0.8; 
                    }
                }
            }
        }
    }

    // 2. Physics Pass 1: Calculate Acceleration
    // Simple wave equation: acc = laplacian * c^2 - damping * vel
    const c2 = 0.05; // Wave speed squared
    const damp = 0.96; // Damping factor
    
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const node = grid[i][j];
            
            const zLeft = (i > 0) ? grid[i-1][j].z : 0;
            const zRight = (i < cols - 1) ? grid[i+1][j].z : 0;
            const zUp = (j > 0) ? grid[i][j-1].z : 0;
            const zDown = (j < rows - 1) ? grid[i][j+1].z : 0;
            
            // Laplacian approx
            const laplacian = (zLeft + zRight + zUp + zDown - 4 * node.z);
            node.acc = laplacian * c2;
        }
    }

    // 3. Physics Pass 2: Apply Acceleration
    let totalEnergy = 0;
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const node = grid[i][j];
            node.vel += node.acc;
            node.vel *= damp;
            node.z += node.vel;
            
            totalEnergy += Math.abs(node.vel);
        }
    }
    
    // Audio Update
    if (audioCtx && gainNode) {
        // Smooth changes
        const avgEnergy = totalEnergy / (cols * rows);
        const targetGain = Math.min(avgEnergy * 50, 0.15);
        const targetFreq = 100 + avgEnergy * 10000;
        
        gainNode.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.1);
        oscillator.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.1);
    }
}

function draw() {
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, width, height); // Clear screen completely each frame for crisp look
    // Or use trailing:
    // ctx.fillStyle = 'rgba(5, 5, 16, 0.3)';
    // ctx.fillRect(0, 0, width, height);
    
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            grid[i][j].draw();
        }
    }
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

// Events
window.addEventListener('resize', init);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    initAudio();
});
window.addEventListener('touchmove', e => {
    // e.preventDefault(); // Might interfere with scrolling if user scrolls outside? 
    // Within iframe it's fine.
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    initAudio();
}, { passive: false });

window.addEventListener('touchend', () => {
     mouse.x = -1000;
     mouse.y = -1000;
});

window.addEventListener('mouseleave', () => {
    mouse.x = -1000;
    mouse.y = -1000;
});

init();
loop();
