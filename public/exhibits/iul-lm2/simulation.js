export class Simulation {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.size = width * height;
        
        // Float32Arrays for heightmap
        this.heightMap = new Float32Array(this.size);
        this.tempMap = new Float32Array(this.size);
        
        // Erosion parameters
        this.erosionRate = 0.001; // How fast peaks wear down
        this.diffusionRate = 0.05; // Smoothing factor (sediment settling)
        
        // Initialize with some noise
        this.initNoise();
    }

    initNoise() {
        for (let i = 0; i < this.size; i++) {
            this.heightMap[i] = Math.random() * 0.1;
        }
    }

    getIndex(x, y) {
        // Clamp coordinates
        if (x < 0) x = 0;
        if (x >= this.width) x = this.width - 1;
        if (y < 0) y = 0;
        if (y >= this.height) y = this.height - 1;
        return y * this.width + x;
    }

    uplift(u, v, amount, radius) {
        // u, v are 0-1 normalized coordinates
        const cx = Math.floor(u * this.width);
        const cy = Math.floor(v * this.height);
        const r = Math.floor(radius * this.width);
        
        const rSq = r * r;

        for (let y = cy - r; y <= cy + r; y++) {
            for (let x = cx - r; x <= cx + r; x++) {
                if (x >= 0 && x < this.width && y >= 0 && y < this.height) {
                    const dx = x - cx;
                    const dy = y - cy;
                    const distSq = dx*dx + dy*dy;
                    
                    if (distSq < rSq) {
                        // Gaussian-ish curve
                        const falloff = Math.exp(-distSq / (rSq * 0.5));
                        const idx = y * this.width + x;
                        this.heightMap[idx] += amount * falloff;
                        // Cap height
                        if (this.heightMap[idx] > 1.0) this.heightMap[idx] = 1.0;
                    }
                }
            }
        }
    }

    update() {
        // 1. Erosion (simple decay)
        // 2. Diffusion (smoothing / sediment transport)
        
        // We use a temporary buffer for diffusion to avoid artifacts
        for (let i = 0; i < this.size; i++) {
            this.tempMap[i] = this.heightMap[i];
        }

        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const idx = y * this.width + x;
                
                // Simple thermal erosion:
                // If a neighbor is significantly lower, move some material there.
                // Or just average with neighbors (diffusion).
                
                let sum = 0;
                let count = 0;
                
                // 3x3 kernel
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const nx = x + dx;
                        const ny = y + dy;
                        
                        if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
                            const nIdx = ny * this.width + nx;
                            sum += this.tempMap[nIdx];
                            count++;
                        }
                    }
                }
                
                const avg = sum / count;
                const diff = avg - this.tempMap[idx];
                
                // Apply diffusion
                this.heightMap[idx] += diff * this.diffusionRate;
                
                // Apply global erosion (wind/rain decay)
                this.heightMap[idx] -= this.erosionRate * this.heightMap[idx]; // Decay proportional to height
                
                // Prevent negative height
                if (this.heightMap[idx] < 0) this.heightMap[idx] = 0;
            }
        }
    }

    getStats() {
        let max = 0;
        let avg = 0;
        for(let i=0; i<this.size; i++) {
            const h = this.heightMap[i];
            if (h > max) max = h;
            avg += h;
        }
        avg /= this.size;
        return { max, avg };
    }
}
