// Entropic Weaver
// A generative art piece exploring decay and structure.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let flowField = [];
let rows, cols;
let flowResolution = 20; // Size of each flow field cell
let zOff = 0; // Perlin noise z-offset for animation
let mouse = { x: null, y: null, active: false };

// Configuration
const PARTICLE_COUNT = 1500;
const TRAIL_FADE = 0.05; // How quickly trails fade
const NOISE_SCALE = 0.005; // Scale of the Perlin noise
const SPEED = 2; // Base particle speed
const MOUSE_INFLUENCE_RADIUS = 150;
const MOUSE_FORCE = 0.5;

// Simple pseudo-random number generator (for consistency if needed, though Math.random is fine here)
// Using a basic implementation of Perlin noise for the flow field
// Based on p5.js implementation concepts but simplified

const PERLIN_YWRAPB = 4;
const PERLIN_YWRAP = 1 << PERLIN_YWRAPB;
const PERLIN_ZWRAPB = 8;
const PERLIN_ZWRAP = 1 << PERLIN_ZWRAPB;
const PERLIN_SIZE = 4095;
let perlin_octaves = 4;
let perlin_amp_falloff = 0.5;

const scaled_cosine = i => 0.5 * (1.0 - Math.cos(i * Math.PI));

let perlin;

function noise(x, y = 0, z = 0) {
    if (perlin == null) {
        perlin = new Float32Array(PERLIN_SIZE + 1);
        for (let i = 0; i < PERLIN_SIZE + 1; i++) {
            perlin[i] = Math.random();
        }
    }

    if (x < 0) x = -x;
    if (y < 0) y = -y;
    if (z < 0) z = -z;

    let xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let xf = x - xi, yf = y - yi, zf = z - zi;
    let rxf, ryf;

    let r = 0;
    let ampl = 0.5;

    let n1, n2, n3;

    for (let o = 0; o < perlin_octaves; o++) {
        let of = xi + (yi << PERLIN_YWRAPB) + (zi << PERLIN_ZWRAPB);

        rxf = scaled_cosine(xf);
        ryf = scaled_cosine(yf);

        n1 = perlin[of & PERLIN_SIZE];
        n1 += rxf * (perlin[(of + 1) & PERLIN_SIZE] - n1);
        n2 = perlin[(of + PERLIN_YWRAP) & PERLIN_SIZE];
        n2 += rxf * (perlin[(of + PERLIN_YWRAP + 1) & PERLIN_SIZE] - n2);
        n1 += ryf * (n2 - n1);

        of += PERLIN_ZWRAP;
        n2 = perlin[of & PERLIN_SIZE];
        n2 += rxf * (perlin[(of + 1) & PERLIN_SIZE] - n2);
        n3 = perlin[(of + PERLIN_YWRAP) & PERLIN_SIZE];
        n3 += rxf * (perlin[(of + PERLIN_YWRAP + 1) & PERLIN_SIZE] - n3);
        n2 += ryf * (n3 - n2);

        n1 += scaled_cosine(zf) * (n2 - n1);

        r += n1 * ampl;
        ampl *= perlin_amp_falloff;
        xi <<= 1; xf *= 2;
        yi <<= 1; yf *= 2;
        zi <<= 1; zf *= 2;

        if (xf >= 1.0) { xi++; xf--; }
        if (yf >= 1.0) { yi++; yf--; }
        if (zf >= 1.0) { zi++; zf--; }
    }
    return r;
}

class Particle {
    constructor() {
        this.reset();
        // Scatter initial positions randomly
        this.pos.x = Math.random() * width;
        this.pos.y = Math.random() * height;
        // Give them a random age so they don't all die at once
        this.age = Math.random() * 100;
        this.lifespan = 100 + Math.random() * 200;
    }

    reset() {
        this.pos = { x: Math.random() * width, y: Math.random() * height };
        this.vel = { x: 0, y: 0 };
        this.acc = { x: 0, y: 0 };
        this.maxSpeed = SPEED + Math.random();
        this.prevPos = { x: this.pos.x, y: this.pos.y };
        this.color = `hsla(${Math.random() * 60 + 180}, 70%, 60%, 0.8)`; // Cyan/Blue hues
        this.age = 0;
        this.lifespan = 100 + Math.random() * 200;
    }

