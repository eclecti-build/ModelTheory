document.addEventListener('DOMContentLoaded', () => {
    const svg = document.querySelector('#main-svg');
    const floraGroup = document.querySelector('#flora-group');
    const flowers = [];
    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let isMouseDown = false;
    let time = 0;

    // Color palettes
    const palettes = [
        ['#FF6B6B', '#4ECDC4', '#556270'],
        ['#FF9F1C', '#FFBF69', '#FFFFFF', '#CBF3F0', '#2EC4B6'],
        ['#F4E8C1', '#A0C1B8', '#709FB0', '#726A95', '#351F39'], // Darker purples but overall pastel
        ['#E63946', '#F1FAEE', '#A8DADC', '#457B9D', '#1D3557']
    ];

    function randomInt(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function randomColor(palette = 1) {
        const pal = palettes[palette % palettes.length];
        return pal[randomInt(0, pal.length - 1)];
    }

    class Flora {
        constructor(x, y) {
            this.x = x;
            this.y = y;
            this.baseX = x;
            this.baseY = y;
            this.height = randomInt(50, 200);
            this.swaySpeed = Math.random() * 0.05 + 0.01;
            this.swayOffset = Math.random() * Math.PI * 2;
            this.headSize = randomInt(5, 20);
            this.color = randomColor(randomInt(0, palettes.length - 1));
            this.stemColor = '#8FBC8F'; // DarkSeaGreen
            
            this.element = document.createElementNS("http://www.w3.org/2000/svg", "g");
            this.stem = document.createElementNS("http://www.w3.org/2000/svg", "path");
            this.stem.setAttribute("class", "flora-stem");
            this.stem.setAttribute("stroke", this.stemColor);
            this.stem.setAttribute("stroke-width", "2");

            this.head = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            this.head.setAttribute("class", "flora-head pulse");
            this.head.setAttribute("r", this.headSize);
            this.head.setAttribute("fill", this.color);
            this.head.setAttribute("cx", 0); // Relative to group transform
            this.head.setAttribute("cy", 0);

            this.element.appendChild(this.stem);
            this.element.appendChild(this.head);
            floraGroup.appendChild(this.element);

            this.currentSway = 0;
            this.targetSway = 0;
        }

        update() {
            // Sway logic based on mouse proximity and time
            const dx = mouseX - this.baseX;
            const dy = mouseY - (this.baseY - this.height); // Check proximity to flower head area
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            let influence = 0;
            if (dist < 200) {
                influence = (200 - dist) / 200;
                // Move away from mouse
                this.targetSway = (dx > 0 ? -1 : 1) * influence * 30;
            } else {
                this.targetSway = 0;
            }

            // Natural sway
            const naturalSway = Math.sin(time * this.swaySpeed + this.swayOffset) * 10;
            
            // Smoothly interpolate current sway
            this.currentSway += (this.targetSway + naturalSway - this.currentSway) * 0.1;

            // Calculate stem curve
            // Quadratic Bezier curve: M startX startY Q controlX controlY endX endY
            // Start at bottom (baseX, baseY)
            // Control point in middle, swayed slightly
            // End point at top, swayed fully
            
            const startX = this.baseX;
            const startY = this.baseY;
            const endX = this.baseX + this.currentSway;
            const endY = this.baseY - this.height;
            const controlX = this.baseX + this.currentSway * 0.5;
            const controlY = this.baseY - this.height * 0.5;

            const pathData = `M ${startX} ${startY} Q ${controlX} ${controlY} ${endX} ${endY}`;
            this.stem.setAttribute("d", pathData);

            // Move head to end of stem
            this.head.setAttribute("cx", endX);
            this.head.setAttribute("cy", endY);

            // Interactive color change on click proximity (handled in click listener globally, or per frame check)
            if (isMouseDown && dist < 50) {
                 this.head.setAttribute("fill", randomColor());
            }
        }
    }

    // Initialize some flowers
    function init() {
        // Create a garden at the bottom
        const density = window.innerWidth / 30; 
        for (let i = 0; i < density; i++) {
            const x = randomInt(0, window.innerWidth);
            const y = window.innerHeight; // Start from bottom edge
            flowers.push(new Flora(x, y));
        }
    }

    function animate() {
        time += 1;
        flowers.forEach(flower => flower.update());
        requestAnimationFrame(animate);
    }

    window.addEventListener('mousemove', (e) => {
        mouseX = e.clientX;
        mouseY = e.clientY;
    });

    window.addEventListener('mousedown', () => {
        isMouseDown = true;
    });

    window.addEventListener('mouseup', () => {
        isMouseDown = false;
    });

    window.addEventListener('resize', () => {
        // Optional: regenerate or adjust flowers on resize
        // For simplicity, we just keep existing ones, maybe add more if width increases?
    });

    // Add new flower on click
    window.addEventListener('click', (e) => {
        // Add a flower where clicked, growing up from bottom?
        // Or maybe just a floating spore?
        // Let's add a flower at the x position, rooted at bottom
        flowers.push(new Flora(e.clientX, window.innerHeight));
    });

    init();
    animate();
});
