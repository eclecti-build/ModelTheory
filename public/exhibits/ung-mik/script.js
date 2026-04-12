const contentDiv = document.getElementById('content');
const progressDiv = document.getElementById('progress');

// Glitch characters by visual density
const glitchChars = [
    ['.', ',', '-', '\'', '`'],
    [':', ';', '"', '~', '_', '^'],
    ['+', '=', '*', '/', '\\', '|', '<', '>'],
    ['[', ']', '(', ')', '{', '}', '?', '!'],
    ['&', '%', '$', '#', '@', '0', '1', 'Q', 'X']
];

let totalWords = 0;
let totalDecay = 0;
let maxDecayPerWord = 7;
let maxTotalDecay = 0;

function wrapWords() {
    const paragraphs = contentDiv.querySelectorAll('p');
    paragraphs.forEach(p => {
        const text = p.textContent;
        // Split by words but preserve whitespace by putting spaces in separate spans or attaching them
        // Actually, simpler to just split by spaces and re-add them
        const words = text.split(/(\s+)/);
        p.innerHTML = '';
        
        words.forEach(word => {
            if (word.trim() === '') {
                p.appendChild(document.createTextNode(word));
            } else {
                const span = document.createElement('span');
                span.className = 'word';
                span.dataset.original = word;
                span.dataset.current = word;
                span.dataset.decay = "0";
                span.textContent = word;
                
                // Track state
                span._decayLevel = 0;
                span._isDecaying = false;
                
                p.appendChild(span);
                totalWords++;
            }
        });
    });
    
    maxTotalDecay = totalWords * maxDecayPerWord;
    attachEvents();
}

function attachEvents() {
    const wordSpans = document.querySelectorAll('.word');
    
    wordSpans.forEach((span, index) => {
        // Hover accelerates decay
        span.addEventListener('mouseenter', () => {
            if (!span._isDecaying && span._decayLevel < maxDecayPerWord) {
                startDecay(span, wordSpans, index);
            }
        });
        
        // Sometimes random reading (mouse moving near) triggers it
        span.addEventListener('mousemove', () => {
            if (Math.random() < 0.05 && !span._isDecaying && span._decayLevel < maxDecayPerWord) {
                startDecay(span, wordSpans, index);
            }
        });
    });
}

function startDecay(span, allSpans, index) {
    span._isDecaying = true;
    
    // Increment decay
    span._decayLevel++;
    span.dataset.decay = span._decayLevel;
    totalDecay++;
    updateProgress();
    
    mutateText(span);
    
    // Spread to neighbors occasionally
    if (Math.random() < 0.3) {
        if (index > 0 && Math.random() < 0.5) {
            let prev = allSpans[index - 1];
            if (prev && !prev._isDecaying && prev._decayLevel < span._decayLevel) {
                setTimeout(() => startDecay(prev, allSpans, index - 1), Math.random() * 500 + 200);
            }
        }
        if (index < allSpans.length - 1 && Math.random() < 0.5) {
            let next = allSpans[index + 1];
            if (next && !next._isDecaying && next._decayLevel < span._decayLevel) {
                setTimeout(() => startDecay(next, allSpans, index + 1), Math.random() * 500 + 200);
            }
        }
    }
    
    // Allow it to decay again after a pause
    setTimeout(() => {
        span._isDecaying = false;
        // Auto-decay if it's already started (chain reaction)
        if (span._decayLevel > 0 && span._decayLevel < maxDecayPerWord && Math.random() < 0.2) {
            startDecay(span, allSpans, index);
        }
    }, Math.random() * 1000 + 1000);
}

function mutateText(span) {
    const original = span.dataset.original;
    const current = span.dataset.current.split('');
    const decay = span._decayLevel;
    
    // How many characters to mutate based on decay level
    const mutateCount = Math.ceil((decay / maxDecayPerWord) * original.length);
    
    for (let i = 0; i < mutateCount; i++) {
        // Pick a random index that hasn't been heavily mutated
        let idx = Math.floor(Math.random() * current.length);
        
        // Pick a glitch character based on decay intensity
        let glitchSet = glitchChars[Math.min(decay - 1, glitchChars.length - 1)] || glitchChars[0];
        let char = glitchSet[Math.floor(Math.random() * glitchSet.length)];
        
        // If high decay, sometimes just drop the character (replace with zero-width space or nothing)
        if (decay > 4 && Math.random() < 0.3) {
            char = '\u200B'; // Zero-width space
        }
        
        current[idx] = char;
    }
    
    const newText = current.join('');
    span.dataset.current = newText;
    span.textContent = newText;
}

function updateProgress() {
    const percentage = (totalDecay / maxTotalDecay) * 100;
    progressDiv.style.width = percentage + '%';
    
    if (percentage > 80) {
        document.querySelector('.title').style.opacity = '0.1';
    }
}

// Initialize
wrapWords();

// Ambient decay - randomly decay a word every few seconds
setInterval(() => {
    const wordSpans = document.querySelectorAll('.word');
    if (wordSpans.length === 0) return;
    
    let candidate = wordSpans[Math.floor(Math.random() * wordSpans.length)];
    if (!candidate._isDecaying && candidate._decayLevel < maxDecayPerWord) {
        startDecay(candidate, wordSpans, Array.from(wordSpans).indexOf(candidate));
    }
}, 3000);