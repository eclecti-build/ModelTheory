// Gray-Scott Reaction-Diffusion Simulation Worker

let width, height;
let gridA, gridB;
let nextA, nextB;
let params = {
    DA: 1.0,
    DB: 0.5,
    f: 0.055,
    k: 0.062,
    speed: 5
};

function init(w, h) {
    width = w;
    height = h;
    const size = width * height;
    gridA = new Float32Array(size).fill(1.0);
    gridB = new Float32Array(size).fill(0.0);
    nextA = new Float32Array(size).fill(1.0);
    nextB = new Float32Array(size).fill(0.0);

    // Seed with random noise in center to start reaction
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);
    const radius = Math.floor(Math.min(width, height) / 8); 

    for (let y = centerY - radius; y < centerY + radius; y++) {
        for (let x = centerX - radius; x < centerX + radius; x++) {
            const i = y * width + x;
            if (i >= 0 && i < size) {
                // Circular seed
                if (Math.hypot(x - centerX, y - centerY) < radius) {
                    gridB[i] = 1.0; 
                }
            }
        }
    }
}

function update() {
    // Run multiple steps per frame for speed
    const steps = params.speed * 2; 
    
    for (let s = 0; s < steps; s++) {
        for (let x = 1; x < width - 1; x++) {
            for (let y = 1; y < height - 1; y++) {
                const i = x + y * width;
                
                const a = gridA[i];
                const b = gridB[i];
                
                // Laplacian using simple 5-point stencil (faster)
                // Center -4, neighbors 1
                // Standard GS uses: 0.2 center, 0.05 diag? No, typically simpler.
                // Let's stick to the 3x3 convolution for stability.
                
                // Neighbor indices
                const i_u = i - width;
                const i_d = i + width;
                const i_l = i - 1;
                const i_r = i + 1;
                
                const i_ul = i_u - 1;
                const i_ur = i_u + 1;
                const i_dl = i_d - 1;
                const i_dr = i_d + 1;

                // Sum neighbors
                const sumA = 
                    gridA[i_u] * 0.2 + gridA[i_d] * 0.2 + gridA[i_l] * 0.2 + gridA[i_r] * 0.2 +
                    gridA[i_ul] * 0.05 + gridA[i_ur] * 0.05 + gridA[i_dl] * 0.05 + gridA[i_dr] * 0.05;
                
                const sumB = 
                    gridB[i_u] * 0.2 + gridB[i_d] * 0.2 + gridB[i_l] * 0.2 + gridB[i_r] * 0.2 +
                    gridB[i_ul] * 0.05 + gridB[i_ur] * 0.05 + gridB[i_dl] * 0.05 + gridB[i_dr] * 0.05;

                const lapA = sumA - a; // Center weight is -1 implicitly because sum weights add to 1
                const lapB = sumB - b;

                // Reaction-Diffusion logic
                const abb = a * b * b;
                
                nextA[i] = a + (params.DA * lapA - abb + params.f * (1 - a));
                nextB[i] = b + (params.DB * lapB + abb - (params.k + params.f) * b);
                
                // Clamp
                if (nextA[i] < 0) nextA[i] = 0;
                else if (nextA[i] > 1) nextA[i] = 1;
                
                if (nextB[i] < 0) nextB[i] = 0;
                else if (nextB[i] > 1) nextB[i] = 1;
            }
        }
        
        // Swap buffers
        let temp = gridA;
        gridA = nextA;
        nextA = temp;
        
        temp = gridB;
        gridB = nextB;
        nextB = temp;
    }
}

function render() {
    const buffer = new Uint8ClampedArray(width * height * 4);
    let avgB = 0;
    
    // Precompute color map? No, just calculate on the fly for simplicity
    
    for (let i = 0; i < width * height; i++) {
        const b = gridB[i];
        
        // Map B concentration to color
        // B usually is 0 to 0.4
        
        const val = Math.floor(b * 255);
        
        // Electric Blue/Purple gradient
        // Low B -> Dark
        // High B -> Bright
        
        // R: 0 -> 100 -> 255
        // G: 0 -> 50 -> 200
        // B: 50 -> 200 -> 255
        
        const r = Math.min(255, b * 600);
        const g = Math.min(255, b * 300); 
        const bl = Math.min(255, b * 800 + 20);

        buffer[i * 4 + 0] = r;
        buffer[i * 4 + 1] = g;
        buffer[i * 4 + 2] = bl;
        buffer[i * 4 + 3] = 255; 
        
        avgB += b;
    }
    
    avgB /= (width * height);
    
    self.postMessage({ 
        buffer: buffer.buffer, 
        width, 
        height,
        stats: { avgB }
    }, [buffer.buffer]);
}

self.onmessage = function(e) {
    const data = e.data;
    
    if (data.type === 'start') {
        // ...
    } else if (data.type === 'resize') {
        init(data.width, data.height);
        render(); 
    } else if (data.type === 'tick') {
        update();
        render();
    } else if (data.type === 'params') {
        // Interpolate f and k based on complexity slider (1-10)
        // 1: Spots (f=0.035, k=0.065) -> Stable
        // 10: Chaos (f=0.02, k=0.05) -> Fast moving
        
        const t = (data.complexity - 1) / 9; 
        
        params.f = 0.055 - (t * 0.035); 
        params.k = 0.062 - (t * 0.012); 
    } else if (data.type === 'speed') {
        params.speed = data.speed;
    }
};
