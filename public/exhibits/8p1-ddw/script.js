const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let nodes = [];
const spacing = 40;
let mouse = { x: -1000, y: -1000 };
let lastMouse = { x: -1000, y: -1000 };
let mouseVelocity = 0;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * window.devicePixelRatio;
    canvas.height = height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    initNodes();
}

function initNodes() {
    nodes = [];
    const cols = Math.ceil(width / spacing) + 1;
    const rows = Math.ceil(height / spacing) + 1;

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            nodes.push({
                x: i * spacing,
                y: j * spacing,
                baseX: i * spacing,
                baseY: j * spacing,
                angle: 0,
                size: 2,
                color: '#4a4a5e'
            });
        }
    }
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    
    const dx = mouse.x - lastMouse.x;
    const dy = mouse.y - lastMouse.y;
    mouseVelocity = Math.sqrt(dx * dx + dy * dy);
    
    lastMouse.x = mouse.x;
    lastMouse.y = mouse.y;
});

window.addEventListener('mousedown', () => {
    nodes.forEach(node => {
        node.angle += Math.PI / 4;
    });
});

function animate(t) {
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, width, height);

    const time = t * 0.001;

    nodes.forEach(node => {
        const dx = mouse.x - node.x;
        const dy = mouse.y - node.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const maxDist = 200;
        
        let influence = 0;
        if (dist < maxDist) {
            influence = (1 - dist / maxDist) * (1 + mouseVelocity * 0.1);
        }

        // Base motion from time and position
        const noise = Math.sin(node.baseX * 0.01 + time) * Math.cos(node.baseY * 0.01 + time);
        
        node.x = node.baseX + Math.cos(time + node.baseY * 0.1) * 5;
        node.y = node.baseY + Math.sin(time + node.baseX * 0.1) * 5;

        if (influence > 0) {
            node.x += (dx / dist) * influence * -20;
            node.y += (dy / dist) * influence * -20;
        }

        node.angle = noise * Math.PI + influence * Math.PI * 2;
        node.size = 1 + influence * 4 + Math.abs(noise) * 2;
        
        const alpha = 0.2 + influence * 0.8 + Math.abs(noise) * 0.3;
        const r = Math.floor(122 + influence * 133);
        const g = Math.floor(122 + influence * 133);
        const b = Math.floor(142 + influence * 113);
        
        ctx.save();
        ctx.translate(node.x, node.y);
        ctx.rotate(node.angle);
        
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
        ctx.lineWidth = 1;
        
        ctx.beginPath();
        ctx.moveTo(-node.size, 0);
        ctx.lineTo(node.size, 0);
        ctx.stroke();
        
        if (influence > 0.5) {
            ctx.beginPath();
            ctx.arc(0, 0, node.size * 0.5, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha * 0.5})`;
            ctx.fill();
        }
        
        ctx.restore();
    });

    requestAnimationFrame(animate);
}

resize();
requestAnimationFrame(animate);
