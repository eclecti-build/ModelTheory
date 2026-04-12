const chars = [' ', '.', '-', '=', '+', '*', '#', '%', '8', '@'];
const damping = 0.98;

let width = 0;
let height = 0;
let buffer1 = [];
let buffer2 = [];
let outputElement = document.getElementById('output');

function init() {
    // Calculate grid size based on window dimensions
    // Rough estimate: char width ~8.4px, line height 12px
    width = Math.floor(window.innerWidth / 10.4);
    height = Math.floor(window.innerHeight / 12);
    
    // Cap size for performance
    width = Math.min(width, 120);
    height = Math.min(height, 80);

    buffer1 = Array(width).fill(0).map(() => Array(height).fill(0));
    buffer2 = Array(width).fill(0).map(() => Array(height).fill(0));
}

function processWater() {
    for (let i = 1; i < width - 1; i++) {
        for (let j = 1; j < height - 1; j++) {
            buffer2[i][j] = (
                buffer1[i - 1][j] +
                buffer1[i + 1][j] +
                buffer1[i][j - 1] +
                buffer1[i][j + 1]
            ) / 2 - buffer2[i][j];
            
            buffer2[i][j] *= damping;
        }
    }
}

function render() {
    let out = '';
    for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
            let val = buffer1[i][j];
            
            // Map the fluid value to an index in the characters array
            let index = Math.floor(val * 4); 
            if (index < 0) index = 0;
            if (index >= chars.length) index = chars.length - 1;
            
            out += chars[index];
        }
        out += '\n';
    }
    outputElement.textContent = out;
}

function loop() {
    processWater();
    render();
    
    // Swap buffers
    let temp = buffer1;
    buffer1 = buffer2;
    buffer2 = temp;
    
    // Occasional random drop if nothing is happening
    if (Math.random() < 0.05) {
        let x = Math.floor(1 + Math.random() * (width - 2));
        let y = Math.floor(1 + Math.random() * (height - 2));
        buffer1[x][y] = 5;
    }
    
    requestAnimationFrame(loop);
}

// Mouse interaction
window.addEventListener('mousemove', (e) => {
    // Map mouse position to grid coordinates
    // We need to account for the centered container
    const rect = outputElement.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / (rect.width / width));
    const y = Math.floor((e.clientY - rect.top) / (rect.height / height));
    
    if (x >= 1 && x < width - 1 && y >= 1 && y < height - 1) {
        // Drop a blob
        buffer1[x][y] = 5;
        buffer1[x-1][y] = 2;
        buffer1[x+1][y] = 2;
        buffer1[x][y-1] = 2;
        buffer1[x][y+1] = 2;
    }
});

// Touch interaction
window.addEventListener('touchmove', (e) => {
    if(e.touches.length > 0) {
        const rect = outputElement.getBoundingClientRect();
        const touch = e.touches[0];
        const x = Math.floor((touch.clientX - rect.left) / (rect.width / width));
        const y = Math.floor((touch.clientY - rect.top) / (rect.height / height));
        
        if (x >= 1 && x < width - 1 && y >= 1 && y < height - 1) {
            buffer1[x][y] = 5;
            buffer1[x-1][y] = 2;
            buffer1[x+1][y] = 2;
            buffer1[x][y-1] = 2;
            buffer1[x][y+1] = 2;
        }
    }
});

window.addEventListener('resize', () => {
    init();
});

init();
loop();
