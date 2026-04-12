const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d', { alpha: false });
const statusEl = document.getElementById('status');

let width, height;
let nodes = [];
const numNodes = 250;

let mouseX = -1000;
let mouseY = -1000;
let isActive = false;

let audioCtx;
let oscillator;
let filter;
let gainNode;

function initAudio() {
    if (audioCtx) return;
    try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        
        oscillator = audioCtx.createOscillator();
        oscillator.type = 'sawtooth';
        oscillator.frequency.value = 55;
        
        filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 200;
        
        gainNode = audioCtx.createGain();
        gainNode.gain.value = 0;
        
        oscillator.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        oscillator.start();
        statusEl.innerText = 'STATUS: ACTIVE';
    } catch(e) {
        console.warn('Audio not supported', e);
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

window.addEventListener('resize', resize);
resize();

class Node {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 4;
        this.vy = (Math.random() - 0.5) * 4;
        this.energy = Math.random();
        this.glitch = 0;
    }

    update() {
        const dx = mouseX - this.x;
        const dy = mouseY - this.y;
        const distToMouse = Math.sqrt(dx * dx + dy * dy);
        
        if (distToMouse < 150) {
            this.glitch = 1.0;
            const force = (150 - distToMouse) / 150;
            this.vx -= (dx / distToMouse) * force * 2;
            this.vy -= (dy / distToMouse) * force * 2;
            if (isActive) {
                this.energy = 1.0;
            }
        } else {
            this.glitch *= 0.9;
            this.vx += (Math.random() - 0.5) * 0.5;
            this.vy += (Math.random() - 0.5) * 0.5;
            
            const cx = width / 2 - this.x;
            const cy = height / 2 - this.y;
            this.vx += cx * 0.0001;
            this.vy += cy * 0.0001;
        }

        this.vx *= 0.95;
        this.vy *= 0.95;

        const gx = (Math.random() - 0.5) * this.glitch * 20;
        const gy = (Math.random() - 0.5) * this.glitch * 20;

        this.x += this.vx + gx;
        this.y += this.vy + gy;

        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;
        
        this.energy *= 0.98;
    }
}

for (let i = 0; i < numNodes; i++) {
    nodes.push(new Node());
}

function handleInteraction(x, y) {
    mouseX = x;
    mouseY = y;
    if (!isActive) {
        isActive = true;
        initAudio();
    }
}

window.addEventListener('mousemove', (e) => handleInteraction(e.clientX, e.clientY));
window.addEventListener('touchstart', (e) => {
    if (e.touches.length > 0) handleInteraction(e.touches[0].clientX, e.touches[0].clientY);
});
window.addEventListener('touchmove', (e) => {
    if (e.touches.length > 0) handleInteraction(e.touches[0].clientX, e.touches[0].clientY);
});

let frame = 0;

function animate() {
    frame++;
    
    ctx.fillStyle = 'rgba(5, 0, 0, 0.2)';
    ctx.fillRect(0, 0, width, height);

    let totalEnergy = 0;
    let glitchCount = 0;

    for (let i = 0; i < nodes.length; i++) {
        const n1 = nodes[i];
        n1.update();
        totalEnergy += n1.energy;
        if (n1.glitch > 0.1) glitchCount++;

        for (let j = i + 1; j < nodes.length; j++) {
            const n2 = nodes[j];
            const dx = n2.x - n1.x;
            const dy = n2.y - n1.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < 80) {
                ctx.beginPath();
                ctx.moveTo(n1.x, n1.y);
                
                if (Math.random() < n1.glitch) {
                    ctx.lineTo(n2.x + (Math.random() - 0.5) * 50, n2.y + (Math.random() - 0.5) * 50);
                } else {
                    ctx.lineTo(n2.x, n2.y);
                }
                
                const alpha = 1 - (dist / 80);
                const isRed = (n1.energy > 0.5 || n2.energy > 0.5);
                ctx.strokeStyle = isRed ? `rgba(255, 50, 50, ${alpha})` : `rgba(150, 0, 0, ${alpha * 0.3})`;
                ctx.lineWidth = isRed ? 1.5 : 0.5;
                ctx.stroke();
            }
        }

        ctx.fillStyle = n1.energy > 0.5 ? '#ff3333' : '#330000';
        ctx.fillRect(n1.x - 1, n1.y - 1, 2, 2);
    }

    if (isActive && gainNode && audioCtx.state === 'running') {
        const targetFreq = 200 + (totalEnergy * 5);
        filter.frequency.setTargetAtTime(Math.min(targetFreq, 3000), audioCtx.currentTime, 0.1);
        
        const targetGain = Math.min(0.02 + (glitchCount * 0.003), 0.2);
        gainNode.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.1);
        
        if (Math.random() < 0.05 && glitchCount > 20) {
            oscillator.frequency.setValueAtTime(55 * (1 + Math.random() * 0.5), audioCtx.currentTime);
            oscillator.frequency.setTargetAtTime(55, audioCtx.currentTime + 0.1, 0.1);
        }
    }

    if (frame % 3 === 0) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        for (let i = 0; i < height; i += 4) {
            ctx.fillRect(0, i, width, 1);
        }
    }

    requestAnimationFrame(animate);
}

animate();