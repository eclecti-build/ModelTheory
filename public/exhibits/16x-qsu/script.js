// Configuration
const canvas = document.getElementById('bloom-canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let isMouseDown = false;
let mouseX = 0;
let mouseY = 0;

// Character sets
const charSets = {
    english: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
    greek: "ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρστυφχψω",
    cyrillic: "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя",
    hiragana: "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん",
    runes: "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ",
    numbers: "0123456789",
    math: "∑∏∫√∞≈≠≤≥±"
};

const palettes = [
    ['#FF5733', '#C70039', '#900C3F', '#581845'], // Fiery Red
    ['#DAF7A6', '#FFC300', '#FF5733', '#C70039'], // Citrus
    ['#2ECC71', '#27AE60', '#16A085', '#1ABC9C'], // Forest Green
    ['#3498DB', '#2980B9', '#8E44AD', '#9B59B6'], // Deep Purple/Blue
    ['#F1C40F', '#F39C12', '#D35400', '#E67E22'], // Autumn
    ['#E0F2F1', '#B2DFDB', '#80CBC4', '#4DB6AC'], // Icy
    ['#F8BBD0', '#F48FB1', '#F06292', '#E91E63']  // Pink
];

class Stem {
    constructor(x, y, palette) {
        this.x = x;
        this.y = y;
        this.angle = -Math.PI / 2 + (Math.random() * Math.PI / 2 - Math.PI / 4); // Generally upwards
        this.segments = [];
        this.maxSegments = Math.floor(Math.random() * 20 + 10);
        this.growthSpeed = Math.floor(Math.random() * 5 + 3); // Frames per segment
        this.growthTimer = 0;
        this.palette = palette;
        this.color = palette[Math.floor(Math.random() * palette.length)];
        this.alive = true;
        this.wiggleOffset = Math.random() * 100;
        this.wiltTimer = 0;
        
        // Pick a language
        const languages = Object.keys(charSets);
        this.language = languages[Math.floor(Math.random() * languages.length)];
        this.chars = charSets[this.language];
        
        // Initial segment
        this.segments.push({
            x: this.x,
            y: this.y,
            char: this.getRandomChar(),
            angle: this.angle,
            size: 24,
            alpha: 1.0
        });
    }

    getRandomChar() {
        return this.chars.charAt(Math.floor(Math.random() * this.chars.length));
    }

    update() {
        if (!this.alive) return;

        // Growth logic
        if (this.segments.length < this.maxSegments) {
            this.growthTimer++;
            if (this.growthTimer >= this.growthSpeed) {
                this.growthTimer = 0;
                this.grow();
            }
        } else {
            // Fully grown, start wilting eventually
            this.wiltTimer++;
            if (this.wiltTimer > 200) { // Stay alive for 200 frames after growth
                this.alive = false; // Mark for cleanup
            }
        }
    }

    grow() {
        const lastSegment = this.segments[this.segments.length - 1];
        
        // Organic movement
        const time = Date.now() * 0.002;
        const wiggle = Math.sin(time + this.wiggleOffset) * 0.3;
        const randomCurve = (Math.random() - 0.5) * 0.5;
        
        const newAngle = lastSegment.angle + wiggle + randomCurve;
        
        // Tapering size
        const progress = this.segments.length / this.maxSegments;
        const newSize = Math.max(10, 24 * (1 - progress * 0.5)); // Taper down to 50%
        const segmentLength = newSize * 0.8; 
        
        const newX = lastSegment.x + Math.cos(newAngle) * segmentLength;
        const newY = lastSegment.y + Math.sin(newAngle) * segmentLength;
        
        this.segments.push({
            x: newX,
            y: newY,
            char: this.getRandomChar(),
            angle: newAngle,
            size: newSize,
            alpha: 1.0
        });
    }

    draw(ctx) {
        // Draw connections
        ctx.beginPath();
        if (this.segments.length > 1) {
            ctx.moveTo(this.segments[0].x, this.segments[0].y);
            for (let i = 1; i < this.segments.length; i++) {
                ctx.lineTo(this.segments[i].x, this.segments[i].y);
            }
        }
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 1;
        ctx.globalAlpha = this.alive ? 0.3 : 0.1;
        ctx.stroke();

        // Draw characters
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = this.color;

        this.segments.forEach((seg, index) => {
            // Fade logic
            let alpha = seg.alpha;
            if (!this.alive) {
                 // Fade out when dead
                 seg.alpha -= 0.02;
                 if (seg.alpha < 0) seg.alpha = 0;
                 alpha = seg.alpha;
            }

            if (alpha <= 0) return;

            ctx.globalAlpha = alpha;
            ctx.font = `${seg.size}px "Space Mono", monospace`;

            ctx.save();
            ctx.translate(seg.x, seg.y);
            ctx.rotate(seg.angle + Math.PI / 2); 
            ctx.fillText(seg.char, 0, 0);
            ctx.restore();
        });
    }
}

class Seed {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.stems = [];
        this.palette = palettes[Math.floor(Math.random() * palettes.length)];
        this.stemCount = Math.floor(Math.random() * 3) + 2; 

        for (let i = 0; i < this.stemCount; i++) {
            this.stems.push(new Stem(this.x, this.y, this.palette));
        }
    }

    update() {
        this.stems.forEach(stem => stem.update());
        // Remove completely faded stems
        this.stems = this.stems.filter(stem => {
             // Keep if alive OR if it still has visible segments
             if (stem.alive) return true;
             // If dead, check if any segment is still visible
             return stem.segments.some(s => s.alpha > 0);
        });
    }

    draw(ctx) {
        this.stems.forEach(stem => stem.draw(ctx));
    }

    get isDead() {
        return this.stems.length === 0;
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function init() {
    resize();
    window.addEventListener('resize', resize);

    canvas.addEventListener('mousedown', (e) => {
        isMouseDown = true;
        spawnSeed(e.clientX, e.clientY);
    });

    canvas.addEventListener('mousemove', (e) => {
        mouseX = e.clientX;
        mouseY = e.clientY;
        if (isMouseDown) {
            if (Math.random() > 0.85) { // Throttled spawn
                spawnSeed(mouseX, mouseY);
            }
        }
    });

    canvas.addEventListener('mouseup', () => {
        isMouseDown = false;
    });
    
    // Auto-spawn a few for demo
    spawnSeed(width / 2, height * 0.8);

    loop();
}

function spawnSeed(x, y) {
    particles.push(new Seed(x, y));
    if (particles.length > 20) {
        // Kill oldest immediately to maintain performance? 
        // Or just let them fade naturally. 
        // Let's cap hard at 30.
        if (particles.length > 30) particles.shift();
    }
}

function loop() {
    // Clear canvas completely each frame to avoid additive alpha mess if we want crisp text
    // OR use the trail effect.
    // Let's try trail effect.
    ctx.fillStyle = 'rgba(5, 5, 5, 0.2)'; 
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => p.update());
    particles.forEach(p => p.draw(ctx));
    
    // Cleanup dead seeds
    particles = particles.filter(p => !p.isDead);

    requestAnimationFrame(loop);
}

// Start
init();
