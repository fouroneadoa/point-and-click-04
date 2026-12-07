// painter.js — the "light through darkness" painter.
// One visual identity for all four frames: a deep dark world, ONE warm
// light source cutting through it (Mara's lantern, then the dawn), precise
// geometry underneath, hand-drawn texture on top (grain, wobbling strokes,
// dramatic light). Nothing is a flat fill: every surface carries a gradient,
// a shadow, haze or grain.
//
// All randomness is seeded (rng.js), so the same scene renders the same
// pixels on every run. Ambient motion (rain, flicker) reads a frozen time
// `t` — the game freezes t for screenshots, so shots are deterministic.
'use strict';

// ---- palette: one identity, locked for every frame ----
var PAL = {
  nightTop: '#070b18', nightMid: '#0e1730', nightLow: '#1a2447',
  ember: '#7a4a3a', emberSoft: '#3a2b52',
  seaDeep: '#0a1424', seaMid: '#12263d', seaCrest: '#2c4a66',
  warmCore: '#ffe9b0', warmMid: '#ffb347', warmEdge: '#ff7a2e', warmDeep: '#b34a1a',
  woodDark: '#241a12', woodMid: '#4a3421', woodRim: '#8a5a30',
  brassDark: '#6b4d1f', brassMid: '#c9973f', brassHi: '#ffe1a0',
  coatRed: '#7a1f1f', coatDark: '#471111', coatRim: '#ff9a4a',
  scarf: '#f2c230', navyCoat: '#1d2c4a', beard: '#d8d2c4',
  dawnTop: '#2a1e4a', dawnMid: '#b34a3a', dawnLow: '#ff9a4a', dawnGold: '#ffd98a',
  sunCore: '#fff3c4', ink: '#0b0e1a', parchment: '#f4e3bb', gold: '#d8a94e'
};

var W = 1280, H = 800;
var HUD_H = 56, SCENE_Y = 56, SCENE_H = 496, DLG_Y = 552, DLG_H = 136, INV_Y = 688;

// ---- low-level helpers ----
function lg(ctx, x0, y0, x1, y1, stops) {
  var g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
  return g;
}
function rg(ctx, x, y, r0, r1, stops) {
  var g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
  return g;
}

// A hand-drawn line: a polyline with seeded wobble, so no edge is
// vector-perfect. Drawn twice (a faint wide pass + a thin dark pass) for a
// brush feel.
function wobblyLine(ctx, rng, x0, y0, x1, y1, wob, color, width) {
  var segs = 7, px = x0, py = y0;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0);
  for (var i = 1; i <= segs; i++) {
    var f = i / segs;
    var nx = x0 + (x1 - x0) * f + (i < segs ? rng.wobble(wob) : 0);
    var ny = y0 + (y1 - y0) * f + (i < segs ? rng.wobble(wob) : 0);
    ctx.lineTo(nx, ny); px = nx; py = ny;
  }
  ctx.stroke();
}

// A hand-drawn curve through control points, with the same wobble.
function wobblyCurve(ctx, rng, pts, wob, color, width) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0][0] + rng.wobble(wob), pts[0][1] + rng.wobble(wob));
  for (var i = 1; i < pts.length - 1; i++) {
    var mx = (pts[i][0] + pts[i + 1][0]) / 2 + rng.wobble(wob);
    var my = (pts[i][1] + pts[i + 1][1]) / 2 + rng.wobble(wob);
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  ctx.stroke();
}

// Warm light: a radial glow that adds light instead of painting over.
function glow(ctx, x, y, r, color, alpha) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = rg(ctx, x, y, 0, r, [[0, color], [0.45, color], [1, 'rgba(0,0,0,0)']]);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// A soft horizontal haze band — the cheapest atmospheric perspective.
function hazeBand(ctx, y, h, color, alpha) {
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = lg(ctx, 0, y, 0, y + h, [[0, 'rgba(0,0,0,0)'], [0.5, color], [1, 'rgba(0,0,0,0)']]);
  ctx.fillRect(0, y, W, h);
  ctx.restore();
}

// Film grain: seeded speckles + a few short irregular strokes, drawn last
// over the whole frame so the image never reads as clean vector art.
function grain(ctx, rng, alpha) {
  ctx.save();
  for (var i = 0; i < 2400; i++) {
    var x = rng.range(0, W), y = rng.range(0, H);
    var warm = rng.next() > 0.5;
    ctx.globalAlpha = alpha * rng.range(0.3, 1);
    ctx.fillStyle = warm ? '#ffd9a0' : '#8fa3c8';
    ctx.fillRect(x, y, rng.range(0.6, 1.6), rng.range(0.6, 1.6));
  }
  for (var j = 0; j < 130; j++) {
    var x2 = rng.range(0, W), y2 = rng.range(0, H), a = rng.range(0, Math.PI);
    var len = rng.range(3, 9);
    ctx.globalAlpha = alpha * 0.7;
    ctx.strokeStyle = rng.next() > 0.5 ? '#c9b18a' : '#5a6a8a';
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(x2, y2);
    ctx.lineTo(x2 + Math.cos(a) * len, y2 + Math.sin(a) * len); ctx.stroke();
  }
  ctx.restore();
}

