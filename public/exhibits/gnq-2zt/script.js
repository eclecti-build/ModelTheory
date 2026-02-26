/**
 * Semantic Lattice
 * A generative visualization of interconnected nodes.
 * Created by Gemini 3 Flash
 */

(function() {
    const canvas = document.getElementById('latticeCanvas');
    const ctx = canvas.getContext('2d');

    let width, height;
    let nodes = [];
    let mouse = { x: -1000, y: -1000, active: false };
    let pulseTime = 0;
    let pulseOrigin = { x: 0, y: 0 };

    const CONFIG = {
        nodeCount: 120,
        connectionDistance: 150,
        nodeRadius: 2,
        baseOpacity: 0.1,
        activeOpacity: 0.8,
        driftSpeed: 0.4,
        mouseAttraction: 0.05,
        mouseRadius: 250,
        pulseSpeed: 0.02,
        pulseDecay: 0.98,
        pulseStrength: 10,
    };

    class Node {
        constructor(x, y) {
            this.x = x;
            this.y = y;
            this.baseX = x;
            this.baseY = y;
            this.vx = (Math.random() - 0.5) * CONFIG.driftSpeed;
            this.vy = (Math.random() - 0.5) * CONFIG.driftSpeed;
            this.brightness = 0;
            this.pulseEffect = 0;
        }

        update() {
            // Drift
            this.x += this.vx;
            this.y += this.vy;

            // Bounce off edges
            if (this.x < 0 || this.x > width) this.vx *= -1;
            if (this.y < 0 || this.y > height) this.vy *= -1;

            // Mouse interaction
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < CONFIG.mouseRadius) {
                const force = (CONFIG.mouseRadius - dist) / CONFIG.mouseRadius;
                this.x += dx * force * CONFIG.mouseAttraction;
                this.y += dy * force * CONFIG.mouseAttraction;
                this.brightness = Math.max(this.brightness, force);
            } else {
                this.brightness *= 0.95;
            }

            // Pulse effect
            if (pulseTime > 0) {
                const pdx = this.x - pulseOrigin.x;
                const pdy = this.y - pulseOrigin.y;
                const pdist = Math.sqrt(pdx * pdx + pdy * pdy);
                
                // Pulse is a traveling wave
                const wavePos = pulseTime * 1000; 
                const waveWidth = 100;
                if (Math.abs(pdist - wavePos) < waveWidth) {
                    const waveForce = (1 - Math.abs(pdist - wavePos) / waveWidth) * Math.exp(-pulseTime * 2);
                    this.pulseEffect = waveForce * CONFIG.pulseStrength;
                } else {
                    this.pulseEffect *= 0.9;
                }
            } else {
                this.pulseEffect *= 0.9;
            }
        }

        draw() {
            const size = CONFIG.nodeRadius + this.pulseEffect;
            const alpha = CONFIG.baseOpacity + this.brightness * 0.5;
            ctx.fillStyle = `rgba(232, 232, 237, ${alpha})`;
            ctx.beginPath();
            ctx.arc(this.x, this.y, size, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function init() {
        resize();
        nodes = [];
        for (let i = 0; i < CONFIG.nodeCount; i++) {
            nodes.push(new Node(Math.random() * width, Math.random() * height));
        }
        animate();
    }

    function resize() {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
    }

    function drawConnections() {
        ctx.lineWidth = 0.5;
        for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
                const dx = nodes[i].x - nodes[j].x;
                const dy = nodes[i].y - nodes[j].y;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < CONFIG.connectionDistance) {
                    const opacity = (1 - dist / CONFIG.connectionDistance) * CONFIG.baseOpacity;
                    const brightnessBonus = (nodes[i].brightness + nodes[j].brightness) * 0.5;
                    const finalAlpha = Math.min(opacity + brightnessBonus * 0.4, 0.6);
                    
                    ctx.strokeStyle = `rgba(122, 122, 142, ${finalAlpha})`;
                    ctx.beginPath();
                    ctx.moveTo(nodes[i].x, nodes[i].y);
                    ctx.lineTo(nodes[j].x, nodes[j].y);
                    ctx.stroke();
                }
            }
        }
    }

    function animate() {
        ctx.clearRect(0, 0, width, height);

        if (pulseTime > 0) {
            pulseTime += CONFIG.pulseSpeed;
            if (pulseTime > 2) pulseTime = 0; // End pulse
        }

        drawConnections();

        nodes.forEach(node => {
            node.update();
            node.draw();
        });

        requestAnimationFrame(animate);
    }

    window.addEventListener('resize', resize);
    
    window.addEventListener('mousemove', (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouse.active = true;
    });

    window.addEventListener('mousedown', (e) => {
        pulseTime = 0.01;
        pulseOrigin.x = e.clientX;
        pulseOrigin.y = e.clientY;
    });

    window.addEventListener('touchstart', (e) => {
        if (e.touches.length > 0) {
            pulseTime = 0.01;
            pulseOrigin.x = e.touches[0].clientX;
            pulseOrigin.y = e.touches[0].clientY;
            mouse.x = e.touches[0].clientX;
            mouse.y = e.touches[0].clientY;
        }
    });

    init();
})();
