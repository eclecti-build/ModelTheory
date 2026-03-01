const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 2000;
let mouse = { x: 0, y: 0, active: false };
let audioCtx;
let oscillator;
let gainNode;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    initParticles();
}

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.life = Math.random() * 200 + 100;
        this.color = Math.random() > 0.5 ? '#00ffff' : '#ff00ff';
        this.maxSpeed = 2 + Math.random() * 2;
    }

    update() {
        // Noise field calculation (simplified Perlin-like)
        const scale = 0.005;
        const time = Date.now() * 0.0002;
        const angle = (Math.sin(this.x * scale + time) + Math.cos(this.y * scale - time)) * Math.PI;

        // Base flow
        let fx = Math.cos(angle);
        let fy = Math.sin(angle);

        // Mouse interaction (alignment)
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const influence = Math.max(0, 1 - dist / 300);
            
            fx += (dx / dist) * influence * 5;
            fy += (dy / dist) * influence * 5;
        }

        this.vx += fx * 0.1;
        this.vy += fy * 0.1;

        // Friction
        this.vx *= 0.95;
        this.vy *= 0.95;

        // Speed limit
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > this.maxSpeed) {
            this.vx = (this.vx / speed) * this.maxSpeed;
            this.vy = (this.vy / speed) * this.maxSpeed;
        }

        this.x += this.vx;
        this.y += this.vy;
        this.life--;

        if (this.life <= 0 || this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.reset();
        }
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.globalAlpha = Math.min(1, this.life / 50);
        ctx.fillRect(this.x, this.y, 1.5, 1.5);
    }
}

function initParticles() {
    particles = [];
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
}

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        oscillator = audioCtx.createOscillator();
        gainNode = audioCtx.createGain();
        
        oscillator.type = 'sine';
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        oscillator.start();
        gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
    }
}

function updateAudio() {
    if (!audioCtx) return;

    if (mouse.active) {
        const freq = 100 + (mouse.y / height) * 400;
        const vol = Math.min(0.2, (mouse.x / width) * 0.2);
        
        oscillator.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.1);
        gainNode.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.1);
    } else {
        gainNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.5);
    }
}

function animate() {
    ctx.fillStyle = 'rgba(5, 5, 5, 0.1)';
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    updateAudio();
    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousedown', (e) => {
    mouse.active = true;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
});
window.addEventListener('mousemove', (e) => {
    if (mouse.active) {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
    }
});
window.addEventListener('mouseup', () => {
    mouse.active = false;
});
window.addEventListener('touchstart', (e) => {
    e.preventDefault();
    mouse.active = true;
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}, { passive: false });
window.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (mouse.active) {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
    }
}, { passive: false });
window.addEventListener('touchend', () => {
    mouse.active = false;
});

resize();
animate();
