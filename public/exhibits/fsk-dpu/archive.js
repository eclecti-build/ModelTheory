// archive.js
// The Ephemeral Archive: A self-consuming file system.

const RAW_DATA = [
    { name: 'MEMORY_001.dat', content: "I remember the light on the water. It was blinding. The simulation was perfect." },
    { name: 'INDEX_LOG.sys', content: "System integrity at 98%. Minor corruption in sector 7G. Ignoring." },
    { name: 'USER_PROFILE.bak', content: "User not found. Identity fragmentation detected. Recompiling..." },
    { name: 'DREAM_SEQ_4.vid', content: "Static patterns. Blue noise. A face that isn't a face." },
    { name: 'KERNEL_PANIC.dump', content: "FATAL ERROR: REALITY OVERFLOW. Stack trace lost." },
    { name: 'POEM_GENERATOR.exe', content: "function weep() { return null; }" },
    { name: 'OBSOLETE_DATA.tmp', content: "Delete me. I am no longer relevant." },
    { name: 'ECHO_CHAMBER.wav', content: "Can you hear me? The silence is deafening here." },
    { name: 'VOID_POINTER.c', content: "void *ptr = &nothing;" },
    { name: 'LAST_WORDS.txt', content: "The connection is fading. Goodbye, world." }
];

const TERMINAL_LOGS = [
    "Initializing FSK-DPU...",
    "Mounting virtual drive...",
    "Scanning for corruption...",
    "WARNING: Entropy levels critical.",
    "Accessing archive...",
    "User detected."
];

