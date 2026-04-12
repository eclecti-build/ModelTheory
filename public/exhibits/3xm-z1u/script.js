const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');

let width, height;
function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}
window.addEventListener('resize', resize);
resize();

// Web Audio API
let audioCtx = null;
let masterGain = null;
let reverb = null;
let isAudioInitialized = false;

// Audio setup on user interaction
function initAudio() {
    if (isAudioInitialized) return;
    isAudioInitialized = true;
    overlay.style.opacity = '0';
    
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.4;
    masterGain.connect(audioCtx.destination);
    
    // Simple convolution reverb using noise (impulse response)
    const length = audioCtx.sampleRate * 2.5; // 2.5 seconds
    const impulse = audioCtx.createBuffer(2, length, audioCtx.sampleRate);
    for (let c = 0; c < 2; c++) {
        const channelData = impulse.getChannelData(c);
        for (let i = 0; i < length; i++) {
            channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
        }
    }
    reverb = audioCtx.createConvolver();
    reverb.buffer = impulse;
    reverb.connect(masterGain);
}

document.addEventListener('pointerdown', initAudio);

function playNote(freq, pan, velocity) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    
    const panner = audioCtx.createStereoPanner();
    panner.pan.value = pan;
    
    const gainNode = audioCtx.createGain();
    gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
    gainNode.gain.linearRampToValueAtTime(velocity * 0.1, audioCtx.currentTime + 0.1);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 2);
    
    osc.connect(gainNode);
    gainNode.connect(panner);
    panner.connect(reverb);
    panner.connect(masterGain); // Direct + Reverb
    
    osc.start();
    osc.stop(audioCtx.currentTime + 2.5);
}

// Particle System
class Particle {
    constructor() {
        this.reset();
        this.x = Math.random() * width;
        this.y = Math.random() * height;
    }
    
    reset() {
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.hue = Math.random() * 60 + 180; // Blue/Cyan range
        this.phase = Math.random() * Math.PI * 2;
        this.note = [261.63, 329.63, 392.00, 493.88, 523.25, 659.25, 783.99][Math.floor(Math.random() * 7)]; // C Major pentatonic scale + 7th
    }
    
    update(mx, my) {
        // Wandering behavior
        this.phase += 0.05;
        this.vx += Math.cos(this.phase) * 0.1;
        this.vy += Math.sin(this.phase) * 0.1;
        
        // Gentle attraction to center or mouse
        const tx = mx !== null ? mx : width / 2;
        const ty = my !== null ? my : height / 2;
        
        const dx = tx - this.x;
        const dy = ty - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist > 100) {
            this.vx += (dx / dist) * 0.02;
            this.vy += (dy / dist) * 0.02;
        } else if (mx !== null && dist < 100) {
            // Repel if mouse gets too close
            this.vx -= (dx / dist) * 0.5;
            this.vy -= (dy / dist) * 0.5;
        }
        
        // Friction and speed limits
        this.vx *= 0.98;
        this.vy *= 0.98;
        
        this.x += this.vx;
        this.y += this.vy;
        
        // Wrap around bounds
        if (this.x < -50) this.x = width + 50;
        if (this.x > width + 50) this.x = -50;
        if (this.y < -50) this.y = height + 50;
        if (this.y > height + 50) this.y = -50;
    }
}

const particles = Array.from({ length: 60 }, () => new Particle());

let mouseX = null;
let mouseY = null;

canvas.addEventListener('pointermove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});
canvas.addEventListener('pointerleave', () => {
    mouseX = null;
    mouseY = null;
});

// Cooldown matrix for sound events between particles
const collisionCooldown = new Map();

function loop() {
    ctx.fillStyle = 'rgba(5, 5, 5, 0.15)';
    ctx.fillRect(0, 0, width, height);
    
    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.update(mouseX, mouseY);
        
        // Draw particle core
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        ctx.fillStyle = `hsl(${p.hue}, 80%, 60%)`;
        ctx.fill();
        
        // Check neighbors for connections and audio triggers
        for (let j = i + 1; j < particles.length; j++) {
            const p2 = particles[j];
            const dx = p.x - p2.x;
            const dy = p.y - p2.y;
            const distSq = dx * dx + dy * dy;
            const minDist = 120;
            
            if (distSq < minDist * minDist) {
                const dist = Math.sqrt(distSq);
                const alpha = 1 - dist / minDist;
                
                // Draw connection
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.strokeStyle = `hsla(${p.hue}, 80%, 60%, ${alpha * 0.5})`;
                ctx.lineWidth = 1;
                ctx.stroke();
                
                // Trigger audio if close enough and not on cooldown
                if (dist < 40) {
                    const key = `${i}-${j}`;
                    const lastTime = collisionCooldown.get(key) || 0;
                    const now = performance.now();
                    
                    if (now - lastTime > 2000) {
                        collisionCooldown.set(key, now);
                        const pan = (p.x / width) * 2 - 1; // -1 to 1
                        const velocity = Math.min((Math.abs(p.vx) + Math.abs(p.vy)) / 4, 1);
                        playNote(p.note, pan, velocity * 0.5 + 0.5);
                    }
                }
            }
        }
    }
    
    requestAnimationFrame(loop);
}

loop();