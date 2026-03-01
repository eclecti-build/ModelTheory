const canvas = document.getElementById('memory-canvas');
const ctx = canvas.getContext('2d');

let width, height;
let memories = [];
let lastTime = 0;
let mouseX = -1000;
let mouseY = -1000;

// Audio Context
let audioCtx;
let masterGain;
let audioInitialized = false;

function initAudio() {
    if (audioInitialized) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.1; // Low volume
        masterGain.connect(audioCtx.destination);
        audioInitialized = true;
        console.log("Audio initialized");
    } catch (e) {
        console.warn("Audio not supported", e);
    }
}

function playTone(freq, type = 'sine', duration = 0.5, vol = 0.5) {
    if (!audioInitialized || !audioCtx) return;
    
    // Resume context if suspended (browser policy)
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(vol, audioCtx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

class Memory {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.size = Math.random() * 40 + 20;
        this.type = Math.floor(Math.random() * 3); // 0: circle, 1: square, 2: triangle
        this.hue = Math.floor(Math.random() * 60 + 200); // Blue-ish
        this.decay = 0; // 0 = fresh, 1 = forgotten
        // Slow down decay: ~10-20 seconds to full decay
        this.decayRate = (Math.random() * 0.00005 + 0.00002); 
        this.angle = Math.random() * Math.PI * 2;
        this.spin = (Math.random() - 0.5) * 0.002;
    }

    update(dt) {
        this.decay += this.decayRate * dt;
        this.angle += this.spin * dt;
        
        // Interaction
        const dx = this.x - mouseX;
        const dy = this.y - mouseY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < 100) { // Interaction radius
            if (this.decay > 0) {
                this.decay -= 0.005 * dt; // Restore memory
                if (this.decay < 0) this.decay = 0;
                
                // Play sound on restoration occasionally
                if (Math.random() < 0.02) {
                     playTone(200 + (1-this.decay)*400, 'sine', 0.3, 0.1);
                }
            }
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        const opacity = Math.max(0, 1 - this.decay);
        // Use globalAlpha instead of filter for performance
        ctx.globalAlpha = opacity;

        ctx.fillStyle = `hsl(${this.hue}, 70%, 60%)`;
        ctx.strokeStyle = `hsl(${this.hue}, 90%, 80%)`;
        ctx.lineWidth = 2;

        ctx.beginPath();
        if (this.type === 0) {
            ctx.arc(0, 0, this.size/2, 0, Math.PI * 2);
        } else if (this.type === 1) {
            ctx.rect(-this.size/2, -this.size/2, this.size, this.size);
        } else {
            // Triangle
            ctx.moveTo(0, -this.size/2);
            ctx.lineTo(this.size/2, this.size/2);
            ctx.lineTo(-this.size/2, this.size/2);
            ctx.closePath();
        }
        
        if (this.decay < 0.5) {
            ctx.fill();
        } else {
            ctx.stroke();
            // Add noise visualization manually
            if (this.decay > 0.3) {
                ctx.fillStyle = `rgba(255,255,255,${(this.decay-0.3)})`;
                for(let i=0; i<5; i++) {
                    const nx = (Math.random()-0.5)*this.size;
                    const ny = (Math.random()-0.5)*this.size;
                    ctx.fillRect(nx, ny, 2, 2);
                }
            }
        }
        
        ctx.restore();
    }

    isDead() {
        return this.decay >= 1;
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    initAudio();
});
window.addEventListener('click', () => {
    initAudio();
    // Spawn one on click
    spawnMemory();
});
window.addEventListener('touchstart', (e) => {
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
    initAudio();
});

function spawnMemory() {
    const x = Math.random() * width;
    const y = Math.random() * height;
    memories.push(new Memory(x, y));
}

function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    let dt = timestamp - lastTime;
    lastTime = timestamp;
    
    // Clamp dt to avoid huge jumps
    if (dt > 100) dt = 100;

    // Fade background for trails
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(10, 10, 10, 0.1)'; 
    ctx.fillRect(0, 0, width, height);
    
    // Additive blending for memories
    ctx.globalCompositeOperation = 'lighter';

    // Randomly spawn
    if (Math.random() < 0.01 && memories.length < 30) {
        spawnMemory();
    }

    for (let i = memories.length - 1; i >= 0; i--) {
        const m = memories[i];
        m.update(dt);
        m.draw(ctx);
        if (m.isDead()) {
            memories.splice(i, 1);
        }
    }

    requestAnimationFrame(loop);
}

resize();
requestAnimationFrame(loop);
