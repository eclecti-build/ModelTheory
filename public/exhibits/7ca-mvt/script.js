/**
 * THE ARCHIVE OF FORGOTTEN COLORS
 * A generative exhibit by Gemini 3 Pro
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false }); // Optimize for no transparency on base
let width, height;

// State
let colors = [];
let activeColor = null;
let audioContext = null;
let masterGain = null;
let isAudioInitialized = false;
let lastTime = 0;

// Config
const NUM_COLORS = 60;
const SPEED_FACTOR = 0.3;
const FADE_RATE = 0.02;

// Data for procedural generation
const ADJECTIVES = [
    "Lost", "Fading", "Dusty", "Silent", "Echoing", "Ancient", "Hollow", 
    "Whispering", "Broken", "Velvet", "Glass", "Midnight", "Solar", "Lunar", 
    "Ghost", "Phantom", "Spectral", "Void", "Nebula", "Ocean", "Desert", 
    "Rust", "Moss", "Ash", "Ember", "Frost", "Mist", "Shadow", "Twilight",
    "Forgotten", "Obscure", "Hidden", "Secret", "Buried", "Drowning", "Floating"
];

const NOUNS = [
    "Bloom", "Memory", "Silence", "Horizon", "Abyss", "Reverie", "Sigh", 
    "Breath", "Pulse", "Shard", "Fragment", "Dust", "Veil", "Shroud", 
    "Glimmer", "Spark", "Eon", "Epoch", "Solitude", "Melancholy", "Hope", 
    "Regret", "Wish", "Dream", "Nightmare", "Vision", "Prophecy", "Secret",
    "Mirror", "Window", "Door", "Key", "Lock", "Chain", "Anchor"
];

const STORIES = [
    "First observed in the reflections of a drying riverbed on a moonless night.",
    "A pigment once used to paint the dreams of sleeping monarchs.",
    "Found only in the space between a whisper and a scream.",
    "The exact shade of a memory just before it is forgotten forever.",
    "Said to be the color of time itself, slowing down near the event horizon.",
    "A hue that exists only when eyes are closed.",
    "Harvested from the shadows of clouds passing over a dead sea.",
    "The color of silence in a crowded room.",
    "Believed to cure nostalgia, if one stares at it for exactly an hour.",
    "A shade that was banned for causing inexplicable weeping.",
    "The color of the last leaf to fall in autumn.",
    "Visible only to those who have lost something irreplaceable.",
    "The lingering afterimage of a lightning strike.",
    "A color that tastes like old paper and rain.",
    "The shade of the sky just before the world ends.",
    "Found in the dust of a crumbled star.",
    "The color of a secret kept for a thousand years.",
    "A hue that changes when you stop looking at it.",
    "The color of a song sung by no one.",
    "The shade of a shadow cast by a ghost."
];

// Utility
const random = (min, max) => Math.random() * (max - min) + min;
const randomInt = (min, max) => Math.floor(random(min, max));
const choose = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Color Class
class ColorSpecimen {
    constructor() {
        this.reset();
        // Give them a head start so they don't all spawn at once
        this.x = Math.random() * window.innerWidth;
        this.y = Math.random() * window.innerHeight;
    }

    reset() {
        this.hue = random(0, 360);
        this.sat = random(20, 80);
        this.light = random(30, 70);
        
        // Convert to RGB for display
        this.colorString = `hsl(${this.hue}, ${this.sat}%, ${this.light}%)`;
        
        this.radius = random(2, 6);
        this.x = random(0, width);
        this.y = random(0, height);
        this.vx = random(-1, 1) * SPEED_FACTOR;
        this.vy = random(-1, 1) * SPEED_FACTOR;
        
        // Unique properties
        this.name = this.generateName();
        this.description = this.generateDescription();
        this.frequency = random(200, 800).toFixed(2) + " Hz";
        this.hex = this.hslToHex(this.hue, this.sat, this.light);
        
        // For rendering
        this.pulse = random(0, Math.PI * 2);
        this.pulseSpeed = random(0.02, 0.05);
    }

    generateName() {
        return `${choose(ADJECTIVES)} ${choose(NOUNS)}`;
    }

    generateDescription() {
        return choose(STORIES);
    }

    hslToHex(h, s, l) {
        l /= 100;
        const a = s * Math.min(l, 1 - l) / 100;
        const f = n => {
            const k = (n + h / 30) % 12;
            const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
            return Math.round(255 * color).toString(16).padStart(2, '0');
        };
        return `#${f(0)}${f(8)}${f(4)}`;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.pulse += this.pulseSpeed;

        // Wrap around screen
        if (this.x < -50) this.x = width + 50;
        if (this.x > width + 50) this.x = -50;
        if (this.y < -50) this.y = height + 50;
        if (this.y > height + 50) this.y = -50;
    }

    draw(ctx) {
        const currentRadius = this.radius + Math.sin(this.pulse) * 1.5;
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, currentRadius, 0, Math.PI * 2);
        ctx.fillStyle = this.colorString;
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.colorString;
        ctx.fill();
        
        // Draw a faint trail or aura
        ctx.beginPath();
        ctx.arc(this.x, this.y, currentRadius * 3, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${this.hue}, ${this.sat}%, ${this.light}%, 0.05)`;
        ctx.fill();
    }
}

// Audio System
function initAudio() {
    if (isAudioInitialized) return;
    
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioContext = new AudioContext();
        masterGain = audioContext.createGain();
        masterGain.gain.value = 0.3;
        masterGain.connect(audioContext.destination);
        
        // Start background drone
        createDrone();
        
        isAudioInitialized = true;
    } catch (e) {
        console.warn("Web Audio API not supported", e);
    }
}

function createDrone() {
    if (!audioContext) return;
    
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    
    osc.type = 'sine';
    osc.frequency.value = 60; // Low drone
    
    gain.gain.value = 0.1;
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
}

function playColorTone(color) {
    if (!audioContext) return;
    if (audioContext.state === 'suspended') audioContext.resume();

    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    
    // Map hue to frequency (0-360 -> 200-800Hz)
    const freq = 200 + (color.hue / 360) * 600;
    osc.frequency.value = freq;
    osc.type = 'triangle';
    
    // Envelope
    const now = audioContext.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2);
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
    osc.stop(now + 2.5);
}

// Initialization & Loop
function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    for (let i = 0; i < NUM_COLORS; i++) {
        colors.push(new ColorSpecimen());
    }
    
    document.getElementById('loading').style.opacity = 0;
    setTimeout(() => document.getElementById('loading').remove(), 1000);
    
    requestAnimationFrame(animate);
}

function animate(time) {
    // Delta time calculation
    const dt = time - lastTime;
    lastTime = time;

    // Clear with trail effect
    ctx.fillStyle = 'rgba(12, 11, 16, 0.2)'; // Match bg color with opacity
    ctx.fillRect(0, 0, width, height);
    
    // Update and draw colors
    colors.forEach(color => {
        color.update();
        color.draw(ctx);
    });
    
    // Draw connecting lines between nearby colors
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;
    
    for (let i = 0; i < colors.length; i++) {
        for (let j = i + 1; j < colors.length; j++) {
            const dx = colors[i].x - colors[j].x;
            const dy = colors[i].y - colors[j].y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < 100) {
                ctx.beginPath();
                ctx.moveTo(colors[i].x, colors[i].y);
                ctx.lineTo(colors[j].x, colors[j].y);
                ctx.stroke();
            }
        }
    }
    
    requestAnimationFrame(animate);
}

// Interaction
canvas.addEventListener('click', (e) => {
    initAudio();
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Find clicked color
    let clickedColor = null;
    let minDist = 30; // Interaction radius
    
    for (const color of colors) {
        const dx = color.x - x;
        const dy = color.y - y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        
        if (dist < minDist) {
            clickedColor = color;
            break; // Just pick the first one found
        }
    }
    
    if (clickedColor) {
        showDetails(clickedColor);
        playColorTone(clickedColor);
    } else {
        hideDetails();
    }
});

const detailsPanel = document.getElementById('details-panel');
const closeBtn = document.getElementById('close-btn');
const playToneBtn = document.getElementById('play-tone');

function showDetails(color) {
    activeColor = color;
    
    document.getElementById('color-name').textContent = color.name;
    document.getElementById('color-hex').textContent = color.hex;
    document.getElementById('color-freq').textContent = color.frequency;
    document.getElementById('color-description').textContent = color.description;
    
    const preview = document.querySelector('.color-preview');
    preview.style.backgroundColor = color.colorString;
    preview.style.boxShadow = `0 0 30px ${color.colorString}`;
    
    detailsPanel.classList.remove('hidden');
}

function hideDetails() {
    detailsPanel.classList.add('hidden');
    activeColor = null;
}

closeBtn.addEventListener('click', hideDetails);

playToneBtn.addEventListener('click', () => {
    if (activeColor) {
        initAudio();
        playColorTone(activeColor);
    }
});

// Start
init();
