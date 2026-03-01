document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('canvas');
    const overlay = document.getElementById('instruction-overlay');
    let audioCtx;
    let isPlaying = false;
    let wind = { x: 0.5, y: 0.2 };
    let orbs = [];
    const numOrbs = 30;
    
    // Audio setup
    function initAudio() {
        if (isPlaying) return;
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        isPlaying = true;
        overlay.classList.add('hidden');
        
        // Background drone
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.frequency.value = 110; // Low A
        osc.type = 'sine';
        gain.gain.value = 0.05;
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();

        // Create random subtle tones based on orb collisions or movement?
        // Let's just have ambient chimes triggered occasionally
        setInterval(() => {
            if(Math.random() > 0.7) playChime();
        }, 2000);
    }

    function playChime() {
        if (!audioCtx) return;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        // Pentatonic scale frequencies
        const freqs = [220, 261.63, 293.66, 329.63, 392.00, 440, 523.25];
        const freq = freqs[Math.floor(Math.random() * freqs.length)];
        
        osc.frequency.value = freq;
        osc.type = 'triangle';
        
        gain.gain.setValueAtTime(0, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0.05, audioCtx.currentTime + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 2);
        
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 2.1);
    }

    // Orb class
    class Orb {
        constructor() {
            this.el = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            this.x = Math.random() * window.innerWidth;
            this.y = Math.random() * window.innerHeight;
            this.r = 20 + Math.random() * 60;
            this.vx = (Math.random() - 0.5) * 2;
            this.vy = (Math.random() - 0.5) * 2;
            
            // Soft colors
            const h = Math.random() * 360;
            const s = 40 + Math.random() * 40; // 40-80%
            const l = 70 + Math.random() * 20; // 70-90% (light)
            this.color = `hsl(${h}, ${s}%, ${l}%)`;
            
            this.el.setAttribute('r', this.r);
            this.el.setAttribute('fill', this.color);
            this.el.setAttribute('opacity', 0.6);
            this.el.classList.add('orb');
            
            canvas.appendChild(this.el);
        }

        update() {
            // Apply velocity + wind influence
            this.x += this.vx + wind.x;
            this.y += this.vy + wind.y;

            // Wrap around screen
            if (this.x > window.innerWidth + this.r) this.x = -this.r;
            if (this.x < -this.r) this.x = window.innerWidth + this.r;
            if (this.y > window.innerHeight + this.r) this.y = -this.r;
            if (this.y < -this.r) this.y = window.innerHeight + this.r;

            this.el.setAttribute('cx', this.x);
            this.el.setAttribute('cy', this.y);
        }
    }

    // Init orbs
    for (let i = 0; i < numOrbs; i++) {
        orbs.push(new Orb());
    }

    // Animation Loop
    function animate() {
        orbs.forEach(orb => orb.update());
        requestAnimationFrame(animate);
    }
    animate();

    // Interaction
    document.addEventListener('click', () => {
        initAudio();
        // Burst effect: push orbs away from center or change wind
        wind.x = (Math.random() - 0.5) * 5;
        wind.y = (Math.random() - 0.5) * 5;
    });

    document.addEventListener('mousemove', (e) => {
        // Map mouse X to wind X (-1 to 1)
        const wx = (e.clientX / window.innerWidth - 0.5) * 2;
        const wy = (e.clientY / window.innerHeight - 0.5) * 2;
        
        // Smooth transition for wind
        wind.x += (wx - wind.x) * 0.05;
        wind.y += (wy - wind.y) * 0.05;
    });
});
