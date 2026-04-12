const grid = document.getElementById('grid');
const overlay = document.getElementById('start-overlay');

const glyphs = '∑∫∆∇∈∉∅∏∐∑−∓∔∕∖∗∘∙√∛∜∝∞∟∠∡∢∣∤∥∦∧∨∩∪'.split('');
const fonts = ['sans-serif', 'serif', 'monospace', 'cursive', 'fantasy'];

let audioCtx;
let cols, rows;

function initAudio() {
  if (audioCtx) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  audioCtx = new AudioContext();
}

function playNote(x, y, charCode) {
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const osc = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();
  const panner = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : null;

  // Pitch based on Y position (higher pitch at top)
  const rootFreq = 110; // A2
  // Hexatonic scale mapping
  const scale = [0, 2, 4, 7, 9, 11];
  const octave = Math.floor((rows - y) / 5) + 1;
  const noteIndex = (rows - y) % scale.length;
  const semitones = scale[noteIndex] + (octave * 12);
  
  osc.frequency.value = rootFreq * Math.pow(2, semitones / 12);

  // Timbre based on character code
  const types = ['sine', 'triangle', 'sawtooth', 'square'];
  osc.type = types[charCode % types.length];

  // Pan based on X position
  if (panner) {
    panner.pan.value = (x / cols) * 2 - 1;
  }

  // Envelope
  gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
  gainNode.gain.linearRampToValueAtTime(0.1, audioCtx.currentTime + 0.02);
  gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);

  if (panner) {
    osc.connect(panner);
    panner.connect(gainNode);
  } else {
    osc.connect(gainNode);
  }
  
  gainNode.connect(audioCtx.destination);

  osc.start();
  osc.stop(audioCtx.currentTime + 0.5);
}

function buildGrid() {
  grid.innerHTML = '';
  const cellWidth = Math.min(window.innerWidth / 15, 60);
  const cellHeight = Math.min(window.innerHeight / 15, 60);
  
  cols = Math.floor((window.innerWidth - window.innerWidth * 0.04) / cellWidth);
  rows = Math.floor((window.innerHeight - window.innerHeight * 0.04) / cellHeight);

  if (cols < 1) cols = 1;
  if (rows < 1) rows = 1;

  grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      const glyph = glyphs[Math.floor(Math.random() * glyphs.length)];
      cell.textContent = glyph;
      
      // Interaction
      cell.addEventListener('mouseenter', () => {
        if (!audioCtx) return;
        cell.classList.add('active');
        cell.style.fontFamily = fonts[Math.floor(Math.random() * fonts.length)];
        playNote(x, y, glyph.charCodeAt(0));
        
        setTimeout(() => {
          cell.classList.remove('active');
        }, 150);
      });

      // Touch support
      cell.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (!audioCtx) return;
        cell.classList.add('active');
        cell.style.fontFamily = fonts[Math.floor(Math.random() * fonts.length)];
        playNote(x, y, glyph.charCodeAt(0));
        
        setTimeout(() => {
          cell.classList.remove('active');
        }, 150);
      }, { passive: false });

      grid.appendChild(cell);
    }
  }
}

overlay.addEventListener('click', () => {
  initAudio();
  overlay.style.opacity = '0';
  setTimeout(() => {
    overlay.style.display = 'none';
  }, 500);
});

// Touch drag support over the grid
grid.addEventListener('touchmove', (e) => {
  e.preventDefault();
  const touch = e.touches[0];
  const target = document.elementFromPoint(touch.clientX, touch.clientY);
  if (target && target.classList.contains('cell')) {
    // Only trigger if not already active
    if (!target.classList.contains('active')) {
        const event = new MouseEvent('mouseenter');
        target.dispatchEvent(event);
    }
  }
}, { passive: false });

window.addEventListener('resize', () => {
  clearTimeout(window.resizeTimer);
  window.resizeTimer = setTimeout(buildGrid, 200);
});

buildGrid();