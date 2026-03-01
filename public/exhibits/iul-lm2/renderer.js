export class Renderer {
    constructor(canvas, sim) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.sim = sim;
        this.resize();
        
        // Color palette (Dark to Light)
        this.colors = [
            '#050505', // Deepest
            '#1e293b',
            '#334155',
            '#475569',
            '#64748b',
            '#94a3b8',
            '#cbd5e1',
            '#e2e8f0',
            '#f8fafc'  // Peak
        ];
    }

    resize() {
        this.width = this.canvas.width = window.innerWidth;
        this.height = this.canvas.height = window.innerHeight;
    }

    draw() {
        const { width, height } = this.canvas;
        const { width: gridW, height: gridH, heightMap } = this.sim;
        
        // Resize buffer if needed (nearest neighbor scaling)
        // Actually, let's draw directly to a small canvas and let CSS scale it up?
        // No, canvas is full screen. We need to fill it.
        
        // Fast approach: Draw to offscreen canvas of grid size, then drawImage scaled up.
        if (!this.offscreen) {
            this.offscreen = document.createElement('canvas');
            this.offscreen.width = gridW;
            this.offscreen.height = gridH;
            this.offCtx = this.offscreen.getContext('2d');
            this.imgData = this.offCtx.createImageData(gridW, gridH);
        }
        
        const data = this.imgData.data;
        
        for (let i = 0; i < gridW * gridH; i++) {
            const h = heightMap[i];
            
            // Map height to color (Grayscale for now, or simple gradient)
            // 0.0 -> Black
            // 1.0 -> White
            
            const val = Math.floor(Math.max(0, Math.min(1, h)) * 255);
            
            // RGBA
            data[i * 4] = val;     // R
            data[i * 4 + 1] = val; // G
            data[i * 4 + 2] = val; // B
            data[i * 4 + 3] = 255; // Alpha
        }
        
        this.offCtx.putImageData(this.imgData, 0, 0);
        
        // Draw scaled up to main canvas
        this.ctx.imageSmoothingEnabled = false; // Pixelated look
        this.ctx.drawImage(this.offscreen, 0, 0, width, height);
    }
}
