// typographic-wind.js

class TextParticle {
    constructor(char, x, y, size) {
        this.char = char;
        this.homeX = x;
        this.homeY = y;
        this.size = size;

        // Current position
        this.x = x;
        this.y = y;
        this.z = 0;
        this.angle = 0;

        // Physics properties
        this.vx = 0;
        this.vy = 0;
        this.vz = 0;
        this.vAngle = 0;
        
        // Settings for "paper-like" behavior
        this.mass = 1 + Math.random(); // Slight variation in mass
        this.friction = 0.92;
        this.spring = 0.04;
        this.maxSpeed = 20;

        // Create DOM element
        this.element = document.createElement('span');
        this.element.textContent = char;
        this.element.className = 'char';
        this.element.style.left = '0'; // Position handled by transform
        this.element.style.top = '0';
        // Initial transform to avoid layout thrashing on first frame
        this.updateTransform();
    }

    updateTransform() {
        // Use translate3d for GPU acceleration
        this.element.style.transform = `
            translate3d(${this.x}px, ${this.y}px, ${this.z}px) 
            rotate(${this.angle}deg)
        `;
    }

    applyForce(fx, fy, fz = 0) {
        this.vx += fx / this.mass;
        this.vy += fy / this.mass;
        this.vz += fz / this.mass;
    }

    update(mouseX, mouseY, isInteracting) {
        // Return-to-home force (spring)
        const dx = this.homeX - this.x;
        const dy = this.homeY - this.y;
        const dz = 0 - this.z;
        const dAngle = 0 - this.angle;

        this.vx += dx * this.spring;
        this.vy += dy * this.spring;
        this.vz += dz * this.spring;
        this.vAngle += dAngle * this.spring * 0.5;

        // Mouse interaction (repulsion/wind)
        if (isInteracting) {
            const mdx = this.x - mouseX;
            const mdy = this.y - mouseY;
            const distSq = mdx * mdx + mdy * mdy;
            const maxDist = 200; // Interaction radius
            
            if (distSq < maxDist * maxDist && distSq > 0) {
                const dist = Math.sqrt(distSq);
                const force = (maxDist - dist) / maxDist; // 0 to 1 based on proximity
                
                // Add some chaotic turbulence based on character code to make it feel organic
                const chaos = (this.char.charCodeAt(0) % 5) * 0.1; 
                
                const pushX = (mdx / dist) * force * 30 * (1 + chaos);
                const pushY = (mdy / dist) * force * 30 * (1 + chaos);
                const pushZ = force * 15 * (Math.random() > 0.5 ? 1 : -1); // Lift off page
                
                this.vx += pushX;
                this.vy += pushY;
                this.vz += pushZ;
                
                // Add rotation when blown
                this.vAngle += (Math.random() - 0.5) * force * 20;
            }
        }

        // Apply friction
        this.vx *= this.friction;
        this.vy *= this.friction;
        this.vz *= this.friction;
        this.vAngle *= this.friction;

        // Update position
        this.x += this.vx;
        this.y += this.vy;
        this.z += this.vz;
        this.angle += this.vAngle;

        this.updateTransform();
    }
}

class TypographicWind {
    constructor() {
        this.container = document.getElementById('container');
        this.particles = [];
        this.mouseX = -1000;
        this.mouseY = -1000;
        this.isMouseMoving = false;
        this.lastMouseMoveTime = 0;
        
        // The text content - a generative poem
        this.content = [
            "Order is a temporary agreement.",
            "The wind speaks in coordinates.",
            "We drift, we scatter, we return.",
            "Every letter a particle of meaning.",
            "Every space a breath of silence.",
            "Entropy is just another arrangement.",
            "Hold still.",
            "Fly away."
        ];

        this.init();
        this.setupEvents();
        this.animate();
    }

    init() {
        // Clear container
        this.container.innerHTML = '';
        this.particles = [];

        // Determine layout parameters
        const containerWidth = Math.min(window.innerWidth * 0.8, 800);
        const fontSize = window.innerWidth < 600 ? 24 : 40; // in pixels
        const lineHeight = fontSize * 1.5;
        const charSpacing = fontSize * 0.6;
        
        let startY = (window.innerHeight - (this.content.length * lineHeight)) / 2;
        
        // Build the text layout
        this.content.forEach((line, lineIndex) => {
            const lineY = startY + (lineIndex * lineHeight);
            
            // Center the line horizontally
            // Rough estimation of line width based on char count
            const lineWidth = line.length * charSpacing; 
            let startX = (window.innerWidth - lineWidth) / 2;

            // Refined centering approach: measure text width? 
            // For now, let's keep it simple with grid-like placement to emphasize structure
            
            for (let i = 0; i < line.length; i++) {
                const char = line[i];
                if (char === ' ') {
                    startX += charSpacing;
                    continue;
                }

                const p = new TextParticle(char, startX, lineY, fontSize);
                this.particles.push(p);
                this.container.appendChild(p.element);
                
                startX += charSpacing;
            }
        });
    }

    setupEvents() {
        window.addEventListener('mousemove', (e) => {
            this.mouseX = e.clientX;
            this.mouseY = e.clientY;
            this.isMouseMoving = true;
            this.lastMouseMoveTime = Date.now();
        });

        window.addEventListener('touchmove', (e) => {
            e.preventDefault(); // Prevent scrolling
            const touch = e.touches[0];
            this.mouseX = touch.clientX;
            this.mouseY = touch.clientY;
            this.isMouseMoving = true;
            this.lastMouseMoveTime = Date.now();
        }, { passive: false });

        window.addEventListener('resize', () => {
            // Debounce resize
            clearTimeout(this.resizeTimeout);
            this.resizeTimeout = setTimeout(() => this.init(), 200);
        });
        
        // Auto-wind for idle moments
        setInterval(() => {
            if (Date.now() - this.lastMouseMoveTime > 2000) {
                // Create a gentle breeze
                this.autoWind();
            }
        }, 50);
    }
    
    autoWind() {
        // Simulate a phantom wind sweeping across
        const time = Date.now() * 0.001;
        const x = (Math.sin(time) * 0.5 + 0.5) * window.innerWidth;
        const y = (Math.cos(time * 0.7) * 0.3 + 0.5) * window.innerHeight;
        
        // We set mouse coordinates but treat it as a weaker force in update
        // Actually, let's just create a virtual disturbance
        this.particles.forEach(p => {
            const dx = p.x - x;
            const dy = p.y - y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            if (dist < 150) {
                 const force = (150 - dist) / 150;
                 // Gentler push
                 p.vx += (dx/dist) * force * 0.5;
                 p.vy += (dy/dist) * force * 0.5;
                 p.vz += force * 0.5;
            }
        });
    }

    animate() {
        // Only consider mouse "active" for interaction if it moved recently
        const isInteracting = (Date.now() - this.lastMouseMoveTime) < 500;

        this.particles.forEach(p => {
            p.update(this.mouseX, this.mouseY, isInteracting);
        });

        requestAnimationFrame(() => this.animate());
    }
}

// Start the exhibit when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new TypographicWind();
});
