// rng.js — tiny seeded random number generator (mulberry32) plus helpers.
// Levels are generated from a fixed seed so every play of a level is the same
// maze; "New maze" re-rolls with a fresh random seed.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Random integer in [min, max).
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min));
}

// Fisher-Yates shuffle, in place, driven by the seeded rng.
export function shuffle(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

// A fresh unpredictable seed from the clock and Math.random.
export function freshSeed() {
  return (Date.now() ^ (Math.floor(Math.random() * 0xffffffff) >>> 0)) >>> 0;
}
