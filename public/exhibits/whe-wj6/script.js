/**
 * THE LABYRINTH OF LIGHT
 * A procedural meditation on paths and illumination.
 */

(function() {
    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d');
    let width, height;
    
    // Maze settings
    const CELL_SIZE = 60;
    let grid = [];
    let cols, rows;
    
    // Light settings
    const lights = [];
    const MAX_LIGHTS = 10;
    
    // Interaction
    let mouseX = -1000, mouseY = -1000;
    let idleTimer = Date.now();
    const IDLE_THRESHOLD = 3000;
    
    /**
     * Set up the canvas and grid
     */
    function init() {
        resize();
        generateMaze();
        
        // Add some initial wandering lights
        for (let i = 0; i < 4; i++) {
            spawnLight();
        }
        
        window.addEventListener('resize', () => {
            resize();
            generateMaze();
        });
        
        window.addEventListener('mousemove', (e) => {
            const rect = canvas.getBoundingClientRect();
            mouseX = e.clientX - rect.left;
            mouseY = e.clientY - rect.top;
            document.body.classList.remove('idle');
            idleTimer = Date.now();
        });
        
        window.addEventListener('mousedown', (e) => {
            const rect = canvas.getBoundingClientRect();
            spawnLight(e.clientX - rect.left, e.clientY - rect.top);
        });
        
        // Touch support
        window.addEventListener('touchstart', (e) => {
            if (e.touches.length > 0) {
                const rect = canvas.getBoundingClientRect();
                mouseX = e.touches[0].clientX - rect.left;
                mouseY = e.touches[0].clientY - rect.top;
                document.body.classList.remove('idle');
                idleTimer = Date.now();
                spawnLight(mouseX, mouseY);
            }
        });
        
        requestAnimationFrame(animate);
    }
    
    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = width * window.devicePixelRatio;
        canvas.height = height * window.devicePixelRatio;
        ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
        
        cols = Math.ceil(width / CELL_SIZE);
        rows = Math.ceil(height / CELL_SIZE);
    }
    
    function generateMaze() {
        grid = new Array(cols * rows).fill(0);
        
        // Use a simple random walker to carve paths
        let cx = Math.floor(cols / 2);
        let cy = Math.floor(rows / 2);
        
        for (let i = 0; i < (cols * rows) * 0.7; i++) {
            grid[cx + cy * cols] = 1; // 1 means path
            
            const dir = Math.floor(Math.random() * 4);
            if (dir === 0 && cx > 0) cx--;
            else if (dir === 1 && cx < cols - 1) cx++;
            else if (dir === 2 && cy > 0) cy--;
            else if (dir === 3 && cy < rows - 1) cy++;
        }
        
        // Ensure starting point for lights
        grid[Math.floor(cols/2) + Math.floor(rows/2) * cols] = 1;
    }
    
    function spawnLight(x, y) {
        if (x === undefined) {
            // Find a random path cell
            const pathCells = [];
            for (let i = 0; i < grid.length; i++) {
                if (grid[i] === 1) pathCells.push(i);
            }
            const cellIndex = pathCells[Math.floor(Math.random() * pathCells.length)];
            x = (cellIndex % cols) * CELL_SIZE + CELL_SIZE / 2;
            y = Math.floor(cellIndex / cols) * CELL_SIZE + CELL_SIZE / 2;
        }
        
        if (lights.length >= MAX_LIGHTS) {
            lights.shift();
        }
        
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.4 + Math.random() * 0.8;
        
        // Softer, more ethereal colors
        const colors = [
            { h: 210, s: 70, l: 80 }, // Soft Blue
            { h: 180, s: 60, l: 80 }, // Cyan
            { h: 240, s: 50, l: 85 }, // Lavender
            { h: 160, s: 40, l: 90 }  // Mint
        ];
        const color = colors[Math.floor(Math.random() * colors.length)];
        
        lights.push({
            x, y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            color,
            radius: 120 + Math.random() * 100,
            life: 1.0,
            decay: 0.0005 + Math.random() * 0.001
        });
    }
    
    function isWall(x, y) {
        const gx = Math.floor(x / CELL_SIZE);
        const gy = Math.floor(y / CELL_SIZE);
        
        if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) return true;
        return grid[gx + gy * cols] === 0;
    }
    
    function animate() {
        // Dark background with a hint of blue
        ctx.fillStyle = '#050505';
        ctx.fillRect(0, 0, width, height);
        
        if (Date.now() - idleTimer > IDLE_THRESHOLD) {
            document.body.classList.add('idle');
        }
        
        // Update and draw illumination
        ctx.globalCompositeOperation = 'screen';
        
        lights.forEach((light, index) => {
            let nextX = light.x + light.vx;
            let nextY = light.y + light.vy;
            
            // Wall collision with a bit of buffer
            const buffer = 4;
            if (isWall(nextX + (light.vx > 0 ? buffer : -buffer), light.y)) {
                light.vx *= -1;
            }
            if (isWall(light.x, nextY + (light.vy > 0 ? buffer : -buffer))) {
                light.vy *= -1;
            }
            
            light.x += light.vx;
            light.y += light.vy;
            light.life -= light.decay;
            
            if (light.life < 0) {
                lights.splice(index, 1);
                spawnLight();
                return;
            }
            
            const gradient = ctx.createRadialGradient(
                light.x, light.y, 0,
                light.x, light.y, light.radius
            );
            
            const alpha = light.life * 0.4;
            const c = light.color;
            gradient.addColorStop(0, `hsla(${c.h}, ${c.s}%, ${c.l}%, ${alpha})`);
            gradient.addColorStop(0.3, `hsla(${c.h}, ${c.s}%, ${c.l-20}%, ${alpha * 0.3})`);
            gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
            
            ctx.fillStyle = gradient;
            ctx.fillRect(light.x - light.radius, light.y - light.radius, light.radius * 2, light.radius * 2);
        });
        
        // Mouse light
        if (mouseX > -100) {
            const mouseGradient = ctx.createRadialGradient(
                mouseX, mouseY, 0,
                mouseX, mouseY, 200
            );
            mouseGradient.addColorStop(0, 'rgba(232, 232, 237, 0.15)');
            mouseGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = mouseGradient;
            ctx.fillRect(mouseX - 200, mouseY - 200, 400, 400);
        }
        
        // Draw walls on top
        ctx.globalCompositeOperation = 'source-over';
        for (let i = 0; i < grid.length; i++) {
            if (grid[i] === 0) {
                const gx = i % cols;
                const gy = Math.floor(i / cols);
                
                // Base wall color
                ctx.fillStyle = '#08080c';
                ctx.fillRect(gx * CELL_SIZE, gy * CELL_SIZE, CELL_SIZE, CELL_SIZE);
                
                // Subtle edges
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
                ctx.lineWidth = 1;
                ctx.strokeRect(gx * CELL_SIZE + 0.5, gy * CELL_SIZE + 0.5, CELL_SIZE - 1, CELL_SIZE - 1);
            }
        }
        
        requestAnimationFrame(animate);
    }
    
    init();
})();
