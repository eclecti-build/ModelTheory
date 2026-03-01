// Configuration
const config = {
    baseRadius: 10,
    radiusStep: 6,
    lfoBaseRate: 0.5, // Hz
    lfoMaxRate: 3.0,
    oscBaseFreq: 150, // Hz
    palettes: [
        ['#FF9AA2', '#FFB7B2', '#FFDAC1', '#E2F0CB', '#B5EAD7', '#C7CEEA'], // Pastel
        ['#E76F51', '#F4A261', '#E9C46A', '#2A9D8F', '#264653'], // Earth
        ['#D62828', '#F77F00', '#FCBF49', '#EAE2B7', '#003049'] // Retro
    ],
    currentPaletteIndex: 0
};

let audioCtx;
let masterGain;
let osc;
let lfo;
let lfoGain;

let circles = [];
let isPlaying = false;
let mouseX = 0.5;
let mouseY = 0.5;
let phase = 0;
let lastTime = 0;

function initAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    // Master Gain
    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0, audioCtx.currentTime);
    masterGain.gain.linearRampToValueAtTime(0.15, audioCtx.currentTime + 1); // Fade in
    masterGain.connect(audioCtx.destination);

    // Oscillator
    osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(config.oscBaseFreq, audioCtx.currentTime);

    // LFO for Tremolo/Vibrato
    lfo = audioCtx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(config.lfoBaseRate, audioCtx.currentTime);

    // LFO Gain (Depth of modulation)
    lfoGain = audioCtx.createGain();
    lfoGain.gain.setValueAtTime(10, audioCtx.currentTime); // Modulate frequency by +/- 10Hz

    // Connect LFO -> LFO Gain -> Oscillator Frequency
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    
    // Connect Oscillator -> Master
    osc.connect(masterGain);
    
    osc.start();
    lfo.start();
}

function createVisuals() {
    const svg = document.getElementById('visualizer');
    
    // Keep existing circles if just changing palette, or recreate if needed
    // For simplicity, recreate
    while (svg.firstChild) {
        svg.removeChild(svg.firstChild);
    }
    circles = [];

    const palette = config.palettes[config.currentPaletteIndex];
    const centerX = 50;
    const centerY = 50;
    
    // Create circles from largest to smallest so they layer correctly? 
    // Actually SVG painter's algorithm: last drawn is on top.
    // We want largest at back, smallest at front.
    // So loop 0 to N is fine if 0 is smallest? No, usually we want concentric rings.
    // Let's draw largest first (back) -> smallest (front).
    
    for (let i = palette.length - 1; i >= 0; i--) {
        const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        const baseR = config.baseRadius + (i * config.radiusStep);
        
        circle.setAttribute("cx", centerX);
        circle.setAttribute("cy", centerY);
        circle.setAttribute("r", baseR);
        circle.setAttribute("fill", palette[i]);
        circle.setAttribute("opacity", 0.6);
        
        // Add a composite mode for blending?
        // circle.style.mixBlendMode = 'multiply'; // Can be nice
        
        svg.appendChild(circle);
        circles.push({
            element: circle,
            baseR: baseR,
            index: i,
            total: palette.length
        });
    }
    // Reverse circles array to match processing order if needed, but iteration order doesn't matter much for update
}

function update(time) {
    if (!lastTime) lastTime = time;
    const deltaTime = (time - lastTime) / 1000;
    lastTime = time;

    // Calculate current LFO rate based on Mouse X (Horizontal)
    // Left = Slow, Right = Fast
    const targetLfoRate = config.lfoBaseRate + (mouseX * (config.lfoMaxRate - config.lfoBaseRate));
    
    // Advance phase
    phase += targetLfoRate * deltaTime * Math.PI * 2;
    
    // Update Audio
    if (audioCtx && isPlaying) {
        // Smoothly update LFO frequency
        lfo.frequency.setTargetAtTime(targetLfoRate, audioCtx.currentTime, 0.1);
        
        // Update Oscillator Pitch based on Mouse Y (Vertical)
        // Bottom = Low, Top = High
        // Map 0-1 to 100Hz - 400Hz
        const targetPitch = 100 + (mouseY * 300);
        osc.frequency.setTargetAtTime(targetPitch, audioCtx.currentTime, 0.1);
        
        // Update LFO Depth based on X too?
        lfoGain.gain.setTargetAtTime(5 + (mouseX * 20), audioCtx.currentTime, 0.1);
    }

    // Update Visuals
    circles.forEach(c => {
        // Calculate a unique phase for each circle to create a ripple/breathing effect
        // Outer circles lag behind inner circles? Or vice versa.
        const offset = c.index * 0.5; 
        const wave = Math.sin(phase - offset);
        
        // Map wave (-1 to 1) to Scale Factor (0.8 to 1.2)
        const scale = 1 + (wave * 0.15 * (0.5 + mouseX)); // Depth increases with speed
        
        // Apply transform
        // We can use r attribute or transform scale. r is smoother in SVG sometimes.
        const newR = c.baseR * scale;
        c.element.setAttribute("r", Math.max(0, newR));
        
        // Opacity breathing
        // 0.4 to 0.8
        const newOp = 0.6 + (wave * 0.2);
        c.element.setAttribute("opacity", newOp);
    });

    requestAnimationFrame(update);
}

function handleInteraction(e) {
    // Normalize coordinates 0-1
    // If e is a mouse event
    let x, y;
    if (e.touches && e.touches.length > 0) {
        x = e.touches[0].clientX;
        y = e.touches[0].clientY;
    } else {
        x = e.clientX;
        y = e.clientY;
    }
    
    const w = window.innerWidth;
    const h = window.innerHeight;
    
    mouseX = Math.max(0, Math.min(1, x / w));
    mouseY = 1 - Math.max(0, Math.min(1, y / h)); // Invert Y
}

function togglePalette() {
    config.currentPaletteIndex = (config.currentPaletteIndex + 1) % config.palettes.length;
    createVisuals();
}

const startBtn = document.getElementById('start-btn');
const container = document.getElementById('container');

startBtn.addEventListener('click', (e) => {
    e.stopPropagation(); // Prevent immediate palette toggle
    if (!isPlaying) {
        initAudio();
        isPlaying = true;
        startBtn.textContent = "Click to Change Palette";
        startBtn.style.opacity = 0.5;
        // Start animation loop
        requestAnimationFrame(update);
    } else {
        togglePalette();
    }
});

document.addEventListener('mousemove', handleInteraction);
document.addEventListener('touchmove', (e) => { e.preventDefault(); handleInteraction(e); }, { passive: false });

document.addEventListener('click', (e) => {
    if (isPlaying && e.target !== startBtn) {
        togglePalette();
    }
});

// Initial draw
createVisuals();
// Start loop even if not playing audio, for visuals? 
// Maybe nice to have idle animation.
requestAnimationFrame(update);
