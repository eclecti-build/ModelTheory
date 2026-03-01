document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('main-canvas');
    const ctx = canvas.getContext('2d');
    const startOverlay = document.getElementById('start-overlay');
    const controls = document.getElementById('controls');
    const clearBtn = document.getElementById('clear-btn');
    const decaySlider = document.getElementById('decay-slider');

    // Audio State
    let audioCtx;
    let masterGain;
    let reverbNode;
    let isAudioInitialized = false;

    // Visual State
    let width, height;
    let particles = [];
    let waves = [];
    let mouseX = 0, mouseY = 0;
    let isMouseDown = false;
    let lastEmitTime = 0;

    // Config
    const PENTATONIC_SCALE = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];
    let decayFactor = 0.95; // Configurable via slider

    // --- Audio System ---

    async function initAudio() {
        if (isAudioInitialized) return;
        
        try {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            masterGain = audioCtx.createGain();
            masterGain.gain.value = 0.5;
            
            // Simple Reverb using Convolver
            reverbNode = audioCtx.createConvolver();
            // Create impulse response
            const rate = audioCtx.sampleRate;
            const length = rate * 3.0; // 3 seconds
            const impulse = audioCtx.createBuffer(2, length, rate);
            const impulseL = impulse.getChannelData(0);
            const impulseR = impulse.getChannelData(1);

            for (let i = 0; i < length; i++) {
                const n = length - i;
                const decay = Math.pow(n / length, 2); // Quadratic decay
                impulseL[i] = (Math.random() * 2 - 1) * decay;
                impulseR[i] = (Math.random() * 2 - 1) * decay;
            }
            reverbNode.buffer = impulse;

            // Chain: Source -> Reverb -> Master -> Out
            // Also: Source -> Master -> Out (Dry/Wet mix)
            
            masterGain.connect(audioCtx.destination);
            reverbNode.connect(masterGain); // Wet signal

            isAudioInitialized = true;
            startOverlay.classList.add('hidden');
            controls.classList.add('visible');
            
            // Start ambient loop
            // loop(); // loop is already running
            
            // Trigger initial sound
            playTone(PENTATONIC_SCALE[0], width/2, height/2);

        } catch (e) {
            console.error("Audio init failed:", e);
        }
    }

    function playTone(freq, x, y) {
        if (!audioCtx) return;

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const pan = audioCtx.createStereoPanner();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

        // Pan based on X position (-1 to 1)
        const panVal = (x / width) * 2 - 1;
        pan.pan.setValueAtTime(panVal, audioCtx.currentTime);

        // Envelope
        const now = audioCtx.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.3, now + 0.05); // Attack
        gain.gain.exponentialRampToValueAtTime(0.001, now + 2.0); // Decay

        osc.connect(gain);
        gain.connect(pan);
        pan.connect(masterGain); // Dry
        pan.connect(reverbNode); // Wet

        osc.start();
        osc.stop(now + 2.5);

        // Add visual wave
        createWave(x, y, freq);
    }

    // --- Visual System ---

    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = width;
        canvas.height = height;
    }

    function createWave(x, y, freq) {
        // Map frequency to hue
        // Low C (261) -> Reddish/Purple? High A (880) -> Blue/Cyan?
        // Let's just map index in scale to hue
        const index = PENTATONIC_SCALE.indexOf(freq);
        const hue = (index / PENTATONIC_SCALE.length) * 300; 

        waves.push({
            x, y,
            radius: 0,
            alpha: 1,
            hue: hue,
            speed: 2 + Math.random() * 2
        });
    }

    function createParticle(x, y) {
        particles.push({
            x, y,
            vx: (Math.random() - 0.5) * 2,
            vy: (Math.random() - 0.5) * 2,
            life: 1.0,
            size: Math.random() * 3 + 1
        });
    }

    function update() {
        // Waves
        for (let i = waves.length - 1; i >= 0; i--) {
            const w = waves[i];
            w.radius += w.speed;
            w.alpha *= decayFactor; // Decay
            
            if (w.alpha < 0.01) {
                waves.splice(i, 1);
            }
        }

        // Particles
        if (isMouseDown) {
             // Emit particles when mouse is down
             for(let k=0; k<2; k++) createParticle(mouseX, mouseY);
        }

        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.life *= 0.98;
            
            if (p.life < 0.01) {
                particles.splice(i, 1);
            }
        }
    }

    function draw() {
        // Trail effect
        ctx.fillStyle = 'rgba(5, 5, 5, 0.2)';
        ctx.fillRect(0, 0, width, height);

        // Draw Waves
        ctx.lineWidth = 2;
        waves.forEach(w => {
            ctx.beginPath();
            ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
            ctx.strokeStyle = `hsla(${w.hue}, 70%, 60%, ${w.alpha})`;
            ctx.stroke();
        });

        // Draw Particles
        particles.forEach(p => {
            ctx.fillStyle = `rgba(255, 255, 255, ${p.life})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    function loop() {
        update();
        draw();
        requestAnimationFrame(loop);
    }

    // --- Interaction ---

    window.addEventListener('resize', resize);
    
    // Start Interaction
    startOverlay.addEventListener('click', () => {
        initAudio();
    });

    // Mouse Interaction
    canvas.addEventListener('mousedown', (e) => {
        if (!isAudioInitialized) return;
        isMouseDown = true;
        mouseX = e.clientX;
        mouseY = e.clientY;
        
        // Pick a random note from scale
        const note = PENTATONIC_SCALE[Math.floor(Math.random() * PENTATONIC_SCALE.length)];
        playTone(note, mouseX, mouseY);
    });

    canvas.addEventListener('mousemove', (e) => {
        mouseX = e.clientX;
        mouseY = e.clientY;
        
        // Occasional trigger on movement?
        // if (isAudioInitialized && Math.random() < 0.05) {
        //     const note = PENTATONIC_SCALE[Math.floor(Math.random() * PENTATONIC_SCALE.length)];
        //     playTone(note, mouseX, mouseY);
        // }
    });

    canvas.addEventListener('mouseup', () => {
        isMouseDown = false;
    });

    // Touch Support
    canvas.addEventListener('touchstart', (e) => {
        if (!isAudioInitialized) {
            initAudio(); // Try to init on touch too
            return;
        }
        e.preventDefault();
        const touch = e.touches[0];
        mouseX = touch.clientX;
        mouseY = touch.clientY;
        isMouseDown = true;
        
        const note = PENTATONIC_SCALE[Math.floor(Math.random() * PENTATONIC_SCALE.length)];
        playTone(note, mouseX, mouseY);
    }, {passive: false});
    
    canvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        const touch = e.touches[0];
        mouseX = touch.clientX;
        mouseY = touch.clientY;
    }, {passive: false});

    canvas.addEventListener('touchend', (e) => {
        e.preventDefault();
        isMouseDown = false;
    });

    // Controls
    clearBtn.addEventListener('click', () => {
        waves = [];
        particles = [];
        ctx.fillStyle = '#050505';
        ctx.fillRect(0, 0, width, height);
    });

    decaySlider.addEventListener('input', (e) => {
        // Map 0-100 to 0.8-0.99
        const val = parseInt(e.target.value);
        // 100 -> 0.99 (slow decay)
        // 0 -> 0.8 (fast decay)
        decayFactor = 0.8 + (val / 100) * 0.19; 
    });

    // Initial
    resize();
    requestAnimationFrame(loop);
});
