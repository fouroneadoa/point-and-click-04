// rng.js — seeded deterministic randomness for the painter.
// Every stroke, star, rain drop and grain speck in the game comes from
// these generators, so the same scene renders the same pixels every run.
'use strict';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A tiny deterministic hash of a string, so each scene/element gets its own
// stable seed without sharing one global sequence.
function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seedStr) {
  const next = mulberry32(hashSeed(seedStr));
  return {
    next: next,
    range: function (lo, hi) { return lo + (hi - lo) * next(); },
    pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
    int: function (lo, hi) { return Math.floor(lo + (hi - lo + 1) * next()); },
    // Small symmetric wobble, used to break perfect straight lines so
    // strokes read hand-drawn instead of vector-perfect.
    wobble: function (amp) { return (next() - 0.5) * 2 * amp; },
    // Approximate gaussian in [-1, 1] for natural-looking scatter.
    gauss: function () { return (next() + next() + next() - 1.5) / 1.5; }
  };
}
