const turbulence = document.getElementById('turbulence');
const displacement = document.getElementById('displacement');
const monolith = document.getElementById('monolith');

let mouseX = window.innerWidth / 2;
let mouseY = window.innerHeight / 2;
let targetBaseFreqX = 0.01;
let targetBaseFreqY = 0.05;
let targetScale = 30;

let currentBaseFreqX = 0.01;
let currentBaseFreqY = 0.05;
let currentScale = 30;

let time = 0;

document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;

    // Calculate distance from center
    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;
    const dx = mouseX - centerX;
    const dy = mouseY - centerY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const maxDistance = Math.sqrt(centerX * centerX + centerY * centerY);
    
    // Normalize distance 0-1
    const normalizedDist = Math.min(distance / maxDistance, 1);

    // Update targets based on mouse position
    targetBaseFreqX = 0.005 + (normalizedDist * 0.03);
    targetBaseFreqY = 0.02 + (Math.abs(dy / centerY) * 0.08);
    targetScale = 20 + (normalizedDist * 120);
    
    // Parallax effect on the text itself
    const moveX = (dx / centerX) * 15;
    const moveY = (dy / centerY) * 15;
    monolith.style.transform = `translate(${moveX}px, ${moveY}px) scale(${1 + normalizedDist * 0.05})`;
});

// For touch devices
document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 0) {
        mouseX = e.touches[0].clientX;
        mouseY = e.touches[0].clientY;
        
        const centerX = window.innerWidth / 2;
        const centerY = window.innerHeight / 2;
        const dx = mouseX - centerX;
        const dy = mouseY - centerY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const maxDistance = Math.sqrt(centerX * centerX + centerY * centerY);
        const normalizedDist = Math.min(distance / maxDistance, 1);

        targetBaseFreqX = 0.005 + (normalizedDist * 0.04);
        targetBaseFreqY = 0.02 + (Math.abs(dy / centerY) * 0.09);
        targetScale = 30 + (normalizedDist * 130);
    }
});

function animate() {
    time += 0.002;
    
    // Add subtle continuous movement even without mouse
    const ambientX = Math.sin(time) * 0.002;
    const ambientY = Math.cos(time * 0.8) * 0.005;

    // Smooth interpolation
    currentBaseFreqX += (targetBaseFreqX - currentBaseFreqX) * 0.05;
    currentBaseFreqY += (targetBaseFreqY - currentBaseFreqY) * 0.05;
    currentScale += (targetScale - currentScale) * 0.05;

    // Apply to SVG filters
    turbulence.setAttribute('baseFrequency', `${currentBaseFreqX + ambientX} ${Math.abs(currentBaseFreqY + ambientY)}`);
    displacement.setAttribute('scale', currentScale);

    requestAnimationFrame(animate);
}

animate();
