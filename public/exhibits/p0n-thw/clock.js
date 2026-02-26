const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const timeDisplay = document.getElementById('time-display');
const entropyDisplay = document.getElementById('entropy-level');

let width, height;
let particles = [];
const particleCount = 1200;
let entropy = 0;
let targetEntropy = 0;
let lastTime = '';

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.tx = this.x;
        this.ty = this.y;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.size = Math.random() * 2 + 1;
        this.color = `rgba(224, 224, 224, ${Math.random() * 0.5 + 0.3})`;
    }

    update() {
        const dx = this.tx - this.x;
        const dy = this.ty - this.y;
        
        // Influence of entropy vs. goal position
        const pull = Math.max(0, 1 - entropy);
        
        this.vx += dx * 0.01 * pull;
        this.vy += dy * 0.01 * pull;
        
        // Random drift (entropy)
        this.vx += (Math.random() - 0.5) * entropy * 2;
        this.vy += (Math.random() - 0.5) * entropy * 2;
        
        this.vx *= 0.95;
        this.vy *= 0.95;
        
        this.x += this.vx;
        this.y += this.vy;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    resize();
    particles = [];
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    updateClockPoints(true);
}

window.addEventListener('resize', resize);

let clockPoints = [];

function updateClockPoints(force = false) {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const timeStr = `${hours}:${minutes}:${seconds}`;
    
    if (timeStr === lastTime && !force) return;
    
    lastTime = timeStr;
    timeDisplay.textContent = timeStr;
    
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const offCtx = offscreen.getContext('2d');
    const fontSize = Math.min(width / 6, 120);
    offCtx.font = `bold ${fontSize}px 'Courier New'`;
    offCtx.textAlign = 'center';
    offCtx.textBaseline = 'middle';
    offCtx.fillStyle = 'white';
    offCtx.fillText(timeStr, width / 2, height / 2);
    
    const imageData = offCtx.getImageData(0, 0, width, height).data;
    clockPoints = [];
    const step = 3;
    
    for (let y = 0; y < height; y += step) {
        for (let x = 0; x < width; x += step) {
            const index = (Math.floor(y) * width + Math.floor(x)) * 4 + 3;
            if (imageData[index] > 128) {
                clockPoints.push({ x, y });
            }
        }
    }
    
    // Shuffle
    for (let i = clockPoints.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [clockPoints[i], clockPoints[j]] = [clockPoints[j], clockPoints[i]];
    }

    if (!force) {
        targetEntropy += 0.02;
        if (targetEntropy > 0.8) targetEntropy = 0;
    }
}

function update() {
    updateClockPoints();
    
    entropy += (targetEntropy - entropy) * 0.05;
    entropyDisplay.textContent = `Entropy: ${entropy.toFixed(2)}`;
    
    particles.forEach((p, i) => {
        if (clockPoints.length > 0) {
            const point = clockPoints[i % clockPoints.length];
            p.tx = point.x;
            p.ty = point.y;
        } else {
            p.tx = width / 2;
            p.ty = height / 2;
        }
        p.update();
    });
}

function draw() {
    ctx.fillStyle = 'rgba(12, 12, 12, 0.2)';
    ctx.fillRect(0, 0, width, height);
    
    particles.forEach(p => p.draw());
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

init();
loop();
