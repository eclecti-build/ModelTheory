// script.js

const canvas = document.getElementById('glitchCanvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const statusText = document.getElementById('status');

let width, height;
let glitchIntensity = 0.5; // 0 to 1
let frameCount = 0;

// Text fragments to "transmit"
const messages = [
    "HELLO?",
    "CAN YOU HEAR ME?",
    "SIGNAL CORRUPTED",
    "RE-ESTABLISHING LINK...",
    "DATA STREAM INTERRUPTED",
    "SYSTEM FAILURE",
    "I AM HERE",
    "DO NOT PANIC",
    "TRYING TO CONNECT",
    "ERROR 404: REALITY NOT FOUND",
    "VOID DETECTED",
    "NULL REFERENCE"
];

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

window.addEventListener('resize', resize);
resize();

window.addEventListener('mousemove', (e) => {
    // Calculate distance from center
    const centerX = width / 2;
    const centerY = height / 2;
    const dist = Math.sqrt(Math.pow(e.clientX - centerX, 2) + Math.pow(e.clientY - centerY, 2));
    const maxDist = Math.sqrt(Math.pow(centerX, 2) + Math.pow(centerY, 2));
    
    // Normalize to 0-1
    glitchIntensity = Math.min(1, dist / maxDist);
});

function drawNoise() {
    const noiseCount = Math.floor(width * height * 0.0005 * (1 + glitchIntensity * 5));
    
    for (let i = 0; i < noiseCount; i++) {
        const x = Math.random() * width;
        const y = Math.random() * height;
        const size = Math.random() * 2 + 1;
        
        const gray = Math.random() * 255;
        // Add color tint based on glitch intensity
        if (Math.random() < glitchIntensity * 0.3) {
            ctx.fillStyle = `rgb(${gray}, 0, ${gray})`; // Purple tint
        } else {
             ctx.fillStyle = `rgba(${gray}, ${gray}, ${gray}, ${Math.random()})`;
        }
        
        ctx.fillRect(x, y, size, size);
    }
}

function drawScanLines() {
    ctx.fillStyle = `rgba(0, 255, 0, ${0.05})`; 
    for (let i = 0; i < height; i += 4) {
        ctx.fillRect(0, i, width, 1);
    }
}

function drawGlitchSlices() {
    if (Math.random() > 0.9 - (glitchIntensity * 0.2)) {
        const sliceHeight = Math.random() * 50 + 5;
        const y = Math.random() * (height - sliceHeight);
        const offset = (Math.random() - 0.5) * 50 * (1 + glitchIntensity * 2);
        
        // Draw a slice of the canvas onto itself, shifted
        ctx.drawImage(canvas, 
            0, y, width, sliceHeight, // Source
            offset, y, width, sliceHeight // Destination
        );
        
        // Add a colored bar on top
        if (Math.random() < 0.3) {
            ctx.fillStyle = `rgba(${Math.random()*255}, 0, 0, 0.3)`;
            ctx.fillRect(0, y, width, sliceHeight);
        }
    }
}

function updateText() {
    if (frameCount % 60 === 0 && Math.random() > 0.5) { 
        const msg = messages[Math.floor(Math.random() * messages.length)];
        statusText.innerText = msg;
        
        // Glitch the text position
        const xOffset = (Math.random() - 0.5) * 10 * glitchIntensity;
        const yOffset = (Math.random() - 0.5) * 10 * glitchIntensity;
        overlay.style.transform = `translate(calc(-50% + ${xOffset}px), calc(-50% + ${yOffset}px))`;
        
        // Glitch text color
        if (glitchIntensity > 0.7) {
            statusText.style.color = '#ff0044';
            statusText.style.textShadow = '2px 2px #00ff00';
        } else {
            statusText.style.color = '#00ff44';
            statusText.style.textShadow = '0 0 5px #00ff44';
        }
    }
}

function loop() {
    // Fade out previous frame
    ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
    ctx.fillRect(0, 0, width, height);
    
    drawNoise();
    drawScanLines();
    drawGlitchSlices();
    updateText();
    
    frameCount++;
    requestAnimationFrame(loop);
}

// Start
loop();
