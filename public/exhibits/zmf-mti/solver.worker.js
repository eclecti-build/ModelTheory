/* eslint-disable no-restricted-globals */

function popcount32(x) {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24;
}

function mismatchesForCandidate({ side, x, y, mappedPairs, adjA, adjB, n }) {
  // side: "A" means Spoiler picked x in A, we consider y in B. For "B" swap roles.
  let m = 0;
  for (let i = 0; i < mappedPairs.length; i++) {
    const a = mappedPairs[i].a;
    const b = mappedPairs[i].b;
    if (side === "A") {
      const ax = (adjA[x][a >>> 5] >>> (a & 31)) & 1;
      const by = (adjB[y][b >>> 5] >>> (b & 31)) & 1;
      if (ax !== by) m++;
    } else {
      const bx = (adjB[x][b >>> 5] >>> (b & 31)) & 1;
      const ay = (adjA[y][a >>> 5] >>> (a & 31)) & 1;
      if (bx !== ay) m++;
    }
  }
  return m;
}

function degreeBitset(row) {
  let d = 0;
  for (let i = 0; i < row.length; i++) d += popcount32(row[i] | 0);
  return d;
}

self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || msg.type !== "pick") return;

  const { n, side, x, usedA, usedB, mappedPairs, adjA, adjB } = msg.payload;

  // Choose y in the other graph that minimizes mismatches with mapped pairs.
  // Tie breaks by degree proximity, then by a stable smallest index.
  const degX = side === "A" ? degreeBitset(adjA[x]) : degreeBitset(adjB[x]);

  let best = { y: -1, mis: Infinity, degGap: Infinity };
  if (side === "A") {
    for (let y = 0; y < n; y++) {
      if (usedB[y]) continue;
      const mis = mismatchesForCandidate({ side, x, y, mappedPairs, adjA, adjB, n });
      if (mis > best.mis) continue;
      const degY = degreeBitset(adjB[y]);
      const degGap = Math.abs(degX - degY);
      if (mis < best.mis || (mis === best.mis && degGap < best.degGap) || (mis === best.mis && degGap === best.degGap && y < best.y)) {
        best = { y, mis, degGap };
      }
      if (best.mis === 0 && best.degGap === 0) break;
    }
  } else {
    for (let y = 0; y < n; y++) {
      if (usedA[y]) continue;
      const mis = mismatchesForCandidate({ side, x, y, mappedPairs, adjA, adjB, n });
      if (mis > best.mis) continue;
      const degY = degreeBitset(adjA[y]);
      const degGap = Math.abs(degX - degY);
      if (mis < best.mis || (mis === best.mis && degGap < best.degGap) || (mis === best.mis && degGap === best.degGap && y < best.y)) {
        best = { y, mis, degGap };
      }
      if (best.mis === 0 && best.degGap === 0) break;
    }
  }

  if (best.y === -1) {
    // Fallback: everything is used, return something to avoid deadlock.
    best = { y: 0, mis: 999, degGap: 999 };
  }

  self.postMessage({
    type: "reply",
    payload: { y: best.y, mis: best.mis },
  });
};

