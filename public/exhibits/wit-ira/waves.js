const canvas = document.getElementById('waveCanvas');
const ctx = canvas.getContext('2d');

let width, height;
let waves = [];
let ripples = [];
let mouse = { x: -1000, y: -1000, active: false };
let time = 0;

const WAVE_LAYERS = 5;
const BASE_SPEED = 0.008;

class WaveLayer {
    constructor(index, total) {
        this.index = index;
        this.total = total;
        this.amplitude = 20 + index * 15;
        this.frequency = 0.002 + index * 0.001;
        this.phase = (index / total) * Math.PI * 2;
        this.speed = BASE_SPEED * (1 + index * 0.3);
        this.opacity = 0.1 + (index / total) * 0.3;
        this.hue = 200 + index * 15;
    }

    getY(x, t) {
        const base = Math.sin(x * this.frequency + t * this.speed + this.phase);
        const harmonic = Math.sin(x * this.frequency * 2.5 + t * this.speed * 1.3) * 0.3;
        const slow = Math.sin(x * this.frequency * 0.5 + t * this.speed * 0.7) * 0.5;
        return base + harmonic + slow;
    }
}

class Ripple {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 0;
        this.maxRadius = 150;
        this.speed = 4;
        this.strength = 1;
        this.decay = 0.02;
        this.active = true;
    }

    update() {
        this.radius += this.speed;
        this.strength -= this.decay;
        if (this.strength <= 0) {
            this.active = false;
        }
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function init() {
    resize();
    waves = [];
    for (let i = 0; i < WAVE_LAYERS; i++) {
        waves.push(new WaveLayer(i, WAVE_LAYERS));
    }
}

function getWaveHeight(x, y, t) {
    let total = 0;
    
    for (const wave of waves) {
        const waveY = wave.getY(x, t);
        const distanceFromWave = Math.abs(y - (height * 0.5 + waveY * wave.amplitude));
        const influence = Math.max(0, 1 - distanceFromWave / (height * 0.4));
        total += waveY * influence;
    }
    
    for (const ripple of ripples) {
        if (!ripple.active) continue;
        const dist = Math.sqrt((x - ripple.x) ** 2 + (y - ripple.y) ** 2);
        const diff = Math.abs(dist - ripple.radius);
        if (diff < 30) {
            const ring = Math.cos(diff / 30 * Math.PI / 2);
            total += ring * ripple.strength * 0.5;
        }
    }
    
    if (mouse.active) {
        const dist = Math.sqrt((x - mouse.x) ** 2 + (y - mouse.y) ** 2);
        const influence = Math.max(0, 1 - dist / 200);
        total += Math.sin(t * 3 + dist * 0.02) * influence * 0.3;
    }
    
    return total;
}

function draw() {
    ctx.fillStyle = '#0a1628';
    ctx.fillRect(0, 0, width, height);
    
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    
    const step = Math.max(1, Math.floor(width / 400));
    
    for (let y = 0; y < height; y += step) {
        for (let x = 0; x < width; x += step) {
            const waveHeight = getWaveHeight(x, y, time);
            
            const normalized = (waveHeight + 2) / 4;
            const clamped = Math.max(0, Math.min(1, normalized));
            
            const r = Math.floor(10 + clamped * 40);
            const g = Math.floor(22 + clamped * 80);
            const b = Math.floor(40 + clamped * 120 + (1 - clamped) * 20);
            
            for (let dy = 0; dy < step && y + dy < height; dy++) {
                for (let dx = 0; dx < step && x + dx < width; dx++) {
                    const idx = ((y + dy) * width + (x + dx)) * 4;
                    data[idx] = r;
                    data[idx + 1] = g;
                    data[idx + 2] = b;
                    data[idx + 3] = 255;
                }
            }
        }
    }
    
    ctx.putImageData(imageData, 0, 0);
    
    // Overlay gradient for depth
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, 'rgba(10, 30, 60, 0.3)');
    gradient.addColorStop(0.5, 'rgba(10, 22, 40, 0)');
    gradient.addColorStop(1, 'rgba(5, 15, 30, 0.4)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
}

function animate() {
    time += 1;
    
    // Update ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].update();
        if (!ripples[i].active) {
            ripples.splice(i, 1);
        }
    }
    
    draw();
    requestAnimationFrame(animate);
}

function handlePointer(x, y, isDown) {
    mouse.x = x;
    mouse.y = y;
    mouse.active = isDown;
    
    if (isDown && Math.random() > 0.7) {
        ripples.push(new Ripple(x, y));
    }
}

canvas.addEventListener('mousedown', (e) => {
    handlePointer(e.clientX, e.clientY, true);
    ripples.push(new Ripple(e.clientX, e.clientY));
});

canvas.addEventListener('mousemove', (e) => {
    handlePointer(e.clientX, e.clientY, e.buttons > 0);
});

canvas.addEventListener('mouseup', () => {
    mouse.active = false;
});

canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    handlePointer(touch.clientX, touch.clientY, true);
    ripples.push(new Ripple(touch.clientX, touch.clientY));
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    handlePointer(touch.clientX, touch.clientY, true);
}, { passive: false });

canvas.addEventListener('touchend', () => {
    mouse.active = false;
});

window.addEventListener('resize', () => {
    resize();
});

init();
animate();
