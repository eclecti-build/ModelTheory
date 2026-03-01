const container = document.getElementById('container');
const foldBtn = document.getElementById('fold-btn');
const resetBtn = document.getElementById('reset-btn');

const state = {
    step: 0,
    colors: []
};

// Pastel palettes
const palettes = [
    ['#FFCDD2', '#EF9A9A', '#E57373'], // Red
    ['#F8BBD0', '#F48FB1', '#F06292'], // Pink
    ['#E1BEE7', '#CE93D8', '#BA68C8'], // Purple
    ['#D1C4E9', '#B39DDB', '#9575CD'], // Deep Purple
    ['#C5CAE9', '#9FA8DA', '#7986CB'], // Indigo
    ['#BBDEFB', '#90CAF9', '#64B5F6'], // Blue
    ['#B3E5FC', '#81D4FA', '#4FC3F7'], // Light Blue
    ['#B2EBF2', '#80DEEA', '#4DD0E1'], // Cyan
    ['#B2DFDB', '#80CBC4', '#4DB6AC'], // Teal
    ['#C8E6C9', '#A5D6A7', '#81C784'], // Green
    ['#DCEDC8', '#C5E1A5', '#AED581'], // Light Green
    ['#F0F4C3', '#E6EE9C', '#DCE775'], // Lime
    ['#FFF9C4', '#FFF59D', '#FFF176'], // Yellow
    ['#FFECB3', '#FFE082', '#FFD54F'], // Amber
    ['#FFE0B2', '#FFCC80', '#FFB74D'], // Orange
    ['#FFCCBC', '#FFAB91', '#FF8A65'], // Deep Orange
];

function getRandomPalette() {
    return palettes[Math.floor(Math.random() * palettes.length)];
}

// SVG Setup
const svgNS = "http://www.w3.org/2000/svg";
const svg = document.createElementNS(svgNS, "svg");
svg.setAttribute("viewBox", "0 0 400 400");
svg.classList.add('floating');
container.appendChild(svg);

const group = document.createElementNS(svgNS, "g");
group.setAttribute("transform", "translate(200, 200)");
svg.appendChild(group);

// Create 3 paths to represent different facets of the paper
const paths = [
    document.createElementNS(svgNS, "path"),
    document.createElementNS(svgNS, "path"),
    document.createElementNS(svgNS, "path")
];

paths.forEach(p => {
    p.classList.add('fold-step');
    group.appendChild(p);
});

// Define states with consistent point counts for smooth transitions
// Each path is M x y L x y L x y L x y Z (4 points)

const steps = [
    // Step 0: Square Paper
    [
        // Main sheet
        { d: "M -100 -100 L 100 -100 L 100 100 L -100 100 Z" },
        // Hidden flaps (collapsed to center or edges)
        { d: "M -100 -100 L 0 0 L 0 0 L -100 100 Z" }, // Left half
        { d: "M 100 -100 L 100 100 L 0 0 L 0 0 Z" }    // Right half
    ],
    // Step 1: Triangle Fold (Diagonal)
    [
        // Base Triangle
        { d: "M -100 -100 L 100 100 L -100 100 L -100 -100 Z" },
        // Top flap folding over
        { d: "M -100 -100 L 100 -100 L 100 100 L 0 0 Z" }, // Folded part
        // Hidden
        { d: "M 0 0 L 0 0 L 0 0 L 0 0 Z" }
    ],
    // Step 2: Diamond / Kite
    [
        // Main kite body
        { d: "M 0 -100 L 70 0 L 0 140 L -70 0 Z" },
        // Left fold
        { d: "M 0 -100 L -70 0 L 0 0 L 0 -100 Z" },
        // Right fold
        { d: "M 0 -100 L 70 0 L 0 0 L 0 -100 Z" }
    ],
    // Step 3: Crane (Simplified)
    [
        // Body/Neck
        { d: "M 0 0 L -10 30 L 0 60 L 10 30 Z" },
        // Left Wing
        { d: "M 0 0 L -90 -40 L -30 10 L 0 0 Z" },
        // Right Wing
        { d: "M 0 0 L 90 -40 L 30 10 L 0 0 Z" }
    ]
];

function init() {
    state.colors = getRandomPalette();
    state.step = 0;
    
    // Reset group transform
    group.style.transition = 'none';
    group.style.transform = 'translate(200px, 200px) scale(1) rotate(0deg)';
    group.style.opacity = '1';

    update();
}

function update() {
    const currentStep = steps[state.step];
    
    paths.forEach((p, i) => {
        const data = currentStep[i];
        p.setAttribute("d", data.d);
        // Cycle colors
        p.setAttribute("fill", state.colors[i % state.colors.length]);
    });
}

foldBtn.addEventListener('click', () => {
    if (state.step < steps.length - 1) {
        state.step++;
        update();
    } else {
        // Fly away animation
        group.style.transition = "all 1.5s cubic-bezier(0.4, 0.0, 0.2, 1)";
        group.style.transform = "translate(400px, -400px) scale(0.2) rotate(45deg)";
        group.style.opacity = "0";
        
        setTimeout(() => {
            init();
        }, 1600);
    }
});

resetBtn.addEventListener('click', () => {
    init();
});

// Initial render
init();
