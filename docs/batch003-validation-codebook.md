# Batch 003 Manual Validation Codebook

## Purpose
This codebook defines how to manually classify exhibits on primary and secondary
outcomes for Batch 003. Two independent reviewers code a stratified subset.
Disagreements are adjudicated before confirmatory analysis.

## Validation set
- All exhibits classified as `unknown` background by the extractor
- All exhibits positive for WebGL or Three.js
- All exhibits contributing to top-3 repeated titles per model
- A stratified random 15% of remaining exhibits (balanced by model and condition)

## Primary outcomes

### Canvas 2D (binary)
- **Positive**: The exhibit creates a `<canvas>` element AND calls
  `getContext('2d')` or uses 2D canvas drawing methods (fillRect, arc,
  lineTo, drawImage, etc.) as its primary rendering surface
- **Negative**: No canvas element, or canvas is used only for WebGL context,
  or canvas is incidental (e.g., a tiny offscreen buffer while SVG is the
  main display)
- **Edge cases**: If both Canvas 2D and SVG are used as co-equal rendering
  surfaces, code as Positive for Canvas 2D and note in comments

### Background classification (dark / light / mid / unknown)
- Open the exhibit's entry point HTML file
- Find the background color set on `<html>` or `<body>` (inline style,
  `<style>` block, or linked CSS)
- If the background is a CSS variable, resolve it from the same file
- If the background is a gradient, use the base layer (last color stop)
- Classify:
  - **Dark**: perceived luminance < 30 (use any standard formula, or
    eyeball: "would white text be readable on this?")
  - **Light**: perceived luminance > 70
  - **Mid**: 30-70
  - **Unknown**: cannot determine (no background set, or unresolvable
    CSS variable referencing external file)

## Secondary outcomes

### Web Audio (binary)
- **Positive**: Creates an AudioContext or uses Web Audio API methods
- **Negative**: No audio

### Keyboard interaction (binary)
- **Positive**: Registers `keydown`, `keyup`, or `keypress` event listeners
- **Negative**: No keyboard listeners

### Lines of code
- Count with `wc -l` across all files in the exhibit directory
- Compare to extractor's `linesOfCode` field
- Flag if discrepancy > 5%

## Reviewer protocol
1. Open the exhibit source files (NOT the rendered exhibit)
2. Code each outcome independently
3. Record in a spreadsheet: slug, canvas_2d, background_class,
   web_audio, keyboard, loc_manual, notes
4. Do not consult the extractor's output until after coding
5. After both reviewers finish, compare and adjudicate disagreements

## Threshold
If primary-outcome disagreement exceeds 5% on the audited set,
pause and fix the extractor before running confirmatory tests.
