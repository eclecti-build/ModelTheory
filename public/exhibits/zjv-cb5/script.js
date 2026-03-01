const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const startBtn = document.getElementById('start-btn');
const overlay = document.getElementById('overlay');

let width, height;
let centerX, centerY;
let particles = [];
let orbs = [];
let audioCtx;
let masterGain;
let mouse = { x: 0, y: 0, active: false };
let isRunning = false;

// Particle class - Defined first
class Particle {
    constructor(x, y, hue, isBurst = false) {
        this.x = x;
        this.y = y;
        this.hue = hue;
        this.life = 1.0;
        
        if (isBurst) {
             const angle = Math.random() * Math.PI * 2;
             const speed = Math.random() * 4 + 2;
             this.vx = Math.cos(angle) * speed;
             this.vy = Math.sin(angle) * speed;
             this.decay = Math.random() * 0.03 + 0.02;
             this.size = Math.random() * 3 + 2;
        } else {
            this.vx = (Math.random() - 0.5) * 0.5;
            this.vy = (Math.random() - 0.5) * 0.5;
            this.decay = Math.random() * 0.01 + 0.005;
            this.size = Math.random() * 2 + 1;
        }
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${this.hue}, 80%, 70%, ${this.life})`;
        ctx.fill();
    }
}

// Orb class
class Orb {
    constructor(radius, angle, speed, hue, freq) {
        this.radius = radius;
        this.baseRadius = radius;
        this.angle = angle;
        this.speed = speed;
        this.hue = hue;
        this.freq = freq;
        this.oscillator = null;
        this.gainNode = null;
        this.x = centerX + Math.cos(angle) * radius;
        this.y = centerY + Math.sin(angle) * radius;
    }

    startSound() {
        if (!audioCtx) return;
        this.oscillator = audioCtx.createOscillator();
        this.gainNode = audioCtx.createGain();
        
        this.oscillator.type = 'sine';
        this.oscillator.frequency.setValueAtTime(this.freq, audioCtx.currentTime);
        
        // Initial silence, ramp up
        this.gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
        this.gainNode.gain.linearRampToValueAtTime(0.05, audioCtx.currentTime + 1);
        
        this.oscillator.connect(this.gainNode);
        this.gainNode.connect(masterGain);
        this.oscillator.start();
    }

    update() {
        // Orbital motion
        this.angle += this.speed;

        // Interaction: Mouse gravity
        let targetX = centerX;
        let targetY = centerY;

        if (mouse.active) {
            // Pull the center of the orbit towards the mouse
            const pullFactor = 0.3;
            targetX = centerX + (mouse.x - centerX) * pullFactor;
            targetY = centerY + (mouse.y - centerY) * pullFactor;
        }

        // Smoothly interpolate current center
        this.currentCenterX = this.currentCenterX || centerX;
        this.currentCenterY = this.currentCenterY || centerY;
        
        this.currentCenterX += (targetX - this.currentCenterX) * 0.05;
        this.currentCenterY += (targetY - this.currentCenterY) * 0.05;

        this.x = this.currentCenterX + Math.cos(this.angle) * this.radius;
        this.y = this.currentCenterY + Math.sin(this.angle) * this.radius;

        // Emit trail particles
        if (Math.random() < 0.2) {
            particles.push(new Particle(this.x, this.y, this.hue));
        }

        // Modulate volume based on position (simulation of "passing by")
        if (this.gainNode) {
            // Stereo panning could be added here if we had a PannerNode
            // For now, just subtle volume oscillation
            const vol = 0.05 + Math.sin(this.angle) * 0.02;
            this.gainNode.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.1);
        }
    }

    pulse() {
        // Visual burst
        for(let i=0; i<8; i++) {
             particles.push(new Particle(this.x, this.y, this.hue, true));
        }
        
        // Audio ping
        if (this.gainNode) {
            const now = audioCtx.currentTime;
            this.gainNode.gain.cancelScheduledValues(now);
            this.gainNode.gain.setValueAtTime(0.2, now);
            this.gainNode.gain.exponentialRampToValueAtTime(0.05, now + 0.5);
        }
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = `hsl(${this.hue}, 70%, 60%)`;
        ctx.shadowBlur = 10;
        ctx.shadowColor = `hsl(${this.hue}, 70%, 60%)`;
        ctx.fill();
        ctx.shadowBlur = 0;
    }
}

// System initialization
function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    centerX = width / 2;
    centerY = height / 2;
}

function initAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.4;
    
    // Compressor to prevent clipping
    const compressor = audioCtx.createDynamicsCompressor();
    masterGain.connect(compressor);
    compressor.connect(audioCtx.destination);
}

function init() {
    resize();
    orbs = [];
    particles = [];
    
    // Pentatonic Scale
    // Frequencies: C4=261.63, Eb4=311.13, F4=349.23, G4=392.00, Bb4=466.16
    const scale = [
        { freq: 130.81, hue: 200 }, // C3
        { freq: 196.00, hue: 320 }, // G3
        { freq: 261.63, hue: 200 }, // C4
        { freq: 311.13, hue: 240 }, // Eb4
        { freq: 392.00, hue: 320 }, // G4
        { freq: 523.25, hue: 200 }, // C5
    ];

    scale.forEach((note, i) => {
        const radius = 50 + (i * 35);
        // Kepler-ish: Speed proportional to 1/sqrt(radius)
        // Adjusted for aesthetics
        const speed = 20 / Math.pow(radius, 0.8) * 0.05; 
        orbs.push(new Orb(radius, Math.random() * Math.PI * 2, speed, note.hue, note.freq));
    });
}

function animate() {
    if (!isRunning) return;
    
    // Fade effect for trails
    ctx.fillStyle = 'rgba(5, 5, 16, 0.15)';
    ctx.fillRect(0, 0, width, height);

    // Draw central star
    let starX = centerX;
    let starY = centerY;
    
    if (mouse.active) {
         starX += (mouse.x - centerX) * 0.1;
         starY += (mouse.y - centerY) * 0.1;
    }

    ctx.beginPath();
    ctx.arc(starX, starY, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.shadowBlur = 40;
    ctx.shadowColor = '#ffffff';
    ctx.fill();
    ctx.shadowBlur = 0;

    // Logic for connections
    // We do this in a nested loop, but check distance
    for (let i = 0; i < orbs.length; i++) {
        let orbA = orbs[i];
        
        // Draw connections
        for (let j = i + 1; j < orbs.length; j++) {
            let orbB = orbs[j];
            let dx = orbA.x - orbB.x;
            let dy = orbA.y - orbB.y;
            let dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < 120) {
                ctx.beginPath();
                ctx.moveTo(orbA.x, orbA.y);
                ctx.lineTo(orbB.x, orbB.y);
                ctx.strokeStyle = `rgba(255, 255, 255, ${0.15 * (1 - dist/120)})`;
                ctx.stroke();
            }
        }
        
        orbA.update();
        orbA.draw(ctx);
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        particles[i].draw(ctx);
        if (particles[i].life <= 0) {
            particles.splice(i, 1);
        }
    }

    requestAnimationFrame(animate);
}

// Event Listeners
window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('mouseleave', () => {
    mouse.active = false;
});
window.addEventListener('mousedown', () => {
    if (isRunning) {
        orbs.forEach(orb => orb.pulse());
        // Large ripple
        for(let i=0; i<15; i++) {
            particles.push(new Particle(mouse.x, mouse.y, 50, true));
        }
    }
});

startBtn.addEventListener('click', () => {
    initAudio();
    orbs.forEach(o => o.startSound());
    isRunning = true;
    startBtn.style.opacity = '0';
    setTimeout(() => startBtn.remove(), 500);
    overlay.style.display = 'block';
    animate();
});

// Start
init();
// Initial black screen
ctx.fillStyle = '#050510';
ctx.fillRect(0, 0, width, height);
overlay.style.display = 'none';
