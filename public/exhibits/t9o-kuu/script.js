// Canvas Setup
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
let width, height;

// Audio Context
let audioCtx;
let masterGain;
let isAudioStarted = false;

// State
const ripples = [];
const maxRipples = 50;

// Resize
function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}
window.addEventListener('resize', resize);
resize();

// Intro fade
const intro = document.getElementById('intro');

// Audio System
function initAudio() {
    if (isAudioStarted) return;
    
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.3; 
        masterGain.connect(audioCtx.destination);
        
        // Start a low drone
        const drone = audioCtx.createOscillator();
        const droneGain = audioCtx.createGain();
        drone.type = 'sine';
        drone.frequency.value = 55; // Low A
        droneGain.gain.value = 0.15;
        drone.connect(droneGain);
        droneGain.connect(masterGain);
        drone.start();
        
        isAudioStarted = true;
        intro.classList.add('fade-out');
        setTimeout(() => intro.style.display = 'none', 1000);
        
    } catch (e) {
        console.error('Web Audio API not supported', e);
    }
}

function playTone(x, y, isClick) {
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const panner = audioCtx.createStereoPanner();

    // Map Y to frequency (pentatonic scaleish)
    // 50Hz to 800Hz
    const minFreq = 60;
    const maxFreq = 800;
    const normalizedY = 1 - (y / height); // 0 at bottom, 1 at top
    const freq = minFreq + normalizedY * (maxFreq - minFreq);
    
    // Pan mapped to X (-1 to 1)
    const pan = (x / width) * 2 - 1;

    osc.type = isClick ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    // Envelope
    const now = audioCtx.currentTime;
    const duration = isClick ? 1.0 : 2.0;
    const volume = isClick ? 0.1 : 0.05;

    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    panner.pan.value = pan;

    osc.connect(panner);
    panner.connect(gain);
    gain.connect(masterGain);

    osc.start();
    osc.stop(now + duration + 0.1);
    
    // Disconnect after stop to prevent memory leaks
    setTimeout(() => {
        osc.disconnect();
        gain.disconnect();
        panner.disconnect();
    }, (duration + 0.2) * 1000);
}

// Ripple Logic
function createRipple(x, y, isClick) {
    if (!isAudioStarted) {
        // Only init audio on user gesture (mousedown/touch)
        // We can't init on mousemove usually
        if (isClick) initAudio();
        else return; // Don't create ripple if audio isn't ready
    }

    // Visuals
    ripples.push({
        x, y,
        r: 0,
        opacity: 1,
        speed: isClick ? 4 : 2,
        width: isClick ? 3 : 1,
        color: isClick ? `hsl(${Math.random() * 60 + 200}, 100%, 70%)` : `hsl(${Math.random() * 40 + 180}, 80%, 50%)`
    });

    if (ripples.length > maxRipples) {
        ripples.shift();
    }
    
    playTone(x, y, isClick);
}

// Input Handling
let lastX = 0;
let lastY = 0;
let lastTime = 0;

function handleMove(x, y) {
    const now = Date.now();
    const dist = Math.hypot(x - lastX, y - lastY);
    
    // Throttle: only if moved enough or enough time passed
    if (now - lastTime > 100 || dist > 50) {
        createRipple(x, y, false);
        lastX = x;
        lastY = y;
        lastTime = now;
    }
}

window.addEventListener('mousemove', (e) => handleMove(e.clientX, e.clientY));

window.addEventListener('mousedown', (e) => {
    createRipple(e.clientX, e.clientY, true);
});

window.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    handleMove(touch.clientX, touch.clientY);
}, { passive: false });

window.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    createRipple(touch.clientX, touch.clientY, true);
}, { passive: false });


// Animation Loop
function animate() {
    // Fade trail
    ctx.fillStyle = 'rgba(5, 5, 16, 0.1)';
    ctx.fillRect(0, 0, width, height);

    ctx.lineWidth = 2;

    for (let i = ripples.length - 1; i >= 0; i--) {
        const ripple = ripples[i];
        
        ctx.beginPath();
        ctx.arc(ripple.x, ripple.y, ripple.r, 0, Math.PI * 2);
        
        // Set alpha
        ctx.strokeStyle = ripple.color.replace(')', `, ${ripple.opacity})`);
        ctx.lineWidth = ripple.width;
        ctx.stroke();

        ripple.r += ripple.speed;
        ripple.opacity -= 0.01;

        if (ripple.opacity <= 0) {
            ripples.splice(i, 1);
        }
    }

    requestAnimationFrame(animate);
}

animate();
