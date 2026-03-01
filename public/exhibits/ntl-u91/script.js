// Simple Perlin Noise implementation
const noise = (function() {
    const p = new Uint8Array(512);
    const permutation = [151,160,137,91,90,15,
    131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,
    190,6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,
    88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,134,139,48,27,166,
    77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,
    102,143,54,65,25,63,161,1,216,80,73,209,76,132,187,208,89,18,169,200,196,
    135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,250,124,123,
    5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,
    223,183,170,213,119,248,152,2,44,154,163,70,221,153,101,155,167,43,172,9,
    129,22,39,253,19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,
    251,34,242,193,238,210,144,12,191,179,162,241,81,51,145,235,249,14,239,107,
    49,192,214,31,181,199,106,157,184,84,204,176,115,121,50,45,127,4,150,254,
    138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180];
    
    for (let i = 0; i < 256; i++) p[256 + i] = p[i] = permutation[i];

    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function lerp(t, a, b) { return a + t * (b - a); }
    function grad(hash, x, y, z) {
        const h = hash & 15;
        const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z;
        return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
    }

    return {
        perlin3: function(x, y, z) {
            const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
            x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
            const u = fade(x), v = fade(y), w = fade(z);
            const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
            return lerp(w, lerp(v, lerp(u, grad(p[AA], x, y, z), grad(p[BA], x - 1, y, z)),
                                   lerp(u, grad(p[AB], x, y - 1, z), grad(p[BB], x - 1, y - 1, z))),
                           lerp(v, lerp(u, grad(p[AA + 1], x, y, z - 1), grad(p[BA + 1], x - 1, y, z - 1)),
                                   lerp(u, grad(p[AB + 1], x, y - 1, z - 1), grad(p[BB + 1], x - 1, y - 1, z - 1))));
        }
    };
})();

// Configuration
const config = {
    particleCount: 1500,
    baseSpeed: 1,
    noiseScale: 0.005,
    timeScale: 0.0002,
    trailAlpha: 0.05,
    colors: [
        ['#FF5F6D', '#FFC371'], // Warm
        ['#2193b0', '#6dd5ed'], // Cool
        ['#cc2b5e', '#753a88'], // Purple
        ['#11998e', '#38ef7d']  // Green
    ],
    currentColorIndex: 0
};

// State
let particles = [];
let time = 0;
let mouseX = 0;
let mouseY = 0;
let isInteracting = false;
let canvas, ctx;
let width, height;
let audioCtx;
let masterGain;
let oscillatorNodes = [];
let isAudioInitialized = false;

// Setup
function init() {
    canvas = document.getElementById('canvas');
    ctx = canvas.getContext('2d');
    resize();
    
    // Initial particle spawn
    for (let i = 0; i < config.particleCount; i++) {
        particles.push(createParticle());
    }

    // Event Listeners
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('touchstart', onTouchStart);
    window.addEventListener('touchmove', onTouchMove);
    
    document.getElementById('start-btn').addEventListener('click', startExperience);

    loop();
}

function startExperience() {
    document.getElementById('overlay').classList.add('hidden');
    initAudio();
}

function initAudio() {
    if (isAudioInitialized) return;
    
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.3;
    masterGain.connect(audioCtx.destination);
    
    // Create a drone
    createDrone();
    isAudioInitialized = true;
}

function createDrone() {
    const frequencies = [110, 164.81, 196, 220]; // A major 7 chord base
    
    frequencies.forEach(freq => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        osc.type = 'sine';
        osc.frequency.value = freq;
        
        gain.gain.value = 0.05;
        
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start();
        
        oscillatorNodes.push({ osc, gain, baseFreq: freq });
    });
}

function updateAudio(avgSpeed) {
    if (!isAudioInitialized) return;
    
    oscillatorNodes.forEach((node, i) => {
        // Modulate frequency slightly based on noise and particle speed
        const wobble = Math.sin(time * 2 + i) * 2;
        node.osc.frequency.setTargetAtTime(node.baseFreq + wobble + (avgSpeed * 5), audioCtx.currentTime, 0.1);
        
        // Pan or volume modulation could go here
    });
}

function changeKey() {
    if (!isAudioInitialized) return;
    
    const keys = [
        [110, 130.81, 164.81, 196], // Am7
        [146.83, 185, 220, 261.63], // Dmaj7
        [174.61, 220, 261.63, 311.13], // Fmaj7
        [130.81, 164.81, 196, 246.94]  // Cmaj7
    ];
    
    const currentKey = keys[config.currentColorIndex];
    
    oscillatorNodes.forEach((node, i) => {
        const newFreq = currentKey[i % currentKey.length];
        node.baseFreq = newFreq;
        node.osc.frequency.setTargetAtTime(newFreq, audioCtx.currentTime, 0.5);
    });
}


function createParticle() {
    return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: 0,
        vy: 0,
        age: Math.random() * 100,
        life: 100 + Math.random() * 100,
        size: Math.random() * 2 + 1
    };
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function onMouseMove(e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
    isInteracting = true;
    setTimeout(() => isInteracting = false, 2000);
}

function onTouchStart(e) {
    onMouseMove(e.touches[0]);
    onMouseDown();
}

function onTouchMove(e) {
    onMouseMove(e.touches[0]);
    e.preventDefault();
}

function onMouseDown() {
    config.currentColorIndex = (config.currentColorIndex + 1) % config.colors.length;
    changeKey();
    
    // Pulse effect
    particles.forEach(p => {
        const dx = p.x - mouseX;
        const dy = p.y - mouseY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 300) {
            const angle = Math.atan2(dy, dx);
            const force = (300 - dist) * 0.1;
            p.vx += Math.cos(angle) * force;
            p.vy += Math.sin(angle) * force;
        }
    });
}

function loop() {
    requestAnimationFrame(loop);
    
    // Fade background for trail effect
    ctx.fillStyle = `rgba(5, 5, 5, ${config.trailAlpha})`;
    ctx.fillRect(0, 0, width, height);
    
    time += config.timeScale;
    
    const currentPalette = config.colors[config.currentColorIndex];
    let totalSpeed = 0;

    particles.forEach((p, i) => {
        // Calculate noise-based flow
        const angle = noise.perlin3(p.x * config.noiseScale, p.y * config.noiseScale, time) * Math.PI * 4;
        
        // Influence from mouse
        let interactionX = 0;
        let interactionY = 0;
        
        if (isInteracting) {
            const dx = mouseX - p.x;
            const dy = mouseY - p.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const maxDist = 300;
            
            if (dist < maxDist) {
                const force = (1 - dist / maxDist) * 0.5;
                interactionX = (dx / dist) * force;
                interactionY = (dy / dist) * force;
            }
        }
        
        // Apply forces
        p.vx += Math.cos(angle) * 0.1 + interactionX;
        p.vy += Math.sin(angle) * 0.1 + interactionY;
        
        // Friction
        p.vx *= 0.95;
        p.vy *= 0.95;
        
        // Move
        p.x += p.vx * config.baseSpeed;
        p.y += p.vy * config.baseSpeed;
        
        totalSpeed += Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        
        // Wrap around
        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;
        
        // Draw
        const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        const colorRatio = Math.min(speed / 2, 1);
        
        // Simple gradient interpolation
        ctx.fillStyle = i % 2 === 0 ? currentPalette[0] : currentPalette[1];
        
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    });
    
    updateAudio(totalSpeed / config.particleCount);
}

init();
