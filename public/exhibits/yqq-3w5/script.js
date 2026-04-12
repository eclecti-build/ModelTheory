const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const intro = document.getElementById('intro');

let width, height;
let walls = [];
let ripples = [];
let impacts = [];
let audioCtx;
let hasStarted = false;

// Audio setup
function initAudio() {
  if (audioCtx) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  audioCtx = new AudioContext();
}

function playTone(freq, velocity) {
  if (!audioCtx || audioCtx.state !== 'running') return;
  
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();
  const pan = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : null;
  
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(800 + velocity * 1000, audioCtx.currentTime);
  
  gain.gain.setValueAtTime(0, audioCtx.currentTime);
  gain.gain.linearRampToValueAtTime(0.15 * velocity, audioCtx.currentTime + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.5);
  
  osc.connect(filter);
  filter.connect(gain);
  
  if (pan) {
    // Random panning to create space
    pan.pan.value = (Math.random() * 2) - 1;
    gain.connect(pan);
    pan.connect(audioCtx.destination);
  } else {
    gain.connect(audioCtx.destination);
  }
  
  osc.start();
  osc.stop(audioCtx.currentTime + 1.5);
}

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
  generateWalls();
}

function generateWalls() {
  walls = [];
  const numWalls = Math.floor((width * height) / 30000);
  for (let i = 0; i < numWalls; i++) {
    walls.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 10 + Math.random() * 60,
      baseFreq: 200 + Math.random() * 800
    });
  }
}

function spawnRipple(x, y) {
  ripples.push({ x, y, radius: 0, speed: 3 + Math.random() * 2, maxRadius: Math.max(width, height) * 1.5 });
}

function draw() {
  ctx.fillStyle = 'rgba(5, 5, 5, 0.12)';
  ctx.fillRect(0, 0, width, height);
  
  // Update and draw ripples
  for (let i = ripples.length - 1; i >= 0; i--) {
    let r = ripples[i];
    r.radius += r.speed;
    
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 255, 255, ${Math.max(0, 0.3 - r.radius / r.maxRadius)})`;
    ctx.lineWidth = 1;
    ctx.stroke();
    
    // Check collision with walls
    walls.forEach(w => {
      const dist = Math.hypot(w.x - r.x, w.y - r.y);
      if (Math.abs(dist - r.radius) < r.speed) {
        // Trigger impact
        impacts.push({ x: w.x, y: w.y, life: 1, freq: w.baseFreq, r: w.r });
      }
    });
    
    if (r.radius > r.maxRadius) ripples.splice(i, 1);
  }
  
  // Update and draw impacts
  for (let i = impacts.length - 1; i >= 0; i--) {
    let imp = impacts[i];
    
    if (imp.life === 1) {
      playTone(imp.freq, 0.5 + Math.random() * 0.5);
    }
    
    ctx.beginPath();
    ctx.arc(imp.x, imp.y, (1 - imp.life) * imp.r || 15, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${imp.life * 0.6})`;
    ctx.fill();
    
    imp.life -= 0.02;
    if (imp.life <= 0) impacts.splice(i, 1);
  }
  
  // Draw faint shapes of walls
  walls.forEach(w => {
    ctx.beginPath();
    ctx.arc(w.x, w.y, 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.fill();
  });
  
  requestAnimationFrame(draw);
}

// Interaction
function handleInput(x, y) {
  if (!hasStarted) {
    hasStarted = true;
    intro.style.opacity = '0';
    initAudio();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }
  spawnRipple(x, y);
}

window.addEventListener('mousedown', e => handleInput(e.clientX, e.clientY));
window.addEventListener('touchstart', e => {
  e.preventDefault();
  Array.from(e.touches).forEach(t => handleInput(t.clientX, t.clientY));
}, { passive: false });

let isDragging = false;
let lastDragTime = 0;

window.addEventListener('mousedown', () => isDragging = true);
window.addEventListener('mouseup', () => isDragging = false);
window.addEventListener('mousemove', e => {
  if (isDragging && Date.now() - lastDragTime > 80) {
    handleInput(e.clientX, e.clientY);
    lastDragTime = Date.now();
  }
});
window.addEventListener('touchmove', e => {
  if (Date.now() - lastDragTime > 80) {
    Array.from(e.touches).forEach(t => handleInput(t.clientX, t.clientY));
    lastDragTime = Date.now();
  }
}, { passive: false });

window.addEventListener('resize', resize);
resize();
requestAnimationFrame(draw);