    update() {
        this.prevPos.x = this.pos.x;
        this.prevPos.y = this.pos.y;
        this.age++;

        // Get flow field vector
        let x = Math.floor(this.pos.x / flowResolution);
        let y = Math.floor(this.pos.y / flowResolution);
        
        // Wrap around flow field index
        if (x < 0) x = 0;
        if (x >= cols) x = cols - 1;
        if (y < 0) y = 0;
        if (y >= rows) y = rows - 1;

        let index = x + y * cols;
        let force = flowField[index];
        
        if (force) {
            this.applyForce(force);
        }

        // Mouse interaction
        if (mouse.active) {
            let dx = this.pos.x - mouse.x;
            let dy = this.pos.y - mouse.y;
            let distance = Math.sqrt(dx*dx + dy*dy);
            
            if (distance < MOUSE_INFLUENCE_RADIUS) {
                let angle = Math.atan2(dy, dx);
                let forceX = Math.cos(angle) * MOUSE_FORCE;
                let forceY = Math.sin(angle) * MOUSE_FORCE;
                this.acc.x += forceX;
                this.acc.y += forceY;
            }
        }

        this.vel.x += this.acc.x;
        this.vel.y += this.acc.y;
        
        // Limit speed
        let speed = Math.sqrt(this.vel.x*this.vel.x + this.vel.y*this.vel.y);
        if (speed > this.maxSpeed) {
            this.vel.x = (this.vel.x / speed) * this.maxSpeed;
            this.vel.y = (this.vel.y / speed) * this.maxSpeed;
        }

        this.pos.x += this.vel.x;
        this.pos.y += this.vel.y;
        
        this.acc.x = 0;
        this.acc.y = 0;

        // Wrap edges
        if (this.pos.x > width) { this.pos.x = 0; this.prevPos.x = 0; }
        if (this.pos.x < 0) { this.pos.x = width; this.prevPos.x = width; }
        if (this.pos.y > height) { this.pos.y = 0; this.prevPos.y = 0; }
        if (this.pos.y < 0) { this.pos.y = height; this.prevPos.y = height; }

        if (this.age > this.lifespan) {
            this.reset();
        }
    }

    applyForce(force) {
        this.acc.x += force.x;
        this.acc.y += force.y;
    }

    show() {
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(this.prevPos.x, this.prevPos.y);
        ctx.lineTo(this.pos.x, this.pos.y);
        ctx.stroke();
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Initialize particles
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }

    // Input handling
    canvas.addEventListener('mousemove', e => {
        mouse.x = e.offsetX;
        mouse.y = e.offsetY;
        mouse.active = true;
    });

    canvas.addEventListener('mouseleave', () => {
        mouse.active = false;
    });
    
    canvas.addEventListener('touchmove', e => {
        e.preventDefault();
        let rect = canvas.getBoundingClientRect();
        mouse.x = e.touches[0].clientX - rect.left;
        mouse.y = e.touches[0].clientY - rect.top;
        mouse.active = true;
    }, { passive: false });

    canvas.addEventListener('touchend', () => {
        mouse.active = false;
    });

    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Reset background to black
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, width, height);

    rows = Math.floor(height / flowResolution) + 1;
    cols = Math.floor(width / flowResolution) + 1;
    flowField = new Array(rows * cols);
}

function updateFlowField() {
    let yoff = 0;
    for (let y = 0; y < rows; y++) {
        let xoff = 0;
        for (let x = 0; x < cols; x++) {
            let index = x + y * cols;
            let angle = noise(xoff, yoff, zOff) * Math.PI * 4;
            let v = { x: Math.cos(angle) * 0.5, y: Math.sin(angle) * 0.5 }; // flow force
            flowField[index] = v;
            xoff += 0.1;
        }
        yoff += 0.1;
    }
    zOff += 0.003;
}

function animate() {
    // Fade trail
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(10, 10, 10, ${TRAIL_FADE})`;
    ctx.fillRect(0, 0, width, height);
    
    // Draw particles
    // Using lighter global composite operation for glow effect
    ctx.globalCompositeOperation = 'screen'; 
    updateFlowField();
    
    for (let particle of particles) {
        particle.update();
        particle.show();
    }
    
    requestAnimationFrame(animate);
}

init();
