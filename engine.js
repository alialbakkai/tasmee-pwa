/* Deterministic word alignment (port of engine/align.py). Never generates Quranic text. */
(function (root) {
  const MARKER = /[\uFB50-\uFDFF]/g;
  const MAP = { "ٱ": "ا", "أ": "ا", "إ": "ا", "آ": "ا", "ى": "ي", "ـ": "" };
  function normalize(w) {
    w = w.replace(MARKER, "").replace(/[ٱأإآىـ]/g, c => MAP[c]);
    return Array.from(w).filter(c => /\p{L}/u.test(c)).join("");
  }
  // Comparison key: consonant skeleton. Tolerates orthography differences between speech-recognizer output
  // (usually Hafs-style spelling) and the Uthmani Qalun spelling. Trade-off: weak-letter-only differences are not detected.
  function skeleton(n) {
    return Array.from(n).filter(c => /[\u0621-\u063A\u0641-\u064A]/.test(c)).join("")
      .replace(/[اويىءؤئ]/g, "").replace(/ة/g, "ه");
  }
  function lev(a, b) {
    const n = a.length, m = b.length; let prev = Array.from({ length: m + 1 }, (_, i) => i);
    for (let i = 1; i <= n; i++) { const cur = [i];
      for (let j = 1; j <= m; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0));
      prev = cur; }
    return prev[m];
  }
  function cost(a, b) { if (a === b) return 0; const mx = Math.max(a.length, b.length) || 1; return Math.min(1.8, 0.4 + 1.4 * lev(a, b) / mx); }
  const LOW = 0.6;
  /* ref: array of {key}; start: index into ref; hyp: [{key, conf}] -> {events, next} */
  function align(ref, start, hyp) {
    const n = hyp.length, R = Math.min(n + 8, ref.length - start), D = [], B = [];
    for (let i = 0; i <= R; i++) { D.push(new Array(n + 1).fill(0)); B.push(new Array(n + 1).fill(null)); }
    for (let i = 1; i <= R; i++) { D[i][0] = i; B[i][0] = "D"; }
    for (let j = 1; j <= n; j++) { D[0][j] = j; B[0][j] = "I"; }
    for (let i = 1; i <= R; i++) for (let j = 1; j <= n; j++) {
      const m = D[i - 1][j - 1] + cost(ref[start + i - 1].key, hyp[j - 1].key), d = D[i - 1][j] + 1, ins = D[i][j - 1] + 1;
      if (m <= d && m <= ins) { D[i][j] = m; B[i][j] = "M"; } else if (d <= ins) { D[i][j] = d; B[i][j] = "D"; } else { D[i][j] = ins; B[i][j] = "I"; }
    }
    // A final wrong word is more likely a substitution than a stray insertion: penalise ending the alignment on an insertion.
    const endCost = i => D[i][n] + (n > 0 && B[i][n] === "I" ? 0.9 : 0);
    let iEnd = 0; for (let i = 1; i <= R; i++) if (endCost(i) < endCost(iEnd)) iEnd = i;
    const ev = []; let i = iEnd, j = n;
    while (i > 0 || j > 0) { const b = B[i][j];
      if (b === "M") { const h = hyp[j - 1], r = ref[start + i - 1];
        let k = r.key === h.key ? "ok" : "substitution"; if (k !== "ok" && h.conf < LOW) k = "uncertain";
        ev.push({ kind: k, ref: start + i - 1, hyp: j - 1 }); i--; j--; }
      else if (b === "D") { ev.push({ kind: "omission", ref: start + i - 1, hyp: null }); i--; }
      else { ev.push({ kind: "insertion", ref: null, hyp: j - 1 }); j--; } }
    ev.reverse(); return { events: ev, next: start + iEnd };
  }
  const api = { normalize, skeleton, align, cost, LOW };
  if (typeof module !== "undefined") module.exports = api; else root.Engine = api;
})(this);
