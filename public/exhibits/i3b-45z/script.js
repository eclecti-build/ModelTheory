const canvas = document.getElementById('lattice');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');

let width, height;
let nodes = [];
let cols = 0;
let rows = 0;
const GRID_SIZE = 40; 
const ACTIVATION_RADIUS = 150;

let mouseX = -1000;
let mouseY = -1000;

// Audio context
let audioCtx;
let oscillator;
let gainNode;
let isAudioInitialized = false;

function initAudio() {
    if (isAudioInitialized) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        oscillator = audioCtx.createOscillator();
        gainNode = audioCtx.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        oscillator.type = 'sine';
        oscillator.frequency.value = 220; 
        gainNode.gain.value = 0;
        
        oscillator.start();
        isAudioInitialized = true;
        
        if (overlay) overlay.style.opacity = '0';
    } catch (e) {
        console.warn('Audio init failed', e);
    }
}

class Node {
    constructor(x, y) {
        this.baseX = x;
        this.baseY = y;
        this.x = x;
        this.y = y;
        this.energy = 0;
        this.phase = Math.random() * Math.PI * 2;
    }

    update() {
        // Subtle organic movement
        this.phase += 0.02;
        this.x = this.baseX + Math.sin(this.phase) * 2;
        this.y = this.baseY + Math.cos(this.phase) * 2;

        // Interaction
        const dx = mouseX - this.x;
        const dy = mouseY - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < ACTIVATION_RADIUS) {
            // Add energy based on proximity
            this.energy += (1 - dist / ACTIVATION_RADIUS) * 0.05;
        }

        // Decay
        this.energy *= 0.95;
        if (this.energy > 1) this.energy = 1;
        if (this.energy < 0.001) this.energy = 0;
    }

    draw(ctx) {
        if (this.energy > 0.01) {
            ctx.beginPath();
            ctx.arc(this.x, this.y, 2 + this.energy * 4, 0, Math.PI * 2);
            // Cyan/Blue glow
            const r = 50;
            const g = Math.floor(100 + this.energy * 155);
            const b = 255;
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${this.energy})`;
            ctx.fill();
        } else {
             // Draw very faint dot for structure
             ctx.beginPath();
             ctx.arc(this.x, this.y, 1, 0, Math.PI * 2);
             ctx.fillStyle = `rgba(100, 100, 120, 0.05)`;
             ctx.fill();
        }
    }
}

function createGrid() {
    nodes = [];
    cols = Math.ceil(width / GRID_SIZE) + 1;
    rows = Math.ceil(height / GRID_SIZE) + 1;
    
    for (let i = 0; i < cols; i++) {
        nodes[i] = [];
        for (let j = 0; j < rows; j++) {
            nodes[i][j] = new Node(i * GRID_SIZE, j * GRID_SIZE);
        }
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    createGrid();
}

function drawConnections() {
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const node = nodes[i][j];
            if (!node) continue;

            // Right neighbor
            if (i < cols - 1) {
                const right = nodes[i + 1][j];
                if (right) {
                    const avgEnergy = (node.energy + right.energy) / 2;
                    if (avgEnergy > 0.01) {
                        ctx.beginPath();
                        ctx.moveTo(node.x, node.y);
                        ctx.lineTo(right.x, right.y);
                        ctx.strokeStyle = `rgba(50, 200, 255, ${avgEnergy * 0.8})`;
                        ctx.lineWidth = 1 + avgEnergy * 2;
                        ctx.stroke();
                    }
                }
            }
            
            // Bottom neighbor
            if (j < rows - 1) {
                const bottom = nodes[i][j + 1];
                if (bottom) {
                    const avgEnergy = (node.energy + bottom.energy) / 2;
                    if (avgEnergy > 0.01) {
                        ctx.beginPath();
                        ctx.moveTo(node.x, node.y);
                        ctx.lineTo(bottom.x, bottom.y);
                        ctx.strokeStyle = `rgba(50, 200, 255, ${avgEnergy * 0.8})`;
                        ctx.lineWidth = 1 + avgEnergy * 2;
                        ctx.stroke();
                    }
                }
            }
        }
    }
}

function animate() {
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, width, height);

    let totalEnergy = 0;

    // First pass: update and calculate total energy
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const n = nodes[i][j];
            if (n) {
                n.update();
                totalEnergy += n.energy;
            }
        }
    }
    
    // Second pass: draw connections (behind nodes)
    drawConnections();

    // Third pass: draw nodes (on top)
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            if (nodes[i][j]) nodes[i][j].draw(ctx);
        }
    }

    // Audio modulation
    if (isAudioInitialized && audioCtx && gainNode) {
        const targetGain = Math.min(0.2, totalEnergy * 0.005);
        gainNode.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.1);
        
        const targetFreq = 100 + (totalEnergy * 2); 
        oscillator.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.1);
    }

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);

function handleInteraction(x, y) {
    mouseX = x;
    mouseY = y;
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}

window.addEventListener('mousemove', e => handleInteraction(e.clientX, e.clientY));
window.addEventListener('mousedown', e => handleInteraction(e.clientX, e.clientY));
window.addEventListener('touchmove', e => {
    e.preventDefault();
    handleInteraction(e.touches[0].clientX, e.touches[0].clientY);
}, {passive: false});
window.addEventListener('touchstart', e => {
    e.preventDefault();
    handleInteraction(e.touches[0].clientX, e.touches[0].clientY);
}, {passive: false});

// Initial setup
resize();
animate();
