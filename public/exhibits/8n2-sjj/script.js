const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const instruction = document.getElementById('instruction');

let width, height;
let particles = [];
let mouse = { x: -1000, y: -1000, prevX: -1000, prevY: -1000, speed: 0 };
let audioCtx;
let masterGain;
let oscillatorPool = [];
let isAudioInitialized = false;

// Resize handling
function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    
    if (mouse.x === -1000) {
        mouse.x = width / 2;
        mouse.y = height / 2;
        mouse.prevX = width / 2;
        mouse.prevY = height / 2;
    }
}
window.addEventListener('resize', resize);
resize();

// Particle class
class Particle {
    constructor(x, y, hue, delay) {
        this.targetX = x;
        this.targetY = y;
        this.x = x;
        this.y = y;
        this.hue = hue;
        this.delay = delay; // Lag factor (0-1, smaller is more lag)
        this.size = Math.random() * 3 + 1;
        this.life = 1;
        this.decay = Math.random() * 0.01 + 0.005;
        this.angle = Math.random() * Math.PI * 2;
        this.speed = 0;
    }

    update(targetX, targetY) {
        // Smooth follow with delay
        this.targetX = targetX;
        this.targetY = targetY;
        
        const dx = this.targetX - this.x;
        const dy = this.targetY - this.y;
        
        this.x += dx * this.delay;
        this.y += dy * this.delay;
        
        this.speed = Math.sqrt(dx*dx + dy*dy);
        
        // Add some jitter based on speed
        this.x += (Math.random() - 0.5) * this.speed * 0.1;
        this.y += (Math.random() - 0.5) * this.speed * 0.1;

        // Color shift
        this.hue += 0.5;
    }

    draw() {
        ctx.fillStyle = `hsla(${this.hue}, 70%, 50%, ${this.life})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

// Burst Particle for clicks
class BurstParticle {
    constructor(x, y, hue) {
        this.x = x;
        this.y = y;
        this.hue = hue;
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 5 + 2;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.life = 1;
        this.decay = Math.random() * 0.02 + 0.01;
        this.size = Math.random() * 4 + 2;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
        this.vx *= 0.95; // Drag
        this.vy *= 0.95;
    }

    draw() {
        ctx.fillStyle = `hsla(${this.hue}, 100%, 60%, ${this.life})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

let burstParticles = [];

// Initialize particles
function initParticles() {
    particles = [];
    const count = 50;
    for (let i = 0; i < count; i++) {
        // Create a chain with increasing lag
        // Logarithmic delay distribution for organic feel
        const delay = 0.02 + (i / count) * 0.15; 
        particles.push(new Particle(width/2, height/2, i * (360/count), delay));
    }
}

// Audio setup
function initAudio() {
    if (isAudioInitialized) return;
    
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.3;
        masterGain.connect(audioCtx.destination);
        
        // Create a simple reverb
        const convolver = audioCtx.createConvolver();
        // Generate impulse response for reverb
        const rate = audioCtx.sampleRate;
        const length = rate * 2; // 2 seconds
        const impulse = audioCtx.createBuffer(2, length, rate);
        const left = impulse.getChannelData(0);
        const right = impulse.getChannelData(1);
        for (let i = 0; i < length; i++) {
            const decay = Math.pow(1 - i / length, 3);
            left[i] = (Math.random() * 2 - 1) * decay;
            right[i] = (Math.random() * 2 - 1) * decay;
        }
        convolver.buffer = impulse;
        convolver.connect(masterGain);
        
        // Drone oscillator
        const drone = audioCtx.createOscillator();
        drone.type = 'sine';
        drone.frequency.value = 55; // Low A
        const droneGain = audioCtx.createGain();
        droneGain.gain.value = 0.1;
        drone.connect(droneGain);
        droneGain.connect(masterGain);
        drone.start();

        isAudioInitialized = true;
        instruction.style.opacity = 0;
        
        // Initialize simple synth
        // We'll modulate frequency based on mouse speed
    } catch (e) {
        console.error("Audio init failed", e);
    }
}

function playBurstSound(x, y) {
    if (!isAudioInitialized) return;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    // Frequency based on X position
    const freq = 200 + (x / width) * 800;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, audioCtx.currentTime + 0.5);
    
    osc.type = 'triangle';
    
    gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 0.5);
}

// Main Loop
function animate() {
    ctx.fillStyle = 'rgba(13, 13, 13, 0.2)'; // Trail effect
    ctx.fillRect(0, 0, width, height);
    
    // Update main particles
    particles.forEach(p => {
        p.update(mouse.x, mouse.y);
        p.draw();
    });
    
    // Update burst particles
    for (let i = burstParticles.length - 1; i >= 0; i--) {
        const p = burstParticles[i];
        p.update();
        p.draw();
        if (p.life <= 0) {
            burstParticles.splice(i, 1);
        }
    }
    
    // Audio modulation based on mouse movement
    if (isAudioInitialized) {
        // Calculate speed
        const dx = mouse.x - mouse.prevX;
        const dy = mouse.y - mouse.prevY;
        const speed = Math.sqrt(dx*dx + dy*dy);
        
        mouse.speed = mouse.speed * 0.9 + speed * 0.1; // Smooth speed
        
        // Could modulate a filter or volume here if we had a continuous drone
        // For now, let's just keep it simple with the burst sounds
    }
    
    mouse.prevX = mouse.x;
    mouse.prevY = mouse.y;
    
    requestAnimationFrame(animate);
}

// Input handling
window.addEventListener('mousemove', e => {
    // If mouse was off screen (-1000), snap to position first to avoid huge jump
    if (mouse.x === -1000) {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouse.prevX = e.clientX;
        mouse.prevY = e.clientY;
        
        // Teleport particles too
        particles.forEach(p => {
            p.x = e.clientX;
            p.y = e.clientY;
        });
    }
    
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});

window.addEventListener('mousedown', e => {
    initAudio();
    
    // Create burst
    for (let i = 0; i < 20; i++) {
        burstParticles.push(new BurstParticle(e.clientX, e.clientY, Math.random() * 360));
    }
    
    playBurstSound(e.clientX, e.clientY);
});

window.addEventListener('touchstart', e => {
    e.preventDefault();
    const touch = e.touches[0];
    
    if (mouse.x === -1000) {
        mouse.x = touch.clientX;
        mouse.y = touch.clientY;
        particles.forEach(p => {
            p.x = touch.clientX;
            p.y = touch.clientY;
        });
    } else {
        mouse.x = touch.clientX;
        mouse.y = touch.clientY;
    }
    
    initAudio();
    // Also burst on touch start
    for (let i = 0; i < 20; i++) {
        burstParticles.push(new BurstParticle(touch.clientX, touch.clientY, Math.random() * 360));
    }
    playBurstSound(touch.clientX, touch.clientY);
}, { passive: false });

window.addEventListener('touchmove', e => {
    e.preventDefault(); // Prevent scrolling
    const touch = e.touches[0];
    mouse.x = touch.clientX;
    mouse.y = touch.clientY;
}, { passive: false });


initParticles();
animate();
