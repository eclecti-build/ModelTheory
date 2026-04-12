const grid = document.getElementById('grid');
let cols, rows;
const eyeSize = 70; 
const eyes = [];
let mouseX = window.innerWidth / 2;
let mouseY = window.innerHeight / 2;

function initGrid() {
    grid.innerHTML = '';
    eyes.length = 0;
    
    const w = window.innerWidth;
    const h = window.innerHeight;
    
    cols = Math.floor(w / eyeSize);
    rows = Math.floor(h / eyeSize);
    
    if (cols < 2) cols = 2;
    if (rows < 2) rows = 2;
    
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const eye = document.createElement('div');
            eye.className = 'eye';
            
            const iris = document.createElement('div');
            iris.className = 'iris';
            
            const pupil = document.createElement('div');
            pupil.className = 'pupil';
            
            const catchlight = document.createElement('div');
            catchlight.className = 'catchlight';
            
            iris.appendChild(pupil);
            iris.appendChild(catchlight);
            eye.appendChild(iris);
            grid.appendChild(eye);
            
            // Random blinking
            const blinkDelay = Math.random() * 5000 + 2000;
            const blinkInterval = setInterval(() => {
                if (!eye.classList.contains('panic')) {
                    eye.style.setProperty('--scale', '0.05');
                    setTimeout(() => eye.style.setProperty('--scale', '1'), 150);
                }
            }, blinkDelay);
            
            eyes.push({
                el: eye,
                x: x,
                y: y,
                cx: 0,
                cy: 0,
                interval: blinkInterval
            });
        }
    }
    
    // Give layout time to settle before calculating centers
    requestAnimationFrame(() => {
        updateCenters();
        updateEyes();
    });
}

function updateCenters() {
    eyes.forEach(eyeData => {
        const rect = eyeData.el.getBoundingClientRect();
        eyeData.cx = rect.left + rect.width / 2;
        eyeData.cy = rect.top + rect.height / 2;
    });
}

function updateEyes() {
    eyes.forEach(eyeData => {
        const dx = mouseX - eyeData.cx;
        const dy = mouseY - eyeData.cy;
        const angle = Math.atan2(dy, dx);
        
        const rect = eyeData.el.getBoundingClientRect();
        const maxDist = Math.min(rect.width, rect.height) * 0.25;
        const dist = Math.min(Math.sqrt(dx*dx + dy*dy) * 0.1, maxDist);
        
        const px = Math.cos(angle) * dist;
        const py = Math.sin(angle) * dist;
        
        eyeData.el.style.setProperty('--px', `${px}px`);
        eyeData.el.style.setProperty('--py', `${py}px`);
    });
}

let resizeTimeout;
window.addEventListener('resize', () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(() => {
        eyes.forEach(e => clearInterval(e.interval));
        initGrid();
    }, 200);
});

window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    requestAnimationFrame(updateEyes);
});

window.addEventListener('touchmove', (e) => {
    if (e.touches.length > 0) {
        mouseX = e.touches[0].clientX;
        mouseY = e.touches[0].clientY;
        requestAnimationFrame(updateEyes);
    }
}, {passive: true});

window.addEventListener('click', (e) => {
    const clickX = e.clientX;
    const clickY = e.clientY;
    
    eyes.forEach(eyeData => {
        const dx = clickX - eyeData.cx;
        const dy = clickY - eyeData.cy;
        const dist = Math.sqrt(dx*dx + dy*dy);
        
        const delay = dist * 2;
        
        setTimeout(() => {
            eyeData.el.classList.add('panic');
            eyeData.el.style.setProperty('--scale', '1');
            setTimeout(() => {
                eyeData.el.classList.remove('panic');
            }, 800 + Math.random() * 400);
        }, delay);
    });
});

initGrid();