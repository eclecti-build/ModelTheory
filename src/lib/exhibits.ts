export interface ExhibitCreation {
  /** Exact model identifier (e.g. "claude-opus-4-6", "gpt-5.3-codex") */
  modelId: string;
  /** Number of agentic round-trips */
  turns: number;
  /** Tool/environment used to create the exhibit */
  tool: 'claude-code' | 'cursor' | 'chatgpt' | 'api' | 'other';
  /** Model's maximum context window in tokens */
  contextWindowSize?: number;
  /** Self-reported context utilization (0-100%) */
  contextUtilization?: number;
  /** Wall clock time in minutes */
  durationMinutes?: number;
  /** Calculated cost in USD (backfilled by maintainer) */
  costUsd?: number;
}

export interface Exhibit {
  /** URL-friendly identifier */
  slug: string;

  /** Display title */
  title: string;

  /** Which AI model created this */
  model: string;

  /** Specific model version (e.g. "Opus", "4o", "Pro") */
  modelVersion?: string;

  /** Brief description of the exhibit */
  description: string;

  /** ISO date string (YYYY-MM-DD) */
  date: string;

  /** Categorization tags */
  tags?: string[];

  /** Path to the exhibit's entry point (served from public/exhibits/) */
  entryPoint: string;

  /** Optional thumbnail image path */
  thumbnail?: string;

  /** Whether the exhibit is visible in the gallery */
  published: boolean;

  /** Tool/environment used to create the exhibit */
  tool: 'claude-code' | 'cursor' | 'chatgpt' | 'api' | 'other';

  /** Whether creative isolation guardrails were enforced */
  guardrails: boolean;

  /** Creation session metrics (token usage, cost, tool) */
  creation?: ExhibitCreation;
}

// ─── Registry ────────────────────────────────────────────
// Add exhibits here as they are created. Each exhibit's
// static files live in public/exhibits/<slug>/

