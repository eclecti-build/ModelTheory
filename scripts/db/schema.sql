-- Model Theory exhibits database schema
-- Source of truth: dataset/exhibits.json (flattened HF dataset format)

CREATE TABLE IF NOT EXISTS exhibits (
  -- Identity & metadata
  slug            TEXT PRIMARY KEY,
  title           TEXT NOT NULL,
  model           TEXT NOT NULL,
  modelVersion    TEXT,
  description     TEXT NOT NULL,
  date            TEXT NOT NULL,       -- ISO 8601 (YYYY-MM-DD)
  tags            TEXT,                -- Comma-separated
  published       INTEGER NOT NULL DEFAULT 0,  -- 0/1
  tool            TEXT NOT NULL,       -- claude-code | cursor | chatgpt | api | other
  guardrails      INTEGER NOT NULL DEFAULT 0,

  -- Batch & condition
  batchId         TEXT,
  batchGroup      TEXT,                -- original | batch-001 | batch-002 | mixed
  condition       TEXT,                -- A | B | C | D | E (Batch 002 only)

  -- Creation session metrics
  creation_modelId            TEXT,
  creation_turns              INTEGER,
  creation_tool               TEXT,
  creation_contextWindowSize  INTEGER,
  creation_contextUtilization INTEGER,  -- 0-100
  creation_durationMinutes    INTEGER,
  creation_costUsd            REAL,

  -- Static analysis: code metrics
  fileCount       INTEGER,
  totalBytes      INTEGER,
  linesOfCode     INTEGER,
  lines_html      INTEGER,
  lines_js        INTEGER,
  lines_css       INTEGER,

  -- Static analysis: technology flags (0/1)
  tech_canvas2d       INTEGER DEFAULT 0,
  tech_webgl          INTEGER DEFAULT 0,
  tech_svg            INTEGER DEFAULT 0,
  tech_webAudio       INTEGER DEFAULT 0,
  tech_threeJs        INTEGER DEFAULT 0,
  tech_webWorkers     INTEGER DEFAULT 0,
  tech_cssAnimations  INTEGER DEFAULT 0,
  tech_webAssembly    INTEGER DEFAULT 0,

  -- Static analysis: input patterns (0/1)
  input_mouse     INTEGER DEFAULT 0,
  input_touch     INTEGER DEFAULT 0,
  input_keyboard  INTEGER DEFAULT 0,
  input_click     INTEGER DEFAULT 0,
  input_scroll    INTEGER DEFAULT 0,

  -- Static analysis: mobile compatibility (0/1)
  mobile_hasViewportMeta  INTEGER DEFAULT 0,
  mobile_hasTouchEvents   INTEGER DEFAULT 0,
  mobile_hasMediaQueries  INTEGER DEFAULT 0,
  mobile_hasMatchMedia    INTEGER DEFAULT 0,

  -- Static analysis: visual & content
  backgroundColor TEXT,
  accentColors    TEXT,
  cdnUrls         TEXT,
  instructionText TEXT,
  extractedTitle  TEXT
);

-- Indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_exhibits_model       ON exhibits(model);
CREATE INDEX IF NOT EXISTS idx_exhibits_batchGroup  ON exhibits(batchGroup);
CREATE INDEX IF NOT EXISTS idx_exhibits_condition    ON exhibits(condition);
CREATE INDEX IF NOT EXISTS idx_exhibits_published    ON exhibits(published);
CREATE INDEX IF NOT EXISTS idx_exhibits_date         ON exhibits(date);
CREATE INDEX IF NOT EXISTS idx_exhibits_tool         ON exhibits(tool);

-- Composite index for batch-002 factorial queries (model x condition)
CREATE INDEX IF NOT EXISTS idx_exhibits_model_condition ON exhibits(model, condition);
