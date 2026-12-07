// game.js — the state machine of The Lighthouse That Ate The Tide.
// One job: hold the state, answer clicks and keys, and tell the painter
// what to draw. All drawing lives in painter.js; all words in story.js.
//
// Flow: read the logbook, take a memory jar, burn it in the brass lamp for
// one LIGHT. Two names burn easily. The third name, ELLA, is a priced
// decision: BURN her for LIGHT 3/3, 7 boats home, BANK 1,200 — or KEEP her
// for LIGHT 2/3, 4 boats home, BANK 900. Both endings are real endings.
'use strict';

var canvas, ctx;
var T0 = 0;            // frozen time for screenshots; advances live otherwise
var shotMode = null;   // null = live play; otherwise a staged shot name

var S = {
  lights: 0,
  burned: [],          // names already burned, in order
  held: null,          // jar currently in Mara's hands
  tide: 0,             // metres, +0 to +12
  dawnMin: 48,         // minutes to dawn
  scene: 'room',       // 'room' | 'climax' | 'dawn'
  ending: null,        // 'burn' | 'keep' once decided
  decision: false,     // the BURN/KEEP panel is open
  speaker: STORY.intro.speaker,
  line: STORY.intro.line,
  q: [],               // follow-up lines waiting behind the current one
  maraX: 460,          // Mara's feet, scene coordinates
  walkTo: null,        // x she is walking toward
  pending: null,       // hotspot id to run when she arrives
  hover: null,         // hotspot id under the cursor
  banked: 300,
  shot: null
};

function refreshLedger() {
  var L = ledger(S.lights);
  S.banked = L.banked;
}

function say(speaker, line) {
  S.speaker = speaker;
  S.line = line;
}

function sayEntry(e) {
  say(e.speaker, e.line);
}

function idleLine() {
  if (S.ending) { sayEntry(STORY.ending[S.ending]); return; }
  if (S.decision) { sayEntry(STORY.decision); return; }
  sayEntry(STORY.idle);
}

function advanceDialogue() {
  if (S.q.length) {
    var next = S.q.shift();
    say(next.speaker, next.line);
  } else {
    idleLine();
  }
}

// ---- hotspots: six, each with a ring, a label and a stand position ----
var HOTSPOTS = [
  { id: 'window', label: 'LOOK — THE GREAT WINDOW', x: 390, y: 250, r: 88, ly: 442, standX: 460,
    visible: function (s) { return s.scene === 'room'; } },
  { id: 'gauge', label: 'LOOK — TIDE GAUGE', x: 930, y: 150, r: 52, ly: 216, standX: 760,
    visible: function (s) { return s.scene === 'room'; } },
  { id: 'jars', label: 'TAKE — MEMORY JARS', x: 1010, y: 300, r: 68, ly: 386, standX: 800,
    visible: function (s) { return s.scene === 'room'; } },
  { id: 'lamp', label: 'USE — THE BRASS LAMP', x: 620, y: 250, r: 66, ly: 120, standX: 540,
    visible: function (s) { return s.scene === 'room'; } },
  { id: 'tube', label: 'TALK — SPEAKING TUBE', x: 200, y: 400, r: 66, ly: 518, standX: 300,
    visible: function (s) { return s.scene === 'room'; } },
  { id: 'logbook', label: 'LOOK — LOGBOOK', x: 370, y: 470, r: 42, ly: 516, standX: 400,
    visible: function (s) { return s.scene === 'room'; } }
];

// The two decision buttons, in the same coordinates the painter uses.
var DECISION_BUTTONS = [
  { id: 'burn', x: 576, y: 380, w: 280, h: 74 },
  { id: 'keep', x: 884, y: 380, w: 280, h: 74 }
];

function visibleHotspots() {
  return HOTSPOTS.filter(function (hs) { return hs.visible(S); });
}

function hotspotAt(x, y) {
  var list = visibleHotspots();
  for (var i = 0; i < list.length; i++) {
    var hs = list[i];
    var dx = x - hs.x, dy = y - hs.y;
    if (dx * dx + dy * dy <= (hs.r + 14) * (hs.r + 14)) return hs;
  }
  return null;
}

// ---- actions: what each hotspot does ----
// Walking first, acting on arrival: clicking a far hotspot while Mara is
// walking queues the action behind her steps (L-PNC-02 — an action must
// never fire from across the room).
function runHotspot(hs) {
  if (Math.abs(S.maraX - hs.standX) > 24) {
    S.walkTo = hs.standX;
    S.pending = hs.id;
    return;
  }
  doHotspot(hs.id);
}

