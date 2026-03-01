const canvas = document.getElementById('kaleidoscope');
const ctx = canvas.getContext('2d', { alpha: false });
const offscreenCanvas = document.createElement('canvas');
const offCtx = offscreenCanvas.getContext('2d', { alpha: false });

const worker = new Worker('./worker.js');

let isPaused = false;
let width, height;
let centerX, centerY;
let scale = 3; // Lower resolution for retro/neural feel and performance

// UI Elements
const complexitySlider = document.getElementById('complexity');
const speedSlider = document.getElementById('speed');
const pauseBtn = document.getElementById('pause-btn');
const startBtn = document.getElementById('start-btn');
const overlay = document.getElementById('overlay');
const controls = document.getElementById('controls');

// Audio Context (simple drone)
let audioCtx;
let oscillators = [];
let masterGain;

function initAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.3;
    masterGain.connect(audioCtx.destination);
    
    // Create a simple drone chord
    // Frequencies: Base 55Hz (A1)
    const freqs = [55, 110, 165, 220, 275, 330];
    
    freqs.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = freq;
        
        // Random slight detuning for organic feel
        osc.detune.value = (Math.random() - 0.5) * 15; 

        gain.gain.value = 0; // Start silent
        
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start();
        
        oscillators.push({ osc, gain, baseFreq: freq });
    });
}

function updateAudio(stats) {
    if (!audioCtx || isPaused) return;
    
    // Modulate volume/pitch based on simulation stats
    // stats.avgB is roughly 0.0 to 0.5
    // Map to gain 0.0 to 0.5
    const activity = Math.min(1, stats.avgB * 4);
    
    oscillators.forEach((o, i) => {
        // Wobbly gain
        const wobble = Math.sin(audioCtx.currentTime * (i+1) + i) * 0.1;
        const targetGain = (0.05 + wobble) * activity;
        o.gain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.2);
        
        // Detune based on "chaos" (could be mapped to complexity slider later, but here just activity)
        const detuneAmount = activity * 50;
        o.osc.detune.setTargetAtTime((Math.random() - 0.5) * detuneAmount, audioCtx.currentTime, 1);
    });
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    centerX = width / 2;
    centerY = height / 2;

    // The simulation runs on a smaller square grid
    // Ensure it's even size
    let simSize = Math.floor(Math.min(width, height) / scale);
    if (simSize % 2 !== 0) simSize++;
    
    offscreenCanvas.width = simSize;
    offscreenCanvas.height = simSize;

    worker.postMessage({
        type: 'resize',
        width: simSize,
        height: simSize
    });
}

window.addEventListener('resize', () => {
    resize();
    // Restart loop if needed or just let next tick handle it
});

// Initial setup
resize();

worker.onmessage = function(e) {
    if (isPaused) return;

    const { buffer, width: simW, height: simH, stats } = e.data;
    
    // Check if buffer size matches (might have resized)
    if (buffer.byteLength !== simW * simH * 4) return;

    const imageData = new ImageData(new Uint8ClampedArray(buffer), simW, simH);
    offCtx.putImageData(imageData, 0, 0);
    
    drawKaleidoscope(simW, simH);
    
    if (stats) {
        updateAudio(stats);
    }

    // Feedback loop
    requestAnimationFrame(() => {
        if (!isPaused) worker.postMessage({ type: 'tick' });
    });
};

function drawKaleidoscope(sw, sh) {
    // Fill background
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);

    const segments = 12; // More segments = more complex
    const angleStep = (Math.PI * 2) / segments;

    ctx.save();
    ctx.translate(centerX, centerY);

    // Slowly rotate the whole kaleidoscope
    const time = Date.now() * 0.0001;
    ctx.rotate(time);

    for (let i = 0; i < segments; i++) {
        ctx.save();
        ctx.rotate(i * angleStep);
        
        // Draw the wedge
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, Math.max(width, height), -angleStep/2 - 0.01, angleStep/2 + 0.01); 
        ctx.lineTo(0,0);
        // ctx.clip(); // Performance hit, but needed for clean edges? 
        // Actually, let's try just drawing overlapping rectangles. 
        // If they overlap perfectly, it's fine.
        
        // We want to mirror every other segment for true kaleidoscope
        // But here we'll just draw the same slice rotated.
        // To get the mirror effect:
        if (i % 2 === 1) {
             ctx.scale(1, -1);
        }

        // Rotate to align drawing axis
        // We want the center of the image to be at (0,0)
        // Image size is sw, sh.
        // Drawing at -sw/2, -sh/2 centers it.
        ctx.rotate(-Math.PI / 2);
        
        // We need to ensure we fill the wedge.
        // The wedge is wide at the end.
        // Scale up the image slightly to cover gaps?
        // Let's just draw it.
        
        ctx.drawImage(offscreenCanvas, -sw/2, -sh/2, sw, sh);

        ctx.restore();
    }
    ctx.restore();
}

// Controls
startBtn.addEventListener('click', () => {
    overlay.classList.add('hidden');
    controls.classList.add('visible');
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    worker.postMessage({ type: 'start' });
    worker.postMessage({ type: 'tick' }); 
});

pauseBtn.addEventListener('click', () => {
    isPaused = !isPaused;
    pauseBtn.textContent = isPaused ? 'Resume' : 'Pause';
    if (!isPaused) worker.postMessage({ type: 'tick' });
});

complexitySlider.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    worker.postMessage({ type: 'params', complexity: val });
});

speedSlider.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    worker.postMessage({ type: 'speed', speed: val });
});
