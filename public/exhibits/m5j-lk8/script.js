// Constants
const SVG_NS = "http://www.w3.org/2000/svg";
const CANVAS = document.getElementById('canvas-container');

// State
let time = 0;
let mouseX = 0;
let mouseY = 0;
let rings = [];

// Helper functions
function createSVGElement(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
        el.setAttribute(key, value);
    }
    return el;
}

function map(value, low1, high1, low2, high2) {
    return low2 + (high2 - low2) * (value - low1) / (high1 - low1);
}

// Ring Class
class Ring {
    constructor(index, count, radius) {
        this.index = index;
        this.count = count;
        this.radius = radius;
        this.rotation = 0;
        this.baseRotationSpeed = (index % 2 === 0 ? 1 : -1) * (0.2 + Math.random() * 0.5);
        this.elements = [];
        this.group = createSVGElement('g', { class: 'ring' });
        
        this.init();
    }

    init() {
        const step = (Math.PI * 2) / this.count;
        
        for (let i = 0; i < this.count; i++) {
            const angle = i * step;
            
            // Create a geometric element
            // We'll alternate between arcs and circles or lines based on ring index
            let el;
            const size = 10 + Math.random() * 20;

            if (this.index % 3 === 0) {
                // Circles
                el = createSVGElement('circle', {
                    cx: Math.cos(angle) * this.radius,
                    cy: Math.sin(angle) * this.radius,
                    r: size / 2,
                    class: `element depth-${this.index % 4}`
                });
            } else if (this.index % 3 === 1) {
                // Lines radiating outward
                const x1 = Math.cos(angle) * this.radius;
                const y1 = Math.sin(angle) * this.radius;
                const x2 = Math.cos(angle) * (this.radius + size);
                const y2 = Math.sin(angle) * (this.radius + size);
                el = createSVGElement('line', {
                    x1, y1, x2, y2,
                    class: `element depth-${this.index % 4}`
                });
            } else {
                // Rectangles (rotated)
                const x = Math.cos(angle) * this.radius;
                const y = Math.sin(angle) * this.radius;
                el = createSVGElement('rect', {
                    x: x - size/2,
                    y: y - size/2,
                    width: size,
                    height: size,
                    transform: `rotate(${angle * 180 / Math.PI} ${x} ${y})`,
                    class: `element depth-${this.index % 4}`
                });
            }

            this.group.appendChild(el);
            this.elements.push({ el, originalSize: size, angle });
        }
    }

    update(dt) {
        // Rotation based on mouse X
        const rotationFactor = map(mouseX, 0, window.innerWidth, 0.5, 5);
        this.rotation += this.baseRotationSpeed * rotationFactor * dt;
        this.group.setAttribute('transform', `rotate(${this.rotation})`);

        // Breathing/Pulsing based on mouse Y and time
        const pulseFactor = map(mouseY, 0, window.innerHeight, 0.8, 1.2);
        const timeFactor = Math.sin(time * 0.002 + this.index) * 0.1 + 1;
        
        // Apply individual element transformations if needed
        // For performance, we mainly rotate the group, but we could animate opacity/stroke-width here
        
        // Example: modulate opacity based on rotation
        const opacity = (Math.sin(this.rotation * 0.05) + 1) / 2 * 0.5 + 0.3;
        this.group.style.opacity = opacity;
    }
}

// Main Setup
function setup() {
    const svg = createSVGElement('svg', {
        viewBox: '-400 -400 800 800',
        preserveAspectRatio: 'xMidYMid meet'
    });
    CANVAS.appendChild(svg);

    // Create rings
    const numRings = 8;
    for (let i = 0; i < numRings; i++) {
        const radius = 50 + i * 40;
        const count = 8 + i * 4;
        const ring = new Ring(i, count, radius);
        rings.push(ring);
        svg.appendChild(ring.group);
    }

    // Event Listeners
    window.addEventListener('mousemove', (e) => {
        mouseX = e.clientX;
        mouseY = e.clientY;
    });

    // Handle touch for mobile
    window.addEventListener('touchmove', (e) => {
        if(e.touches.length > 0) {
            mouseX = e.touches[0].clientX;
            mouseY = e.touches[0].clientY;
        }
    });

    // Start loop
    lastTime = performance.now();
    requestAnimationFrame(animate);
}

let lastTime = 0;
function animate(now) {
    const dt = (now - lastTime) / 16; // Normalize to ~60fps
    lastTime = now;
    time = now;

    rings.forEach(ring => ring.update(dt));

    requestAnimationFrame(animate);
}

// Initialize
setup();
