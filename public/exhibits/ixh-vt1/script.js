const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('start-btn');

let width, height;
let particles = [];
const particleCount = 200;
let audioCtx;
let oscillator;
let gainNode;

class Particle {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.size = Math.random() * 2 + 1;
        this.color = `rgba(255, 255, 255, ${Math.random() * 0.5 + 0.1})`;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    particles = [];
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    ctx.clearRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    // Draw connections based on proximity
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 0.5;
    
    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < 100) {
                ctx.beginPath();
                ctx.moveTo(particles[i].x, particles[i].y);
                ctx.lineTo(particles[j].x, particles[j].y);
                ctx.stroke();
            }
        }
    }

    requestAnimationFrame(animate);
}

function initAudio() {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    
    // Create a master gain node
    const masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.5;
    masterGain.connect(audioCtx.destination);

    // Create a convolver for reverb (impulse response)
    const convolver = audioCtx.createConvolver();
    // Generate a simple noise buffer for reverb
    const rate = audioCtx.sampleRate;
    const length = rate * 2; // 2 seconds
    const impulse = audioCtx.createBuffer(2, length, rate);
    const impulseL = impulse.getChannelData(0);
    const impulseR = impulse.getChannelData(1);

    for (let i = 0; i < length; i++) {
        const decay = Math.pow(1 - i / length, 2); // Exponential decay
        impulseL[i] = (Math.random() * 2 - 1) * decay;
        impulseR[i] = (Math.random() * 2 - 1) * decay;
    }
    convolver.buffer = impulse;
    convolver.connect(masterGain);

    // Function to play a tone
    window.playTone = (freq, vol) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        
        gain.gain.setValueAtTime(0, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(vol, audioCtx.currentTime + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 2);

        osc.connect(gain);
        gain.connect(convolver); // Send to reverb
        gain.connect(masterGain); // Send direct signal

        osc.start();
        osc.stop(audioCtx.currentTime + 2);
    };
}

startBtn.addEventListener('click', () => {
    overlay.classList.add('hidden');
    initAudio();
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
});

// Mouse interaction
canvas.addEventListener('mousemove', (e) => {
    const mouseX = e.clientX;
    const mouseY = e.clientY;

    particles.forEach(p => {
        const dx = p.x - mouseX;
        const dy = p.y - mouseY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 150) {
            const angle = Math.atan2(dy, dx);
            const force = (150 - dist) / 150;
            const pushX = Math.cos(angle) * force * 2; // Push away
            const pushY = Math.sin(angle) * force * 2;

            p.vx += pushX;
            p.vy += pushY;
            
            // Limit velocity
            const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
            if (speed > 5) {
                p.vx = (p.vx / speed) * 5;
                p.vy = (p.vy / speed) * 5;
            }

            // Trigger sound occasionally based on interaction
            if (Math.random() < 0.05 && window.playTone) {
                // Map y position to frequency (higher y = lower pitch)
                // Invert y so higher on screen = higher pitch
                const freq = 200 + ((height - p.y) / height) * 800; 
                window.playTone(freq, 0.1 * force);
            }
        }
    });
});

window.addEventListener('resize', init);

init();
animate();
