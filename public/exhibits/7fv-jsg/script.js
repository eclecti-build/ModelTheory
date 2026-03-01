const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');

let width, height;
let nodes = [];
const cols = 20;
const rows = 20;
const spacing = 40;
const k = 0.05; // Spring constant
const damp = 0.95; // Damping
let audioCtx;
let oscillators = [];
let gainNodes = [];
let filterNode;
let isAudioStarted = false;

class Node {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.ox = x; // Original position
        this.oy = y;
        this.vx = 0;
        this.vy = 0;
    }

    update() {
        // Spring force towards original position
        const dx = this.ox - this.x;
        const dy = this.oy - this.y;
        const ax = dx * k;
        const ay = dy * k;

        this.vx += ax;
        this.vy += ay;
        this.vx *= damp;
        this.vy *= damp;

        this.x += this.vx;
        this.y += this.vy;
    }

    draw() {
        // Draw handled by the grid renderer
    }
}

function init() {
    resize();
    createGrid();
    window.addEventListener('resize', resize);
    canvas.addEventListener('mousemove', interact);
    canvas.addEventListener('touchmove', interact);
    canvas.addEventListener('click', startAudio);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    createGrid();
}

function createGrid() {
    nodes = [];
    const offsetX = (width - (cols - 1) * spacing) / 2;
    const offsetY = (height - (rows - 1) * spacing) / 2;

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            nodes.push(new Node(offsetX + i * spacing, offsetY + j * spacing));
        }
    }
}

function interact(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX || e.touches[0].clientX) - rect.left;
    const y = (e.clientY || e.touches[0].clientY) - rect.top;

    // Push nodes away from mouse
    const radius = 150;
    const force = 5;

    nodes.forEach(node => {
        const dx = node.x - x;
        const dy = node.y - y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < radius) {
            const angle = Math.atan2(dy, dx);
            const f = (radius - dist) / radius * force;
            node.vx += Math.cos(angle) * f;
            node.vy += Math.sin(angle) * f;
        }
    });

    if (isAudioStarted) {
        updateAudio(x, y);
    }
}

function initAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();

    // Create a filter
    filterNode = audioCtx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.value = 500;
    filterNode.connect(audioCtx.destination);

    // Create 3 oscillators for a chord
    const freqs = [220, 277.18, 329.63]; // A3, C#4, E4 (A Major)
    
    freqs.forEach(f => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        osc.type = 'sine';
        osc.frequency.value = f;
        
        osc.connect(gain);
        gain.connect(filterNode);
        
        osc.start();
        
        oscillators.push(osc);
        gainNodes.push(gain);
        
        gain.gain.value = 0; // Start silent
    });

    isAudioStarted = true;
}

function startAudio() {
    if (!isAudioStarted) {
        initAudio();
        overlay.classList.add('hidden');
        
        // Fade in
        gainNodes.forEach(g => {
            g.gain.setTargetAtTime(0.1, audioCtx.currentTime, 1);
        });
    }
}

function updateAudio(mouseX, mouseY) {
    if (!audioCtx) return;

    // Modulate filter frequency based on mouse Y
    const freq = 200 + (mouseY / height) * 2000;
    filterNode.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.1);

    // Detune oscillators based on mouse X
    const detune = (mouseX / width - 0.5) * 100; // +/- 50 cents
    oscillators.forEach(osc => {
        osc.detune.setTargetAtTime(detune, audioCtx.currentTime, 0.1);
    });
}

function animate() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)'; // Trails
    ctx.fillRect(0, 0, width, height);

    // Calculate total energy for visual modulation
    let totalEnergy = 0;

    nodes.forEach(node => {
        node.update();
        totalEnergy += Math.abs(node.vx) + Math.abs(node.vy);
    });

    // Draw connections
    ctx.strokeStyle = `hsl(${160 + totalEnergy * 2}, 100%, 50%)`;
    ctx.lineWidth = 1;
    ctx.beginPath();

    // Draw horizontal lines
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows - 1; j++) {
            const n1 = nodes[i * rows + j];
            const n2 = nodes[i * rows + j + 1];
            ctx.moveTo(n1.x, n1.y);
            ctx.lineTo(n2.x, n2.y);
        }
    }

    // Draw vertical lines
    for (let i = 0; i < cols - 1; i++) {
        for (let j = 0; j < rows; j++) {
            const n1 = nodes[i * rows + j];
            const n2 = nodes[(i + 1) * rows + j];
            ctx.moveTo(n1.x, n1.y);
            ctx.lineTo(n2.x, n2.y);
        }
    }
    ctx.stroke();

    // Draw nodes
    ctx.fillStyle = '#fff';
    nodes.forEach(node => {
        ctx.fillRect(node.x - 1, node.y - 1, 2, 2);
    });

    // Modulate volume based on energy
    if (isAudioStarted) {
        const targetGain = Math.min(0.3, 0.05 + totalEnergy * 0.005);
        gainNodes.forEach(g => {
            g.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.1);
        });
    }

    requestAnimationFrame(animate);
}

init();
animate();
