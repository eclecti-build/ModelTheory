/**
 * Drifting Sigils
 * A generative flocking simulation where entities leave fading trails.
 */

const canvas = document.getElementById('world');
const ctx = canvas.getContext('2d');

let width, height;
const sigils = [];
const SIGIL_COUNT = 80;
const TRAIL_LENGTH = 20;

// Mouse state
const mouse = { x: -1000, y: -1000, active: false };

// Audio state
let audioCtx;
let soundEnabled = false;
const toggleBtn = document.getElementById('toggle-sound');

// Resize handler
function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

window.addEventListener('resize', resize);
resize();

// Interaction handlers
window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

window.addEventListener('mousedown', () => {
    scatterSigils();
    playScatterSound();
});

window.addEventListener('mouseout', () => {
    mouse.active = false;
});

toggleBtn.addEventListener('click', () => {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    soundEnabled = !soundEnabled;
    toggleBtn.textContent = soundEnabled ? 'Disable Sound' : 'Enable Sound';
    toggleBtn.classList.toggle('active', soundEnabled);
});

// Sound Synthesis
function playTone(freq, type = 'sine', duration = 0.1) {
    if (!soundEnabled || !audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, audioCtx.currentTime + duration);
    
    gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

function playScatterSound() {
    if (!soundEnabled || !audioCtx) return;
    const count = 5;
    for (let i = 0; i < count; i++) {
        setTimeout(() => {
            playTone(200 + Math.random() * 800, 'triangle', 0.3);
        }, i * 50);
    }
}

// Sigil Class
class Sigil {
    constructor() {
        this.reset();
        // Start at random positions
        this.x = Math.random() * width;
        this.y = Math.random() * height;
    }

    reset() {
        this.x = width / 2;
        this.y = height / 2;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.history = [];
        this.hue = Math.random() * 60 + 180; // Cyans and Blues
        this.speed = 1 + Math.random() * 2;
        this.turnSpeed = 0.05 + Math.random() * 0.05;
        this.shapeSeed = Math.floor(Math.random() * 3); // 0: tri, 1: square, 2: line
    }

    update() {
        // Basic movement
        this.x += this.vx * this.speed;
        this.y += this.vy * this.speed;

        // Mouse attraction / seeking
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < 300) {
                const angle = Math.atan2(dy, dx);
                const vxTarget = Math.cos(angle);
                const vyTarget = Math.sin(angle);
                
                this.vx += (vxTarget - this.vx) * this.turnSpeed;
                this.vy += (vyTarget - this.vy) * this.turnSpeed;
            }
        }

        // Normalize velocity
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > 0) {
            this.vx /= speed;
            this.vy /= speed;
        }

        // Screen wrapping
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Trail history
        this.history.push({ x: this.x, y: this.y });
        if (this.history.length > TRAIL_LENGTH) {
            this.history.shift();
        }

        // Random jitter
        if (Math.random() < 0.02) {
            this.vx += (Math.random() - 0.5);
            this.vy += (Math.random() - 0.5);
        }
    }

    draw(ctx) {
        ctx.strokeStyle = `hsla(${this.hue}, 70%, 60%, 0.5)`;
        ctx.lineWidth = 1;
        
        // Draw trail
        if (this.history.length > 1) {
            ctx.beginPath();
            ctx.moveTo(this.history[0].x, this.history[0].y);
            for (let i = 1; i < this.history.length; i++) {
                ctx.lineTo(this.history[i].x, this.history[i].y);
            }
            ctx.stroke();
        }

        // Draw head
        ctx.fillStyle = `hsla(${this.hue}, 100%, 80%, 0.8)`;
        ctx.beginPath();
        
        if (this.shapeSeed === 0) { // Triangle
            ctx.moveTo(this.x, this.y - 4);
            ctx.lineTo(this.x + 3, this.y + 4);
            ctx.lineTo(this.x - 3, this.y + 4);
        } else if (this.shapeSeed === 1) { // Square
            ctx.rect(this.x - 3, this.y - 3, 6, 6);
        } else { // Circle
            ctx.arc(this.x, this.y, 3, 0, Math.PI * 2);
        }
        
        ctx.fill();
    }
}

function scatterSigils() {
    sigils.forEach(s => {
        s.vx = (Math.random() - 0.5) * 5;
        s.vy = (Math.random() - 0.5) * 5;
        s.hue = Math.random() * 360; // Randomize color on scatter
    });
}

// Initialization
for (let i = 0; i < SIGIL_COUNT; i++) {
    sigils.push(new Sigil());
}

// Animation Loop
function loop() {
    // Fade effect
    ctx.fillStyle = 'rgba(5, 5, 5, 0.2)';
    ctx.fillRect(0, 0, width, height);

    sigils.forEach(sigil => {
        sigil.update();
        sigil.draw(ctx);
    });

    requestAnimationFrame(loop);
}

loop();
