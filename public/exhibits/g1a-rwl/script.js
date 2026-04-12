const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let boids = [];

const numBoids = 200;
const maxSpeed = 3;
const maxForce = 0.05;

// Colors
const colors = ['#FF6B6B', '#4ECDC4', '#FFE66D', '#1A535C', '#F7FFF7'];

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

window.addEventListener('resize', resize);
resize();

class Boid {
    constructor() {
        this.position = { x: Math.random() * width, y: Math.random() * height };
        this.velocity = { x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2 };
        this.acceleration = { x: 0, y: 0 };
        this.color = colors[Math.floor(Math.random() * colors.length)];
        this.size = 3 + Math.random() * 2;
    }

    update() {
        this.position.x += this.velocity.x;
        this.position.y += this.velocity.y;
        this.velocity.x += this.acceleration.x;
        this.velocity.y += this.acceleration.y;
        
        // Limit speed
        const speed = Math.sqrt(this.velocity.x ** 2 + this.velocity.y ** 2);
        if (speed > maxSpeed) {
            this.velocity.x = (this.velocity.x / speed) * maxSpeed;
            this.velocity.y = (this.velocity.y / speed) * maxSpeed;
        }
        
        this.acceleration.x = 0;
        this.acceleration.y = 0;

        // Wrap around
        if (this.position.x > width) this.position.x = 0;
        if (this.position.x < 0) this.position.x = width;
        if (this.position.y > height) this.position.y = 0;
        if (this.position.y < 0) this.position.y = height;
    }

    applyForce(force) {
        this.acceleration.x += force.x;
        this.acceleration.y += force.y;
    }

    flock(boids) {
        let align = { x: 0, y: 0 };
        let cohesion = { x: 0, y: 0 };
        let separation = { x: 0, y: 0 };
        
        let perceptionRadius = 50;
        let total = 0;

        for (let other of boids) {
            let d = Math.hypot(this.position.x - other.position.x, this.position.y - other.position.y);
            if (other !== this && d < perceptionRadius && d > 0) {
                // Align
                align.x += other.velocity.x;
                align.y += other.velocity.y;
                
                // Cohesion
                cohesion.x += other.position.x;
                cohesion.y += other.position.y;
                
                // Separation
                let diff = { x: this.position.x - other.position.x, y: this.position.y - other.position.y };
                diff.x /= d;
                diff.y /= d;
                separation.x += diff.x;
                separation.y += diff.y;
                
                total++;
            }
        }

        if (total > 0) {
            align.x /= total;
            align.y /= total;
            // Set magnitude to maxSpeed
            let alignMag = Math.hypot(align.x, align.y);
            if (alignMag > 0) {
                align.x = (align.x / alignMag) * maxSpeed - this.velocity.x;
                align.y = (align.y / alignMag) * maxSpeed - this.velocity.y;
            }

            cohesion.x /= total;
            cohesion.y /= total;
            cohesion.x -= this.position.x;
            cohesion.y -= this.position.y;
            let cohMag = Math.hypot(cohesion.x, cohesion.y);
            if (cohMag > 0) {
                cohesion.x = (cohesion.x / cohMag) * maxSpeed - this.velocity.x;
                cohesion.y = (cohesion.y / cohMag) * maxSpeed - this.velocity.y;
            }

            separation.x /= total;
            separation.y /= total;
            let sepMag = Math.hypot(separation.x, separation.y);
            if (sepMag > 0) {
                separation.x = (separation.x / sepMag) * maxSpeed - this.velocity.x;
                separation.y = (separation.y / sepMag) * maxSpeed - this.velocity.y;
            }
        }

        // Apply weights and limit forces
        const limitForce = (vec, max) => {
            const mag = Math.hypot(vec.x, vec.y);
            if (mag > max) {
                vec.x = (vec.x / mag) * max;
                vec.y = (vec.y / mag) * max;
            }
        };

        limitForce(align, maxForce);
        limitForce(cohesion, maxForce);
        limitForce(separation, maxForce * 1.5); // separation is stronger

        this.applyForce(align);
        this.applyForce(cohesion);
        this.applyForce(separation);
    }

    draw() {
        const theta = Math.atan2(this.velocity.y, this.velocity.x) + Math.PI / 2;
        ctx.save();
        ctx.translate(this.position.x, this.position.y);
        ctx.rotate(theta);
        
        ctx.beginPath();
        ctx.moveTo(0, -this.size * 2);
        ctx.lineTo(-this.size, this.size * 2);
        ctx.lineTo(this.size, this.size * 2);
        ctx.closePath();
        
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.restore();
    }
}

for (let i = 0; i < numBoids; i++) {
    boids.push(new Boid());
}

function animate() {
    ctx.fillStyle = 'rgba(17, 17, 17, 0.2)'; // trailing effect
    ctx.fillRect(0, 0, width, height);

    for (let boid of boids) {
        boid.flock(boids);
        boid.update();
        boid.draw();
    }
    
    requestAnimationFrame(animate);
}

animate();