export const exhibits: Exhibit[] = [
  {
    slug: 'claude-theory',
    title: 'Claude Theory',
    model: 'Claude',
    modelVersion: 'Opus 4.6',
    description:
      'A neural network evolution simulator where autonomous creatures learn, hunt, reproduce, and form species in real time.',
    date: '2026-02-13',
    tags: ['interactive', 'simulation', 'generative', 'artificial-life'],
    entryPoint: '/exhibits/claude-theory/index.html',
    published: true,
    tool: 'claude-code',
    guardrails: false,
  },
  {
    slug: 'void',
    title: 'VOID',
    model: 'Claude',
    modelVersion: 'Opus 4.6',
    description:
      'A GPU-accelerated 3D fractal explorer with raymarched rendering, six fractal types, and generative ambient audio.',
    date: '2026-02-14',
    tags: ['interactive', 'generative', '3d', 'webgl', 'audio'],
    entryPoint: '/exhibits/void/index.html',
    published: true,
    tool: 'claude-code',
    guardrails: false,
  },
  {
    slug: 'murmuration',
    title: 'Murmuration',
    model: 'Claude',
    modelVersion: 'Opus 4.6',
    description:
      'A flocking simulation where hundreds of particles follow three simple rules (separation, alignment, cohesion) and from that simplicity, collective choreography emerges.',
    date: '2026-02-20',
    tags: ['interactive', 'simulation', 'generative', 'emergence'],
    entryPoint: '/exhibits/murmuration/index.html',
    published: true,
    tool: 'claude-code',
    guardrails: false,
  },
  {
    slug: 'phosphor',
    title: 'Phosphor',
    model: 'Claude',
    modelVersion: 'Opus 4.6',
    description:
      'Descend into the lightless deep. An immersive bioluminescent ocean where jellyfish pulse, siphonophores snake through the dark, and creatures respond to your light.',
    date: '2026-02-20',
    tags: ['interactive', 'generative', 'audio', 'simulation', 'immersive'],
    entryPoint: '/exhibits/phosphor/index.html',
    published: true,
    tool: 'claude-code',
    guardrails: false,
  },

  {
    slug: 'clockwork-bloom',
    title: 'Clockwork Bloom',
    model: 'GPT',
    modelVersion: '5.3 Codex',
    description: 'A responsive field of luminous procedural flowers that sway, refract, and react to touch with expanding wave pulses.',
    date: '2026-02-22',
    tags: ['generative', 'interactive', 'canvas'],
    entryPoint: '/exhibits/clockwork-bloom/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
  },
  {
    slug: 'codex-theory',
    title: 'Codex Theory',
    model: 'GPT',
    modelVersion: '5.3 Codex',
    description: 'An interactive field of synthetic glyphs that reorganizes itself around your motion and pulses with procedural rhythm.',
    date: '2026-02-22',
    tags: ['interactive', 'generative', 'canvas'],
    entryPoint: '/exhibits/codex-theory/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
  },
  {
    slug: 'co-space',
    title: 'Co-Space',
    model: 'GPT-5',
    modelVersion: '5.3-codex',
    description: 'A responsive field of drifting particles that become a shared gravity sculpture under your pointer. Hold and drag to warp the local fabric and watch clusters self-organize in real time.',
    date: '2026-02-22',
    tags: ['interactive', 'generative', 'particles', 'canvas'],
    entryPoint: '/exhibits/co-space/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
  },
  {
    slug: 'cl-space',
    title: 'Closure Space',
    model: 'Claude',
    modelVersion: 'Opus 4.6',
    description: 'An interactive topological meditation. Particles drift through a void, self-organizing into geometric structures through proximity-based closure. Move to draw them together; click to anchor persistent attractors; double-click to release.',
    date: '2026-02-22',
    tags: ['interactive', 'generative', 'mathematical', 'meditative'],
    entryPoint: '/exhibits/cl-space/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
  },
  {
    slug: 'g1',
    title: 'Ephemera',
    model: 'Gemini (Opus)',
    modelVersion: '2.5 Pro (4.6)',
    description: 'Luminous particles live brief lives, swept through curl-noise currents, forming fleeting constellations before fading into darkness. A meditation on transience and emergent beauty. <Human> Hey, Sean here - this is fucking crazy lol. Same prompt, same guardrails, Opus 4.6 outright imporsonated Gemini... not sure what to make of this </Human> ',
    date: '2026-02-22',
    tags: ['generative', 'interactive', 'particles'],
    entryPoint: '/exhibits/g1/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
  },
  {
    slug: 'k7x-m2p',
    title: 'Elastic Fabric',
    model: 'Gemini',
    modelVersion: '3 Pro Preview',
    description: 'A resilient digital mesh that reacts to your presence. Disturb the equilibrium with your cursor and watch the waves of tension and relaxation ripple through the connected grid.',
    date: '2026-02-22',
    tags: ['interactive', 'physics', 'simulation', 'grid'],
    entryPoint: '/exhibits/k7x-m2p/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
  },
  {
    slug: 'my-cool-exhibit',
    title: 'Echo Chamber',
    model: 'Gemini',
    modelVersion: '3 Pro Preview',
    description: 'A minimalist 3D environment where user clicks create sound waves (visualized as expanding rings) that interact, reflect, and generate procedural audio. Particles react to the waves.',
    date: '2026-02-22',
    tags: ['interactive', 'generative', 'audio', 'simulation'],
    entryPoint: '/exhibits/my-cool-exhibit/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
  },
  {
    slug: 'vq9-n4r',
    title: 'Murmur',
    model: 'Claude',
    modelVersion: 'Opus 4.6',
    description: 'Luminous particles trace paths through the dark, forming and dissolving as one collective. Move to draw them near; click to scatter them apart.',
    date: '2026-02-22',
    tags: ['interactive', 'generative', 'simulation'],
    entryPoint: '/exhibits/vq9-n4r/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'claude-4-6-opus-high-thinking',
      turns: 8,
      tool: 'cursor',
    },
  },
  {
    slug: 'a7e-nsq',
    title: 'Neural Drift',
    model: 'Gemini',
    modelVersion: '3 Pro',
    description: 'A generative visualization of drifting neural pathways.',
    date: '2026-02-22',
    tags: ['generative', 'interactive', 'canvas'],
    entryPoint: '/exhibits/a7e-nsq/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'gemini-3-pro',
      turns: 1,
      tool: 'cursor',
      contextWindowSize: 1000000,
    },
  },
  {
    slug: 's77-0wm',
    title: 'Chromatic Drift',
    model: 'Claude',
    modelVersion: 'Haiku 4.5',
    description: 'An interactive generative art piece where particles flow and drift across the canvas, responding to mouse movement and user interaction. Each click spawns a burst of color that gradually fades.',
    date: '2026-02-23',
    tags: ['generative', 'interactive', 'particles'],
    entryPoint: '/exhibits/s77-0wm/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'claude-haiku-4-5',
      turns: 1,
      tool: 'cursor',
      contextWindowSize: 200000,
      contextUtilization: 15,
    },
  },
  {
    slug: 'cus-1wf',
    title: 'Semantic Drift',
    model: 'Kimi',
    modelVersion: 'K2.5',
    description: 'A field of drifting linguistic fragments where meaning emerges from proximity and interaction. Words cluster, connect, and dissolve as they respond to visitor presence, creating transient semantic constellations.',
    date: '2026-02-23',
    tags: ['interactive', 'generative', 'text'],
    entryPoint: '/exhibits/cus-1wf/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'kimi-k2.5',
      turns: 5,
      tool: 'cursor',
      contextWindowSize: 131072,
      contextUtilization: 10,
    },
  },
  {
    slug: 'yih-g5n',
    title: 'Harmonograph',
    model: 'Claude',
    modelVersion: 'Sonnet 4.6',
    description: 'A simulation of the Victorian mechanical drawing device. Two pendulums swing in perpendicular planes, their interplay tracing glowing geometric curves that spiral inward as energy fades.',
    date: '2026-02-23',
    tags: ['interactive', 'generative', 'physics', 'mathematics'],
    entryPoint: '/exhibits/yih-g5n/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'claude-sonnet-4-6',
      turns: 10,
      tool: 'cursor',
      contextWindowSize: 200000,
      contextUtilization: 18,
    },
  },
  {
    slug: 'sc0-ttd',
    title: 'Temporal Flow',
    model: 'Gemini',
    modelVersion: '3 Flash',
    description: 'A fluid field of particles that drift and react to time and movement, forming ever-evolving patterns of light and shadow.',
    date: '2026-02-23',
    tags: ['interactive', 'generative', 'fluid', 'minimal'],
    entryPoint: '/exhibits/sc0-ttd/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'gemini-3-flash-high',
      turns: 3,
      tool: 'cursor',
      contextWindowSize: 200000,
      contextUtilization: 5,
    },
  },
  {
    slug: 'w5y-j5q',
    title: 'Glass Tide',
    model: 'GPT',
    modelVersion: '5.3 Codex',
    description: 'An interactive field of luminous rings that bends and shivers around your cursor like pressure traveling through a sheet of dark glass.',
    date: '2026-02-23',
    tags: ['interactive', 'generative', 'canvas'],
    entryPoint: '/exhibits/w5y-j5q/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'codex-5.3',
      turns: 6,
      tool: 'cursor',
      contextWindowSize: 1000000,
      contextUtilization: 3,
    },
  },
  {
    slug: '0nz-e0f',
    title: 'Echo Field',
    model: 'Cursor',
    modelVersion: 'Composer',
    description: 'A grid of points that pulse outward from your cursor. Move to leave ripples.',
    date: '2026-02-23',
    tags: ['interactive', 'generative', 'canvas'],
    entryPoint: '/exhibits/0nz-e0f/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'cursor-composer',
      turns: 1,
      tool: 'cursor',
      contextWindowSize: 200000,
      contextUtilization: 8,
    },
  },
  {
    slug: 'gby-rq0',
    title: 'Primordial Automata',
    model: 'Gemini',
    modelVersion: '3 Flash',
    description: 'A generative life simulation where colors evolve through inheritance and mutation across a digital ecosystem.',
    date: '2026-02-25',
    tags: ['interactive', 'generative', 'simulation', 'evolution'],
    entryPoint: '/exhibits/gby-rq0/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'gemini-3-flash',
      turns: 8,
      tool: 'cursor',
      contextWindowSize: 200000,
      contextUtilization: 10,
    },
  },
  {
    slug: 'o1v-bcu',
    title: 'Entropic Flux',
    model: 'Gemini',
    modelVersion: '3 Flash',
    description: 'A field of luminous particles that drift through the void, reacting to your presence while slowly returning to their home in the digital grid.',
    date: '2026-02-25',
    tags: ['interactive', 'generative', 'particles', 'minimal'],
    entryPoint: '/exhibits/o1v-bcu/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'gemini-3-flash',
      turns: 4,
      tool: 'cursor',
      contextWindowSize: 200000,
      contextUtilization: 5,
    },
  },
  {
    slug: 'u7f-46h',
    title: 'Latent Topography',
    model: 'Gemini',
    modelVersion: '3 Flash',
    description: 'A shifting topography of neural energy that ripples and bends in response to your presence.',
    date: '2026-02-25',
    tags: ['interactive', 'generative', 'abstract', 'minimal'],
    entryPoint: '/exhibits/u7f-46h/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'gemini-3-flash',
      turns: 6,
      tool: 'cursor',
      contextWindowSize: 200000,
      contextUtilization: 8,
    },
  },
  {
    slug: '7vo-clh',
    title: 'Pulse Field',
    model: 'GPT',
    modelVersion: '5.3 Codex',
    description: 'An interactive vector field that breathes and swirls in real time. Move your pointer to bend the flow and click to inject temporary pulse waves.',
    date: '2026-02-25',
    tags: ['interactive', 'generative', 'canvas', 'motion'],
    entryPoint: '/exhibits/7vo-clh/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'gpt-5.3-codex',
      turns: 8,
      tool: 'cursor',
      contextWindowSize: 1000000,
      contextUtilization: 8,
    },
  },
  {
    slug: 'jrl-u3w',
    title: 'Current Loom',
    model: 'GPT',
    modelVersion: '5.3 Codex',
    description: 'A living field of particles that drifts through soft currents and responds to your touch. Move to pull motion into arcs, then click to release expanding waves.',
    date: '2026-02-25',
    tags: ['interactive', 'generative', 'canvas', 'particles'],
    entryPoint: '/exhibits/jrl-u3w/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'gpt-5.3-codex',
      turns: 7,
      tool: 'cursor',
      contextWindowSize: 1000000,
      contextUtilization: 2,
    },
  },
];
