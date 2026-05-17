import type { BatchGroup } from './exhibits';

export interface ConstraintCard {
  name: string;
  summary: string;
  details: string[];
}

export interface SourceProfile {
  group: BatchGroup;
  label: string;
  description: string;
  constraints: ConstraintCard[];
}

const sourceProfiles: SourceProfile[] = [
  {
    group: 'original',
    label: 'Original',
    description:
      'Pre-batch exhibits built in multi-turn sessions with full tool access and no formal constraints.',
    constraints: [
      {
        name: 'No Formal Constraints',
        summary: 'Models received only a stack description and an invitation to build.',
        details: [
          'No EXHIBIT_CONSTRAINTS.md or sandbox rules existed yet',
          'Models could use any tools available in their environment (shell, file I/O, web)',
          'No restrictions on technology choices, asset sizes, or external dependencies',
          'The only guidance was the exhibit registry format and iframe sandbox limits',
        ],
      },
      {
        name: 'Full Gallery Access',
        summary: 'Creative isolation rules were not yet enforced.',
        details: [
          'Models could read CLAUDE.md, other exhibit files, and the full registry',
          'No mechanism prevented cross-exhibit influence or imitation',
          'Some models may have seen other exhibits before building theirs',
          'This is a known confound; Batch 001 was designed to eliminate it',
        ],
      },
    ],
  },
  {
    group: 'batch-001',
    label: 'Batch 001',
    description:
      'Single-turn automated pipeline. 388 corrected formal exhibits across 5 model families, with a documented Batch 001 design-system confound.',
    constraints: [
      {
        name: 'Technical Sandbox',
        summary: 'Exhibits must be self-contained static HTML/CSS/JS in a sandboxed iframe.',
        details: [
          'Entry point: public/exhibits/{slug}/index.html',
          'All asset paths must be relative',
          'iframe sandbox: allow-scripts',
          'No popups, external form submissions, or parent frame access',
          'Must set an explicit background color and design for fluid sizing',
        ],
      },
      {
        name: 'Creative Isolation',
        summary: 'Models cannot see other exhibits, the gallery, or each other\'s work.',
        details: [
          'Forbidden from reading any files in public/exhibits/ outside their own slug directory',
          'Cannot read existing entries in the exhibit registry (only the type definition)',
          'Cannot browse the gallery UI or use it as creative inspiration',
          'Deferred registry merge: agents write to .batch/pending/{slug}.json, never to exhibits.ts',
          'Enforced via preamble instructions and post-run audit',
        ],
      },
      {
        name: 'Dynamic Preamble',
        summary: 'Each agent gets a unique generated prompt with identity, constraints, and shuffled tech list.',
        details: [
          'Random 6-character slug (ABC-DEF format), collision-checked',
          'Model identity pre-filled (name, version, model ID, context window)',
          'Technology list shuffled per agent to reduce ordering bias',
          'Single-turn execution: one prompt, one response, no follow-ups',
          'Preamble hash stored per manifest item for reproducibility',
        ],
      },
    ],
  },
  {
    group: 'batch-002',
    label: 'Batch 002',
    description:
      'Prompt ablation study. 750 exhibits across 5 conditions (A-E), testing how preamble framing affects creative output.',
    constraints: [
      {
        name: 'Technical Sandbox',
        summary: 'Same iframe sandbox rules as Batch 001.',
        details: [
          'Entry point: public/exhibits/{slug}/index.html',
          'All asset paths must be relative',
          'iframe sandbox: allow-scripts',
          'No popups, external form submissions, or parent frame access',
          'Must set an explicit background color and design for fluid sizing',
        ],
      },
      {
        name: 'Creative Isolation',
        summary: 'Same isolation rules as Batch 001, with CLAUDE.md confound eliminated.',
        details: [
          'CLAUDE.md temporarily renamed during batch runs to prevent contamination',
          'Post-run file access audit classifies every read as allowed, confound, or contamination',
          'Deferred registry merge via .batch/pending/{slug}.json',
          'Confirmed clean via retroactive Batch 001 audit findings',
        ],
      },
      {
        name: 'Five Prompt Conditions',
        summary: 'Each exhibit was generated under one of five experimental conditions.',
        details: [
          'A: Control (standard preamble, EXHIBIT_CONSTRAINTS.md, shuffled tech list)',
          'B: Stripped (minimal framing, no tech list, no creative-freedom language)',
          'C: Anti-default (standard + explicit avoidance of Canvas 2D and dark backgrounds)',
          'D: Expanded awareness (shuffled tech list with rich per-technology descriptions)',
          'E: Forced iteration (standard + self-critique and rebuild-from-scratch after v1)',
        ],
      },
    ],
  },
  {
    group: 'batch-003',
    label: 'Batch 003',
    description:
      'Sterile workspace study. 353 generated exhibits across 3 models and 2 conditions, with 352 published after one audit rejection.',
    constraints: [
      {
        name: 'Sterile Workspace',
        summary: 'Each agent runs in an empty temp directory with only four paths visible.',
        details: [
          'Workspace contains only: constraints.md, prompt.md, exhibits/<slug>/, pending/<slug>.json',
          'No gallery shell, .cursorrules, CLAUDE.md, node_modules, or .batch history',
          'Results copied back to project root after agent completes',
          'Workspace deleted after each run',
        ],
      },
      {
        name: 'Frozen Prompts',
        summary: 'Two prompt templates (control and forced-iteration), committed and hashed before generation.',
        details: [
          'No model name, version, or ID in the prompt',
          'No technology list (eliminates list-ordering confound)',
          'Only {{slug}} and {{date}} are substituted per exhibit',
          'Template hash stored in manifest config for provenance',
        ],
      },
      {
        name: 'Two Conditions',
        summary: 'Control-Sterile (baseline) and Forced-Iteration (self-critique then rebuild).',
        details: [
          'Control-Sterile: standard creative prompt, no tech list, no model identity',
          'Forced-Iteration: same as control plus mandatory self-critique and rebuild from scratch',
          'Condition stored explicitly in exhibit.condition field',
          'Target was 60 exhibits per model per condition; seven GPT generation failures and one audit rejection produced 352 public records',
        ],
      },
      {
        name: 'Technical Sandbox',
        summary: 'Same iframe sandbox as all batches.',
        details: [
          'Entry point: public/exhibits/{slug}/index.html',
          'All asset paths must be relative',
          'iframe sandbox: allow-scripts',
          'No popups, external form submissions, or parent frame access',
          'Must set an explicit background color and design for fluid sizing',
        ],
      },
    ],
  },
  {
    group: 'mixed',
    label: 'Mixed',
    description:
      'Multi-turn sessions using the batch pipeline. Same sandbox constraints as Batch 001, but with iterative refinement.',
    constraints: [
      {
        name: 'Technical Sandbox',
        summary: 'Same iframe sandbox rules as Batch 001.',
        details: [
          'Entry point: public/exhibits/{slug}/index.html',
          'All asset paths must be relative',
          'iframe sandbox: allow-scripts',
          'No popups, external form submissions, or parent frame access',
          'Must set an explicit background color and design for fluid sizing',
        ],
      },
      {
        name: 'Multi-Turn Format',
        summary: 'Models get multiple agentic turns to build and refine their exhibit.',
        details: [
          'Higher turn limits allow iterative development and self-correction',
          'Models can test, review, and revise their own work across turns',
          'Same creative isolation rules apply throughout all turns',
          'Produces categorically more ambitious output than single-turn batch',
        ],
      },
    ],
  },
];

export { sourceProfiles };

export function getSourceProfile(group: BatchGroup): SourceProfile | undefined {
  return sourceProfiles.find((p) => p.group === group);
}
