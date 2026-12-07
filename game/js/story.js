// story.js — the story of The Lighthouse That Ate The Tide.
// All text the game speaks lives here, in one place, so the painter and the
// state machine never carry dialogue. The economy is fixed by one rule:
// every LIGHT costs exactly one name, and every LIGHT banks 300 coins.
//   banked = 300 + 300 * lights        (0 -> 300, 1 -> 600, 2 -> 900, 3 -> 1,200)
//   boats home on BURN = 7, on KEEP = 4.
'use strict';

var STORY = {
  title: 'THE LIGHTHOUSE THAT ATE THE TIDE',
  names: ['ANNA', 'TOM', 'ELLA'],
  intro: {
    speaker: 'BRAM — HARBORMASTER',
    line: 'Mara — seven boats out there on dry sand. Light the lamp three times, or the tide takes them at dawn.'
  },
  idle: {
    speaker: 'MARA — LAST KEEPER',
    line: 'The lamp waits. Three names for three lights — and the last name is the dearest.'
  },
  logbook: {
    speaker: 'THE LOGBOOK',
    line: 'The sea climbs. The lamp drinks. Three names for three lights — and the last name is the dearest.'
  },
  window: {
    speaker: 'MARA — LAST KEEPER',
    line: 'The sea is climbing the glass. The whirlpool is already drinking the light back.'
  },
  gauge: {
    speaker: 'MARA — LAST KEEPER',
    line: 'Tide +{tide}m and rising. The sand will be gone by dawn.'
  },
  jars: {
    speaker: 'MARA — LAST KEEPER',
    line: 'Three jars. ANNA, TOM, ELLA. Each burns for one LIGHT.'
  },
  lampNoJar: {
    speaker: 'THE BRASS LAMP',
    line: 'Oil only primes the wick. A name is what burns.'
  },
  lampNoJarsLeft: {
    speaker: 'THE BRASS LAMP',
    line: 'No jars left on the shelf. The lamp has drunk them all.'
  },
  take: {
    ANNA: { speaker: 'MARA — LAST KEEPER', line: 'You take the jar marked ANNA. It is warm, like a hand you remember.' },
    TOM: { speaker: 'MARA — LAST KEEPER', line: 'You take the jar marked TOM. It smells of sawdust and lamp oil.' },
    ELLA: { speaker: 'MARA — LAST KEEPER', line: 'You hold ELLA. Her name is warm in the glass. Put her in, and she burns for one LIGHT. There is no taking it back.' }
  },
  burn: {
    ANNA: {
      speaker: 'BRAM — HARBORMASTER',
      line: 'ANNA... She taught you the Tide Verse. The boats will remember.',
      follow: 'The lamp takes the name. LIGHT 1/3 — the first beam cuts the dark.'
    },
    TOM: {
      speaker: 'BRAM — HARBORMASTER',
      line: 'TOM... He mended the lamp glass with his own hands. Light the rest, Mara.',
      follow: 'The lamp takes the name. LIGHT 2/3 — the sea is climbing faster now.'
    }
  },
  tube: {
    fresh: { speaker: 'BRAM — HARBORMASTER', line: 'Mara — seven boats out there on dry sand. Light the lamp three times, or the tide takes them at dawn.' },
    one: { speaker: 'BRAM — HARBORMASTER', line: 'One light lit. ANNA watches from the glass now. Two more, Mara.' },
    two: { speaker: 'BRAM — HARBORMASTER', line: 'Two lights. ANNA and TOM both. The last jar is the hardest one, I know.' },
    done: { speaker: 'BRAM — HARBORMASTER', line: 'Three lights. You did it, Mara. Look — the boats are coming home.' }
  },
  decision: {
    speaker: 'MARA — LAST KEEPER',
    line: 'One LIGHT left. One name left. The lamp is thirsty, the tide is at the glass, and ELLA is warm in your hands.'
  },
  ending: {
    burn: { speaker: 'MARA — LAST KEEPER', line: 'Three lights. Seven boats home. The tide gives back what the lamp was owed.' },
    keep: { speaker: 'MARA — LAST KEEPER', line: 'Two lights. Four boats home. Three still sleep on the sand — but ELLA is still warm in your hands.' }
  },
  replay: {
    speaker: 'MARA — LAST KEEPER',
    line: 'Press R to keep again — the tide always comes back.'
  }
};

// The ledger, from one rule only. Every number on every frame comes from
// this function, so the frame can never contradict itself.
function ledger(lights) {
  return {
    banked: 300 + 300 * lights,
    burned: lights,
    kept: 3 - lights,
    boatsBurn: 7,
    boatsKeep: 4
  };
}

// Which names are still on the shelf, given the lights already lit.
function jarsLeft(lights) {
  return STORY.names.slice(lights);
}
