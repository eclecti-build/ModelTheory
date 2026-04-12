const canvas = document.getElementById('scope');
const ctx = canvas.getContext('2d');
const tuner = document.getElementById('tuner');
const freqVal = document.getElementById('freq-val');
const statusDisplay = document.querySelector('.status');

let width, height;
let time = 0;
let currentFreq = 88.0;

const phantoms = [
  { freq: 92.5, type: 'sine', width: 0.3 },
  { freq: 97.1, type: 'pulse', width: 0.1 },
  { freq: 101.4, type: 'square', width: 0.4 },
  { freq: 105.8, type: 'noise', width: 0.2 }
];

function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  width = rect.width;
  height = rect.height;
  canvas.width = width;
  canvas.height = height;
}

window.addEventListener('resize', resize);
resize();

tuner.addEventListener('input', (e) => {
  currentFreq = e.target.value / 10;
  freqVal.textContent = currentFreq.toFixed(1);
  checkSignal();
});

let activeSignal = null;

function checkSignal() {
  activeSignal = null;
  statusDisplay.textContent = 'SEARCHING...';
  statusDisplay.style.color = '#33ff33';
  
  for (const p of phantoms) {
    if (Math.abs(currentFreq - p.freq) < p.width) {
      activeSignal = p;
      statusDisplay.textContent = 'SIGNAL LOCKED';
      statusDisplay.style.color = '#fff';
      break;
    }
  }
}

function drawNoise(intensity) {
  const imageData = ctx.createImageData(width, height);
  const data = imageData.data;
  
  for (let i = 0; i < data.length; i += 4) {
    const val = Math.random() * 255 * intensity;
    data[i] = 0;
    data[i+1] = val;
    data[i+2] = 0;
    data[i+3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);
}

function drawWave() {
  ctx.beginPath();
  ctx.strokeStyle = '#33ff33';
  ctx.lineWidth = 2;
  
  const midY = height / 2;
  
  if (!activeSignal) {
    drawNoise(0.2);
    ctx.moveTo(0, midY);
    for (let x = 0; x < width; x++) {
      ctx.lineTo(x, midY + (Math.random() - 0.5) * 50);
    }
  } else {
    drawNoise(0.05);
    const dist = Math.abs(currentFreq - activeSignal.freq);
    const strength = 1 - (dist / activeSignal.width);
    
    ctx.moveTo(0, midY);
    for (let x = 0; x < width; x++) {
      let y = 0;
      
      if (activeSignal.type === 'sine') {
        y = Math.sin(x * 0.05 + time) * 50 * strength;
      } else if (activeSignal.type === 'pulse') {
        y = (x % 100 < 10) ? 80 * strength : 0;
      } else if (activeSignal.type === 'square') {
        y = Math.sign(Math.sin(x * 0.02 + time)) * 40 * strength;
      } else if (activeSignal.type === 'noise') {
        y = (Math.random() - 0.5) * 100 * strength;
      }
      
      y += (Math.random() - 0.5) * 10 * (1 - strength);
      ctx.lineTo(x, midY + y);
    }
  }
  
  ctx.stroke();
  
  const scanY = (time * 50) % height;
  ctx.fillStyle = 'rgba(51, 255, 51, 0.2)';
  ctx.fillRect(0, scanY, width, 5);
}

function render() {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  
  drawWave();
  
  time += 0.05;
  requestAnimationFrame(render);
}

render();
checkSignal();