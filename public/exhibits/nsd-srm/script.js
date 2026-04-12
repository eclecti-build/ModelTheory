const entity = document.getElementById('entity');
const disp = document.getElementById('disp');
const turb = document.getElementById('turb');
const log = document.getElementById('log');
const cursorEcho = document.getElementById('cursor-echo');
let currentScale = 0;
let targetScale = 0;
let currentFreq = 0.01;
let targetFreq = 0.01;
let lastLogTime = 0;

const phrases = [
    "DO NOT OBSERVE.",
    "OBSERVATION ALTERED REALITY.",
    "SUBJECT BREACH.",
    "THE MORE YOU LOOK, THE LESS IT IS.",
    "STRUCTURAL COLLAPSE IMMINENT.",
    "IT SEES YOU.",
    "ERR: PERCEPTION MISMATCH.",
    "NULL REFERENCE: SOUL.",
    "QUANTUM DECOHERENCE."
];

const logLines = [
    "Containment integrity: 98.4%",
    "Anomalous radiation detected.",
    "Cognitohazard warning.",
    "Attempting re-containment...",
    "Re-containment failed.",
    "User proximity alert.",
    "Visual cortex stimulation peak.",
    "Spatial folding..."
];

function lerp(start, end, amt) {
    return (1 - amt) * start + amt * end;
}

document.addEventListener('mousemove', (e) => {
    const rect = entity.getBoundingClientRect();
    const x = e.clientX;
    const y = e.clientY;
    
    // Calculate distance from center of entity
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dist = Math.sqrt(Math.pow(cx - x, 2) + Math.pow(cy - y, 2));
    
    // Update cursor echo
    cursorEcho.style.opacity = '1';
    cursorEcho.style.left = `${x}px`;
    cursorEcho.style.top = `${y}px`;

    // Max influence distance
    const maxDist = 500;
    
    if (dist < maxDist) {
        // Closer = more distortion
        const intensity = 1 - (dist / maxDist);
        targetScale = intensity * 150;
        targetFreq = 0.01 + (intensity * 0.08);
        
        // Change text occasionally
        if (intensity > 0.8 && Math.random() > 0.95) {
            entity.innerText = phrases[Math.floor(Math.random() * phrases.length)];
        }
    } else {
        targetScale = 0;
        targetFreq = 0.01;
        cursorEcho.style.opacity = '0';
    }

    // Update log randomly
    const now = Date.now();
    if (dist < 300 && now - lastLogTime > 2000) {
        if (Math.random() > 0.5) {
            const p = document.createElement('p');
            const time = new Date().toISOString().split('T')[1].slice(0, 8);
            p.innerText = `[${time}] ` + logLines[Math.floor(Math.random() * logLines.length)];
            log.appendChild(p);
            
            if (log.children.length > 5) {
                log.removeChild(log.firstChild);
            }
            lastLogTime = now;
        }
    }
});

function animate() {
    currentScale = lerp(currentScale, targetScale, 0.05);
    currentFreq = lerp(currentFreq, targetFreq, 0.05);
    
    disp.setAttribute('scale', currentScale);
    turb.setAttribute('baseFrequency', currentFreq);
    
    // Add a slight baseline drift
    if (targetScale === 0) {
        targetScale = Math.sin(Date.now() / 1000) * 10 + 10;
    }
    
    // Add glitch jumps
    if (currentScale > 50 && Math.random() > 0.98) {
        entity.style.transform = `translate(${(Math.random()-0.5)*20}px, ${(Math.random()-0.5)*20}px) scale(${1 + Math.random()*0.1})`;
    } else {
        entity.style.transform = `translate(0px, 0px) scale(1)`;
    }

    requestAnimationFrame(animate);
}

animate();