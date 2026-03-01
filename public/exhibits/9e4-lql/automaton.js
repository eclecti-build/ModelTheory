export class Automaton {
    constructor(width, height) {
        this.resize(width, height);
    }

    resize(width, height) {
        this.scale = 4;
        this.width = Math.floor(width / this.scale);
        this.height = Math.floor(height / this.scale);
        
        this.gridA = new Float32Array(this.width * this.height);
        this.gridB = new Float32Array(this.width * this.height);
        this.nextA = new Float32Array(this.width * this.height);
        this.nextB = new Float32Array(this.width * this.height);

        // Fill with A=1, B=0
        for (let i = 0; i < this.width * this.height; i++) {
            this.gridA[i] = 1.0;
            this.gridB[i] = 0.0;
        }

        // Seed
        this.seed(this.width / 2, this.height / 2);
    }

    seed(x, y) {
        const r = 5;
        for (let i = -r; i <= r; i++) {
            for (let j = -r; j <= r; j++) {
                const cx = Math.floor(x + i);
                const cy = Math.floor(y + j);
                if (cx >= 0 && cx < this.width && cy >= 0 && cy < this.height) {
                    this.gridB[cy * this.width + cx] = 1.0;
                }
            }
        }
    }

    interact(x, y) {
        this.seed(x / this.scale, y / this.scale);
    }

    update() {
        const dA = 1.0;
        const dB = 0.5;
        const feed = 0.055;
        const k = 0.062;

        for (let x = 1; x < this.width - 1; x++) {
            for (let y = 1; y < this.height - 1; y++) {
                const i = y * this.width + x;
                const a = this.gridA[i];
                const b = this.gridB[i];

                let lapA = 0;
                let lapB = 0;

                // Convolution 3x3
                //  0.05  0.2  0.05
                //  0.2  -1    0.2
                //  0.05  0.2  0.05

                lapA += this.gridA[i] * -1;
                lapA += this.gridA[i - 1] * 0.2;
                lapA += this.gridA[i + 1] * 0.2;
                lapA += this.gridA[i - this.width] * 0.2;
                lapA += this.gridA[i + this.width] * 0.2;
                lapA += this.gridA[i - 1 - this.width] * 0.05;
                lapA += this.gridA[i + 1 - this.width] * 0.05;
                lapA += this.gridA[i - 1 + this.width] * 0.05;
                lapA += this.gridA[i + 1 + this.width] * 0.05;

                lapB += this.gridB[i] * -1;
                lapB += this.gridB[i - 1] * 0.2;
                lapB += this.gridB[i + 1] * 0.2;
                lapB += this.gridB[i - this.width] * 0.2;
                lapB += this.gridB[i + this.width] * 0.2;
                lapB += this.gridB[i - 1 - this.width] * 0.05;
                lapB += this.gridB[i + 1 - this.width] * 0.05;
                lapB += this.gridB[i - 1 + this.width] * 0.05;
                lapB += this.gridB[i + 1 + this.width] * 0.05;

                const abb = a * b * b;
                
                let nextA = a + (dA * lapA - abb + feed * (1 - a));
                let nextB = b + (dB * lapB + abb - (k + feed) * b);

                // Constrain
                this.nextA[i] = Math.max(0, Math.min(1, nextA));
                this.nextB[i] = Math.max(0, Math.min(1, nextB));
            }
        }

        // Swap
        let tempA = this.gridA;
        this.gridA = this.nextA;
        this.nextA = tempA;

        let tempB = this.gridB;
        this.gridB = this.nextB;
        this.nextB = tempB;
    }

    draw(ctx) {
        // We draw to an offscreen canvas or imagedata then scale up via CSS or drawImage
        // But putImageData is pixel-perfect.
        
        // Creating a smaller ImageData and putting it might be faster if we scale with CSS
        // But for now let's fill the buffer manually for the scaled view or just draw rectangles?
        // Rectangles are slow.
        // Let's create an ImageData for the simulation size, put it on a temp canvas, and drawImage scaled up.
        
        if (!this.imageData || this.imageData.width !== this.width || this.imageData.height !== this.height) {
            this.imageData = new ImageData(this.width, this.height);
        }
        
        const data = this.imageData.data;

        for (let i = 0; i < this.width * this.height; i++) {
            const a = this.gridA[i];
            const b = this.gridB[i];
            const val = Math.floor((a - b) * 255);
            
            // Nice color palette: dark background, neon trails
            // a=1, b=0 -> black/dark
            // b>0 -> color
            
            const r = Math.floor(b * 255 * 3);
            const g = Math.floor(b * 255 * 1.5);
            const blue = Math.floor(b * 255 * 5);

            data[i * 4] = r;
            data[i * 4 + 1] = g;
            data[i * 4 + 2] = blue;
            data[i * 4 + 3] = 255;
        }

        // Create a temp canvas if not exists
        if (!this.tempCanvas) {
            this.tempCanvas = document.createElement('canvas');
        }
        this.tempCanvas.width = this.width;
        this.tempCanvas.height = this.height;
        const tempCtx = this.tempCanvas.getContext('2d');
        tempCtx.putImageData(this.imageData, 0, 0);

        // Draw scaled
        ctx.imageSmoothingEnabled = false; // Pixelated look
        ctx.drawImage(this.tempCanvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
    }
}
