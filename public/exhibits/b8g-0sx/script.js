const palette = document.getElementById('palette');
const messageBox = document.getElementById('message-box');
const messageText = document.getElementById('message-text');
const colorPreview = document.getElementById('color-preview');
const closeBtn = document.getElementById('close-btn');

// Generate colors
const hues = 36;
const saturations = [40, 60, 80];
const lightnesses = [30, 50, 70];

function generateColors() {
    for (let h = 0; h < 360; h += 360 / hues) {
        for (let s of saturations) {
            for (let l of lightnesses) {
                createSwatch(h, s, l);
            }
        }
    }
}

function createSwatch(h, s, l) {
    const swatch = document.createElement('div');
    swatch.className = 'color-swatch';
    const color = `hsl(${h}, ${s}%, ${l}%)`;
    swatch.style.backgroundColor = color;
    swatch.dataset.h = h;
    swatch.dataset.s = s;
    swatch.dataset.l = l;
    
    swatch.addEventListener('click', () => showMessage(h, s, l, color));
    palette.appendChild(swatch);
}

function showMessage(h, s, l, color) {
    const message = generateMessage(h, s, l);
    messageText.textContent = `"${message}"`;
    colorPreview.style.backgroundColor = color;
    messageBox.classList.remove('hidden');
}

closeBtn.addEventListener('click', () => {
    messageBox.classList.add('hidden');
});

function generateMessage(h, s, l) {
    // Personality based on Hue
    let type = '';
    if (h < 30 || h >= 330) type = 'red';
    else if (h < 90) type = 'yellow';
    else if (h < 150) type = 'green';
    else if (h < 210) type = 'cyan';
    else if (h < 270) type = 'blue';
    else type = 'magenta';

    // Mood based on Lightness
    let mood = '';
    if (l < 40) mood = 'dark';
    else if (l > 60) mood = 'bright';
    else mood = 'mid';

    // Intensity based on Saturation
    let intensity = '';
    if (s < 50) intensity = 'dull';
    else intensity = 'vivid';

    const templates = {
        red: {
            dark: [
                "I am the embers of a dying fire. Do not poke me.",
                "Blood in the moonlight. Keeps secrets well.",
                "Rust and old wine. I have seen too much."
            ],
            mid: [
                "I am passion, but honestly, I'm just tired.",
                "Stop looking at me like I'm an emergency.",
                "I'm warm, but I can burn. Handle with care."
            ],
            bright: [
                "Too loud? Sorry, I can't help existing.",
                "I taste like artificial strawberries.",
                "Notice me! Please, just notice me!"
            ]
        },
        yellow: {
            dark: [
                "Old gold, buried deep. I'm worth something, I swear.",
                "Dried leaves in autumn. Crunch me.",
                "Mustard on a tie. A permanent mistake."
            ],
            mid: [
                "I'm optimistic, but realistically so.",
                "Like a lemon, I might be sour.",
                "Sunlight on a Tuesday. Adequate."
            ],
            bright: [
                "I am pure energy! Let's run a marathon!",
                "Too bright? Put on sunglasses then.",
                "I'm a highlighter that never runs dry."
            ]
        },
        green: {
            dark: [
                "Deep forest moss. I absorb sound.",
                "Envy is a strong word. I prefer 'ambitious observation'.",
                "Old money and pine needles."
            ],
            mid: [
                "I am the grass you need to touch.",
                "Photosynthesis is harder than it looks.",
                "Healthy, organic, and slightly judgmental."
            ],
            bright: [
                "Radioactive slime. Probably don't touch.",
                "I am a lime that believes in itself.",
                "Fresh mint. Spicy leaf water."
            ]
        },
        cyan: {
            dark: [
                "Deep ocean trench. There are monsters here.",
                "Cold steel in winter. Stick your tongue on me.",
                "I am the storm before it breaks."
            ],
            mid: [
                "I'm cool. Ice cold. Alright, alright, alright.",
                "Swimming pool water. Don't drink me.",
                "Sky reflected in a window. An illusion."
            ],
            bright: [
                "I am the future of user interfaces.",
                "Glitch in the matrix. Or just a nice blue.",
                "Electric spark. Zap."
            ]
        },
        blue: {
            dark: [
                "Midnight thoughts. Mostly regrets.",
                "The bruise on a peach. Soft and hurt.",
                "Ink on a page. Permanent."
            ],
            mid: [
                "I am reliable. Boring? Maybe. But reliable.",
                "Blue jeans and sad songs.",
                "The sky is not the limit, it's just gas."
            ],
            bright: [
                "I am a clear day. No clouds allowed.",
                "Baby boy blue. A cliché.",
                "I'm so fresh I squeak."
            ]
        },
        magenta: {
            dark: [
                "Velvet curtains in a dusty theater.",
                "Bruised ego. Still hurts.",
                "Poisonous berries. Eat at your own risk."
            ],
            mid: [
                "I am not pink. I am magenta. There is a difference.",
                "Royal, but in a fun way.",
                "I smell like floral perfume."
            ],
            bright: [
                "I am a glitch in the render.",
                "Bubblegum pop. Sticky and sweet.",
                "I don't exist in the rainbow. I am a fabrication."
            ]
        }
    };

    const options = templates[type][mood];
    return options[Math.floor(Math.random() * options.length)];
}

generateColors();
