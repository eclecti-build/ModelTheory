// Simple Perlin Noise Implementation
// Adapted from p5.js source or standard implementations for standalone use

class Perlin {
    constructor() {
        this.perm = new Uint8Array(512);
        this.p = new Uint8Array(256);
        this.grad3 = [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
                      [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
                      [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];
        this.init();
    }

    init() {
        for (let i = 0; i < 256; i++) {
            this.p[i] = Math.floor(Math.random() * 256);
        }
        for (let i = 0; i < 512; i++) {
            this.perm[i] = this.p[i & 255];
        }
    }

    dot(g, x, y, z) {
        return g[0]*x + g[1]*y + g[2]*z;
    }

    mix(a, b, t) {
        return (1-t)*a + t*b;
    }

    fade(t) {
        return t*t*t*(t*(t*6-15)+10);
    }

    noise(x, y, z) {
        let X = Math.floor(x) & 255;
        let Y = Math.floor(y) & 255;
        let Z = Math.floor(z) & 255;

        x -= Math.floor(x);
        y -= Math.floor(y);
        z -= Math.floor(z);

        let u = this.fade(x);
        let v = this.fade(y);
        let w = this.fade(z);

        let A = this.perm[X]+Y, AA = this.perm[A]+Z, AB = this.perm[A+1]+Z;
        let B = this.perm[X+1]+Y, BA = this.perm[B]+Z, BB = this.perm[B+1]+Z;

        return this.mix(
            this.mix(
                this.mix(this.dot(this.grad3[this.perm[AA] % 12], x, y, z),
                         this.dot(this.grad3[this.perm[BA] % 12], x-1, y, z),
                         u),
                this.mix(this.dot(this.grad3[this.perm[AB] % 12], x, y-1, z),
                         this.dot(this.grad3[this.perm[BB] % 12], x-1, y-1, z),
                         u),
                v),
            this.mix(
                this.mix(this.dot(this.grad3[this.perm[AA+1] % 12], x, y, z-1),
                         this.dot(this.grad3[this.perm[BA+1] % 12], x-1, y, z-1),
                         u),
                this.mix(this.dot(this.grad3[this.perm[AB+1] % 12], x, y-1, z-1),
                         this.dot(this.grad3[this.perm[BB+1] % 12], x-1, y-1, z-1),
                         u),
                v),
            w);
    }
}

const noise = new Perlin();

// Canvas Setup
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let cols, rows;
let scale = 30;
let w = 2000;
let h = 2000;
let terrain = [];
let flying = 0;
let mouseX = 0;
let mouseY = 0;
let ripples = []; // Array to store active ripple objects

// Color Palette
const COLORS = {
    bg: '#050510',
    grid: '#1a1a2e',
    highlight: '#e8e8ed',
    accent: '#7a7a8e'
};

function setup() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Grid Setup
    // Ensure we cover the screen with some margin for rotation/perspective
    w = width + 400; 
    h = height + 400;
    
    cols = Math.floor(w / scale);
    rows = Math.floor(h / scale);
    
    // Initialize terrain array
    terrain = new Array(cols).fill(0).map(() => new Array(rows).fill(0));
}

function draw() {
    flying -= 0.005; // Move the noise field slowly
    let yoff = flying;

    // Background
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, width, height);

    // Update Terrain Z-values
    for (let y = 0; y < rows; y++) {
        let xoff = 0;
        for (let x = 0; x < cols; x++) {
            // Base noise terrain
            let z = (noise.noise(xoff, yoff, 0) * 2 - 1) * 80; // Height range -80 to 80
            
            // Mouse Interaction (Hover Distortion)
            // Calculate screen position roughly to match grid index
            // Since we rotate/translate, this is approximate but effective enough for visual feedback
            let screenX = (x * scale) - (w/2) + (width/2);
            let screenY = (y * scale) - (h/2) + (height/2);
            
            // Distance from mouse to grid point (in 2D space)
            // We need to account for the translation in the drawing step
            // Let's project mouse back to grid space roughly
            // Actually, simpler to just calculate distance in world space before projection
            // But since we haven't applied transformations yet, let's keep it simple.
            
            // Adjust Z based on ripples
            ripples.forEach(ripple => {
                let d = Math.sqrt((x - ripple.x) ** 2 + (y - ripple.y) ** 2);
                let wave = Math.sin(d * 0.5 - ripple.time * 0.5) * Math.max(0, (100 - ripple.time * 2)); // Decay
                let decay = Math.max(0, (50 - d) / 50); // Spatial decay
                if (d < 50) {
                   z += wave * decay * 2; 
                }
            });

            // Mouse hover effect (gentle pull)
            // We need to map mouse screen coords to grid indices approximately
            // The grid is centered.
            let gridCenterX = cols/2;
            let gridCenterY = rows/2;
            
            // Since we rotate X by PI/3, Y is foreshortened.
            // Let's just use a simple radial distance from "center of attention"
            // We can map mouse X/Y to a target grid coordinate
            // This is tricky with 3D projection in 2D canvas without a full engine.
            // Let's just create a "focus point" that moves with the mouse relative to center.
            
            let relMouseX = (mouseX - width/2) / width;   // -0.5 to 0.5
            let relMouseY = (mouseY - height/2) / height; // -0.5 to 0.5
            
            let targetX = gridCenterX + (relMouseX * cols);
            let targetY = gridCenterY + (relMouseY * rows) * 2; // Y is foreshortened visually
            
            let dMouse = Math.sqrt((x - targetX)**2 + (y - targetY)**2);
            if (dMouse < 15) {
                z -= Math.cos(dMouse * 0.2) * 40 * Math.max(0, (15-dMouse)/15);
            }

            terrain[x][y] = z;
            xoff += 0.1;
        }
        yoff += 0.1;
    }

