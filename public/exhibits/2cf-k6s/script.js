const canvas = document.getElementById('sim-canvas');
const ctx = canvas.getContext('2d');

let width, height;
let boids = [];
const NUM_BOIDS = 250;

let mouse = { x: -1000, y: -1000, active: false, clicked: false };

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

window.addEventListener('resize', resize);
resize();

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

window.addEventListener('mouseleave', () => {
    mouse.active = false;
});

window.addEventListener('mousedown', () => { mouse.clicked = true; });
window.addEventListener('mouseup', () => { mouse.clicked = false; });
window.addEventListener('touchstart', (e) => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
    mouse.clicked = true;
});
window.addEventListener('touchend', () => {
    mouse.active = false;
    mouse.clicked = false;
});

class Boid {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 4;
        this.vy = (Math.random() - 0.5) * 4;
        this.color = `hsl(${Math.random() * 60 + 180}, 100%, 70%)`;
    }

    update(boids) {
        let alignX = 0, alignY = 0;
        let cohesionX = 0, cohesionY = 0;
        let separationX = 0, separationY = 0;
        let count = 0;

        const perceptionRadius = 60;
        const maxSpeed = 4;

        for (let other of boids) {
            if (other === this) continue;
            let dx = other.x - this.x;
            let dy = other.y - this.y;
            let distSq = dx * dx + dy * dy;

            if (distSq < perceptionRadius * perceptionRadius) {
                alignX += other.vx;
                alignY += other.vy;
                cohesionX += other.x;
                cohesionY += other.y;
                
                let dist = Math.sqrt(distSq);
                if (dist > 0) {
                    separationX -= dx / distSq;
                    separationY -= dy / distSq;
                }
                count++;
            }
        }

        if (count > 0) {
            alignX /= count;
            alignY /= count;
            let alignMag = Math.sqrt(alignX * alignX + alignY * alignY);
            if (alignMag > 0) {
                alignX = (alignX / alignMag) * maxSpeed - this.vx;
                alignY = (alignY / alignMag) * maxSpeed - this.vy;
            }

            cohesionX = cohesionX / count - this.x;
            cohesionY = cohesionY / count - this.y;
            let cohesionMag = Math.sqrt(cohesionX * cohesionX + cohesionY * cohesionY);
            if (cohesionMag > 0) {
                cohesionX = (cohesionX / cohesionMag) * maxSpeed - this.vx;
                cohesionY = (cohesionY / cohesionMag) * maxSpeed - this.vy;
            }

            let sepMag = Math.sqrt(separationX * separationX + separationY * separationY);
            if (sepMag > 0) {
                separationX = (separationX / sepMag) * maxSpeed - this.vx;
                separationY = (separationY / sepMag) * maxSpeed - this.vy;
            }
        }

        let mouseForceX = 0;
        let mouseForceY = 0;
        
        if (mouse.active) {
            let dx = mouse.x - this.x;
            let dy = mouse.y - this.y;
            let distSq = dx * dx + dy * dy;
            
            if (distSq < 40000) {
                let dist = Math.sqrt(distSq);
                let force = mouse.clicked ? -15 : 3;
                mouseForceX = (dx / dist) * force;
                mouseForceY = (dy / dist) * force;
            }
        }

        this.vx += alignX * 0.05 + cohesionX * 0.01 + separationX * 0.1 + mouseForceX * 0.05;
        this.vy += alignY * 0.05 + cohesionY * 0.01 + separationY * 0.1 + mouseForceY * 0.05;

        let speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > maxSpeed) {
            this.vx = (this.vx / speed) * maxSpeed;
            this.vy = (this.vy / speed) * maxSpeed;
        }

        let centerX = width / 2 - this.x;
        let centerY = height / 2 - this.y;
        this.vx += centerX * 0.0001;
        this.vy += centerY * 0.0001;

        this.x += this.vx;
        this.y += this.vy;

        if (this.x < -50) this.x = width + 50;
        if (this.x > width + 50) this.x = -50;
        if (this.y < -50) this.y = height + 50;
        if (this.y > height + 50) this.y = -50;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(Math.atan2(this.vy, this.vx));
        
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-4, 4);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-4, -4);
        ctx.closePath();
        
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.restore();
    }
}

for (let i = 0; i < NUM_BOIDS; i++) {
    boids.push(new Boid());
}

function animate() {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)';
    ctx.fillRect(0, 0, width, height);

    for (let boid of boids) {
        boid.update(boids);
        boid.draw();
    }

    requestAnimationFrame(animate);
}

animate();