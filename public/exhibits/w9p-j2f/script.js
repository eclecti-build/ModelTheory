const ocean = document.getElementById('ocean');
const CHECKBOX_SIZE = 18; // 16px + 2px gap
let cols, rows;
let checkboxes = [];
let time = 0;

function init() {
    ocean.innerHTML = '';
    checkboxes = [];
    
    const width = window.innerWidth - 40;
    const height = window.innerHeight - 40;
    
    cols = Math.floor(width / CHECKBOX_SIZE);
    rows = Math.floor(height / CHECKBOX_SIZE);
    
    ocean.style.gridTemplateColumns = `repeat(${cols}, 16px)`;
    ocean.style.gridTemplateRows = `repeat(${rows}, 16px)`;
    
    const fragment = document.createDocumentFragment();
    
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            fragment.appendChild(cb);
            checkboxes.push({
                el: cb,
                x: x,
                y: y
            });
        }
    }
    
    ocean.appendChild(fragment);
}

function wave(x, y, t) {
    const cx = cols / 2;
    const cy = rows / 2;
    const dx = x - cx;
    const dy = y - cy;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    const val = Math.sin(distance * 0.5 - t * 3) + 
                Math.sin(x * 0.3 + t * 2) * 0.5 + 
                Math.cos(y * 0.2 - t) * 0.5;
                
    return val;
}

function animate() {
    time += 0.05;
    
    for (let i = 0; i < checkboxes.length; i++) {
        const item = checkboxes[i];
        const w = wave(item.x, item.y, time);
        
        const shouldBeChecked = w > 0.3;
        
        if (item.el.checked !== shouldBeChecked) {
            item.el.checked = shouldBeChecked;
        }
        
        if (w > 0.8) {
            item.el.style.transform = `scale(${1 + (w - 0.8)})`;
            item.el.style.opacity = '1';
        } else if (w < -0.8) {
            item.el.style.transform = `scale(${1 - Math.abs(w + 0.8)})`;
            item.el.style.opacity = '0.3';
        } else {
            item.el.style.transform = '';
            item.el.style.opacity = '1';
        }
    }
    
    requestAnimationFrame(animate);
}

window.addEventListener('resize', () => {
    clearTimeout(window.resizeTimer);
    window.resizeTimer = setTimeout(init, 200);
});

init();
animate();