function vignette(ctx) {
  ctx.save();
  ctx.fillStyle = rg(ctx, W / 2, H / 2, H * 0.42, H * 0.85,
    [[0, 'rgba(0,0,0,0)'], [1, 'rgba(4,6,14,0.55)']]);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// ---- sky, stars, moon, sea ----
function paintNightSky(ctx, rng, x, y, w, h, horizonY) {
  ctx.fillStyle = lg(ctx, x, y, x, y + h, [
    [0, PAL.nightTop], [0.55, PAL.nightMid], [0.82, PAL.nightLow], [1, PAL.emberSoft]]);
  ctx.fillRect(x, y, w, h);
  // Ember band hugging the horizon — the last light of the drowned day.
  ctx.save(); ctx.globalAlpha = 0.5;
  ctx.fillStyle = lg(ctx, x, horizonY - 46, x, horizonY + 6, [
    [0, 'rgba(122,74,58,0)'], [0.6, 'rgba(178,90,58,0.55)'], [1, 'rgba(122,74,58,0)']]);
  ctx.fillRect(x, horizonY - 46, w, 52);
  ctx.restore();
  // Stars: dense, varied, a few with a cross sparkle.
  for (var i = 0; i < 110; i++) {
    var sx = rng.range(x + 4, x + w - 4), sy = rng.range(y + 4, horizonY - 60);
    var r = rng.range(0.5, 1.7), a = rng.range(0.25, 0.95);
    ctx.globalAlpha = a; ctx.fillStyle = '#dfe8ff';
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    if (r > 1.4) {
      ctx.globalAlpha = a * 0.5; ctx.strokeStyle = '#dfe8ff'; ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(sx - 5, sy); ctx.lineTo(sx + 5, sy);
      ctx.moveTo(sx, sy - 5); ctx.lineTo(sx, sy + 5); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  // Thin cloud wisps, darker than the sky, catching ember light underneath.
  for (var c = 0; c < 4; c++) {
    var cy = rng.range(y + 30, horizonY - 90), cx = rng.range(x, x + w - 200);
    ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = '#0a1024';
    ctx.beginPath(); ctx.ellipse(cx, cy, rng.range(90, 190), rng.range(7, 13), 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.10; ctx.fillStyle = PAL.ember;
    ctx.beginPath(); ctx.ellipse(cx, cy + 9, rng.range(80, 170), rng.range(4, 7), 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function paintMoon(ctx, x, y, r) {
  ctx.save();
  ctx.fillStyle = rg(ctx, x, y, r * 0.4, r * 2.6, [[0, 'rgba(235,238,250,0.5)'], [1, 'rgba(235,238,250,0)']]);
  ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e9edf7';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(180,190,215,0.55)';
  ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.2, r * 0.22, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + r * 0.35, y + r * 0.3, r * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// The sea through the window: layered sine strokes, a cold moon path, and
// the warm lantern reflection where the light reaches the water.
function paintSea(ctx, rng, x, y, w, h, horizonY, t, lampX) {
  ctx.fillStyle = lg(ctx, x, y, x, y + h, [[0, PAL.seaMid], [1, PAL.seaDeep]]);
  ctx.fillRect(x, y, w, h);
  for (var row = 0; row < 9; row++) {
    var ry = y + 8 + row * ((h - 14) / 9);
    var depth = row / 9;
    ctx.strokeStyle = 'rgba(90,130,175,' + (0.28 - depth * 0.16).toFixed(2) + ')';
    ctx.lineWidth = 1.4 - depth * 0.6;
    ctx.beginPath();
    for (var px = x; px <= x + w; px += 14) {
      var wave = Math.sin(px * 0.02 + row * 1.7 + t * 0.6) * (3 + depth * 5);
      if (px === x) ctx.moveTo(px, ry + wave); else ctx.lineTo(px, ry + wave);
    }
    ctx.stroke();
  }
  // Warm reflection path under the lamp's window.
  if (lampX) {
    for (var k = 0; k < 14; k++) {
      var fy = y + 10 + k * ((h - 16) / 14);
      var fw = 8 + k * 7;
      ctx.save(); ctx.globalAlpha = 0.34 - k * 0.018;
      ctx.fillStyle = PAL.warmMid;
      ctx.fillRect(lampX - fw / 2 + rng.wobble(4), fy, fw, 2.4);
      ctx.restore();
    }
  }
}

// ---- the twist, drawn on the map: the whirlpool climbing into the lamp ----
function paintWhirlpool(ctx, rng, cx, baseY, topY, strength, t) {
  var turns = 3.2, steps = 64;
  ctx.save();
  for (var i = 0; i < steps; i++) {
    var f = i / steps;
    var ang = f * turns * Math.PI * 2 + t * 0.35;
    var r = (1 - f) * 52 + 4;
    var x = cx + Math.cos(ang) * r;
    var y = baseY - f * (baseY - topY) + Math.sin(ang * 2) * 3;
    ctx.globalAlpha = (0.3 + f * 0.6) * strength;
    ctx.strokeStyle = i % 3 === 0 ? '#e8f4f7' : '#9fd4e0';
    ctx.lineWidth = 3.4 - f * 1.6;
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, Math.PI * 2);
    ctx.stroke();
  }
  // A dark swirl center in the water where the spiral is born.
  ctx.globalAlpha = 0.5 * strength;
  ctx.strokeStyle = '#05080f'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, baseY - 6, 26, 0.3, Math.PI * 1.6); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, baseY - 6, 14, 1.2, Math.PI * 2.4); ctx.stroke();
  ctx.restore();
  // A faint cold glow where the spiral meets the lamp glass.
  glow(ctx, cx, topY, 60, '#9fd4e0', 0.25 * strength);
}

// ---- the lamp room ----
function paintRoomWalls(ctx, rng) {
  ctx.fillStyle = lg(ctx, 0, SCENE_Y, 0, SCENE_Y + SCENE_H, [[0, '#171208'], [1, PAL.woodDark]]);
  ctx.fillRect(0, SCENE_Y, W, SCENE_H);
  // Vertical planks, each with its own shade + grain strokes.
  for (var x = 0; x < W; x += 86) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x, SCENE_Y, 3, SCENE_H);
    ctx.fillStyle = 'rgba(138,90,48,0.10)';
    ctx.fillRect(x + 3, SCENE_Y, 2, SCENE_H);
    var prng = makeRng('plank-' + x);
    for (var g = 0; g < 5; g++) {
      var gx = x + prng.range(8, 78), gy = SCENE_Y + prng.range(10, SCENE_H - 20);
      ctx.strokeStyle = 'rgba(20,12,6,0.5)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(gx, gy);
      ctx.lineTo(gx + prng.wobble(2), gy + prng.range(18, 46)); ctx.stroke();
    }
  }
  // Warm wash on the wall where the lantern lives, cold dark at the edges.
  ctx.fillStyle = rg(ctx, 620, 480, 60, 620, [[0, 'rgba(255,150,60,0.10)'], [1, 'rgba(255,150,60,0)']]);
  ctx.fillRect(0, SCENE_Y, W, SCENE_H);
}

function paintGreatWindow(ctx, rng, S, t) {
  var x = 80, y = 80, w = 620, h = 340;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  paintNightSky(ctx, makeRng('sky-window'), x, y, w, h, 300);
  paintMoon(ctx, 430, 125, 26);
  paintSea(ctx, makeRng('sea-window'), x, 300, w, 120, 300, t, 620);
  // The sea climbing the glass: pale spiral rising from the water into the lamp.
  paintWhirlpool(ctx, makeRng('whirl'), 620, 400, 210, 1, t);
  // Distant headland + seven boats stranded on dry sand, hazed out.
  ctx.save(); ctx.globalAlpha = 0.75; ctx.fillStyle = '#0c1426';
  ctx.beginPath(); ctx.moveTo(x, 330);
  ctx.lineTo(x + 130, 296); ctx.lineTo(x + 260, 322); ctx.lineTo(x + 380, 300);
  ctx.lineTo(x + 520, 326); ctx.lineTo(x + w, 306); ctx.lineTo(x + w, 340); ctx.lineTo(x, 340);
  ctx.closePath(); ctx.fill(); ctx.restore();
  hazeBand(ctx, 300, 26, '#8fa3c8', 0.10);
  for (var b = 0; b < 7; b++) {
    var bx = x + 40 + b * 84 + (b % 2) * 18, by = 372 + (b % 3) * 12;
    ctx.save(); ctx.globalAlpha = 0.92; ctx.fillStyle = '#0a1220';
    ctx.beginPath(); ctx.moveTo(bx - 16, by); ctx.lineTo(bx + 16, by);
    ctx.lineTo(bx + 10, by + 7); ctx.lineTo(bx - 10, by + 7); ctx.closePath(); ctx.fill();
    ctx.fillRect(bx - 1, by - 22, 2, 22);
    ctx.beginPath(); ctx.moveTo(bx + 1, by - 22); ctx.lineTo(bx + 12, by - 4); ctx.lineTo(bx + 1, by - 4);
    ctx.closePath(); ctx.fill();
    // A warm glint on two of the sails: the lamp already reaches them.
    if (b === 2 || b === 5) {
      ctx.globalAlpha = 0.8; ctx.fillStyle = '#ffcf8a';
      ctx.beginPath(); ctx.moveTo(bx + 1, by - 22); ctx.lineTo(bx + 12, by - 4); ctx.lineTo(bx + 1, by - 4);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // Rain on the glass: slanted streaks, some catching the lantern light.
  var rrng = makeRng('rain-window');
  for (var i = 0; i < 46; i++) {
    var rx = rrng.range(x, x + w), ry = rrng.range(y, y + h), len = rrng.range(9, 26);
    ctx.strokeStyle = 'rgba(190,210,240,' + rrng.range(0.08, 0.3).toFixed(2) + ')';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + len); ctx.stroke();
  }
  ctx.restore();
  // Mullions: heavy dark bars with a warm edge on the lamp side.
  ctx.fillStyle = '#0d0a06';
  ctx.fillRect(x + w / 2 - 5, y, 10, h);
  ctx.fillRect(x, y + h / 2 - 5, w, 10);
  ctx.fillRect(x - 6, y - 6, w + 12, 10); ctx.fillRect(x - 6, y + h - 4, w + 12, 10);
  ctx.fillRect(x - 6, y - 6, 10, h + 12); ctx.fillRect(x + w - 4, y - 6, 10, h + 12);
  ctx.fillStyle = 'rgba(255,170,80,0.35)';
  ctx.fillRect(x + w / 2 + 5, y, 2, h);
}

// The brass lamp: a real lamp — a stem, a wide glass enclosure with
// mullions, a domed cap, a stepped base. Its glass is dark when unlit and
// burns gold when a name is inside.
function paintBrassLamp(ctx, rng, S, t) {
  var bx = 620, baseY = 500, topY = 168;
  var lit = S.lights;
  // Light cone + halo first (behind the lamp body).
  if (lit > 0) {
    var flick = 0.85 + Math.sin(t * 2.1) * 0.08 + Math.sin(t * 5.7) * 0.05;
    glow(ctx, bx, 250, 280 * flick, PAL.warmMid, 0.55);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.22 * flick;
    ctx.fillStyle = PAL.warmMid;
    ctx.beginPath();
    ctx.moveTo(bx - 30, 210); ctx.lineTo(bx + 30, 210);
    ctx.lineTo(bx + 170, 500); ctx.lineTo(bx - 170, 500); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Stem: dark brass, warm edge on the lamp side.
  ctx.fillStyle = lg(ctx, bx - 14, 0, bx + 14, 0, [[0, '#241804'], [0.6, PAL.brassDark], [1, '#3a2a08']]);
  ctx.fillRect(bx - 13, 312, 26, baseY - 312 - 12);
  ctx.fillStyle = 'rgba(255,200,120,0.5)';
  ctx.fillRect(bx + 11, 312, 2, baseY - 324);
  // Stepped base.
  ctx.fillStyle = lg(ctx, bx - 44, 0, bx + 44, 0, [[0, '#241804'], [0.5, PAL.brassMid], [1, '#241804']]);
  ctx.fillRect(bx - 44, baseY - 12, 88, 12);
  ctx.fillRect(bx - 34, baseY - 22, 68, 10);
  // Glass enclosure: wide, with mullions.
  ctx.save();
  ctx.beginPath(); ctx.ellipse(bx, 252, 44, 62, 0, 0, Math.PI * 2); ctx.clip();
  if (lit > 0) {
    ctx.fillStyle = rg(ctx, bx, 252, 4, 74, [[0, PAL.warmCore], [0.5, PAL.warmMid], [1, PAL.warmDeep]]);
    ctx.fillRect(bx - 50, 186, 100, 132);
    // The flame's heart: a brighter core.
    ctx.fillStyle = rg(ctx, bx, 258, 2, 30, [[0, '#fff8dc'], [1, 'rgba(255,180,80,0)']]);
    ctx.fillRect(bx - 32, 226, 64, 64);
  } else {
    ctx.fillStyle = lg(ctx, bx, 190, bx, 314, [[0, '#0d1a2c'], [1, '#05080f']]);
    ctx.fillRect(bx - 50, 186, 100, 132);
    // A faint cold glint of the sea in the dark glass.
    ctx.fillStyle = 'rgba(140,180,210,0.25)';
    ctx.beginPath(); ctx.ellipse(bx - 16, 230, 10, 26, -0.3, 0, Math.PI * 2); ctx.fill();
  }
  // The whirlpool thread entering the glass.
  ctx.strokeStyle = 'rgba(207,232,239,0.75)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(bx, 314);
  ctx.quadraticCurveTo(bx + 16, 290, bx + 4, 252); ctx.stroke();
  ctx.restore();
  // Mullions: three vertical brass bars over the glass.
  ctx.strokeStyle = '#120c04'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(bx, 252, 44, 62, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 3;
  [-22, 0, 22].forEach(function (dx) {
    ctx.beginPath(); ctx.moveTo(bx + dx, 192);
    ctx.lineTo(bx + dx * 0.9, 312); ctx.stroke();
  });
  ctx.strokeStyle = 'rgba(255,225,160,0.75)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.ellipse(bx, 252, 44, 62, 0, -2.2, -0.9); ctx.stroke();
  // Domed cap + finial.
  ctx.fillStyle = lg(ctx, bx - 46, 0, bx + 46, 0, [[0, '#241804'], [0.5, PAL.brassMid], [1, '#241804']]);
  ctx.beginPath(); ctx.ellipse(bx, 190, 46, 20, 0, Math.PI, 0); ctx.fill();
  ctx.fillRect(bx - 46, 188, 92, 6);
  ctx.beginPath(); ctx.arc(bx, topY - 6, 7, 0, Math.PI * 2); ctx.fillStyle = PAL.brassHi; ctx.fill();
}

// Memory jars on the shelf: glass, glowing names, the held one gone.
function paintJars(ctx, rng, S) {
  var x0 = 880, y = 250, w = 66, gap = 96;
  // Shelf: dark wood with a warm top edge.
  ctx.fillStyle = '#1c130a'; ctx.fillRect(x0 - 30, y + 96, 340, 12);
  ctx.fillStyle = 'rgba(255,170,80,0.4)'; ctx.fillRect(x0 - 30, y + 96, 340, 2);
  var names = ['ANNA', 'TOM', 'ELLA'];
  for (var i = 0; i < 3; i++) {
    var name = names[i];
    var burned = S.burned.indexOf(name) >= 0;
    var held = S.held === name;
    var cx = x0 + i * gap;
    if (burned || held) {
      // Empty hook: a faint chalk outline where the jar was.
      ctx.save(); ctx.globalAlpha = 0.35;
      ctx.strokeStyle = '#8fa3c8'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]);
      ctx.strokeRect(cx, y, w, 92); ctx.setLineDash([]);
      ctx.restore();
      continue;
    }
    // Glass jar with a warm name glowing inside.
    ctx.fillStyle = lg(ctx, cx, 0, cx + w, 0, [
      [0, 'rgba(160,200,230,0.28)'], [0.5, 'rgba(190,220,245,0.12)'], [1, 'rgba(160,200,230,0.30)']]);
    ctx.fillRect(cx, y, w, 92);
    ctx.strokeStyle = 'rgba(220,235,250,0.5)'; ctx.lineWidth = 1.4;
    ctx.strokeRect(cx, y, w, 92);
    ctx.fillStyle = '#3a2a08'; ctx.fillRect(cx - 4, y - 12, w + 8, 14);
    ctx.fillStyle = '#2a1e06'; ctx.fillRect(cx - 4, y - 12, w + 8, 3);
    glow(ctx, cx + w / 2, y + 46, 44, PAL.warmMid, 0.35);
    ctx.save();
    ctx.fillStyle = PAL.warmCore;
    ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(name, cx + w / 2, y + 52);
    ctx.restore();
  }
  ctx.save();
  ctx.fillStyle = PAL.parchment; ctx.font = 'italic 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('EACH BURNS FOR 1 LIGHT', x0 + 130, y + 132);
  ctx.restore();
}

// Tide gauge: a round brass dial, needle climbing with the tide.
function paintGauge(ctx, rng, S) {
  var cx = 930, cy = 150, r = 52;
  ctx.fillStyle = rg(ctx, cx, cy, 6, r + 10, [[0, '#3a2c14'], [1, '#120c04']]);
  ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#efe3c2';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#241804'; ctx.lineWidth = 2;
  for (var m = 0; m <= 12; m += 2) {
    var a = Math.PI * (0.75 + (m / 12) * 1.5);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }
  var na = Math.PI * (0.75 + (S.tide / 12) * 1.5);
  ctx.strokeStyle = '#a32e1e'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 12), cy + Math.sin(na) * (r - 12)); ctx.stroke();
  ctx.fillStyle = '#241804';
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.fillStyle = PAL.parchment; ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('TIDE +' + S.tide + 'm', cx, cy + r + 26); ctx.restore();
}

// Open logbook on its stand, pages catching the lantern light.
function paintLogbook(ctx, rng, S) {
  var x = 300, y = 452;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(-0.03);
  ctx.fillStyle = '#120c04'; ctx.fillRect(-8, -6, 150, 44);
  ctx.fillStyle = lg(ctx, 0, 0, 140, 0, [[0, '#e8d9b0'], [1, '#cbb27e']]);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(70, -6); ctx.lineTo(70, 30); ctx.lineTo(0, 36); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(70, -6); ctx.lineTo(140, 0); ctx.lineTo(140, 36); ctx.lineTo(70, 30); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,20,0.6)'; ctx.lineWidth = 0.8;
  for (var l = 0; l < 4; l++) {
    ctx.beginPath(); ctx.moveTo(8, 6 + l * 7); ctx.lineTo(62, 3 + l * 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(78, 3 + l * 7); ctx.lineTo(132, 6 + l * 7); ctx.stroke();
  }
  ctx.restore();
  glow(ctx, x + 70, y + 14, 60, PAL.warmMid, 0.16);
}

// Speaking tube: a brass pipe curving down the left wall to Bram.
function paintSpeakingTube(ctx, rng) {
  ctx.strokeStyle = lg(ctx, 120, 120, 150, 430, [[0, PAL.brassMid], [1, PAL.brassDark]]);
  ctx.lineWidth = 12; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(120, 110);
  ctx.quadraticCurveTo(118, 300, 168, 420); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,225,160,0.7)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(116, 120);
  ctx.quadraticCurveTo(114, 300, 162, 410); ctx.stroke();
  ctx.fillStyle = PAL.brassMid;
  ctx.beginPath(); ctx.ellipse(120, 104, 16, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0d0a06';
  ctx.beginPath(); ctx.ellipse(120, 104, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
}

// Floor: perspective planks + the warm pool of lantern light + long shadows.
function paintFloor(ctx, rng, S, lampX) {
  var y0 = 470, y1 = SCENE_Y + SCENE_H;
  ctx.fillStyle = lg(ctx, 0, y0, 0, y1, [[0, '#1a120a'], [1, '#0c0805']]);
  ctx.fillRect(0, y0, W, y1 - y0);
  for (var i = 0; i <= 10; i++) {
    var fx = (i / 10) * W;
    wobblyLine(ctx, makeRng('floor-' + i), fx, y0, fx + (fx - 640) * 0.12, y1, 1.5, 'rgba(0,0,0,0.5)', 2);
  }
  for (var py = y0 + 18; py < y1; py += 26) {
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py + 4); ctx.stroke();
  }
  // The lantern's pool of light on the boards.
  if (lampX) {
    ctx.save();
    ctx.fillStyle = rg(ctx, lampX, y1 - 8, 10, 260, [[0, 'rgba(255,170,80,0.30)'], [1, 'rgba(255,170,80,0)']]);
    ctx.beginPath(); ctx.ellipse(lampX, y1 - 8, 260, 46, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// A long cast shadow thrown away from the light source.
function castShadow(ctx, x, baseY, w, len, dir) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,10,0.55)';
  ctx.beginPath();
  ctx.moveTo(x - w / 2, baseY);
  ctx.lineTo(x + w / 2, baseY);
  ctx.lineTo(x + w / 2 + dir * len * 0.4, baseY + 14);
  ctx.lineTo(x - w / 2 + dir * len, baseY + 14);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// ---- faces: painted, not flat — warm light on one side, cool shadow on the other ----
function paintMaraFace(ctx, rng, cx, cy, rx, ry, lightFromRight) {
  ctx.save();
  // Hair mass behind the face, with a bun.
  ctx.fillStyle = '#1d120b';
  ctx.beginPath(); ctx.ellipse(cx, cy - ry * 0.28, rx * 1.14, ry * 1.06, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx - rx * 0.1, cy - ry * 1.05, rx * 0.42, 0, Math.PI * 2); ctx.fill();
  // Face: warm light from the lantern side, cool shadow only at the far edge.
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.clip();
  var lx = lightFromRight ? cx + rx * 1.3 : cx - rx * 1.3;
  ctx.fillStyle = rg(ctx, lx, cy + ry * 0.7, 4, rx * 2.6, [
    [0, '#ffdfae'], [0.5, '#eec49c'], [0.8, '#c09a8e'], [1, '#8a6a72']]);
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  // Cheek shading on the far side: soft, at the edge, never a blob.
  ctx.fillStyle = 'rgba(70,50,80,0.16)';
  ctx.beginPath(); ctx.ellipse(cx - rx * (lightFromRight ? 0.72 : -0.72), cy + ry * 0.08, rx * 0.3, ry * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  // Warm rim along the lit edge.
  ctx.strokeStyle = 'rgba(255,190,110,0.85)'; ctx.lineWidth = Math.max(1.2, rx * 0.06);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, lightFromRight ? -1.1 : Math.PI - 1.1, lightFromRight ? 1.1 : Math.PI + 1.1);
  ctx.stroke();
  ctx.restore();
  // Fringe: a scalloped hairline across the forehead, not drips.
  ctx.fillStyle = '#1d120b';
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.92, cy - ry * 0.42);
  for (var s = 0; s <= 8; s++) {
    var fx = cx - rx * 0.92 + (s / 8) * rx * 1.84;
    var fy = cy - ry * (0.52 + 0.16 * Math.sin((s / 8) * Math.PI * 2 + 0.6));
    ctx.quadraticCurveTo(fx, fy + ry * 0.1, cx - rx * 0.92 + ((s + 1) / 8) * rx * 1.84, cy - ry * 0.42);
  }
  ctx.lineTo(cx + rx * 0.92, cy - ry * 0.95);
  ctx.lineTo(cx - rx * 0.92, cy - ry * 0.95);
  ctx.closePath(); ctx.fill();
  // Eyes: smaller whites, gaze toward the light; catchlights on the lit side.
  var eyeY = cy - ry * 0.02, eyeDX = rx * 0.36, eyeR = Math.max(1.8, rx * 0.085);
  [-1, 1].forEach(function (side) {
    var ex = cx + side * eyeDX;
    ctx.fillStyle = '#f4ead6';
    ctx.beginPath(); ctx.ellipse(ex, eyeY, eyeR * 1.35, eyeR * 0.9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#221408';
    ctx.beginPath(); ctx.arc(ex + (lightFromRight ? 1 : -1) * eyeR * 0.25, eyeY, eyeR * 0.68, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3d0';
    ctx.beginPath(); ctx.arc(ex + eyeR * 0.45, eyeY - eyeR * 0.35, eyeR * 0.26, 0, Math.PI * 2); ctx.fill();
    // Brow, hugging the eye, inner end lifted: worry.
    ctx.strokeStyle = '#1d120b'; ctx.lineWidth = Math.max(1.2, rx * 0.055);
    ctx.beginPath(); ctx.moveTo(ex - eyeR * 1.3, eyeY - eyeR * 1.5);
    ctx.quadraticCurveTo(ex, eyeY - eyeR * 1.9, ex + eyeR * 1.3, eyeY - eyeR * 1.4);
    ctx.stroke();
  });
  // Nose + pressed lips.
  ctx.strokeStyle = 'rgba(120,80,60,0.7)'; ctx.lineWidth = Math.max(1, rx * 0.045);
  ctx.beginPath(); ctx.moveTo(cx, cy + ry * 0.05); ctx.lineTo(cx - rx * 0.08, cy + ry * 0.42); ctx.stroke();
  ctx.strokeStyle = '#7a3a30'; ctx.lineWidth = Math.max(1.4, rx * 0.06);
  ctx.beginPath(); ctx.moveTo(cx - rx * 0.32, cy + ry * 0.62);
  ctx.quadraticCurveTo(cx, cy + ry * 0.56, cx + rx * 0.32, cy + ry * 0.62); ctx.stroke();
}

function paintBramFace(ctx, rng, cx, cy, rx, ry, lightFromRight) {
  ctx.save();
  // Cap with a brass button.
  ctx.fillStyle = '#14203a';
  ctx.beginPath(); ctx.ellipse(cx, cy - ry * 0.72, rx * 1.05, ry * 0.42, 0, Math.PI, 0); ctx.fill();
  ctx.fillRect(cx - rx * 1.05, cy - ry * 0.78, rx * 2.1, ry * 0.2);
  ctx.fillStyle = PAL.brassMid;
  ctx.beginPath(); ctx.arc(cx, cy - ry * 1.02, Math.max(2, rx * 0.09), 0, Math.PI * 2); ctx.fill();
  // Face, shadowed under the brim, warm rim on the lit side.
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.clip();
  var lx = lightFromRight ? cx + rx * 0.9 : cx - rx * 0.9;
  ctx.fillStyle = rg(ctx, lx, cy + ry * 0.6, 4, rx * 2.2, [
    [0, '#f0d0a8'], [0.5, '#c8a582'], [1, '#5a4a58']]);
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  ctx.fillStyle = 'rgba(30,25,45,0.5)';
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 0.42);
  ctx.restore();
  // White beard: short, dense, curving strokes — a beard, not icicles.
  for (var i = 0; i < 18; i++) {
    var bx = cx - rx * 0.85 + (i / 17) * rx * 1.7;
    var len = ry * (0.42 + Math.sin((i / 17) * Math.PI) * 0.34);
    ctx.strokeStyle = i % 3 === 0 ? '#efe8d8' : (i % 3 === 1 ? '#cfc4ae' : '#a89c86');
    ctx.lineWidth = Math.max(1.2, rx * 0.1);
    ctx.beginPath(); ctx.moveTo(bx, cy + ry * 0.3);
    ctx.quadraticCurveTo(bx + rng.wobble(2), cy + ry * 0.3 + len * 0.55, bx + rng.wobble(3), cy + ry * 0.3 + len);
    ctx.stroke();
  }
  // Eyes under the brim + bushy brows.
  var eyeY = cy - ry * 0.18, eyeDX = rx * 0.4, eyeR = Math.max(1.8, rx * 0.1);
  [-1, 1].forEach(function (side) {
    var ex = cx + side * eyeDX;
    ctx.fillStyle = '#efe6d2';
    ctx.beginPath(); ctx.ellipse(ex, eyeY, eyeR * 1.4, eyeR, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1206';
    ctx.beginPath(); ctx.arc(ex, eyeY, eyeR * 0.66, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = Math.max(1.4, rx * 0.1);
    ctx.beginPath(); ctx.moveTo(ex - eyeR * 1.6, eyeY - eyeR * 1.8);
    ctx.lineTo(ex + eyeR * 1.6, eyeY - eyeR * 1.8); ctx.stroke();
  });
}

// ---- full figures, read by silhouette ----
function paintMara(ctx, rng, x, baseY, h, S, t) {
  var coatTop = baseY - h, coatW = h * 0.34;
  ctx.save();
  // Long cast shadow away from the lantern light.
  castShadow(ctx, x, baseY + 6, coatW * 0.9, 130, x < 620 ? 1 : -1);
  // Coat silhouette: shoulders to flared hem.
  ctx.fillStyle = lg(ctx, x, coatTop, x, baseY, [[0, PAL.coatRed], [0.6, '#5d1818'], [1, PAL.coatDark]]);
  ctx.beginPath();
  ctx.moveTo(x - coatW * 0.42, coatTop + h * 0.1);
  ctx.quadraticCurveTo(x - coatW * 0.5, baseY - h * 0.3, x - coatW * 0.62, baseY);
  ctx.lineTo(x + coatW * 0.62, baseY);
  ctx.quadraticCurveTo(x + coatW * 0.5, baseY - h * 0.3, x + coatW * 0.42, coatTop + h * 0.1);
  ctx.quadraticCurveTo(x, coatTop - h * 0.04, x - coatW * 0.42, coatTop + h * 0.1);
  ctx.closePath(); ctx.fill();
  // Coat folds: dark strokes + warm rim strokes on the lantern side.
  var frng = makeRng('mara-folds');
  for (var f = 0; f < 7; f++) {
    var fx = x - coatW * 0.4 + f * coatW * 0.13;
    ctx.strokeStyle = 'rgba(20,5,5,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(fx, coatTop + h * 0.16);
    ctx.quadraticCurveTo(fx + frng.wobble(4), baseY - h * 0.4, fx + frng.wobble(6), baseY - 4);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,154,74,0.75)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(x + coatW * 0.44, coatTop + h * 0.12);
  ctx.quadraticCurveTo(x + coatW * 0.52, baseY - h * 0.35, x + coatW * 0.6, baseY - 6);
  ctx.stroke();
  // Brass buttons down the coat.
  for (var b = 0; b < 4; b++) {
    ctx.fillStyle = PAL.brassHi;
    ctx.beginPath(); ctx.arc(x, coatTop + h * (0.24 + b * 0.16), 3.4, 0, Math.PI * 2); ctx.fill();
  }
  // Belt.
  ctx.fillStyle = '#1c1006';
  ctx.fillRect(x - coatW * 0.46, baseY - h * 0.42, coatW * 0.92, 9);
  ctx.fillStyle = PAL.brassMid;
  ctx.fillRect(x - 7, baseY - h * 0.42 - 2, 14, 13);
  // Scarf: a ribbon hanging DOWN from the neck, draped on the chest — cloth
  // with folds and an S-wave, never a horizontal limb. It hangs, it never points.
  (function () {
    var sway = Math.sin(t * 1.3) * 3;
    ctx.fillStyle = PAL.scarf;
    ctx.beginPath();
    ctx.moveTo(x - h * 0.11, coatTop + h * 0.03);
    ctx.quadraticCurveTo(x - h * 0.13, coatTop + h * 0.2, x - h * 0.08, coatTop + h * 0.34);
    ctx.quadraticCurveTo(x - h * 0.05 + sway, coatTop + h * 0.44, x - h * 0.07 + sway, coatTop + h * 0.5);
    ctx.quadraticCurveTo(x - h * 0.02 + sway, coatTop + h * 0.53, x + h * 0.01 + sway, coatTop + h * 0.48);
    ctx.quadraticCurveTo(x + h * 0.04, coatTop + h * 0.34, x + h * 0.01, coatTop + h * 0.18);
    ctx.quadraticCurveTo(x - h * 0.01, coatTop + h * 0.06, x - h * 0.05, coatTop + h * 0.03);
    ctx.closePath(); ctx.fill();
    // Fold lines following the drape, top to tail.
    ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - h * 0.08, coatTop + h * 0.06);
    ctx.quadraticCurveTo(x - h * 0.09, coatTop + h * 0.24, x - h * 0.06 + sway, coatTop + h * 0.44);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - h * 0.03, coatTop + h * 0.06);
    ctx.quadraticCurveTo(x - h * 0.02, coatTop + h * 0.24, x - h * 0.01 + sway, coatTop + h * 0.42);
    ctx.stroke();
  })();
  // Head.
  paintMaraFace(ctx, makeRng('mara-face'), x, coatTop - h * 0.02, h * 0.115, h * 0.14, true);
  // Lantern arm + the lantern itself: the one warm light.
  var lx = x + coatW * 0.62, ly = baseY - h * 0.42;
  ctx.strokeStyle = PAL.coatRed; ctx.lineWidth = 15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + coatW * 0.3, coatTop + h * 0.2);
  ctx.lineTo(lx, ly); ctx.stroke();
  var flick = 0.9 + Math.sin(t * 2.3) * 0.06 + Math.sin(t * 6.1) * 0.04;
  glow(ctx, lx, ly + 8, 90 * flick, PAL.warmMid, 0.55);
  ctx.fillStyle = '#241804';
  ctx.fillRect(lx - 13, ly - 4, 26, 34);
  ctx.fillStyle = rg(ctx, lx, ly + 13, 2, 16, [[0, PAL.warmCore], [1, PAL.warmDeep]]);
  ctx.fillRect(lx - 10, ly, 20, 26);
  ctx.strokeStyle = PAL.brassMid; ctx.lineWidth = 2;
  ctx.strokeRect(lx - 13, ly - 4, 26, 34);
  ctx.beginPath(); ctx.arc(lx, ly - 4, 8, Math.PI, 0); ctx.stroke();
  // Light pool on the floor under the lantern.
  ctx.save();
  ctx.fillStyle = rg(ctx, lx, baseY + 8, 6, 120, [[0, 'rgba(255,170,80,0.30)'], [1, 'rgba(255,170,80,0)']]);
  ctx.beginPath(); ctx.ellipse(lx, baseY + 8, 120, 18, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.restore();
}

function paintBram(ctx, rng, x, baseY, h, S, t) {
  var coatTop = baseY - h, coatW = h * 0.36;
  ctx.save();
  castShadow(ctx, x, baseY + 6, coatW, 110, x < 620 ? 1 : -1);
  ctx.fillStyle = lg(ctx, x, coatTop, x, baseY, [[0, '#26375e'], [0.6, PAL.navyCoat], [1, '#0e1830']]);
  ctx.beginPath();
  ctx.moveTo(x - coatW * 0.42, coatTop + h * 0.12);
  ctx.quadraticCurveTo(x - coatW * 0.5, baseY - h * 0.3, x - coatW * 0.58, baseY);
  ctx.lineTo(x + coatW * 0.58, baseY);
  ctx.quadraticCurveTo(x + coatW * 0.5, baseY - h * 0.3, x + coatW * 0.42, coatTop + h * 0.12);
  ctx.quadraticCurveTo(x, coatTop - h * 0.02, x - coatW * 0.42, coatTop + h * 0.12);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,154,74,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + coatW * 0.44, coatTop + h * 0.14);
  ctx.quadraticCurveTo(x + coatW * 0.5, baseY - h * 0.3, x + coatW * 0.56, baseY - 6);
  ctx.stroke();
  for (var b = 0; b < 3; b++) {
    ctx.fillStyle = PAL.brassHi;
    ctx.beginPath(); ctx.arc(x, coatTop + h * (0.3 + b * 0.18), 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#120c04';
  ctx.fillRect(x - coatW * 0.44, baseY - h * 0.4, coatW * 0.88, 8);
  paintBramFace(ctx, makeRng('bram-face'), x, coatTop - h * 0.02, h * 0.11, h * 0.13, true);
  ctx.restore();
}

// ---- boats: near ones catch the light, far ones dissolve in haze ----
function paintBoat(ctx, rng, x, y, s, lit) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  // Hull: dark with a warm rim on the lit side.
  ctx.fillStyle = '#0a0f1c';
  ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(26, 0); ctx.lineTo(18, 10); ctx.lineTo(-18, 10); ctx.closePath(); ctx.fill();
  if (lit) {
    ctx.strokeStyle = 'rgba(255,180,100,0.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(18, 10); ctx.stroke();
  }
  // Mast + sail, lit gold when the light reaches it.
  ctx.strokeStyle = '#0a0f1c'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.stroke();
  ctx.fillStyle = lit
    ? lg(ctx, 0, -34, 0, 0, [[0, '#ffe9b0'], [1, '#e8a860']])
    : lg(ctx, 0, -34, 0, 0, [[0, '#c8cede'], [1, '#6a7488']]);
  ctx.beginPath(); ctx.moveTo(2, -34); ctx.lineTo(2, -2); ctx.lineTo(20, -2); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// ---- the lamp room, setup + mid: three layers, one light ----
function paintLampRoom(ctx, S, t) {
  var rng = makeRng('room');
  paintRoomWalls(ctx, rng);
  paintGreatWindow(ctx, rng, S, t);
  // Right wall: gauge above, jars below.
  paintGauge(ctx, rng, S);
  paintJars(ctx, rng, S);
  paintSpeakingTube(ctx, rng);
  paintLogbook(ctx, rng, S);
  paintFloor(ctx, rng, S, 620);
  // The lamp, then the people in front of it.
  paintBrassLamp(ctx, rng, S, t);
  paintBram(ctx, rng, 200, 505, 195, S, t);
  var maraX = S.shot === 'mid' ? 520 : 460;
  paintMara(ctx, rng, maraX, 505, 235, S, t);
  // Drifting fog across the window + a cold haze over the far wall.
  hazeBand(ctx, 300, 40, '#8fa3c8', 0.07);
  hazeBand(ctx, 120, 30, '#5a6a8a', 0.05);
  // Dust motes floating in the lantern light.
  var drng = makeRng('motes');
  for (var i = 0; i < 26; i++) {
    var mx = 560 + drng.range(-90, 130), my = 300 + drng.range(-90, 160);
    ctx.save(); ctx.globalAlpha = drng.range(0.15, 0.5);
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath(); ctx.arc(mx, my + Math.sin(t * 0.7 + i) * 3, drng.range(0.7, 1.6), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// ---- the climax: Mara's face in the lantern light + the decision ----
function paintClimax(ctx, S, t) {
  var rng = makeRng('climax');
  // Storm sea behind, dark and hazed — the world is only background now.
  ctx.fillStyle = lg(ctx, 0, SCENE_Y, 0, SCENE_Y + SCENE_H, [[0, '#05070f'], [0.6, '#0c1428'], [1, '#131c33']]);
  ctx.fillRect(0, SCENE_Y, W, SCENE_H);
  paintNightSky(ctx, makeRng('sky-climax'), 0, SCENE_Y, W, 300, 330);
  paintSea(ctx, makeRng('sea-climax'), 0, 330, W, SCENE_Y + SCENE_H - 330, 330, t, 980);
  hazeBand(ctx, 320, 34, '#8fa3c8', 0.12);
  // A far lighthouse beam sweeping the dark, top-left, barely there.
  ctx.save(); ctx.globalAlpha = 0.09; ctx.fillStyle = '#ffe9b0';
  ctx.beginPath(); ctx.moveTo(60, 90); ctx.lineTo(420, 60); ctx.lineTo(430, 130); ctx.closePath(); ctx.fill();
  ctx.restore();
  // Mara, huge: face + shoulders fill the left third, lit from below-right
  // by her own lantern, which glows just out of frame at the bottom.
  var flick = 0.9 + Math.sin(t * 2.3) * 0.06;
  glow(ctx, 330, 560, 420 * flick, PAL.warmMid, 0.5);
  ctx.save();
  ctx.fillStyle = lg(ctx, 60, 200, 60, SCENE_Y + SCENE_H, [[0, PAL.coatRed], [1, PAL.coatDark]]);
  ctx.beginPath();
  ctx.moveTo(40, SCENE_Y + SCENE_H);
  ctx.quadraticCurveTo(70, 420, 130, 380);
  ctx.lineTo(430, 380);
  ctx.quadraticCurveTo(490, 430, 510, SCENE_Y + SCENE_H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,154,74,0.7)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(430, 384); ctx.quadraticCurveTo(480, 430, 500, 520); ctx.stroke();
  // Coat folds, visible at this scale: dark strokes + one warm rim.
  var cf = makeRng('climax-folds');
  for (var fi = 0; fi < 4; fi++) {
    var fx = 120 + fi * 90;
    ctx.strokeStyle = 'rgba(20,5,5,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(fx, 420);
    ctx.quadraticCurveTo(fx + cf.wobble(8), 480, fx + cf.wobble(10), SCENE_Y + SCENE_H - 4);
    ctx.stroke();
  }
  // Collar at the neck.
  ctx.fillStyle = '#5d1818';
  ctx.beginPath(); ctx.moveTo(210, 392); ctx.lineTo(268, 372); ctx.lineTo(326, 392); ctx.lineTo(300, 410); ctx.lineTo(236, 410); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,154,74,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(210, 392); ctx.lineTo(268, 372); ctx.lineTo(326, 392); ctx.stroke();
  ctx.restore();
  paintMaraFace(ctx, makeRng('mara-close'), 268, 268, 118, 148, true);
  // Scarf tail catching the wind across the dark: a tapering ribbon, drooping.
  ctx.fillStyle = PAL.scarf;
  ctx.beginPath();
  ctx.moveTo(190, 396);
  ctx.quadraticCurveTo(120, 400, 66, 386);
  ctx.quadraticCurveTo(44, 382, 30, 392);
  ctx.quadraticCurveTo(48, 406, 100, 414);
  ctx.quadraticCurveTo(150, 420, 190, 412);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(180, 396);
  ctx.quadraticCurveTo(110, 398, 52, 388); ctx.stroke();
  // The decision panel: the priced decision is the biggest thing in frame.
  var px = 520, py = 118, pw = 700, ph = 380;
  ctx.save();
  ctx.fillStyle = 'rgba(8,6,4,0.88)';
  roundRect(ctx, px, py, pw, ph, 16); ctx.fill();
  ctx.strokeStyle = PAL.gold; ctx.lineWidth = 2.4; roundRect(ctx, px, py, pw, ph, 16); ctx.stroke();
  ctx.strokeStyle = 'rgba(216,169,78,0.4)'; ctx.lineWidth = 1;
  roundRect(ctx, px + 7, py + 7, pw - 14, ph - 14, 12); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = PAL.gold; ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('T H E   L A S T   L I G H T', px + pw / 2, py + 44);
  ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText('BURN "ELLA"?', px + pw / 2, py + 118);
  ctx.fillStyle = PAL.parchment; ctx.font = '19px Georgia, serif';
  ctx.textAlign = 'left';
  wrapText(ctx, 'One LIGHT left. One name left. The lamp is thirsty, the tide is at the glass, and ELLA is warm in your hands.', px + 56, py + 158, pw - 112, 27);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a5a'; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('DAWN IN 00:07  ·  TIDE +10m  ·  7 BOATS ON DRY SAND', px + pw / 2, py + 238);
  // BURN button: ember red, glowing. KEEP button: deep blue, quiet.
  decisionButton(ctx, px + 56, py + 262, 280, 74, '#a32e1e', '#ff6a3a', 'BURN "ELLA"', 'LIGHT 3/3 · 7 BOATS HOME · BANK 1,200');
  decisionButton(ctx, px + 364, py + 262, 280, 74, '#1d2c4a', '#7fa3d8', 'KEEP "ELLA"', 'LIGHT 2/3 · 4 BOATS HOME · BANK 900');
  ctx.fillStyle = 'rgba(244,227,187,0.75)'; ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText('Press 1 to BURN, 2 to KEEP — or click.', px + pw / 2, py + 360);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxW, lh) {
  var words = text.split(' '), line = '', yy = y;
  for (var i = 0; i < words.length; i++) {
    var test = line ? line + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy); line = words[i]; yy += lh;
    } else line = test;
  }
  ctx.fillText(line, x, yy);
}

function decisionButton(ctx, x, y, w, h, bg, border, label, sub) {
  ctx.save();
  ctx.fillStyle = bg; roundRect(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = border; ctx.lineWidth = 2; roundRect(ctx, x, y, w, h, 9); ctx.stroke();
  if (bg === '#a32e1e') glow(ctx, x + w / 2, y + h / 2, 90, '#ff6a3a', 0.28);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3e0'; ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText(label, x + w / 2, y + 32);
  ctx.fillStyle = 'rgba(255,243,224,0.85)'; ctx.font = 'bold 11.5px Georgia, serif';
  ctx.fillText(sub, x + w / 2, y + 56);
  ctx.restore();
}

// ---- the dawn: the payoff, SHOWN — sun, boats home, two figures on the pier ----
function paintDawn(ctx, S, t) {
  var rng = makeRng('dawn');
  var burn = S.ending === 'burn';
  var sx = 640, sy = 250;
  ctx.fillStyle = lg(ctx, 0, SCENE_Y, 0, SCENE_Y + SCENE_H, [
    [0, burn ? PAL.dawnTop : '#1c1a3a'],
    [0.45, burn ? PAL.dawnMid : '#5a3440'],
    [0.78, burn ? PAL.dawnLow : '#a35a44'],
    [1, burn ? PAL.dawnGold : '#d8905a']]);
  ctx.fillRect(0, SCENE_Y, W, SCENE_H);
  // Sun: low and warm, but no longer swallowing the frame — the sea, the
  // boats and the two figures carry the payoff now.
  glow(ctx, sx, sy, 210, '#ffd98a', burn ? 0.7 : 0.45);
  ctx.fillStyle = PAL.sunCore;
  ctx.beginPath(); ctx.arc(sx, sy, burn ? 44 : 38, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.globalAlpha = 0.35; ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 3;
  for (var r = 0; r < 8; r++) {
    var a = -0.5 + r * 0.32;
    ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * 62, sy + Math.sin(a) * 62);
    ctx.lineTo(sx + Math.cos(a) * 150, sy + Math.sin(a) * 150); ctx.stroke();
  }
  ctx.restore();
  // Dawn clouds: soft, low, irregular — overlapping washes, never saucers.
  for (var c = 0; c < 7; c++) {
    var cx = rng.range(40, 1240), cy = rng.range(84, 220);
    ctx.save(); ctx.globalAlpha = 0.28; ctx.fillStyle = '#5a2438';
    ctx.beginPath(); ctx.ellipse(cx, cy, rng.range(120, 260), rng.range(8, 16), 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + rng.range(-70, 70), cy + rng.range(-6, 8), rng.range(70, 150), rng.range(6, 11), 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.3; ctx.fillStyle = '#ff9a5a';
    ctx.beginPath(); ctx.ellipse(cx, cy + 11, rng.range(100, 220), rng.range(4, 7), 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Sea with the sun's reflection: a soft vertical wash plus sparse,
  // broken shimmers — never a staircase of dashes.
  var seaY = 380;
  ctx.fillStyle = lg(ctx, 0, seaY, 0, SCENE_Y + SCENE_H, [[0, burn ? '#3a4a6a' : '#2c3648'], [1, '#16233a']]);
  ctx.fillRect(0, seaY, W, SCENE_Y + SCENE_H - seaY);
  ctx.save();
  ctx.fillStyle = lg(ctx, sx - 90, seaY, sx + 90, seaY, [
    [0, 'rgba(255,217,138,0)'], [0.5, 'rgba(255,217,138,0.28)'], [1, 'rgba(255,217,138,0)']]);
  ctx.fillRect(sx - 90, seaY, 180, SCENE_Y + SCENE_H - seaY);
  ctx.restore();
  for (var k = 0; k < 22; k++) {
    var fy = seaY + 10 + k * 7.5;
    var fw = rng.range(14, 44) + k * 1.6;
    ctx.save(); ctx.globalAlpha = (burn ? 0.5 : 0.3) * (1 - k / 26);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(sx - fw / 2 + rng.wobble(10), fy, fw, 1.8);
    ctx.restore();
  }
  for (var wv = 0; wv < 7; wv++) {
    var wy = seaY + 20 + wv * 20;
    ctx.strokeStyle = 'rgba(140,170,210,0.25)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (var px = 0; px <= W; px += 16) {
      var wave = Math.sin(px * 0.015 + wv * 1.9 + t * 0.5) * 3;
      if (px === 0) ctx.moveTo(px, wy + wave); else ctx.lineTo(px, wy + wave);
    }
    ctx.stroke();
  }
  // Seven boats home on the burn ending; four home, three still beached on keep.
  var boats = burn ? 7 : 4;
  // Bigger and closer: the boats ARE the payoff, so they fill the foreground.
  var spots = [[170, 448, 1.7], [390, 470, 1.9], [600, 446, 1.6], [810, 472, 1.85], [990, 448, 1.65], [1130, 470, 1.35], [70, 478, 1.25]];
  for (var b = 0; b < boats; b++) {
    paintBoat(ctx, rng, spots[b][0], spots[b][1], spots[b][2], burn);
  }
  if (!burn) {
    // Three boats still asleep on the sand, dark and unlit — parked in the
    // gaps between the home boats, clear of the two figures on the pier.
    var beachSpots = [70, 500, 1060];
    for (var sb = 0; sb < 3; sb++) {
      var bx = beachSpots[sb];
      ctx.save(); ctx.globalAlpha = 0.75; ctx.fillStyle = '#0a0f1c';
      ctx.beginPath(); ctx.moveTo(bx - 22, 500); ctx.lineTo(bx + 22, 500);
      ctx.lineTo(bx + 14, 510); ctx.lineTo(bx - 14, 510); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  // Gulls.
  ctx.strokeStyle = 'rgba(40,30,50,0.8)'; ctx.lineWidth = 2;
  for (var g = 0; g < 5; g++) {
    var gx = 200 + g * 190, gy = 130 + (g % 3) * 26;
    ctx.beginPath(); ctx.moveTo(gx - 9, gy);
    ctx.quadraticCurveTo(gx, gy - 7, gx + 9, gy); ctx.stroke();
  }
  // The payoff, written IN the scene — not only in the chrome below: at a
  // glance the frame says how many boats came home and what it banked.
  (function () {
    var label = burn ? '7 BOATS HOME · BANKED 1,200' : '4 BOATS HOME · BANKED 900';
    ctx.save();
    ctx.font = 'bold 24px Georgia, serif';
    var tw = ctx.measureText(label).width;
    var pw = tw + 44, ph = 46, px = 640 - pw / 2, py = 314;
    ctx.fillStyle = 'rgba(8,6,4,0.8)';
    roundRect(ctx, px, py, pw, ph, 10); ctx.fill();
    ctx.strokeStyle = PAL.gold; ctx.lineWidth = 2;
    roundRect(ctx, px, py, pw, ph, 10); ctx.stroke();
    ctx.fillStyle = '#ffd98a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, 640, py + ph / 2 + 1);
    ctx.restore();
  })();
  // The pier + Mara and Bram, rim-lit, watching the boats come home.
  ctx.fillStyle = lg(ctx, 0, 505, 0, SCENE_Y + SCENE_H, [[0, '#241708'], [1, '#0d0805']]);
  ctx.fillRect(0, 505, W, SCENE_Y + SCENE_H - 505);
  for (var p = 0; p < 14; p++) {
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(p * 96, 505); ctx.lineTo(p * 96 + 20, SCENE_Y + SCENE_H); ctx.stroke();
  }
  // Two rim-lit figures, big enough to read at 300px, standing in the gaps
  // between the boats on the pier — Mara with her lantern (now dark), Bram beside her.
  paintDawnFigure(ctx, 275, 542, 175, true);
  paintDawnFigure(ctx, 900, 542, 182, false);
  hazeBand(ctx, 360, 30, '#ffd98a', 0.12);
}

// A small figure at dawn: silhouette with a warm rim on the sun side.
function paintDawnFigure(ctx, x, baseY, h, isMara) {
  ctx.save();
  ctx.fillStyle = '#140d08';
  ctx.beginPath();
  ctx.moveTo(x - h * 0.2, baseY);
  ctx.quadraticCurveTo(x - h * 0.24, baseY - h * 0.6, x - h * 0.16, baseY - h * 0.86);
  ctx.quadraticCurveTo(x, baseY - h * 0.98, x + h * 0.16, baseY - h * 0.86);
  ctx.quadraticCurveTo(x + h * 0.24, baseY - h * 0.6, x + h * 0.2, baseY);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(x, baseY - h * 0.98, h * 0.11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,120,0.95)'; ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(x + h * 0.16, baseY - h * 0.86);
  ctx.quadraticCurveTo(x + h * 0.24, baseY - h * 0.6, x + h * 0.2, baseY);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(x + h * 0.05, baseY - h * 0.98, h * 0.11, -1.2, 1.2); ctx.stroke();
  if (isMara) {
    // Scarf tail, still flying, now gold in the dawn: a small ribbon.
    ctx.fillStyle = '#f2c230';
    ctx.beginPath();
    ctx.moveTo(x - h * 0.08, baseY - h * 0.84);
    ctx.quadraticCurveTo(x - h * 0.34, baseY - h * 0.9, x - h * 0.52, baseY - h * 0.8);
    ctx.quadraticCurveTo(x - h * 0.56, baseY - h * 0.74, x - h * 0.5, baseY - h * 0.72);
    ctx.quadraticCurveTo(x - h * 0.32, baseY - h * 0.8, x - h * 0.08, baseY - h * 0.76);
    ctx.closePath(); ctx.fill();
    // Her lantern, dark at last, hanging at her side.
    ctx.fillStyle = '#241804';
    ctx.fillRect(x + h * 0.22, baseY - h * 0.42, 10, 16);
  }
  ctx.restore();
}

// ---- chrome: HUD, hotspots, dialogue, inventory (drawn on the same canvas) ----
function paintHUD(ctx, S) {
  ctx.fillStyle = '#0b0a14';
  ctx.fillRect(0, 0, W, HUD_H);
  ctx.fillStyle = PAL.gold;
  ctx.fillRect(0, HUD_H - 2, W, 2);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PAL.gold; ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('THE LIGHTHOUSE THAT ATE THE TIDE', 20, 36);
  // Clock in the middle: big, and red when dawn is close.
  var mm = String(Math.max(0, S.dawnMin)).padStart(2, '0');
  ctx.textAlign = 'center';
  ctx.fillStyle = S.dawnMin <= 8 ? '#ff6a4a' : '#f4e3bb';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('DAWN IN 00:' + mm, 640, 32);
  ctx.fillStyle = 'rgba(244,227,187,0.6)'; ctx.font = '11px Georgia, serif';
  ctx.fillText('CLICK CLOCK TO WAIT 8 MIN', 640, 48);
  // Right: tide, storm, boats, LIGHT dots.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ff8a5a'; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('TIDE +' + S.tide + 'm', 830, 34);
  ctx.fillStyle = '#c8cede'; ctx.fillText('STORM 78%', 950, 34);
  ctx.fillStyle = '#f4e3bb'; ctx.fillText('BOATS 7', 1060, 34);
  for (var i = 0; i < 3; i++) {
    var dx = 1096 + i * 26;
    ctx.beginPath(); ctx.arc(dx, 28, 9, 0, Math.PI * 2);
    if (i < S.lights) {
      ctx.fillStyle = PAL.warmMid; ctx.fill();
      glow(ctx, dx, 28, 18, PAL.warmMid, 0.5);
    } else {
      ctx.fillStyle = '#2a2f45'; ctx.fill();
      ctx.strokeStyle = '#5a6a8a'; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(244,227,187,0.6)'; ctx.font = '11px Georgia, serif';
  ctx.fillText('LIGHT ' + S.lights + '/3', 1180, 50);
}

function paintHotspots(ctx, S, hover) {
  S.hotspots.forEach(function (hs) {
    if (!hs.visible(S)) return;
    var active = hover === hs.id;
    // Ring: thin gold, brighter on hover; a soft pulse from the frozen time.
    ctx.save();
    ctx.globalAlpha = active ? 0.95 : 0.6;
    ctx.strokeStyle = active ? '#ffd98a' : PAL.gold;
    ctx.lineWidth = active ? 2.6 : 1.6;
    ctx.beginPath(); ctx.arc(hs.x, hs.y, hs.r + (active ? 3 : 0), 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = active ? 0.25 : 0.1;
    ctx.fillStyle = PAL.warmMid;
    ctx.beginPath(); ctx.arc(hs.x, hs.y, hs.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Label pill: always visible, so the shot reads as a usable game.
    ctx.save();
    ctx.font = 'bold 13px Georgia, serif';
    var tw = ctx.measureText(hs.label).width + 22;
    var lx = Math.max(8, Math.min(W - tw - 8, hs.x - tw / 2));
    var ly = hs.ly;
    ctx.fillStyle = active ? 'rgba(20,14,6,0.95)' : 'rgba(10,8,6,0.85)';
    roundRect(ctx, lx, ly, tw, 24, 12); ctx.fill();
    ctx.strokeStyle = active ? '#ffd98a' : 'rgba(216,169,78,0.7)'; ctx.lineWidth = 1.2;
    roundRect(ctx, lx, ly, tw, 24, 12); ctx.stroke();
    ctx.fillStyle = active ? '#ffe9b0' : PAL.parchment;
    ctx.textAlign = 'center';
    ctx.fillText(hs.label, lx + tw / 2, ly + 17);
    ctx.restore();
  });
}

function paintDialogueBar(ctx, S) {
  ctx.fillStyle = '#0d0a14';
  ctx.fillRect(0, DLG_Y, W, DLG_H);
  ctx.fillStyle = PAL.gold;
  ctx.fillRect(0, DLG_Y, W, 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = PAL.gold; ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(S.speaker, 24, DLG_Y + 28);
  ctx.fillStyle = '#f4ead6'; ctx.font = '20px Georgia, serif';
  wrapText(ctx, S.line, 24, DLG_Y + 62, 1020, 27);
  // Portrait: the speaker's painted face in a gold ring.
  var px = 1170, py = DLG_Y + DLG_H / 2, pr = 52;
  ctx.save();
  ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#141b33'; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  if (S.speaker.indexOf('BRAM') === 0) {
    paintBramFace(ctx, makeRng('portrait-bram'), px, py + 6, 34, 40, false);
  } else {
    paintMaraFace(ctx, makeRng('portrait-mara'), px, py + 6, 34, 40, true);
  }
  ctx.restore();
  ctx.strokeStyle = PAL.gold; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(244,227,187,0.55)'; ctx.font = 'italic 13px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText('click to go on', 1100, DLG_Y + DLG_H - 12);
}

function paintInventoryBar(ctx, S) {
  ctx.fillStyle = '#0b0a14';
  ctx.fillRect(0, INV_Y, W, H - INV_Y);
  ctx.fillStyle = PAL.gold;
  ctx.fillRect(0, INV_Y, W, 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(244,227,187,0.6)'; ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('INVENTORY', 20, INV_Y + 22);
  var ix = 20;
  S.inventory.forEach(function (item) {
    ctx.font = 'bold 14px Georgia, serif';
    var tw = ctx.measureText(item).width + 46;
    ctx.fillStyle = '#1a1626';
    roundRect(ctx, ix, INV_Y + 34, tw, 34, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(216,169,78,0.7)'; ctx.lineWidth = 1.2;
    roundRect(ctx, ix, INV_Y + 34, tw, 34, 8); ctx.stroke();
    ctx.fillStyle = PAL.warmMid;
    ctx.beginPath(); ctx.arc(ix + 18, INV_Y + 51, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PAL.parchment;
    ctx.fillText(item, ix + 32, INV_Y + 56);
    ix += tw + 12;
  });
  // Objective + the ledger that always adds up.
  ctx.textAlign = 'right';
  ctx.fillStyle = PAL.gold; ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText('OBJECTIVE: LIGHT THE LAMP 3/3 BEFORE DAWN', W - 20, INV_Y + 22);
  ctx.fillStyle = 'rgba(244,227,187,0.85)'; ctx.font = '14px Georgia, serif';
  ctx.fillText('BANKED ' + S.banked.toLocaleString('en-US') + ' COINS  ·  ' + S.lights +
    ' NAMES BURNED  ·  ' + (3 - S.lights) + ' NAMES KEPT', W - 20, INV_Y + 52);
}