    // Render
    ctx.save();
    ctx.translate(width / 2, height / 2 + 50);
    ctx.rotate(Math.PI / 3); // Perspective tilt? No, this is 2D rotation. 
    // To fake 3D terrain:
    // We want a "flying over landscape" look.
    // Standard way in 2D canvas is drawing trapezoids or lines with perspective math.
    // Or just rotate the whole grid and flatten it.
    
    // Let's try a simpler isometric-ish projection
    // x_screen = (x - y) * tile_width/2
    // y_screen = (x + y) * tile_height/2 - z
    
    // Re-doing the drawing loop for projection
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    
    // Draw lines
    // We will draw horizontal lines and vertical lines
    
    // Centering offsets
    let startX = -cols * scale / 2;
    let startY = -rows * scale / 2;

    // Actually, let's stick to the "Processing Terrain" style:
    // Translate to center, Rotate X axis to give depth.
    // Canvas 2D doesn't support 3D transforms natively easily without manual projection.
    // Let's do manual projection for better control.
    
    ctx.restore(); // Reset transform
    
    // Manual 3D Projection
    // Camera settings
    let fov = 300;
    let camY = -200; // Camera height
    let camZ = 300; // Camera distance back
    let pitch = 0.8; // Tilt down
    
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, width, height);
    
    ctx.strokeStyle = 'rgba(122, 122, 142, 0.3)';
    ctx.lineWidth = 1;
    
    for (let y = 0; y < rows - 1; y++) {
        ctx.beginPath();
        // Calculate approximate depth for the row for fog effect
        // We use the middle column's depth
        let midX = Math.floor(cols / 2);
        let rowDepthZ = terrain[midX][y]; 
        // Actually, depth in 3D is mainly determined by 'y' index in the grid 
        // because we rotate around X axis.
        // Let's just use a fixed alpha or distance-based alpha per row.
        
        let alpha = map(y, 0, rows, 0.1, 0.5); // Fade out in distance (y=0 is far?)
        // Wait, loop goes 0 to rows. 
        // In project(): wy = (y * scale) - ...
        // y=0 is "top" of grid. y=rows is "bottom" (closer).
        // Standard perspective: things further away (smaller y index usually) should be dimmer?
        // Let's just use a nice constant or subtle gradient.
        ctx.strokeStyle = `rgba(232, 232, 237, ${0.3 + (y/rows)*0.3})`;

        for (let x = 0; x < cols; x++) {
            // Project point (x, y)
            let p1 = project(x, y, terrain[x][y]);
            
            if (p1) {
                if (x === 0) ctx.moveTo(p1.x, p1.y);
                else ctx.lineTo(p1.x, p1.y);
            }
        }
        ctx.stroke();

        // Draw cross-lines (verticals) roughly? 
        // Doing full grid (horizontal + vertical lines) is expensive (2x draw calls).
        // Let's stick to horizontal strips for the "Joy Division" look.

    }
    
    // Update Ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].time += 1;
        if (ripples[i].time > 100) {
            ripples.splice(i, 1);
        }
    }

    requestAnimationFrame(draw);
}

// 3D Projection Helper
function project(x, y, z) {
    // Center the grid in world space
    let wx = (x * scale) - (cols * scale) / 2;
    let wy = (y * scale) - (rows * scale) / 2; // This is actually "depth" (Z in world)
    let wz = z; // This is "up" (Y in world)
    
    // Coordinate system swap for "terrain" view:
    // Screen X = World X
    // Screen Y = World Z (depth) projected
    // Height = World Y
    
    // Let's map: 
    // Grid X -> World X
    // Grid Y -> World Z (Depth into screen)
    // Terrain Z -> World Y (Height)

    let worldX = wx;
    let worldY = -wz; // Negative because Y is down in canvas
    let worldZ = wy;  
    
    // Apply pitch rotation (rotate around X axis)
    // y' = y*cos(theta) - z*sin(theta)
    // z' = y*sin(theta) + z*cos(theta)
    let theta = 1.1; // roughly 60 degrees
    let ry = worldY * Math.cos(theta) - worldZ * Math.sin(theta);
    let rz = worldY * Math.sin(theta) + worldZ * Math.cos(theta);
    
    // Translate camera
    rz += 800; // Push back
    
    // Perspective projection
    let f = 600; // focal length
    if (rz <= 0) return null; // Behind camera
    
    let sx = (worldX * f) / rz + width / 2;
    let sy = (ry * f) / rz + height / 2;
    
    return { x: sx, y: sy };
}

function map(value, start1, stop1, start2, stop2) {
    return start2 + (stop2 - start2) * ((value - start1) / (stop1 - start1));
}

// Interaction
window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

window.addEventListener('click', (e) => {
    // Add a ripple at approximate location
    // Since projection is hard to reverse without a raycaster, 
    // we'll map screen X/Y to grid X/Y linearly based on center.
    // It's an approximation for effect.
    let relX = (e.clientX - width/2) / width;
    let relY = (e.clientY - height/2) / height;
    
    let gx = Math.floor(cols/2 + relX * cols);
    let gy = Math.floor(rows/2 + relY * rows * 2); // Factor to account for perspective foreshortening
    
    gx = Math.max(0, Math.min(cols-1, gx));
    gy = Math.max(0, Math.min(rows-1, gy));
    
    ripples.push({x: gx, y: gy, time: 0});
});

window.addEventListener('resize', setup);

setup();
draw();
