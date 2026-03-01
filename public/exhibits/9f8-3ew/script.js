/**
 * The Semantic Loom
 * 
 * Visualizes text input as woven threads of light.
 * Each character maps to a color and frequency.
 * Uses Web Audio API for sonic feedback.
 */

const canvas = document.getElementById('loom');
const ctx = canvas.getContext('2d');
const input = document.getElementById('input');

let width, height;
let threads = [];
let audioCtx;
let masterGain;

// Resize handling
function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
}

window.addEventListener('resize', resize);
resize();

// Audio Setup
function initAudio() {
  if (audioCtx) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  audioCtx = new AudioContext();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.15;
  masterGain.connect(audioCtx.destination);
}

function playTone(freq, type = 'sine') {
  if (!audioCtx) initAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  
  gain.gain.setValueAtTime(0, audioCtx.currentTime);
  gain.gain.linearRampToValueAtTime(1, audioCtx.currentTime + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.5);
  
  osc.connect(gain);
  gain.connect(masterGain);
  
  osc.start();
  osc.stop(audioCtx.currentTime + 1.5);
}

// Visuals
class Thread {
  constructor(char, index) {
    this.char = char;
    this.charCode = char.charCodeAt(0);
    this.hue = (this.charCode * 17) % 360;
    this.y = Math.random() * height;
    this.speed = 2 + Math.random() * 8;
    this.direction = Math.random() > 0.5 ? 1 : -1;
    this.x = this.direction === 1 ? -100 : width + 100;
    this.thickness = 1 + Math.random() * 3;
    this.life = 1.0;
    this.decay = 0.002 + Math.random() * 0.005;
    this.waviness = Math.random() * 20;
    this.freq = 0.01 + Math.random() * 0.05;
    this.time = 0;
  }

  update() {
    this.x += this.speed * this.direction;
    this.life -= this.decay;
    this.time += this.speed;
    
    // Wrap around for continuous weaving effect
    if (this.direction === 1 && this.x > width + 100) this.x = -100;
    if (this.direction === -1 && this.x < -100) this.x = width + 100;
  }

  draw(ctx) {
    if (this.life <= 0) return;

    ctx.beginPath();
    ctx.strokeStyle = `hsla(${this.hue}, 80%, 60%, ${this.life})`;
    ctx.lineWidth = this.thickness;
    
    // Draw a wavy line segment
    const segmentLength = width * 2; // Draw across full width essentially
    // But we are moving the "head" of the thread. 
    // Let's actually draw a trail.
    
    // Simplification: Draw a horizontal line at y with some sine wave offset
    // The x represents the 'head' of the shuttle.
    
    ctx.moveTo(this.x - (200 * this.direction), this.y);
    
    // Simple line for speed
    // ctx.lineTo(this.x, this.y);
    
    // Wavy line
    for (let i = 0; i < 100; i++) {
        const dx = (i / 100) * 300; // 300px tail
        const px = this.x - (dx * this.direction);
        const py = this.y + Math.sin((px * 0.01) + this.time * 0.1) * this.waviness;
        ctx.lineTo(px, py);
    }

    ctx.stroke();
    
    // Glow
    ctx.shadowBlur = 10;
    ctx.shadowColor = `hsla(${this.hue}, 80%, 60%, 0.5)`;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}

function animate() {
  // Trail effect
  ctx.fillStyle = 'rgba(5, 5, 5, 0.1)';
  ctx.fillRect(0, 0, width, height);
  
  // Update and draw threads
  threads = threads.filter(t => t.life > 0);
  threads.forEach(t => {
    t.update();
    t.draw(ctx);
  });

  requestAnimationFrame(animate);
}

// Interaction
input.addEventListener('keydown', (e) => {
  // Ignore modifier keys
  if (e.key.length > 1) return;
  
  const char = e.key;
  const thread = new Thread(char);
  threads.push(thread);
  
  // Sound mapping
  // Pentatonic scale mapping roughly
  const baseFreq = 150;
  const note = (char.charCodeAt(0) % 20) * 1.5; 
  // Snap to a scale roughly
  const scale = [1, 9/8, 5/4, 3/2, 5/3, 2];
  const octave = Math.floor(note / 6);
  const scaleIndex = Math.floor(note % 6);
  const freq = baseFreq * Math.pow(2, octave) * scale[scaleIndex];
  
  playTone(freq, 'triangle');
});

// Start loop
animate();

// Focus input on click anywhere
document.addEventListener('click', () => {
  input.focus();
  initAudio();
});
input.focus();
