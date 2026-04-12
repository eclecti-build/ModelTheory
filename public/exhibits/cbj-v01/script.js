const canvas = document.getElementById('sim-canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const startBtn = document.getElementById('start-btn');
const uiOverlay = document.getElementById('ui-overlay');

let width, height;
let particles = [];
const particleCount = 4000;

// Mouse interaction
let mouseX = 0;
let mouseY = 0;
let targetMouseX = 0;
let targetMouseY = 0;
let isInteracting = false;

// Audio context
let audioCtx;
let masterGain;
let oscillators = [];
let lfo;
let isAudioInitialized = false;

// Sim state
let phase = 0;
let time = 0;
let hueOffset = Math.random() * 360;

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.life = Math.random() * 100 + 50;
        this.maxLife = this.life;
        this.size = Math.random() * 1.5 + 0.5;
        this.hue = hueOffset + (Math.random() * 60 - 30);
    }

    update(flowAngle, flowMagnitude) {
        // Integrate flow
        this.vx += Math.cos(flowAngle) * flowMagnitude * 0.1;
        this.vy += Math.sin(flowAngle) * flowMagnitude * 0.1;
        
        // Dampening
        this.vx *= 0.95;
        this.vy *= 0.95;
        
        // Move
        this.x += this.vx;
        this.y += this.vy;
        
        // Decay
        this.life -= 1;
        
        if (this.life <= 0 || this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.reset();
        }
    }

    draw() {
        const alpha = (this.life / this.maxLife) * 0.15;
        ctx.fillStyle = `hsla(${this.hue}, 80%, 60%, ${alpha})`;
        ctx.fillRect(this.x, this.y, this.size, this.size);
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, width, height);
}

// Pseudo-random noise function based on sine waves
function noise(x, y, z) {
    const X = Math.sin(x * 0.05 + z) * 2.0;
    const Y = Math.cos(y * 0.05 - z) * 2.0;
    return Math.sin(X + Y + Math.sin(x * 0.02) * Math.cos(y * 0.02));
}

function initSim() {
    particles = [];
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
}

function initAudio() {
    if (isAudioInitialized) return;
    
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0; // Start silent, fade in later
    
    // Create a lush drone with 3 oscillators
    const freqs = [55, 110, 165]; // A1, A2, E3
    
    // Filter to sweep
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 200;
    filter.Q.value = 2;
    
    freqs.forEach(f => {
        const osc = audioCtx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = f;
        
        const panNode = audioCtx.createStereoPanner();
        panNode.pan.value = (Math.random() - 0.5) * 0.8;
        
        const oscGain = audioCtx.createGain();
        oscGain.gain.value = 0.2;
        
        osc.connect(oscGain);
        oscGain.connect(panNode);
        panNode.connect(filter);
        osc.start();
        
        oscillators.push({ osc, baseFreq: f });
    });
    
    filter.connect(masterGain);
    masterGain.connect(audioCtx.destination);
    
    masterGain.gain.setTargetAtTime(0.3, audioCtx.currentTime, 2.0);
    isAudioInitialized = true;
    
    return filter;
}

let droneFilter;

function render() {
    // Fade out canvas slightly to create trails
    ctx.fillStyle = 'rgba(5, 5, 8, 0.05)';
    ctx.fillRect(0, 0, width, height);
    
    ctx.globalCompositeOperation = 'lighter';
    
    // Smooth mouse interpolation
    mouseX += (targetMouseX - mouseX) * 0.05;
    mouseY += (targetMouseY - mouseY) * 0.05;
    
    time += 0.005;
    phase += 0.01;
    
    let totalVelocity = 0;
    
    for (let i = 0; i < particleCount; i++) {
        const p = particles[i];
        
        // Base flow field
        const n1 = noise(p.x, p.y, time);
        const n2 = noise(p.x + 1000, p.y + 1000, time * 0.8);
        
        let flowAngle = n1 * Math.PI * 4;
        let flowMagnitude = Math.abs(n2) * 2 + 0.5;
        
        // Mouse perturbation
        if (isInteracting) {
            const dx = p.x - mouseX;
            const dy = p.y - mouseY;
            const distSq = dx * dx + dy * dy;
            const dist = Math.sqrt(distSq);
            
            if (dist < 300) {
                const influence = 1 - (dist / 300);
                const repelAngle = Math.atan2(dy, dx);
                // Swirl effect
                flowAngle = flowAngle * (1 - influence) + (repelAngle + Math.PI/2) * influence;
                flowMagnitude += influence * 2;
            }
        }
        
        p.update(flowAngle, flowMagnitude);
        p.draw();
        
        totalVelocity += Math.abs(p.vx) + Math.abs(p.vy);
    }
    
    ctx.globalCompositeOperation = 'source-over';
    
    // Modulate audio based on simulation state
    if (isAudioInitialized && droneFilter) {
        const avgVelocity = totalVelocity / particleCount;
        
        // Shift base pitch slightly
        const pitchShift = 1 + (avgVelocity * 0.05);
        oscillators.forEach(o => {
            o.osc.frequency.setTargetAtTime(o.baseFreq * pitchShift, audioCtx.currentTime, 0.1);
        });
        
        // Open filter based on mouse distance from center
        const dxCenter = mouseX - width/2;
        const dyCenter = mouseY - height/2;
        const distFromCenter = Math.sqrt(dxCenter*dxCenter + dyCenter*dyCenter);
        const maxDist = Math.sqrt(width*width/4 + height*height/4);
        const filterRatio = isInteracting ? (distFromCenter / maxDist) : 0.1;
        
        const targetFreq = 200 + (filterRatio * 2000) + (avgVelocity * 300);
        droneFilter.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.2);
    }
    
    requestAnimationFrame(render);
}

window.addEventListener('resize', resize);

window.addEventListener('mousemove', (e) => {
    targetMouseX = e.clientX;
    targetMouseY = e.clientY;
    isInteracting = true;
});

window.addEventListener('touchmove', (e) => {
    targetMouseX = e.touches[0].clientX;
    targetMouseY = e.touches[0].clientY;
    isInteracting = true;
});

window.addEventListener('click', (e) => {
    if (e.target.id === 'start-btn') return;
    hueOffset = Math.random() * 360;
    particles.forEach(p => p.hue = hueOffset + (Math.random() * 60 - 30));
});

startBtn.addEventListener('click', () => {
    uiOverlay.classList.add('hidden');
    droneFilter = initAudio();
});

resize();
initSim();
render();