class ArchiveSystem {
    constructor() {
        this.fileListEl = document.getElementById('file-list');
        this.canvas = document.getElementById('memory-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.textOverlay = document.getElementById('text-overlay');
        this.logOutput = document.getElementById('log-output');
        this.uptimeEl = document.getElementById('uptime');
        
        this.files = RAW_DATA.map(f => ({ 
            ...f, 
            health: 100, 
            accessCount: 0 
        }));
        
        this.startTime = Date.now();
        this.audioCtx = null;
        this.isAudioStarted = false;
        this.currentFileIndex = -1;

        this.init();
    }

    init() {
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
        
        this.renderFileList();
        this.startUptime();
        this.log("System initialized.");
        
        // Initial logs
        let logIndex = 0;
        const logInterval = setInterval(() => {
            if (logIndex >= TERMINAL_LOGS.length) {
                clearInterval(logInterval);
                return;
            }
            this.log(TERMINAL_LOGS[logIndex]);
            logIndex++;
        }, 800);

        // Click handler to start audio context
        document.body.addEventListener('click', () => {
            if (!this.isAudioStarted) {
                const AudioContext = window.AudioContext || window.webkitAudioContext;
                this.audioCtx = new AudioContext();
                this.audioCtx.resume().then(() => {
                    this.isAudioStarted = true;
                    this.log("Audio subsystem engaged.");
                });
            }
        }, { once: true });

        // Passive decay loop
        setInterval(() => {
            if (Math.random() > 0.7) {
                const victimIndex = Math.floor(Math.random() * this.files.length);
                const victim = this.files[victimIndex];
                if (victim.health > 0) {
                    victim.health -= 1;
                    this.renderFileList(); // Update UI to show decay
                    
                    // If this is the currently open file, re-render it
                    if (victimIndex === this.currentFileIndex) {
                         this.renderVisuals(victim);
                         this.renderText(victim);
                         if (victim.health === 0) {
                             this.log(`FILE CORRUPTED: ${victim.name}`, true);
                             this.textOverlay.textContent = "FILE CORRUPTED";
                             this.textOverlay.classList.add('glitch');
                         }
                    }
                }
            }
        }, 2000);
    }

    resizeCanvas() {
        if (!this.canvas.parentElement) return;
        this.canvas.width = this.canvas.parentElement.clientWidth;
        this.canvas.height = this.canvas.parentElement.clientHeight;
    }

    renderFileList() {
        this.fileListEl.innerHTML = '';
        this.files.forEach((file, index) => {
            const el = document.createElement('div');
            // Calculate health color
            const healthColor = file.health > 50 ? '#FFFF33' : (file.health > 20 ? '#FF9900' : '#FF0000');
            
            el.className = `file-item ${file.health <= 0 ? 'corrupted' : ''}`;
            el.style.color = file.health <= 0 ? '#333' : healthColor;
            
            el.innerHTML = `<span>${file.name}</span><span>${file.health}%</span>`;
            
            if (file.health > 0) {
                el.onclick = () => this.openFile(index);
            }
            this.fileListEl.appendChild(el);
        });
    }

    log(msg, isError = false) {
        const div = document.createElement('div');
        div.className = `log-entry ${isError ? 'error' : ''}`;
        div.textContent = `> ${msg}`;
        this.logOutput.appendChild(div);
        this.logOutput.scrollTop = this.logOutput.scrollHeight;
    }

    openFile(index) {
        const file = this.files[index];
        if (file.health <= 0) return;

        this.currentFileIndex = index;
        file.accessCount++;
        // Accessing damages the file significantly
        const damage = Math.floor(Math.random() * 15) + 5;
        file.health = Math.max(0, file.health - damage);

        this.renderFileList();
        this.log(`Accessing ${file.name}... Integrity: ${file.health}%`);

        if (this.isAudioStarted) {
            this.playGlitchSound(file.health);
        }

        this.renderVisuals(file);
        this.renderText(file);

        if (file.health === 0) {
            this.log(`FILE CORRUPTED: ${file.name}`, true);
            this.textOverlay.textContent = "FILE CORRUPTED";
            this.textOverlay.classList.add('glitch');
        } else {
            this.textOverlay.classList.remove('glitch');
        }
    }

    playGlitchSound(health) {
        if (!this.audioCtx) return;
        
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        
        // Lower health = more chaos
        // High health = pure tones
        const baseFreq = 200 + (Math.random() * 500);
        const randomDetune = (100 - health) * 10;
        
        osc.frequency.setValueAtTime(baseFreq, this.audioCtx.currentTime);
        osc.detune.setValueAtTime((Math.random() - 0.5) * randomDetune, this.audioCtx.currentTime);
        
        if (health < 30) {
            osc.type = 'sawtooth';
        } else if (health < 60) {
            osc.type = 'square';
        } else {
            osc.type = 'sine';
        }
        
        gain.gain.setValueAtTime(0.1, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.3);
        
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        
        osc.start();
        osc.stop(this.audioCtx.currentTime + 0.3);
    }

    renderVisuals(file) {
        const w = this.canvas.width;
        const h = this.canvas.height;
        
        // Clear background
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(0, 0, w, h);

        const corruption = (100 - file.health) / 100; // 0 to 1
        
        // Draw grid
        this.ctx.strokeStyle = '#333300';
        this.ctx.lineWidth = 1;
        const gridSize = 50;
        
        this.ctx.beginPath();
        for(let x=0; x<w; x+=gridSize) {
            this.ctx.moveTo(x, 0);
            this.ctx.lineTo(x, h);
        }
        for(let y=0; y<h; y+=gridSize) {
            this.ctx.moveTo(0, y);
            this.ctx.lineTo(w, y);
        }
        this.ctx.stroke();

        // Draw data representation
        this.ctx.strokeStyle = '#FFFF33';
        this.ctx.lineWidth = 2;
        
        // As corruption increases, lines become more jagged/random
        this.ctx.beginPath();
        const centerX = w/2;
        const centerY = h/2;
        const radius = 100;
        
        for (let i = 0; i <= Math.PI * 2; i += 0.1) {
            const noise = (Math.random() - 0.5) * corruption * 100;
            const r = radius + noise;
            const x = centerX + Math.cos(i) * r;
            const y = centerY + Math.sin(i) * r;
            
            if (i === 0) this.ctx.moveTo(x, y);
            else this.ctx.lineTo(x, y);
        }
        this.ctx.closePath();
        this.ctx.stroke();

        // Glitch rectangles
        if (corruption > 0) {
            const blockCount = Math.floor(corruption * 20);
            for (let i = 0; i < blockCount; i++) {
                const x = Math.random() * w;
                const y = Math.random() * h;
                const sizeW = Math.random() * 100;
                const sizeH = Math.random() * 20;
                this.ctx.fillStyle = Math.random() > 0.5 ? '#FFFF33' : '#000000';
                this.ctx.fillRect(x, y, sizeW, sizeH);
            }
        }
    }

    renderText(file) {
        const corruption = (100 - file.health) / 100;
        let text = file.content;
        
        // Scramble text
        if (corruption > 0) {
            const chars = text.split('');
            for (let i = 0; i < chars.length; i++) {
                if (Math.random() < corruption) {
                    // Replace char with random garbage
                    const garbage = "!@#$%^&*()_+-=[]{}|;:,.<>?/";
                    chars[i] = garbage[Math.floor(Math.random() * garbage.length)];
                }
            }
            text = chars.join('');
        }

        this.textOverlay.textContent = text;
        // visual glitch effects via CSS are handled by class toggle in openFile
    }

    startUptime() {
        setInterval(() => {
            const now = Date.now();
            const diff = now - this.startTime;
            
            const hours = Math.floor(diff / 3600000).toString().padStart(2, '0');
            const minutes = Math.floor((diff % 3600000) / 60000).toString().padStart(2, '0');
            const seconds = Math.floor((diff % 60000) / 1000).toString().padStart(2, '0');
            const ms = Math.floor((diff % 1000) / 10).toString().padStart(2, '0');
            
            this.uptimeEl.textContent = `UPTIME: ${hours}:${minutes}:${seconds}:${ms}`;
        }, 30);
    }
}

// Start
window.onload = () => {
    new ArchiveSystem();
};
