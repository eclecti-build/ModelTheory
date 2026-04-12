const container = document.getElementById('container');
const overlay = document.querySelector('.overlay');
const startBtn = document.getElementById('start-btn');

const words = [
    "SILENCE", "ECHO", "VOID", "PULSE", "DRIFT",
    "FADE", "SHADOW", "LIGHT", "FORM", "SHAPE",
    "BREATHE", "FLOW", "WAVE", "TIME", "SPACE",
    "DEPTH", "RHYTHM", "TRACE", "GLASS", "SAND"
];

let audioCtx;
let oscillators = [];
let gainNodes = [];
let filterNode;
let lfo;
let isPlaying = false;
let elements = [];

// Create audio environment
function initAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();

    filterNode = audioCtx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.value = 400;
    filterNode.Q.value = 5;
    
    // Global compressor
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-20, audioCtx.currentTime);
    compressor.knee.setValueAtTime(10, audioCtx.currentTime);
    compressor.ratio.setValueAtTime(4, audioCtx.currentTime);
    compressor.attack.setValueAtTime(0.1, audioCtx.currentTime);
    compressor.release.setValueAtTime(0.25, audioCtx.currentTime);

    filterNode.connect(compressor);
    compressor.connect(audioCtx.destination);

    // Setup 3 drone oscillators
    const freqs = [55, 110, 164.81]; // A1, A2, E3 (approx)
    
    freqs.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        osc.type = i === 0 ? 'sine' : (i === 1 ? 'triangle' : 'sine');
        osc.frequency.value = freq;
        
        gain.gain.value = 0;
        
        osc.connect(gain);
        gain.connect(filterNode);
        
        osc.start();
        oscillators.push(osc);
        gainNodes.push(gain);
    });

    isPlaying = true;

    // Fade in
    gainNodes.forEach(gain => {
        gain.gain.setTargetAtTime(0.1, audioCtx.currentTime, 2);
    });
}

// Generate the visual environment
function generateElements() {
    const count = 15 + Math.floor(Math.random() * 10);
    
    for (let i = 0; i < count; i++) {
        const el = document.createElement('div');
        el.className = 'word';
        el.innerText = words[Math.floor(Math.random() * words.length)];
        
        // Random placement
        const x = Math.random() * window.innerWidth;
        const y = Math.random() * window.innerHeight;
        
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        
        // Random size and rotation
        const scale = 0.5 + Math.random() * 3;
        const rotate = (Math.random() - 0.5) * 45;
        
        // Pick a color to mix via difference mode
        const colors = ['#2c3e50', '#e74c3c', '#f39c12', '#8e44ad', '#16a085'];
        el.style.color = colors[Math.floor(Math.random() * colors.length)];
        
        // Store base state
        const state = {
            el,
            baseX: x,
            baseY: y,
            baseScale: scale,
            baseRotate: rotate,
            vx: (Math.random() - 0.5) * 0.5,
            vy: (Math.random() - 0.5) * 0.5
        };
        
        elements.push(state);
        container.appendChild(el);
        
        // Fade in stagger
        setTimeout(() => {
            el.style.opacity = 0.8;
        }, i * 200);
    }
}

// Interaction loop
let mouseX = window.innerWidth / 2;
let mouseY = window.innerHeight / 2;
let targetFilterFreq = 400;

window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    
    // Map mouse Y to filter cutoff
    targetFilterFreq = 100 + (1 - mouseY / window.innerHeight) * 2000;
});

window.addEventListener('touchmove', (e) => {
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
    targetFilterFreq = 100 + (1 - mouseY / window.innerHeight) * 2000;
}, { passive: true });

function animate() {
    requestAnimationFrame(animate);
    if (!isPlaying) return;

    const time = Date.now() * 0.001;
    
    // Update audio filter smoothly
    if (filterNode) {
        filterNode.frequency.value += (targetFilterFreq - filterNode.frequency.value) * 0.05;
        
        // Modulate detune of the third oscillator slightly based on mouse X
        const detuneTarget = ((mouseX / window.innerWidth) - 0.5) * 50;
        oscillators[2].detune.value += (detuneTarget - oscillators[2].detune.value) * 0.1;
    }

    // Update visuals
    elements.forEach((state, i) => {
        // Slow drift
        state.baseX += state.vx;
        state.baseY += state.vy;
        
        // Wrap around edges softly
        if (state.baseX < -200) state.baseX = window.innerWidth + 200;
        if (state.baseX > window.innerWidth + 200) state.baseX = -200;
        if (state.baseY < -200) state.baseY = window.innerHeight + 200;
        if (state.baseY > window.innerHeight + 200) state.baseY = -200;

        // Calculate distance from mouse
        const dx = mouseX - state.baseX;
        const dy = mouseY - state.baseY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        // Force field effect from mouse
        const maxDist = 400;
        let force = 0;
        if (dist < maxDist) {
            force = (maxDist - dist) / maxDist;
        }
        
        // Apply transform
        const pushX = (dx / (dist || 1)) * force * -100;
        const pushY = (dy / (dist || 1)) * force * -100;
        
        const scale = state.baseScale * (1 + force * 0.5);
        const rotate = state.baseRotate + force * 20 * Math.sin(time + i);
        const skew = force * 20;

        state.el.style.transform = `translate(-50%, -50%) translate(${pushX}px, ${pushY}px) scale(${scale}) rotate(${rotate}deg) skewX(${skew}deg)`;
        
        // Dynamic breathing via font weight approximation using scale and stretch
        // if supported, font-variation-settings could go here, but we use scale for compat
    });
}

// Setup
startBtn.addEventListener('click', () => {
    overlay.style.opacity = '0';
    setTimeout(() => {
        overlay.style.display = 'none';
        initAudio();
        generateElements();
        animate();
    }, 1000);
});

// Handle resize
window.addEventListener('resize', () => {
    // Keep it centered roughly
});
