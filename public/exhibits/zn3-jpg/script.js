const canvas = document.getElementById('exhibit-canvas');
const ctx = canvas.getContext('2d');
const uiLayer = document.getElementById('ui-layer');

let width, height;
let particles = [];
let audioContext;
let masterGain;
let osc1, osc2;
let isAudioStarted = false;
let mouse = { x: -1000, y: -1000, active: false };

const particleCount = 150; 
const connectionDistance = 120;
const mouseInfluenceRadius = 200;

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.size = Math.random() * 2 + 1;
        this.baseColor = `rgba(100, 150, 255, ${Math.random() * 0.4 + 0.1})`;
        this.activeColor = `rgba(255, 255, 255, 0.9)`;
        this.color = this.baseColor;
    }

    update() {
        // Apply velocity
        this.x += this.vx;
        this.y += this.vy;

        // Mouse repulsion/attraction
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < mouseInfluenceRadius) {
                const force = (mouseInfluenceRadius - dist) / mouseInfluenceRadius;
                // Gentle attraction
                this.vx += dx * force * 0.0005;
                this.vy += dy * force * 0.0005;
                this.color = this.activeColor;
            } else {
                this.color = this.baseColor;
            }
        }

        // Damping
        this.vx *= 0.99;
        this.vy *= 0.99;

        // Keep moving slightly
        if (Math.abs(this.vx) < 0.1) this.vx += (Math.random() - 0.5) * 0.05;
        if (Math.abs(this.vy) < 0.1) this.vy += (Math.random() - 0.5) * 0.05;

        // Screen wrap
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;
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
    
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('click', startAudio);
    window.addEventListener('touchstart', startAudio, { passive: false });
    
    loop();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    createParticles();
}

function createParticles() {
    particles = [];
    const count = Math.min(Math.floor((width * height) / 8000), 300);
    for (let i = 0; i < count; i++) {
        particles.push(new Particle());
    }
}

function handleMouseMove(e) {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
    updateAudio(mouse.x, mouse.y);
    
    if (uiLayer && !uiLayer.classList.contains('hidden')) {
        // Let the click verify intention, or hide on first move?
        // Better to wait for click to start audio
    }
}

function handleTouchMove(e) {
    e.preventDefault();
    if(e.touches.length > 0) {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
        mouse.active = true;
        updateAudio(mouse.x, mouse.y);
    }
}

function startAudio() {
    if (uiLayer) uiLayer.classList.add('hidden');
    
    if (isAudioStarted && audioContext) {
        if (audioContext.state === 'suspended') {
            audioContext.resume();
        }
        return;
    }

    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioContext = new AudioContext();
        
        masterGain = audioContext.createGain();
        masterGain.gain.value = 0.15;
        masterGain.connect(audioContext.destination);

        // Carrier
        osc1 = audioContext.createOscillator();
        osc1.type = 'sine';
        osc1.frequency.value = 200;
        osc1.connect(masterGain);
        osc1.start();

        // Modulator/Harmony
        osc2 = audioContext.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.value = 202; 
        osc2.connect(masterGain);
        osc2.start();

        isAudioStarted = true;
    } catch (e) {
        console.error('Audio init error', e);
    }
}

function updateAudio(x, y) {
    if (!isAudioStarted || !audioContext) return;
    
    const time = audioContext.currentTime;
    
    // Smooth frequency transition
    // X maps to frequency 100Hz - 600Hz
    const targetFreq = 100 + (x / width) * 500;
    
    // Y maps to detune 0Hz - 20Hz
    const targetDetune = (y / height) * 20;
    
    if (osc1 && osc2) {
        osc1.frequency.setTargetAtTime(targetFreq, time, 0.1);
        osc2.frequency.setTargetAtTime(targetFreq + targetDetune, time, 0.1);
    }
}

function drawConnections() {
    ctx.lineWidth = 0.5;
    
    // Find particles near mouse
    const nearby = [];
    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const dx = mouse.x - p.x;
        const dy = mouse.y - p.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        
        if (dist < mouseInfluenceRadius) {
            nearby.push(p);
            
            // Draw line to mouse
            ctx.beginPath();
            ctx.strokeStyle = `rgba(255, 255, 255, ${0.2 * (1 - dist/mouseInfluenceRadius)})`;
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.stroke();
        }
    }

    // Connect nearby particles
    for (let i = 0; i < nearby.length; i++) {
        for (let j = i + 1; j < nearby.length; j++) {
            const p1 = nearby[i];
            const p2 = nearby[j];
            const dx = p1.x - p2.x;
            const dy = p1.y - p2.y;
            const dist = Math.sqrt(dx*dx + dy*dy);

            if (dist < connectionDistance) {
                ctx.beginPath();
                ctx.strokeStyle = `rgba(100, 200, 255, ${0.4 * (1 - dist/connectionDistance)})`;
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.stroke();
            }
        }
    }
}

function loop() {
    // Fade trail
    ctx.fillStyle = 'rgba(10, 10, 18, 0.2)'; 
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    if (mouse.active) {
        drawConnections();
    }

    requestAnimationFrame(loop);
}

init();
