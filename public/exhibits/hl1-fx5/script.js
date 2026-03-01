// Define variables
const blendModes = ['difference', 'multiply', 'screen', 'exclusion', 'hard-light'];
let currentBlendIndex = 0;
const container = document.getElementById('grid-container');
const modeButton = document.getElementById('mode-toggle');
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+=[]{}|;:,.<>?/~`';

// Generate grid
function generateGrid() {
    container.innerHTML = '';
    const items = 50 + Math.floor(Math.random() * 20); // 50-70 items
    
    for (let i = 0; i < items; i++) {
        const letter = document.createElement('div');
        letter.classList.add('letter');
        letter.textContent = letters.charAt(Math.floor(Math.random() * letters.length));
        
        // Random size
        const sizeRand = Math.random();
        if (sizeRand < 0.2) letter.classList.add('small');
        else if (sizeRand < 0.8) letter.classList.add('medium');
        else letter.classList.add('large');
        
        // Random placement in grid
        const colStart = Math.ceil(Math.random() * 12);
        const rowStart = Math.ceil(Math.random() * 8);
        letter.style.gridColumn = `${colStart} / span ${Math.ceil(Math.random() * 2)}`;
        letter.style.gridRow = `${rowStart} / span ${Math.ceil(Math.random() * 2)}`;
        
        // Initial random transform for movement
        letter.style.transform = `translate(${Math.random() * 20 - 10}px, ${Math.random() * 20 - 10}px) rotate(${Math.random() * 10 - 5}deg)`;
        
        container.appendChild(letter);
        
        // Add mouse interaction listener directly to container to avoid blocking
    }
}

// Interaction
let letterElements = [];

function updateLettersCache() {
    letterElements = Array.from(document.querySelectorAll('.letter'));
}

container.addEventListener('mousemove', (e) => {
    const rect = container.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    letterElements.forEach(el => {
        const elRect = el.getBoundingClientRect();
        const elCenterX = elRect.left + elRect.width / 2;
        const elCenterY = elRect.top + elRect.height / 2;
        
        const dist = Math.sqrt(Math.pow(mouseX - elCenterX, 2) + Math.pow(mouseY - elCenterY, 2));
        const maxDist = 300; // Interaction radius
        
        if (dist < maxDist) {
            const force = (maxDist - dist) / maxDist; // 0 to 1
            const angle = Math.atan2(elCenterY - mouseY, elCenterX - mouseX);
            const pushX = Math.cos(angle) * force * 150; // Push harder
            const pushY = Math.sin(angle) * force * 150;
            const rotate = force * 45 * (Math.random() > 0.5 ? 1 : -1);
            
            el.style.transform = `translate(${pushX}px, ${pushY}px) rotate(${rotate}deg) scale(${1 + force * 0.2})`;
            // el.style.opacity = 1 - (force * 0.3); // Keep opacity high for blend modes
        } else {
            el.style.transform = `translate(0, 0) rotate(0deg) scale(1)`;
            // el.style.opacity = 1;
        }
    });
});

container.addEventListener('click', () => {
    generateGrid();
    updateLettersCache();
});

modeButton.addEventListener('click', () => {
    currentBlendIndex = (currentBlendIndex + 1) % blendModes.length;
    const mode = blendModes[currentBlendIndex];
    document.documentElement.style.setProperty('--blend-mode', mode);
    modeButton.textContent = `Blend Mode: ${mode.charAt(0).toUpperCase() + mode.slice(1)}`;
});

// Initial load
window.addEventListener('load', () => {
    generateGrid();
    updateLettersCache();
});
