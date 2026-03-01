document.addEventListener('DOMContentLoaded', () => {
    const svg = document.getElementById('canvas');
    const colors = [
        '#E8D5B5', // Beige
        '#C2D5C7', // Mint
        '#D6C2E8', // Lavender
        '#F2C6C2', // Soft Pink
        '#B5D8E8', // Pale Blue
        '#E8E0B5'  // Pale Yellow
    ];

    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    
    const notes = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25]; // C4, D4, E4, G4, A4, C5

    function random(min, max) {
        return Math.random() * (max - min) + min;
    }

    function createShape(x, y, type, color, size) {
        // Outer group for position
        const positionGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        positionGroup.setAttribute('transform', `translate(${x}, ${y})`);
        
        // Inner group for float animation
        const animGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        animGroup.setAttribute('class', 'anim-float');
        animGroup.style.animationDelay = `-${random(0, 20)}s`;
        animGroup.style.animationDuration = `${random(15, 25)}s`;
        
        positionGroup.appendChild(animGroup);

        let el;
        if (type === 'circle') {
            el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            el.setAttribute('cx', 0);
            el.setAttribute('cy', 0);
            el.setAttribute('r', size / 2);
        } else if (type === 'rect') {
            el = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            el.setAttribute('x', -size / 2);
            el.setAttribute('y', -size / 2);
            el.setAttribute('width', size);
            el.setAttribute('height', size);
            el.setAttribute('rx', size / 5); 
        } else if (type === 'polygon') {
            el = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
            const h = size * (Math.sqrt(3)/2);
            const yTop = -2 * h / 3;
            const yBase = h / 3;
            const points = `0,${yTop} ${-size/2},${yBase} ${size/2},${yBase}`;
            el.setAttribute('points', points);
        }

        if (el) {
            el.setAttribute('class', 'shape');
            el.style.fill = color;
            el.style.opacity = '0.6';
            
            // Interaction
            const note = notes[Math.floor(random(0, notes.length))];
            
            el.addEventListener('mouseenter', () => {
                if (audioCtx.state === 'suspended') audioCtx.resume();
                playTone(note, 'sine');
            });
            
            el.addEventListener('mousedown', (e) => {
                if (audioCtx.state === 'suspended') audioCtx.resume();
                e.stopPropagation();
                playTone(note * 1.5, 'triangle'); 
            });

            animGroup.appendChild(el);
            return positionGroup;
        }
        return null;
    }

    function playTone(freq, type = 'sine') {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        
        gain.gain.setValueAtTime(0, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0.05, audioCtx.currentTime + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 2.0);

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 2.0);
    }

    function generate() {
        while (svg.firstChild) {
            svg.removeChild(svg.firstChild);
        }

        const count = 12; 
        const width = 1000;
        const height = 1000;

        for (let i = 0; i < count; i++) {
            const x = random(100, width - 100);
            const y = random(100, height - 100);
            const size = random(80, 200);
            const color = colors[Math.floor(random(0, colors.length))];
            
            const r = Math.random();
            let type = 'circle';
            if (r > 0.6) type = 'rect';
            else if (r > 0.3) type = 'polygon';

            const group = createShape(x, y, type, color, size);
            if (group) {
                svg.appendChild(group);
            }
        }
    }
    
    generate();

    document.addEventListener('click', (e) => {
        if (e.target.tagName === 'svg' || e.target.classList.contains('container')) {
             if (audioCtx.state === 'suspended') audioCtx.resume();
             playTone(130.81, 'sine');
        }
    });
});