function doHotspot(id) {
  S.pending = null;
  if (id === 'window') { sayEntry(STORY.window); return; }
  if (id === 'gauge') {
    say(STORY.gauge.speaker, STORY.gauge.line.replace('{tide}', String(S.tide)));
    return;
  }
  if (id === 'logbook') { sayEntry(STORY.logbook); return; }
  if (id === 'tube') {
    if (S.lights === 0) sayEntry(STORY.tube.fresh);
    else if (S.lights === 1) sayEntry(STORY.tube.one);
    else if (S.lights === 2) sayEntry(STORY.tube.two);
    else sayEntry(STORY.tube.done);
    return;
  }
  if (id === 'jars') {
    if (S.held) { say('MARA — LAST KEEPER', 'Your hands are already full. Burn what you hold, or keep holding it.'); return; }
    var left = jarsLeft(S.lights);
    if (!left.length) { sayEntry(STORY.jars); return; }
    S.held = left[0];
    sayEntry(STORY.take[S.held]);
    return;
  }
  if (id === 'lamp') {
    if (S.decision || S.ending) return;
    if (!S.held) {
      if (jarsLeft(S.lights).length) sayEntry(STORY.lampNoJar);
      else sayEntry(STORY.lampNoJarsLeft);
      return;
    }
    var name = S.held;
    if (S.lights === 2) {
      // The last name is never burned by accident: it opens the decision.
      S.decision = true;
      S.scene = 'climax';
      sayEntry(STORY.decision);
      return;
    }
    burnName(name);
    return;
  }
}

function burnName(name) {
  S.burned.push(name);
  S.held = null;
  S.lights += 1;
  refreshLedger();
  var e = STORY.burn[name];
  say(e.speaker, e.line);
  S.q.push({ speaker: 'THE BRASS LAMP', line: e.follow });
}

function decide(which) {
  if (!S.decision) return;
  S.decision = false;
  S.ending = which;
  if (which === 'burn') {
    S.burned.push('ELLA');
    S.held = null;
    S.lights = 3;
    refreshLedger();
  }
  S.scene = 'dawn';
  sayEntry(STORY.ending[which]);
  S.q.push({ speaker: 'MARA — LAST KEEPER', line: STORY.replay.line });
}

function waitEight() {
  if (S.ending || S.decision) return;
  if (S.dawnMin <= 8) {
    say('BRAM — HARBORMASTER', 'Eight minutes left, Mara. Decide — the tide will not wait for the lamp.');
    return;
  }
  S.dawnMin -= 8;
  S.tide = Math.min(12, S.tide + 2);
  say('MARA — LAST KEEPER', 'You wait. The tide climbs to +' + S.tide + 'm. Dawn in 00:' + String(S.dawnMin).padStart(2, '0') + '.');
}

function resetGame() {
  S.lights = 0; S.burned = []; S.held = null;
  S.tide = 0; S.dawnMin = 48;
  S.scene = 'room'; S.ending = null; S.decision = false;
  S.q = []; S.maraX = 460; S.walkTo = null; S.pending = null;
  refreshLedger();
  sayEntry(STORY.intro);
}

// ---- input ----
function scenePoint(ev) {
  var r = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - r.left) * (W / r.width),
    y: (ev.clientY - r.top) * (H / r.height)
  };
}

function onClick(ev) {
  var p = scenePoint(ev);
  if (S.ending) {
    if (p.y > INV_Y) { resetGame(); return; }
    advanceDialogue();
    return;
  }
  if (S.decision) {
    for (var i = 0; i < DECISION_BUTTONS.length; i++) {
      var b = DECISION_BUTTONS[i];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
        decide(b.id);
        return;
      }
    }
    return;
  }
  // The clock waits 8 minutes.
  if (p.y < HUD_H && p.x > 540 && p.x < 740) { waitEight(); return; }
  var hs = hotspotAt(p.x, p.y);
  if (hs) { runHotspot(hs); return; }
  if (p.y > DLG_Y) { advanceDialogue(); return; }
}

function onMove(ev) {
  var p = scenePoint(ev);
  var hs = S.decision ? null : hotspotAt(p.x, p.y);
  S.hover = hs ? hs.id : null;
  var overButton = false;
  if (S.decision) {
    for (var i = 0; i < DECISION_BUTTONS.length; i++) {
      var b = DECISION_BUTTONS[i];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) overButton = true;
    }
  }
  var overClock = p.y < HUD_H && p.x > 540 && p.x < 740;
  canvas.style.cursor = (hs || overButton || overClock) ? 'pointer' : 'default';
}

function onKey(ev) {
  var k = ev.key;
  if (S.decision) {
    if (k === '1') decide('burn');
    else if (k === '2') decide('keep');
    return;
  }
  if (k >= '1' && k <= '6') {
    var list = visibleHotspots();
    var hs = list[parseInt(k, 10) - 1];
    if (hs) runHotspot(hs);
    return;
  }
  if (k === 'Enter' || k === ' ') { advanceDialogue(); ev.preventDefault(); return; }
  if (k === 'w' || k === 'W') { waitEight(); return; }
  if ((k === 'r' || k === 'R') && S.ending) { resetGame(); return; }
  if (k === 'Tab') {
    var list2 = visibleHotspots();
    var idx = list2.findIndex(function (h) { return h.id === S.hover; });
    var next = list2[(idx + 1) % list2.length];
    S.hover = next ? next.id : null;
    ev.preventDefault();
  }
}

