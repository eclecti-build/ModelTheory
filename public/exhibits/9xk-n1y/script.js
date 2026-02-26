const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const instruction = document.getElementById('instruction');

let width, height;
let particles = [];
let mouse = { x: null, y: null, active: false };
let audioCtx;
let oscillators = [];
const NUM_OSCILLATORS = 3;
let audioEnabled = false;

// Particle configuration
const PARTICLE_COUNT = 400;
const CONNECTION_DISTANCE = 100;
const MOUSE_RADIUS = 150;

class Particle {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.size = Math.random() * 2 + 1;
        this.baseColor = { h: 220, s: 70, l: 60 }; // Blue-ish
        this.color = `hsl(${this.baseColor.h}, ${this.baseColor.s}%, ${this.baseColor.l}%)`;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        // Bounce off edges
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        // Mouse interaction
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < MOUSE_RADIUS) {
                const forceDirectionX = dx / distance;
                const forceDirectionY = dy / distance;
                const force = (MOUSE_RADIUS - distance) / MOUSE_RADIUS;
                const directionX = forceDirectionX * force * 0.5; // Push away gently
                const directionY = forceDirectionY * force * 0.5;

                this.vx -= directionX;
                this.vy -= directionY;
                
                // Color shift on interaction
                this.color = `hsl(${this.baseColor.h + 40}, ${this.baseColor.s + 20}%, ${this.baseColor.l + 20}%)`;
            } else {
                 // Return to base color slowly
                 this.color = `hsl(${this.baseColor.h}, ${this.baseColor.s}%, ${this.baseColor.l}%)`;
            }
        }
        
        // Friction to stabilize speed
        this.vx *= 0.99;
        this.vy *= 0.99;
        
        // Minimum movement to keep it alive
        if (Math.abs(this.vx) < 0.1) this.vx += (Math.random() - 0.5) * 0.01;
        if (Math.abs(this.vy) < 0.1) this.vy += (Math.random() - 0.5) * 0.01;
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
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', e => {
        mouse.x = e.x;
        mouse.y = e.y;
        mouse.active = true;
        updateAudio(e.x, e.y);
    });
    window.addEventListener('touchmove', e => {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
        mouse.active = true;
        updateAudio(mouse.x, mouse.y);
    });
    window.addEventListener('mouseout', () => {
        mouse.active = false;
        rampDownAudio();
    });
    window.addEventListener('click', () => {
        if (!audioCtx) {
            initAudio();
            instruction.classList.add('fade-out');
        }
    });
    
    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function initAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    audioEnabled = true;

    for (let i = 0; i < NUM_OSCILLATORS; i++) {
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(100 + i * 50, audioCtx.currentTime);
        
        gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
        
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        osc.start();
        oscillators.push({ osc, gainNode });
    }
}

function updateAudio(x, y) {
    if (!audioEnabled) return;

    // Normalize coordinates
    const normX = x / width;
    const normY = y / height;

    oscillators.forEach((o, i) => {
        const baseFreq = 100 + (i * 100);
        // Map Y to frequency
        const targetFreq = baseFreq + (1 - normY) * 200;
        o.osc.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.1);

        // Map X to volume (plus some base volume)
        const vol = 0.05 + (Math.sin(normX * Math.PI) * 0.1); 
        o.gainNode.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.1);
    });
}

function rampDownAudio() {
    if (!audioEnabled) return;
    oscillators.forEach(o => {
        o.gainNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.5);
    });
}


function animate() {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)'; // Trails
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });
    
    // Draw connections
    ctx.strokeStyle = 'rgba(100, 150, 255, 0.05)';
    for (let i = 0; i < particles.length; i++) {
        for (let j = i; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            
            if (dist < CONNECTION_DISTANCE) {
                ctx.beginPath();
                ctx.moveTo(particles[i].x, particles[i].y);
                ctx.lineTo(particles[j].x, particles[j].y);
                ctx.stroke();
            }
        }
    }

    requestAnimationFrame(animate);
}

init();
