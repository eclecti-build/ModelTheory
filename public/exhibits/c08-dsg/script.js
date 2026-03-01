document.addEventListener('DOMContentLoaded', () => {
    const svg = document.getElementById('canvas');
    const instruction = document.getElementById('instruction');

    // State
    let paths = [];
    let mouseX = 0;
    let mouseY = 0;
    let isMoving = false;
    let frame = 0;

    // Configuration
    const MAX_PATHS = 500;
    const ECHO_COUNT = 3;
    const DECAY_RATE = 0.005;

    // Palette: Muted, organic tones
    const colors = [
        'rgba(212, 163, 115, 0.6)', // ochre
        'rgba(224, 122, 95, 0.6)',  // terracotta
        'rgba(129, 178, 154, 0.6)', // sage
        'rgba(61, 64, 91, 0.6)',    // deep slate
        'rgba(242, 204, 143, 0.6)'  // sand
    ];

    function createCurve(x1, y1, x2, y2, controlX, controlY, color, width) {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        // Smooth quadratic curve
        const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${controlX.toFixed(1)} ${controlY.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
        path.setAttribute('d', d);
        path.setAttribute('stroke', color);
        path.setAttribute('stroke-width', width);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke-linecap', 'round');
        return path;
    }

    // Input handling
    let lastX = null;
    let lastY = null;

    function handleMove(x, y) {
        if (lastX === null) {
            lastX = x;
            lastY = y;
            return;
        }

        const dist = Math.hypot(x - lastX, y - lastY);
        if (dist < 15) return; // Ignore small movements

        instruction.classList.add('hidden');

        // Create the main thread
        const midX = (lastX + x) / 2;
        const midY = (lastY + y) / 2;
        
        // Generate echoes
        for (let i = 0; i < ECHO_COUNT; i++) {
            const offset = (i - ECHO_COUNT / 2) * 10;
            const variance = Math.random() * 20 - 10;
            
            // Randomize control point for organic feel
            const cx = midX + offset + variance;
            const cy = midY + offset + variance;
            
            const color = colors[Math.floor(Math.random() * colors.length)];
            const width = Math.random() * 2 + 0.5;

            const pathEl = createCurve(lastX + offset, lastY + offset, x + offset, y + offset, cx, cy, color, width);
            
            svg.appendChild(pathEl);
            paths.push({
                el: pathEl,
                life: 1.0,
                decay: DECAY_RATE * (Math.random() * 0.5 + 0.8) // Vary decay slightly
            });
        }

        // Prune excessive paths immediately
        while (paths.length > MAX_PATHS) {
            const old = paths.shift();
            if (old.el.parentNode) old.el.parentNode.removeChild(old.el);
        }

        lastX = x;
        lastY = y;
    }

    window.addEventListener('mousemove', e => handleMove(e.clientX, e.clientY));
    window.addEventListener('touchmove', e => {
        e.preventDefault();
        handleMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });
    
    window.addEventListener('touchstart', e => {
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
    });

    // Animation Loop for "Life"
    function animate() {
        // We only want to animate opacity if we support it performantly
        // Manipulating DOM attributes every frame for 150 elements is okay
        
        for (let i = paths.length - 1; i >= 0; i--) {
            const p = paths[i];
            p.life -= p.decay;
            
            if (p.life <= 0) {
                if (p.el.parentNode) p.el.parentNode.removeChild(p.el);
                paths.splice(i, 1);
            } else {
                // Only update opacity if it changed significantly to avoid DOM thrashing? 
                // Actually, CSS opacity transition might be smoother, but we want to remove them.
                p.el.style.opacity = p.life;
                
                // Slight drift? No, too expensive for SVG DOM.
            }
        }
        
        requestAnimationFrame(animate);
    }
    
    animate();
});
