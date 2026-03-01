const container = document.getElementById('canvas-container');
const svgNS = "http://www.w3.org/2000/svg";

let svg;
let cells = [];
let time = 0;
let mouseX = -1000;
let mouseY = -1000;
let animationId;

// Configuration
const HEX_SIZE = 30; // Radius of circumcircle
const GAP = 2; 
const HOVER_RADIUS = 250; 

function getHexPoints(radius) {
    const points = [];
    for (let i = 0; i < 6; i++) {
        // Pointy-topped hexagon
        const angle_deg = 60 * i - 30;
        const angle_rad = Math.PI / 180 * angle_deg;
        points.push(`${radius * Math.cos(angle_rad)},${radius * Math.sin(angle_rad)}`);
    }
    return points.join(" ");
}

function createSVG() {
    svg = document.createElementNS(svgNS, "svg");
    svg.classList.add("hex-grid");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    container.appendChild(svg);
    generateGrid();
}

function generateGrid() {
    if (animationId) cancelAnimationFrame(animationId);
    
    // Clear existing
    while (svg.firstChild) {
        svg.removeChild(svg.firstChild);
    }
    cells = [];

    const width = window.innerWidth;
    const height = window.innerHeight;

    // Pointy-top hex dimensions
    const hexWidth = Math.sqrt(3) * HEX_SIZE;
    const hexHeight = 2 * HEX_SIZE;
    
    const colDist = hexWidth + GAP; 
    const rowDist = hexHeight * 0.75 + GAP;

    const cols = Math.ceil(width / colDist) + 2;
    const rows = Math.ceil(height / rowDist) + 2;

    const startX = -hexWidth; 
    const startY = -hexHeight;

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            let cx = startX + c * colDist;
            let cy = startY + r * rowDist;
            
            // Offset odd rows
            if (r % 2 !== 0) {
                cx += colDist / 2;
            }

            const polygon = document.createElementNS(svgNS, "polygon");
            polygon.setAttribute("points", getHexPoints(HEX_SIZE - 2)); 
            polygon.classList.add("hex-cell");
            
            // Random phase for wave
            const phase = (cx * 0.005) + (cy * 0.005);
            
            svg.appendChild(polygon);
            
            cells.push({
                element: polygon,
                cx,
                cy,
                baseX: cx,
                baseY: cy,
                phase
            });
        }
    }
    
    animate();
}

function animate() {
    time += 0.03;
    
    cells.forEach(cell => {
        // Calculate distance to mouse
        const dx = mouseX - cell.cx;
        const dy = mouseY - cell.cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        // Base wave animation (breathing)
        const wave = Math.sin(time + cell.phase);
        
        // Interaction logic
        let scale = 0.8 + (wave * 0.1); 
        let rotate = wave * 5;
        let hue = 200 + (wave * 20); // Base teal/blue oscillation
        let sat = 60;
        let light = 80;
        
        if (dist < HOVER_RADIUS) {
            const force = (HOVER_RADIUS - dist) / HOVER_RADIUS; // 0 to 1
            
            // Ripple effect: push away from mouse slightly? No, let's rotate and scale up
            scale += force * 0.5;
            rotate += force * 45;
            hue += force * 60; // Shift to purple/pink
            sat += force * 20;
            light -= force * 10; // Darker for contrast
        }
        
        // Update SVG transform
        // Order: translate to position -> rotate -> scale
        // In SVG transform string, operations apply right-to-left mathematically, 
        // but here it's purely declarative order.
        // We want: translate(cx, cy) then rotate(deg) then scale(s)
        cell.element.setAttribute("transform", 
            `translate(${cell.cx}, ${cell.cy}) rotate(${rotate}) scale(${scale})`);
            
        cell.element.style.fill = `hsl(${hue}, ${sat}%, ${light}%)`;
    });
    
    animationId = requestAnimationFrame(animate);
}

window.addEventListener('resize', () => {
    generateGrid();
});

window.addEventListener('mousemove', (e) => {
    const rect = container.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
});

// Start
createSVG();
