const contentDiv = document.getElementById('content');
const text = contentDiv.textContent.trim();
const words = text.split(/\s+/);

// Rebuild content with spans
contentDiv.innerHTML = '';
const wordElements = [];

words.forEach((word) => {
    const span = document.createElement('span');
    span.className = 'word';
    span.textContent = word + ' ';
    
    // Store original position and random factors for drifting
    const factorX = (Math.random() - 0.5) * 2;
    const factorY = (Math.random() - 0.5) * 2;
    const speed = Math.random() * 0.002 + 0.001;
    const offset = Math.random() * Math.PI * 2;
    
    wordElements.push({
        element: span,
        fx: factorX,
        fy: factorY,
        speed: speed,
        offset: offset,
        centerX: 0,
        centerY: 0
    });
    
    contentDiv.appendChild(span);
});

let mouseX = -1000;
let mouseY = -1000;
const radius = 250; // Radius of clarity

window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

// Calculate static centers
function calculateCenters() {
    wordElements.forEach(item => {
        // Reset transforms to get original positions
        item.element.style.transform = 'none';
    });
    
    // Force layout recalculation
    contentDiv.offsetHeight;
    
    wordElements.forEach(item => {
        const rect = item.element.getBoundingClientRect();
        item.centerX = rect.left + rect.width / 2;
        item.centerY = rect.top + rect.height / 2;
    });
}

// Initial calculation and on resize
window.addEventListener('load', calculateCenters);
window.addEventListener('resize', calculateCenters);

function animate(time) {
    wordElements.forEach(item => {
        const dx = mouseX - item.centerX;
        const dy = mouseY - item.centerY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        let influence = 1; // 1 means full chaos, 0 means perfect clarity
        
        if (dist < radius) {
            // Smoothly interpolate influence based on distance
            influence = Math.pow(dist / radius, 1.5);
            if (influence > 1) influence = 1;
        }
        
        // Calculate drift based on time and individual factors
        const driftX = Math.sin(time * item.speed + item.offset) * 40 * item.fx * influence;
        const driftY = Math.cos(time * item.speed * 1.3 + item.offset) * 40 * item.fy * influence;
        
        // Calculate blur and opacity
        const blurAmount = 6 * influence;
        const opacity = 1 - (0.7 * influence);
        
        // Apply transformations
        item.element.style.transform = `translate(${driftX}px, ${driftY}px)`;
        item.element.style.filter = `blur(${blurAmount}px)`;
        item.element.style.opacity = opacity.toFixed(3);
    });
    
    requestAnimationFrame(animate);
}

// Start immediately, centers will be updated on load
requestAnimationFrame(animate);