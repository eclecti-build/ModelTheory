/* eslint-disable no-restricted-globals */
// Worker holds adjacency matrices and evaluates simple move heuristics.

let n = 0;
let adjA = null; // Uint8Array n*n
let adjB = null; // Uint8Array n*n

function idx(i, j) {
  return i * n + j;
}

function canPairAtoB(a, b, mapAtoB, mapBtoA) {
  if (mapAtoB[a] !== -1) return mapAtoB[a] === b;
  if (mapBtoA[b] !== -1) return false;
  // Check adjacency consistency against existing pairs.
  for (let a2 = 0; a2 < n; a2++) {
    const b2 = mapAtoB[a2];
    if (b2 === -1) continue;
    if (adjA[idx(a, a2)] !== adjB[idx(b, b2)]) return false;
  }
  return true;
}

function canPairBtoA(b, a, mapAtoB, mapBtoA) {
  if (mapBtoA[b] !== -1) return mapBtoA[b] === a;
  if (mapAtoB[a] !== -1) return false;
  for (let b2 = 0; b2 < n; b2++) {
    const a2 = mapBtoA[b2];
    if (a2 === -1) continue;
    if (adjB[idx(b, b2)] !== adjA[idx(a, a2)]) return false;
  }
  return true;
}

function legalRepliesForSpoilerPick(spoilerSide, spoilerNode, mapAtoB, mapBtoA) {
  const replies = [];
  if (spoilerSide === "A") {
    for (let b = 0; b < n; b++) {
      if (canPairAtoB(spoilerNode, b, mapAtoB, mapBtoA)) replies.push(b);
    }
    return { replySide: "B", replies };
  }
  for (let a = 0; a < n; a++) {
    if (canPairBtoA(spoilerNode, a, mapAtoB, mapBtoA)) replies.push(a);
  }
  return { replySide: "A", replies };
}

function bestSpoilerMove(mapAtoB, mapBtoA) {
  // One-ply heuristic: choose a pick that minimizes the number of legal replies.
  // Break ties randomly to keep it from feeling deterministic.
  const candidates = [];
  let bestCount = Infinity;

  for (const spoilerSide of ["A", "B"]) {
    for (let v = 0; v < n; v++) {
      const { replies } = legalRepliesForSpoilerPick(spoilerSide, v, mapAtoB, mapBtoA);
      const c = replies.length;
      if (c < bestCount) {
        bestCount = c;
        candidates.length = 0;
        candidates.push({ spoilerSide, v, c });
      } else if (c === bestCount) {
        candidates.push({ spoilerSide, v, c });
      }
    }
  }

  if (!candidates.length) return null;
  return candidates[(Math.random() * candidates.length) | 0];
}

self.onmessage = (e) => {
  const msg = e.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "setGraphs") {
    n = msg.n | 0;
    adjA = msg.adjA;
    adjB = msg.adjB;
    self.postMessage({ type: "setGraphs:ok" });
    return;
  }

  if (!adjA || !adjB || !n) {
    self.postMessage({ type: "error", message: "Worker not initialized." });
    return;
  }

  if (msg.type === "legalReplies") {
    const { spoilerSide, spoilerNode, mapAtoB, mapBtoA } = msg;
    const out = legalRepliesForSpoilerPick(spoilerSide, spoilerNode | 0, mapAtoB, mapBtoA);
    self.postMessage({ type: "legalReplies:result", requestId: msg.requestId, ...out });
    return;
  }

  if (msg.type === "bestSpoilerMove") {
    const pick = bestSpoilerMove(msg.mapAtoB, msg.mapBtoA);
    self.postMessage({ type: "bestSpoilerMove:result", requestId: msg.requestId, pick });
    return;
  }
};