// ---- render ----
function paintFrame(t) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#070b18';
  ctx.fillRect(0, 0, W, H);
  var view = {
    lights: S.lights, burned: S.burned, held: S.held, tide: S.tide,
    dawnMin: S.dawnMin, ending: S.ending, shot: S.shot, scene: S.scene,
    speaker: S.speaker, line: S.line,
    inventory: S.held ? ['BRASS KEY', 'JAR "' + S.held + '"'] : ['BRASS KEY', 'JAR — (empty hands)'],
    banked: S.banked,
    hotspots: HOTSPOTS
  };
  if (S.scene === 'room') paintLampRoom(ctx, view, t);
  else if (S.scene === 'climax') paintClimax(ctx, view, t);
  else paintDawn(ctx, view, t);
  paintHUD(ctx, view);
  if (S.scene === 'room') paintHotspots(ctx, view, S.hover);
  paintDialogueBar(ctx, view);
  paintInventoryBar(ctx, view);
  // Film grain + vignette last, over the whole frame.
  grain(ctx, makeRng('grain-' + (S.shot || S.scene)), 0.05);
  vignette(ctx);
}

var lastNow = 0;

function frame(now) {
  var t = shotMode ? 1.7 : now / 1000;
  // Mara walks toward her target, then acts on arrival. Time-based, not
  // frame-based, so a slow display still walks at 150 px/s.
  if (S.walkTo !== null) {
    var dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 1 / 60;
    var dx = S.walkTo - S.maraX;
    var step = 150 * dt;
    if (Math.abs(dx) <= step) {
      S.maraX = S.walkTo;
      S.walkTo = null;
      var pid = S.pending;
      if (pid) {
        S.pending = null;
        var hs = HOTSPOTS.find(function (h) { return h.id === pid; });
        if (hs) doHotspot(hs.id);
      }
    } else {
      S.maraX += Math.sign(dx) * step;
    }
  }
  lastNow = now;
  paintFrame(t);
  if (!shotMode) requestAnimationFrame(frame);
}

// ---- shot staging: ?shot=setup|mid|climax|dawn(&ending=keep) ----
// The maker stages exact states for screenshots; the game stays playable
// in every staged state.
function stageShot(name, ending) {
  resetGame();
  shotMode = name;
  S.shot = name;
  if (name === 'setup') {
    // Initial state, as resetGame leaves it.
  } else if (name === 'mid') {
    S.lights = 1; S.burned = ['ANNA']; S.held = 'TOM';
    S.tide = 5; S.dawnMin = 29; S.maraX = 520;
    refreshLedger();
    say(STORY.burn.ANNA.speaker, STORY.burn.ANNA.line);
  } else if (name === 'climax') {
    S.lights = 2; S.burned = ['ANNA', 'TOM']; S.held = 'ELLA';
    S.tide = 10; S.dawnMin = 7; S.maraX = 460;
    S.decision = true; S.scene = 'climax';
    refreshLedger();
    sayEntry(STORY.decision);
  } else if (name === 'dawn') {
    S.ending = ending === 'keep' ? 'keep' : 'burn';
    if (S.ending === 'burn') { S.lights = 3; S.burned = ['ANNA', 'TOM', 'ELLA']; }
    else { S.lights = 2; S.burned = ['ANNA', 'TOM']; }
    S.held = null; S.tide = 12; S.dawnMin = 0;
    S.scene = 'dawn';
    refreshLedger();
    sayEntry(STORY.ending[S.ending]);
  }
  paintFrame(1.7);
}

function boot() {
  canvas = document.getElementById('game');
  ctx = canvas.getContext('2d');
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('mousemove', onMove);
  document.addEventListener('keydown', onKey);
  var params = new URLSearchParams(window.location.search);
  var shot = params.get('shot');
  var ending = params.get('ending');
  if (shot) {
    stageShot(shot, ending);
    document.title = 'shot:' + shot;
  } else {
    requestAnimationFrame(frame);
  }
  // Expose a tiny probe handle for the maker's playtests.
  window.__pnc = {
    state: function () {
      return { lights: S.lights, burned: S.burned.slice(), held: S.held,
        banked: S.banked, tide: S.tide, dawnMin: S.dawnMin,
        scene: S.scene, ending: S.ending, decision: S.decision };
    },
    clickAt: function (x, y) {
      onClick({ clientX: x, clientY: y });
    },
    key: function (k) { onKey({ key: k, preventDefault: function () {} }); }
  };
}

document.addEventListener('DOMContentLoaded', boot);
