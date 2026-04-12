const container = document.getElementById('container');
const startBtn = document.getElementById('start-btn');
const overlay = document.getElementById('intro');

const frequencies = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66, 1318.51, 1567.98, 1760.00];
const numChimes = 15;
const chimes = [];
let audioCtx;
let isStarted = false;

// Physics parameters
const spring = 0.01;
const friction = 0.98;
let mouseX = window.innerWidth / 2;
let lastMouseX = mouseX;
let mouseVX = 0;
let lastTime = performance.now();

for (let i = 0; i < numChimes; i++) {
    const el = document.createElement('div');
    el.className = 'chime';
    
    const heightPercent = 100 - (i % 4) * 4 - Math.random() * 8;
    el.style.height = `${heightPercent}%`;
    
    container.appendChild(el);
    
    chimes.push({
        el,
        angle: 0,
        velocity: 0,
        freq: frequencies[i % frequencies.length],
        lastHit: 0,
        rect: null
    });
}

function updateRects() {
    chimes.forEach(chime => {
        chime.rect = chime.el.getBoundingClientRect();
    });
}

window.addEventListener('resize', () => {
    if (isStarted) updateRects();
});

startBtn.addEventListener('click', () => {
    if (!isStarted) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        isStarted = true;
        updateRects();
        overlay.classList.add('hidden');
        requestAnimationFrame(loop);
    }
});

function playTone(freq, impact) {
    if (!audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.value = freq;
    
    const vol = Math.min(Math.abs(impact) * 0.01, 0.3);
    if (vol < 0.01) return;
    
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    const now = audioCtx.currentTime;
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(vol, now + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 3.0);
    
    osc.start(now);
    osc.stop(now + 3.0);
}

window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
});

function loop(currentTime) {
    // Calculate smoothed mouse velocity
    mouseVX = (mouseX - lastMouseX);
    lastMouseX = mouseX;
    
    chimes.forEach((chime, index) => {
        const previousAngle = chime.angle;
        
        if (chime.rect) {
            const centerX = chime.rect.left + chime.rect.width / 2;
            const dist = mouseX - centerX;
            
            // Push chime if mouse passes near it
            if (Math.abs(dist) < 60 && Math.abs(mouseVX) > 1) {
                const force = (mouseVX * 0.05) * (1 - Math.abs(dist) / 60);
                chime.velocity += force;
            }
        }
        
        // Ambient wind
        chime.velocity += (Math.random() - 0.5) * 0.05;
        
        // Physics simulation
        const accel = -chime.angle * spring;
        chime.velocity += accel;
        chime.velocity *= friction;
        chime.angle += chime.velocity;
        
        // Clamp
        if (chime.angle > 70) {
            chime.angle = 70;
            chime.velocity *= -0.5;
        }
        if (chime.angle < -70) {
            chime.angle = -70;
            chime.velocity *= -0.5;
        }
        
        // Trigger sound when crossing center axis with enough speed
        if ((previousAngle < 0 && chime.angle >= 0) || (previousAngle > 0 && chime.angle <= 0)) {
            if (Math.abs(chime.velocity) > 1 && currentTime - chime.lastHit > 100) {
                playTone(chime.freq, chime.velocity);
                chime.lastHit = currentTime;
                
                // Visual flash
                const intensity = Math.min(Math.abs(chime.velocity) / 5, 1);
                chime.el.style.background = `linear-gradient(180deg, #1f2833, #66fcf1, #ffffff)`;
                chime.el.style.boxShadow = `0 20px 50px rgba(102, 252, 241, ${intensity})`;
                
                setTimeout(() => {
                    chime.el.style.background = '';
                    chime.el.style.boxShadow = '';
                }, 200);
            }
        }
        
        chime.el.style.transform = `rotateZ(${chime.angle}deg) rotateX(${Math.abs(chime.angle) * 0.3}deg)`;
    });
    
    requestAnimationFrame(loop);
}