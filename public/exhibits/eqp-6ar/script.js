document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d');
    
    // Controls
    const chaosInput = document.getElementById('chaos');
    const flowInput = document.getElementById('flow');
    const colorInput = document.getElementById('color');
    
    // State
    let chaos = 50;
    let flow = 30;
    let baseHue = 180;
    let width = 0;
    let height = 0;
    let particles = [];
    let time = 0;
    
    function init() {
        resize();
        window.addEventListener('resize', resize);
        
        chaosInput.addEventListener('input', (e) => chaos = parseInt(e.target.value));
        flowInput.addEventListener('input', (e) => flow = parseInt(e.target.value));
        colorInput.addEventListener('input', (e) => baseHue = parseInt(e.target.value));
        
        createParticles();
        animate();
    }
    
    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = width;
        canvas.height = height;
        createParticles();
    }
    
    function createParticles() {
        particles = [];
        const count = Math.min((width * height) / 3000, 200); // Dynamic count based on screen size
        
        for (let i = 0; i < count; i++) {
            particles.push({
                x: Math.random() * width,
                y: Math.random() * height,
                vx: (Math.random() - 0.5) * 2,
                vy: (Math.random() - 0.5) * 2,
                size: Math.random() * 3 + 1,
                phase: Math.random() * Math.PI * 2
            });
        }
    }
    
    function animate() {
        ctx.fillStyle = 'rgba(13, 13, 13, 0.1)'; // Trail effect
        ctx.fillRect(0, 0, width, height);
        
        time += (flow / 100) * 0.05 + 0.005;
        
        const maxDist = 150;
        const chaosFactor = chaos / 50;
        
        particles.forEach((p, i) => {
            // Update position with some flow/noise
            const angle = time + p.phase + (p.y / height) * Math.PI * 2 * chaosFactor;
            
            p.vx += Math.cos(angle) * 0.05 * (flow / 50);
            p.vy += Math.sin(angle) * 0.05 * (flow / 50);
            
            // Damping to prevent infinite acceleration
            p.vx *= 0.99;
            p.vy *= 0.99;
            
            p.x += p.vx * (1 + chaosFactor);
            p.y += p.vy * (1 + chaosFactor);
            
            // Wrap around edges
            if (p.x < 0) p.x = width;
            if (p.x > width) p.x = 0;
            if (p.y < 0) p.y = height;
            if (p.y > height) p.y = 0;
            
            // Draw connections
            particles.slice(i + 1).forEach(p2 => {
                const dx = p.x - p2.x;
                const dy = p.y - p2.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                
                if (dist < maxDist) {
                    const alpha = 1 - (dist / maxDist);
                    const hue = (baseHue + (dist / maxDist) * 60) % 360;
                    ctx.strokeStyle = `hsla(${hue}, 70%, 60%, ${alpha})`;
                    ctx.lineWidth = alpha * 2;
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(p2.x, p2.y);
                    ctx.stroke();
                }
            });
            
            // Draw particle
            const hue = (baseHue + Math.sin(time + p.phase) * 30) % 360;
            ctx.fillStyle = `hsla(${hue}, 80%, 70%, 0.8)`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        });
        
        requestAnimationFrame(animate);
    }
    
    init();
});
