// A tiny seeded random number generator (mulberry32): the same seed always deals the same
// match, so a screenshot staged from a seed is a render of a real game, not a posed picture.

export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** A float in [min, max). */
    range(min, max) { return min + next() * (max - min); },
    /** An integer in [min, max]. */
    int(min, max) { return min + Math.floor(next() * (max - min + 1)); },
    /** True with probability p. */
    chance(p) { return next() < p; },
    /** -1 or 1, equally likely. */
    sign() { return next() < 0.5 ? -1 : 1; },
  };
}
