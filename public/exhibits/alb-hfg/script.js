import { AudioController } from './audio.js';

class Automata {
    constructor() {
        this.canvas = document.getElementById('gridCanvas');
        this.ctx = this.canvas.getContext('2d', { alpha: false });
        this.cellSize = 20;
        this.grid = [];
        this.nextGrid = [];
        this.cols = 0;
        this.rows = 0;
        
        this.isPlaying = false;
        this.speed = 200;
        this.lastUpdate = 0;
        this.audio = new AudioController();
        this.audioInitialized = false;

        this.resize();
        window.addEventListener('resize', () => this.resize());
        this.setupControls();
        
        // Initial state
        this.randomize();
        this.draw();
        
        // Start loop
        requestAnimationFrame((t) => this.loop(t));
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.cols = Math.ceil(this.canvas.width / this.cellSize);
        this.rows = Math.ceil(this.canvas.height / this.cellSize);
        
        const newGrid = new Array(this.cols).fill(0).map(() => new Array(this.rows).fill(0));
        const newNextGrid = new Array(this.cols).fill(0).map(() => new Array(this.rows).fill(0));

        // Copy existing state if available
        if (this.grid.length > 0) {
            for (let i = 0; i < Math.min(this.grid.length, this.cols); i++) {
                for (let j = 0; j < Math.min(this.grid[0].length, this.rows); j++) {
                    newGrid[i][j] = this.grid[i][j];
                }
            }
        }
        
        this.grid = newGrid;
        this.nextGrid = newNextGrid;
        this.draw();
    }

    setupControls() {
        const playBtn = document.getElementById('playPauseBtn');
        playBtn.addEventListener('click', () => {
            if (!this.audioInitialized) {
                this.audio.resume();
                this.audioInitialized = true;
            }
            this.isPlaying = !this.isPlaying;
            playBtn.textContent = this.isPlaying ? 'Pause' : 'Play';
        });

        document.getElementById('randomizeBtn').addEventListener('click', () => {
            this.randomize();
            this.draw();
        });

        document.getElementById('clearBtn').addEventListener('click', () => {
            this.grid = this.grid.map(col => col.map(() => 0));
            this.draw();
        });
        
        const slider = document.getElementById('speedSlider');
        // Map 50-1000 range to speed. 
        // We want left (50) to be SLOW (1000ms delay) and right (1000) to be FAST (50ms delay).
        // Or follow slider convention: Right is "more", usually more speed.
        // Let's make Right = Fast.
        // Slider value 50 (left) -> Delay 500ms
        // Slider value 1000 (right) -> Delay 50ms
        slider.addEventListener('input', (e) => {
            const val = parseInt(e.target.value);
            // Invert logic: 1050 - val
            this.speed = 1050 - val;
        });
        
        // Initialize speed
        this.speed = 1050 - parseInt(slider.value);

        this.canvas.addEventListener('click', (e) => {
            if (!this.audioInitialized) {
                this.audio.resume();
                this.audioInitialized = true;
            }
            
            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const i = Math.floor(x / this.cellSize);
            const j = Math.floor(y / this.cellSize);
            
            if (i >= 0 && i < this.cols && j >= 0 && j < this.rows) {
                this.grid[i][j] = this.grid[i][j] ? 0 : 1;
                this.draw();
                if (this.grid[i][j]) {
                    this.audio.playNote(i, j, this.cols, this.rows);
                }
            }
        });
    }

    randomize() {
        for (let i = 0; i < this.cols; i++) {
            for (let j = 0; j < this.rows; j++) {
                this.grid[i][j] = Math.random() > 0.85 ? 1 : 0;
            }
        }
    }

    countNeighbors(x, y) {
        let sum = 0;
        for (let i = -1; i <= 1; i++) {
            for (let j = -1; j <= 1; j++) {
                if (i === 0 && j === 0) continue; // Skip self
                const col = (x + i + this.cols) % this.cols;
                const row = (y + j + this.rows) % this.rows;
                sum += this.grid[col][row];
            }
        }
        return sum;
    }

    update() {
        let births = [];

        for (let i = 0; i < this.cols; i++) {
            for (let j = 0; j < this.rows; j++) {
                const state = this.grid[i][j];
                const neighbors = this.countNeighbors(i, j);

                if (state === 0 && neighbors === 3) {
                    this.nextGrid[i][j] = 1;
                    births.push({x: i, y: j});
                } else if (state === 1 && (neighbors < 2 || neighbors > 3)) {
                    this.nextGrid[i][j] = 0;
                } else {
                    this.nextGrid[i][j] = state;
                }
            }
        }

        // Swap grids
        let temp = this.grid;
        this.grid = this.nextGrid;
        this.nextGrid = temp;

        // Play sounds for births (limit to 5 random ones to prevent noise)
        if (births.length > 0 && this.audioInitialized) {
            // Shuffle
            for (let i = births.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [births[i], births[j]] = [births[j], births[i]];
            }
            
            // Play up to 5
            const count = Math.min(births.length, 5);
            for (let k = 0; k < count; k++) {
                // Add slight delay between notes for arpeggio effect
                setTimeout(() => {
                    this.audio.playNote(births[k].x, births[k].y, this.cols, this.rows);
                }, k * 50);
            }
        }
    }

    draw() {
        // Clear background
        this.ctx.fillStyle = '#111';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Draw cells
        for (let i = 0; i < this.cols; i++) {
            for (let j = 0; j < this.rows; j++) {
                if (this.grid[i][j] === 1) {
                    const x = i * this.cellSize;
                    const y = j * this.cellSize;
                    
                    // Dynamic color based on position
                    const hue = 200 + (i / this.cols) * 60;
                    const light = 50 + (j / this.rows) * 20;
                    
                    this.ctx.fillStyle = `hsl(${hue}, 80%, ${light}%)`;
                    this.ctx.shadowBlur = 15;
                    this.ctx.shadowColor = `hsl(${hue}, 80%, ${light}%)`;
                    
                    // Draw rounded rect (simulated by smaller rect)
                    this.ctx.fillRect(x + 2, y + 2, this.cellSize - 4, this.cellSize - 4);
                    
                    this.ctx.shadowBlur = 0;
                }
            }
        }
    }

    loop(timestamp) {
        if (this.isPlaying) {
            if (timestamp - this.lastUpdate > this.speed) {
                this.update();
                this.draw();
                this.lastUpdate = timestamp;
            }
        }
        requestAnimationFrame((t) => this.loop(t));
    }
}

new Automata();
