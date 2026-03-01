/**
 * The Noise Garden
 * A generative audiovisual experience.
 * 
 * Concepts:
 * - Perlin-like noise for organic movement
 * - Web Audio API for ambient sound generation
 * - Interactive wind simulation
 */

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let plants = [];
let wind = 0;
let time = 0;

// Audio Context
const AudioContext = window.AudioContext || window.webkitAudioContext;
let audioCtx;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new AudioContext();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

// Simple noise approximation
function noise(t) {
    return Math.sin(t) * 0.5 + Math.sin(t * 2.3) * 0.25 + Math.sin(t * 4.7) * 0.125;
}

class Plant {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.age = 0;
        this.maxAge = 100 + Math.random() * 200;
        this.growthRate = 0.5 + Math.random() * 1.5;
        this.segments = []; // { length, angle }
        this.baseAngle = -Math.PI / 2;
        this.color = `hsl(${140 + Math.random() * 40}, ${60 + Math.random() * 20}%, ${30 + Math.random() * 20}%)`;
        this.flowerColor = `hsl(${Math.random() * 360}, 80%, 70%)`;
        this.swayPhase = Math.random() * 100;
    }

    update() {
        if (this.age < this.maxAge) {
            this.age += this.growthRate;
            
            // Add segment
            // We only need to store the relative curvature (angle)
            if (this.segments.length < this.age) {
                const curve = noise(this.age * 0.1 + this.swayPhase) * 0.2;
                this.segments.push({
                    length: 3 + Math.random() * 2,
                    angle: curve * 0.2 // Relative change
                });
            }
        }
    }

    draw(currentWind) {
        if (this.segments.length < 1) return;

        ctx.beginPath();
        ctx.strokeStyle = this.color;
        ctx.lineWidth = Math.max(0.5, 3 * (1 - this.age / this.maxAge)); 
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        let currentX = this.x;
        let currentY = this.y;
        
        ctx.moveTo(currentX, currentY);

        let cumulativeAngle = this.baseAngle;
        
        const globalSway = Math.sin(time * 0.02 + this.swayPhase) * 0.1;
        
        // Sway increases with height (i)
        // Wind affects taller plants more
        const windEffect = currentWind * 0.5;

        for (let i = 0; i < this.segments.length; i++) {
            const seg = this.segments[i];
            
            cumulativeAngle += seg.angle;
            
            // Dynamic sway
            const sway = (globalSway + windEffect) * (i * i * 0.0001);
            
            const drawAngle = cumulativeAngle + sway;
            
            currentX += Math.cos(drawAngle) * seg.length;
            currentY += Math.sin(drawAngle) * seg.length;
            
            ctx.lineTo(currentX, currentY);
        }
        ctx.stroke();

        // Draw flower
        if (this.age >= this.maxAge) {
            ctx.fillStyle = this.flowerColor;
            ctx.beginPath();
            const bloomSize = Math.sin(time * 0.1 + this.swayPhase) * 2 + 5;
            ctx.arc(currentX, currentY, bloomSize, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.shadowBlur = 10;
            ctx.shadowColor = this.flowerColor;
            ctx.fill();
            ctx.shadowBlur = 0;
        }
    }
}

function spawnPlant(x, y) {
    plants.push(new Plant(x, y));
    playNote();
}

function playNote() {
    if (!audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    // Pentatonic scale
    const freqs = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25];
    const freq = freqs[Math.floor(Math.random() * freqs.length)];
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(0.05, audioCtx.currentTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 2.0);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 2.0);
}

// Interaction
let targetWind = 0;

canvas.addEventListener('mousemove', (e) => {
    targetWind = (e.clientX / width - 0.5) * 5;
});

canvas.addEventListener('click', (e) => {
    initAudio();
    spawnPlant(e.clientX, height);
});

canvas.addEventListener('touchstart', (e) => {
    initAudio();
    const t = e.touches[0];
    spawnPlant(t.clientX, height);
});

// Main Loop
function loop() {
    // Fade trail
    ctx.fillStyle = 'rgba(17, 17, 17, 0.3)';
    ctx.fillRect(0, 0, width, height);

    // Smooth wind
    wind += (targetWind - wind) * 0.05;

    // Limit plants
    if (plants.length > 25) {
        plants.shift();
    }

    // Auto-spawn
    if (Math.random() < 0.015) {
        spawnPlant(Math.random() * width, height);
    }

    plants.forEach(p => {
        p.update();
        p.draw(wind);
    });

    time++;
    requestAnimationFrame(loop);
}

// Start
spawnPlant(width / 2, height);
loop();
