// The Alphabet of Entropy - Version 3
// A cellular automata of unicode decay.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const uiStats = document.getElementById('count');
const uiEntropy = document.getElementById('entropy');

// Configuration
const FONT_SIZE = 16;
const COLS_OFFSET = 0; // Padding
const ROWS_OFFSET = 0;
const DECAY_RATE = 0.96;
const DIFFUSION = 0.1;

let cols, rows;
let grid = []; // Stores { char, heat, locked, type }
let width, height;
let frame = 0;

// Charsets
const CHARSET_LATIN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const CHARSET_KATAKANA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン';
const CHARSET_SYMBOLS = '░▒▓█│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌';

// Audio
let audioCtx;

class Cell {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.char = ' ';
        this.heat = 0;
        this.nextHeat = 0;
        this.locked = 0; // If > 0, character doesn't change
        this.type = 0; // 0=void, 1=text, 2=glitch
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('keydown', handleKeyDown);
    requestAnimationFrame(loop);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    cols = Math.floor(width / FONT_SIZE);
    rows = Math.floor(height / FONT_SIZE);
    
    // Re-initialize grid but try to preserve center? No, just reset for now.
    grid = [];
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            grid.push(new Cell(x, y));
        }
    }
}

function getCell(x, y) {
    if (x < 0 || x >= cols || y < 0 || y >= rows) return null;
    return grid[y * cols + x];
}

function handleMouseMove(e) {
    const gx = Math.floor(e.clientX / FONT_SIZE);
    const gy = Math.floor(e.clientY / FONT_SIZE);
    
    // Add heat in a radius
    const radius = 2;
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const cell = getCell(gx + dx, gy + dy);
            if (cell) {
                cell.heat = Math.min(cell.heat + 0.5, 1.0);
            }
        }
    }
    
    if (Math.random() < 0.2) playSound('noise');
}

function handleKeyDown(e) {
    if (e.key.length === 1) {
        // Spawn text at random location or center
        const txt = e.key;
        const cx = Math.floor(cols / 2) + Math.floor((Math.random() - 0.5) * cols * 0.8);
        const cy = Math.floor(rows / 2) + Math.floor((Math.random() - 0.5) * rows * 0.8);
        
        const cell = getCell(cx, cy);
        if (cell) {
            cell.char = txt;
            cell.heat = 1.0;
            cell.locked = 20; // Stay as this char for 20 frames
            cell.type = 1;
        }
        playSound('pluck');
    }
}

function playSound(type) {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    if (type === 'pluck') {
        osc.frequency.setValueAtTime(200 + Math.random() * 800, audioCtx.currentTime);
        osc.type = 'sine';
        gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.1);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.1);
    } else {
        // Noise burst
        osc.frequency.setValueAtTime(100 + Math.random() * 200, audioCtx.currentTime);
        osc.type = 'sawtooth';
        gain.gain.setValueAtTime(0.02, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.05);
    }
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
}

function update() {
    let totalHeat = 0;
    
    // 1. Calculate next heat state (Diffusion)
    for (let i = 0; i < grid.length; i++) {
        const cell = grid[i];
        let avgHeat = cell.heat;
        let neighbors = 0;
        
        const cx = cell.x;
        const cy = cell.y;
        
        const n = getCell(cx, cy - 1);
        const s = getCell(cx, cy + 1);
        const e = getCell(cx + 1, cy);
        const w = getCell(cx - 1, cy);
        
        if (n) { avgHeat += n.heat; neighbors++; }
        if (s) { avgHeat += s.heat; neighbors++; }
        if (e) { avgHeat += e.heat; neighbors++; }
        if (w) { avgHeat += w.heat; neighbors++; }
        
        // Simple diffusion: Blend current value with local average
        const average = avgHeat / (neighbors + 1);
        // Lerp from current to average by DIFFUSION amount
        cell.nextHeat = (cell.heat + (average - cell.heat) * DIFFUSION) * DECAY_RATE;
        
        // Random spark
        if (Math.random() < 0.0001) cell.nextHeat = 1.0;
        
        totalHeat += cell.heat;
    }
    
    // 2. Apply heat and update chars
    for (let i = 0; i < grid.length; i++) {
        const cell = grid[i];
        cell.heat = cell.nextHeat;
        
        if (cell.locked > 0) {
            cell.locked--;
            continue;
        }
        
        if (cell.heat > 0.8) {
            // High heat: Symbols
            cell.char = CHARSET_SYMBOLS.charAt(Math.floor(Math.random() * CHARSET_SYMBOLS.length));
            cell.type = 2;
        } else if (cell.heat > 0.3) {
            // Medium heat: Katakana
            if (Math.random() < 0.1) {
                cell.char = CHARSET_KATAKANA.charAt(Math.floor(Math.random() * CHARSET_KATAKANA.length));
            }
            cell.type = 2;
        } else if (cell.heat > 0.05) {
            // Low heat: Fading Latin
             if (Math.random() < 0.05) {
                cell.char = CHARSET_LATIN.charAt(Math.floor(Math.random() * CHARSET_LATIN.length));
            }
            cell.type = 0;
        } else {
            // Dead
            cell.char = ' ';
            cell.type = 0;
        }
    }
    
    uiStats.innerText = Math.floor(totalHeat);
    uiEntropy.innerText = Math.floor((totalHeat / (cols * rows)) * 1000) + '%';
}

function draw() {
    ctx.fillStyle = '#030405';
    ctx.fillRect(0, 0, width, height);
    
    ctx.font = `${FONT_SIZE}px 'Courier New', monospace`;
    ctx.textBaseline = 'top';
    
    for (let i = 0; i < grid.length; i++) {
        const cell = grid[i];
        if (cell.heat < 0.01) continue;
        
        const x = cell.x * FONT_SIZE;
        const y = cell.y * FONT_SIZE;
        
        // Color based on heat
        if (cell.heat > 0.8) {
            ctx.fillStyle = '#ffffff';
            ctx.shadowColor = '#ffffff';
            ctx.shadowBlur = 10;
        } else if (cell.heat > 0.5) {
            ctx.fillStyle = '#64ffda'; // Cyan
            ctx.shadowColor = '#64ffda';
            ctx.shadowBlur = 5;
        } else if (cell.heat > 0.2) {
            ctx.fillStyle = '#f7df1e'; // Yellow/Greenish
             ctx.shadowBlur = 0;
        } else {
            ctx.fillStyle = '#ff5e78'; // Red/Pink
             ctx.shadowBlur = 0;
        }
        
        ctx.globalAlpha = Math.min(1, cell.heat * 1.5);
        ctx.fillText(cell.char, x, y);
        ctx.globalAlpha = 1.0;
        ctx.shadowBlur = 0;
    }
}

function loop() {
    frame++;
    update();
    draw();
    requestAnimationFrame(loop);
}

init();
