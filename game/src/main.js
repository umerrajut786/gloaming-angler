// Gloaming Angler — screens, input and the cast-by-cast state machine.
// Rules live in logic.js, painting in art.js, sound in audio.js.

import {
  BAITS, DAY_CASTS, SPECIES, SURFACE_Y, UPGRADES, biteTiming, buyBait,
  buyUpgrade, castDistance, castQuality, dayGrade, dayProgress, makeRng,
  newDay, newFight, powerAt, recordCatch, rollSpecies, rollWeight,
  stepFight, upgradeCost, useBait, weatherForCast, zoneForX,
} from './logic.js';
import {
  H, W, drawAngler, drawDock, drawFish, drawPanel, drawSky, drawWater,
  roundRectPath, stars, text,
} from './art.js';
import { isMuted, setMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(globalThis.location?.search ?? '');
const scene = params.get('scene');
const demo = ['title', 'cast', 'reel', 'log'].includes(scene);

const rng = makeRng(demo ? 20261214 : (Date.now() % 2147483647));
let day = newDay();
let screen = 'title';            // title | play | end
let phase = 'aim';               // aim | flying | waiting | bite | fight | card | message
let overlay = null;              // null | shop | log | help
let t = 0;
let buttons = [];
let particles = [];
let ripples = [];
let floaters = [];

// Per-cast state.
let holding = false;
let holdStart = 0;
let aimTilt = 0;                 // -1..1, nudges distance
let lure = null;                 // {x, y, vx, vy, landX, power, quality, bait}
let biteIn = null;               // seconds until the bite, or null = no bite
let waitTime = 0;
let nibbleAt = 0;
let biteWindow = 0;
let hooked = null;               // {species, kg, fight, x, y}
let card = null;                 // catch card contents
let message = null;              // {title, body, until}
let rodAngle = -0.72;
let rodBend = 0.04;
let shake = 0;
let suppressPlay = false;

// Ambient fish cruising the cross-section.
const ambient = [];
for (let i = 0; i < 15; i++) {
  const sp = SPECIES[Math.floor(rng() * SPECIES.length)];
  const zoneX = { shallows: [450, 630], midwater: [660, 870], deep: [900, 1070], abyss: [1100, 1230] }[sp.zone];
  ambient.push({
    species: sp,
    x: zoneX[0] + rng() * (zoneX[1] - zoneX[0]),
    y: SURFACE_Y + 46 + sp.depth * 330 + (rng() - 0.5) * 36,
    dir: rng() < 0.5 ? -1 : 1,
    speed: 9 + rng() * 20,
    size: 34 + rng() * 44 + sp.rarity * 5,
    phase: rng() * 9,
    lo: zoneX[0] - 30, hi: zoneX[1] + 30,
  });
}

function progress() { return dayProgress(Math.min(day.castIndex, DAY_CASTS - 1)); }
function weather() { return weatherForCast(Math.min(day.castIndex, DAY_CASTS - 1)); }
function timeLabel() {
  const p = progress();
  return p < 0.14 ? 'Dawn' : p < 0.38 ? 'Morning' : p < 0.6 ? 'Midday' : p < 0.82 ? 'Afternoon' : p < 0.97 ? 'Golden hour' : 'Dusk';
}

function splash(x, y, n = 16, power = 1) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x, y, vx: (rng() - 0.5) * 190 * power, vy: -(60 + rng() * 190) * power,
      life: 0.55 + rng() * 0.4, r: 1.6 + rng() * 2.8,
    });
  }
  ripples.push({ x, y: SURFACE_Y + 3, r: 6, life: 1 });
}

function floater(str, x, y, color = '#ffd166') {
  floaters.push({ str, x, y, color, life: 1.6 });
}

function startDay() {
  day = newDay();
  screen = 'play';
  phase = 'aim';
  overlay = null;
  lure = null; hooked = null; card = null; message = null;
  aimTilt = 0;
}

function beginCharge() {
  if (screen !== 'play' || phase !== 'aim' || overlay) return;
  holding = true;
  holdStart = t;
}

function releaseCast() {
  if (!holding) return;
  holding = false;
  if (screen !== 'play' || phase !== 'aim') return;
  const power = powerAt(t - holdStart);
  const bait = useBait(day);
  const landX = Math.max(430, Math.min(1232, castDistance(power) * (1 + aimTilt * 0.07) + weather().drift));
  lure = {
    x: 452, y: 196, landX, power, quality: castQuality(power), bait,
    flight: 0, dur: 0.85 + power * 0.45, fromX: 452, fromY: 196,
    sinkY: SURFACE_Y + 60,
  };
  phase = 'flying';
  sfx.cast();
  if (lure.quality === 'perfect') floater('Perfect cast!', 560, 150);
}

function landLure() {
  const zone = zoneForX(lure.landX);
  lure.x = lure.landX;
  lure.y = SURFACE_Y + 2;
  splash(lure.landX, SURFACE_Y, lure.quality === 'overcast' ? 26 : 15, 1);
  sfx.splash(lure.quality === 'overcast');
  const species = rollSpecies(zone.id, lure.bait, weather(), progress(), rng, day.upgrades.lantern);
  lure.species = species;
  lure.sinkY = SURFACE_Y + 44 + species.depth * 320;
  biteIn = biteTiming(lure.bait, weather(), rng);
  waitTime = 0;
  nibbleAt = 0.9 + rng() * 1.4;
  phase = 'waiting';
  floater(zone.name, lure.landX, SURFACE_Y - 34, '#bfe8f2');
}

function strike() {
  if (phase === 'bite') {
    const species = lure.species;
    const kg = rollWeight(species, rng);
    hooked = {
      species, kg,
      fight: newFight(species, kg, day.upgrades),
      x: lure.landX, y: lure.sinkY,
      startX: lure.landX, startY: lure.sinkY,
    };
    phase = 'fight';
    splash(lure.landX, SURFACE_Y, 30, 1.3);
    sfx.bite();
    shake = 0.35;
  } else if (phase === 'waiting') {
    endCast('Too soon!', 'You struck at a shadow. The fish keeps your bait and its dignity.');
    sfx.splash();
  }
}

function endCast(title, body) {
  day.lost += 1;
  message = { title, body };
  phase = 'message';
  lure = null; hooked = null;
}

function finishCast() {
  day.castIndex += 1;
  card = null; message = null; lure = null; hooked = null;
  if (day.castIndex >= DAY_CASTS) {
    screen = 'end';
    phase = 'aim';
  } else {
    phase = 'aim';
  }
}

function resolveFight() {
  const f = hooked.fight;
  if (f.outcome === 'caught') {
    const { coins, points } = recordCatch(day, hooked.species, hooked.kg, lure?.quality === 'perfect');
    card = { species: hooked.species, kg: hooked.kg, coins, points, perfect: lure?.quality === 'perfect' };
    phase = 'card';
    splash(420, SURFACE_Y, 36, 1.4);
    sfx.caught(hooked.species.rarity);
    setTimeout(() => sfx.coin(), 420);
  } else if (f.outcome === 'snapped') {
    endCast('The line snapped!', `The ${hooked.species.name} was too much for your line. Ease off when it surges — or buy silk line.`);
    sfx.snap();
    shake = 0.5;
  } else {
    endCast('It slipped away…', `The ${hooked.species.name} shook the hook and melted into the deep.`);
    sfx.splash(true);
  }
  hooked = phase === 'card' ? hooked : null;
}

function pressAction() {
  if (overlay) return;
  if (screen === 'title') { startDay(); sfx.ui(); return; }
  if (screen === 'end') { startDay(); sfx.ui(); return; }
  if (phase === 'aim') beginCharge();
  else if (phase === 'waiting' || phase === 'bite') strike();
  else if (phase === 'fight') holding = true;
  else if (phase === 'card' || phase === 'message') finishCast();
}

function releaseAction() {
  if (phase === 'aim') releaseCast();
  holding = false;
}

function selectBait(i) {
  const bait = BAITS[i];
  if (!bait) return;
  if (bait.cost > 0 && day.baitCounts[bait.id] <= 0) {
    floater(`No ${bait.name} — buy some in the shop (B)`, 640, 688, '#ff9a8a');
    sfx.denied();
    return;
  }
  day.baitId = bait.id;
  sfx.ui();
}

// --- Update ---------------------------------------------------------------
let reelClickAt = 0;
function update(dt) {
  t += dt;
  for (const f of ambient) {
    f.x += f.dir * f.speed * dt;
    if (f.x < f.lo) { f.x = f.lo; f.dir = 1; }
    if (f.x > f.hi) { f.x = f.hi; f.dir = -1; }
  }
  particles = particles.filter((pt) => (pt.life -= dt) > 0);
  for (const pt of particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 640 * dt; }
  ripples = ripples.filter((r) => (r.life -= dt * 0.7) > 0);
  for (const r of ripples) r.r += dt * 46;
  floaters = floaters.filter((f) => (f.life -= dt) > 0);
  for (const f of floaters) f.y -= dt * 26;
  shake = Math.max(0, shake - dt);

  if (demo) {
    // Freeze the staged moment: the cast stays in the perfect band.
    if (scene === 'cast') holdStart = t - 1.02;
    return;
  }
  if (screen !== 'play' || overlay) return;

  if (phase === 'aim') {
    rodAngle += ((-0.72 - (holding ? powerAt(t - holdStart) * 0.5 : 0)) - rodAngle) * Math.min(1, dt * 9);
    rodBend += (0.04 - rodBend) * dt * 6;
  } else if (phase === 'flying' && lure) {
    lure.flight += dt / lure.dur;
    const k = Math.min(1, lure.flight);
    lure.x = lure.fromX + (lure.landX - lure.fromX) * k;
    const arc = Math.sin(k * Math.PI) * (150 + lure.power * 130);
    lure.y = lure.fromY + (SURFACE_Y - lure.fromY) * k - arc;
    rodAngle += (-0.34 - rodAngle) * Math.min(1, dt * 10);
    if (k >= 1) landLure();
  } else if (phase === 'waiting' && lure) {
    waitTime += dt;
    lure.y += (lure.sinkY - lure.y) * Math.min(1, dt * 1.6);
    if (waitTime > nibbleAt && (biteIn === null || waitTime < biteIn - 0.4)) {
      nibbleAt = waitTime + 1 + rng() * 1.8;
      ripples.push({ x: lure.landX, y: SURFACE_Y + 3, r: 4, life: 0.8 });
      sfx.nibble();
    }
    if (biteIn !== null && waitTime >= biteIn) {
      phase = 'bite';
      biteWindow = 0.9;
      splash(lure.landX, SURFACE_Y, 20, 1.1);
      sfx.bite();
    } else if (biteIn === null && waitTime > 7) {
      endCast('Nothing biting', 'The water keeps its counsel. Try another depth, bait, or hour.');
    }
  } else if (phase === 'bite') {
    biteWindow -= dt;
    if (biteWindow <= 0) endCast('Too slow!', 'The bobber resurfaces, innocent. The fish has your bait and a story.');
  } else if (phase === 'fight' && hooked) {
    const before = hooked.fight.surging;
    stepFight(hooked.fight, holding, dt, rng);
    if (hooked.fight.surging > 0 && before <= 0) sfx.surge();
    if (holding && t > reelClickAt) { reelClickAt = t + 0.09; sfx.reel(); }
    const f = hooked.fight;
    hooked.x = hooked.startX + (408 - hooked.startX) * f.progress;
    hooked.y = hooked.startY + (SURFACE_Y + 26 - hooked.startY) * f.progress * f.progress;
    if (f.surging > 0 && rng() < dt * 14) splash(hooked.x, SURFACE_Y, 5, 0.9);
    rodAngle += ((-0.95 + f.tension * 0.35) - rodAngle) * Math.min(1, dt * 7);
    rodBend += (0.25 + f.tension * 0.75 - rodBend) * Math.min(1, dt * 8);
    if (f.outcome) resolveFight();
  } else {
    rodBend += (0.06 - rodBend) * dt * 5;
    rodAngle += (-0.66 - rodAngle) * Math.min(1, dt * 5);
  }
}

// --- Drawing --------------------------------------------------------------
function drawScene() {
  const p = progress();
  drawSky(ctx, p, t, weather());
  drawWater(ctx, p, t, weather());
  // Ambient fish, dimmer with depth.
  for (const f of ambient) {
    if (hooked && f.species === hooked.species && phase === 'fight') continue;
    const depthDim = 0.34 + (1 - f.species.depth) * 0.4;
    drawFish(ctx, f.x, f.y + Math.sin(t * 1.3 + f.phase) * 5, f.size, f.species, f.dir, t * 6 + f.phase, depthDim);
  }
  drawDock(ctx, p, day.upgrades.lantern, t);
  const rod = drawAngler(ctx, p, rodAngle, rodBend, t, phase === 'fight' && holding);
  drawLine(rod);
  // Ripples and splash particles.
  ctx.strokeStyle = 'rgba(235,250,250,0.6)';
  for (const r of ripples) {
    ctx.globalAlpha = Math.max(0, r.life) * 0.7;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.26, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(230,248,252,0.9)';
  for (const pt of particles) {
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
  }
  for (const f of floaters) {
    ctx.globalAlpha = Math.min(1, f.life);
    text(ctx, f.str, f.x, f.y, '700 21px Georgia, serif', f.color, 'center');
  }
  ctx.globalAlpha = 1;
  return rod;
}

function drawLine(rod) {
  const target = lineTarget();
  if (!target) return;
  ctx.strokeStyle = 'rgba(245,250,250,0.85)';
  ctx.lineWidth = phase === 'fight' ? 2.2 : 1.6;
  ctx.beginPath();
  ctx.moveTo(rod.tipX, rod.tipY);
  const sag = phase === 'fight' ? 6 : 42;
  ctx.quadraticCurveTo((rod.tipX + target.x) / 2, Math.max(rod.tipY, target.y) + sag - 30, target.x, target.y);
  ctx.stroke();
  if (phase === 'waiting' || phase === 'bite') {
    // Bobber on the surface, lure below.
    const dip = phase === 'bite' ? 13 : Math.sin(t * 2.6) * 2.4;
    ctx.fillStyle = '#e8e2d4';
    ctx.beginPath(); ctx.arc(lure.landX, SURFACE_Y - 3 + dip, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c94f3d';
    ctx.beginPath(); ctx.arc(lure.landX, SURFACE_Y - 6 + dip, 8, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(245,250,250,0.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(lure.landX, SURFACE_Y + dip);
    ctx.lineTo(lure.x, lure.y);
    ctx.stroke();
    drawLure(lure.x, lure.y);
    // The interested fish circling the lure.
    if (lure.species) {
      const a = t * 1.5;
      const fx = lure.x + Math.cos(a) * 74;
      const fy = lure.y + Math.sin(a * 1.3) * 20;
      drawFish(ctx, fx, fy, 66 + lure.species.rarity * 9, lure.species, Math.cos(a) > 0 ? -1 : 1, t * 7, 0.72);
    }
    if (phase === 'bite') {
      const pulse = 1 + Math.sin(t * 16) * 0.12;
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(lure.landX, SURFACE_Y - 58, 21 * pulse, 0, Math.PI * 2); ctx.fill();
      text(ctx, '!', lure.landX, SURFACE_Y - 47, '900 32px Georgia, serif', '#7a3a12', 'center');
    }
  } else if (phase === 'flying' && lure) {
    drawLure(lure.x, lure.y);
  } else if (phase === 'fight' && hooked) {
    const thrash = Math.sin(t * (hooked.fight.surging > 0 ? 22 : 13)) * 0.16;
    ctx.save();
    ctx.translate(hooked.x, hooked.y);
    ctx.rotate(thrash - 0.12);
    ctx.translate(-hooked.x, -hooked.y);
    drawFish(ctx, hooked.x, hooked.y, 84 + hooked.kg * 7 + hooked.species.rarity * 8, hooked.species, -1, t * 16, 1);
    ctx.restore();
  }
}

function drawLure(x, y) {
  const bait = lure?.bait ?? BAITS[0];
  ctx.fillStyle = bait.color;
  ctx.beginPath(); ctx.ellipse(x, y, 9, 5.5, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d8dee2';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x + 7, y + 6, 6, -0.4, Math.PI * 1.15);
  ctx.stroke();
  if (bait.id === 'glowjig') {
    const g = ctx.createRadialGradient(x, y, 2, x, y, 44);
    g.addColorStop(0, 'rgba(126,240,201,0.5)');
    g.addColorStop(1, 'rgba(126,240,201,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 46, y - 46, 92, 92);
  }
}

function lineTarget() {
  if (phase === 'flying' && lure) return { x: lure.x, y: lure.y };
  if ((phase === 'waiting' || phase === 'bite') && lure) return { x: lure.landX, y: SURFACE_Y - 4 };
  if (phase === 'fight' && hooked) return { x: hooked.x + 44, y: hooked.y - 6 };
  if (screen === 'title') return { x: 880, y: 300 };
  return null;
}

function drawHud() {
  // Top-left: the day.
  drawPanel(ctx, 18, 16, 330, 74);
  text(ctx, `${timeLabel()} · ${weather().name}`, 36, 46, '700 21px Georgia, serif');
  text(ctx, `Cast ${Math.min(day.castIndex + 1, DAY_CASTS)} of ${DAY_CASTS}`, 36, 72, '600 15px system-ui, sans-serif', '#a8d8e6');
  for (let i = 0; i < DAY_CASTS; i++) {
    ctx.fillStyle = i < day.castIndex ? '#ffd166' : i === day.castIndex ? '#ffffff' : 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.arc(158 + i * 14.5, 66, 4.6, 0, Math.PI * 2); ctx.fill();
  }
  // Top-right: the ledger.
  drawPanel(ctx, 932, 16, 330, 74);
  text(ctx, `Coins  ${day.coins}`, 952, 46, '700 21px Georgia, serif', '#ffd166');
  text(ctx, `Score ${day.score}`, 952, 72, '600 15px system-ui, sans-serif', '#a8d8e6');
  text(ctx, `Caught ${day.caught}`, 1120, 72, '600 15px system-ui, sans-serif', '#a8d8e6');
  text(ctx, `Species ${Object.keys(day.best).length}/${SPECIES.length}`, 1120, 46, '700 17px Georgia, serif', '#bfe8f2');
  drawBottomBar();
}

function drawBottomBar() {
  drawPanel(ctx, 18, 716, 1244, 68, 0.82);
  text(ctx, 'BAIT', 38, 746, '700 13px system-ui, sans-serif', '#8fb8c9');
  BAITS.forEach((bait, i) => {
    const x = 92 + i * 168, y = 726;
    const selected = day.baitId === bait.id;
    const count = day.baitCounts[bait.id];
    ctx.fillStyle = selected ? 'rgba(255,209,102,0.22)' : 'rgba(255,255,255,0.07)';
    roundRectPath(ctx, x, y, 156, 48, 10); ctx.fill();
    ctx.strokeStyle = selected ? '#ffd166' : 'rgba(168,216,230,0.35)';
    ctx.lineWidth = selected ? 2.4 : 1.4;
    roundRectPath(ctx, x, y, 156, 48, 10); ctx.stroke();
    ctx.fillStyle = bait.color;
    ctx.beginPath(); ctx.ellipse(x + 20, y + 24, 10, 6, 0.5, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1} ${bait.name}`, x + 38, y + 22, '700 14.5px system-ui, sans-serif');
    text(ctx, count === Infinity ? 'unlimited' : `× ${count}  ·  ${bait.cost}c`, x + 38, y + 40, '600 12.5px system-ui, sans-serif', '#a8d8e6');
    buttons.push({ x, y, w: 156, h: 48, action: () => selectBait(i) });
  });
  const btns = [['Shop  B', 'shop'], ['Catch Log  L', 'log'], ['Help  H', 'help']];
  btns.forEach(([label, id], i) => {
    const x = 792 + i * 128, y = 726;
    ctx.fillStyle = overlay === id ? 'rgba(255,209,102,0.22)' : 'rgba(255,255,255,0.07)';
    roundRectPath(ctx, x, y, 118, 48, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(168,216,230,0.35)';
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, x, y, 118, 48, 10); ctx.stroke();
    text(ctx, label, x + 59, y + 30, '700 15px system-ui, sans-serif', '#eef6f4', 'center');
    buttons.push({ x, y, w: 118, h: 48, action: () => { overlay = overlay === id ? null : id; sfx.ui(); } });
  });
  text(ctx, isMuted() ? 'Muted M' : 'Sound M', 1206, 756, '600 12.5px system-ui, sans-serif', '#8fb8c9', 'center');
}

function prompt(str, sub = '') {
  drawPanel(ctx, 390, 646, 500, sub ? 58 : 42, 0.78);
  text(ctx, str, 640, 674, '700 20px Georgia, serif', '#ffffff', 'center');
  if (sub) text(ctx, sub, 640, 696, '600 13.5px system-ui, sans-serif', '#a8d8e6', 'center');
}

function drawPlay() {
  drawHud();
  if (phase === 'aim') {
    const power = holding ? powerAt(t - holdStart) : 0;
    // Predicted landing arc while charging.
    if (holding) {
      const landX = Math.max(430, Math.min(1232, castDistance(power) * (1 + aimTilt * 0.07) + weather().drift));
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([3, 11]);
      ctx.beginPath();
      for (let k = 0; k <= 1; k += 0.05) {
        const x = 452 + (landX - 452) * k;
        const y = 196 + (SURFACE_Y - 196) * k - Math.sin(k * Math.PI) * (150 + power * 130);
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(landX, SURFACE_Y + 4, 30 + Math.sin(t * 8) * 4, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      text(ctx, zoneForX(landX).name, landX, SURFACE_Y - 22, '700 17px Georgia, serif', '#ffd166', 'center');
    }
    // Power meter with the perfect-cast band.
    const mx = 470, my = 600, mw = 340;
    drawPanel(ctx, mx - 18, my - 34, mw + 36, 66, 0.8);
    text(ctx, 'CAST POWER', mx, my - 12, '700 13px system-ui, sans-serif', '#8fb8c9');
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRectPath(ctx, mx, my, mw, 18, 9); ctx.fill();
    ctx.fillStyle = 'rgba(126,240,201,0.5)';
    ctx.fillRect(mx + mw * 0.86, my, mw * 0.11, 18);
    const grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
    grad.addColorStop(0, '#4aa8c9'); grad.addColorStop(0.7, '#ffd166'); grad.addColorStop(1, '#e85d3d');
    ctx.fillStyle = grad;
    if (power > 0) { roundRectPath(ctx, mx, my, Math.max(14, mw * power), 18, 9); ctx.fill(); }
    text(ctx, 'perfect', mx + mw * 0.915, my - 12, '600 11.5px system-ui, sans-serif', '#7ef0c9', 'center');
    prompt(holding ? 'Release to cast!' : 'Hold SPACE or mouse to charge your cast',
      'Farther casts fish deeper water · ←/→ tilt · 1–4 choose bait');
  } else if (phase === 'waiting') {
    prompt('Wait for the bobber to plunge…', 'Strike too early and the fish keeps your bait');
  } else if (phase === 'bite') {
    prompt('STRIKE! Press SPACE!', '');
  } else if (phase === 'fight' && hooked) {
    drawFightHud();
  } else if (phase === 'card' && card) {
    drawCatchCard();
  } else if (phase === 'message' && message) {
    drawPanel(ctx, 390, 250, 500, 168, 0.92);
    text(ctx, message.title, 640, 306, '700 32px Georgia, serif', '#ffffff', 'center');
    wrapText(message.body, 640, 340, 440, '600 16px system-ui, sans-serif', '#cfe6ee');
    text(ctx, day.castIndex + 1 >= DAY_CASTS ? 'Press SPACE for the day\'s reckoning' : 'Press SPACE for the next cast',
      640, 398, '700 15px system-ui, sans-serif', '#ffd166', 'center');
  }
}

function drawFightHud() {
  const f = hooked.fight;
  drawPanel(ctx, 390, 104, 500, 104, 0.88);
  text(ctx, `Something is on the line…`, 640, 134, '700 20px Georgia, serif', '#ffffff', 'center');
  // Tension bar.
  text(ctx, 'TENSION', 420, 160, '700 12px system-ui, sans-serif', '#8fb8c9');
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRectPath(ctx, 420, 166, 440, 17, 8); ctx.fill();
  const tColor = f.tension > 0.82 ? '#e83d3d' : f.tension > 0.58 ? '#f2a03d' : '#5ec96b';
  ctx.fillStyle = tColor;
  roundRectPath(ctx, 420, 166, Math.max(12, 440 * Math.min(1, f.tension)), 17, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(420 + 440 * 0.86, 163); ctx.lineTo(420 + 440 * 0.86, 186); ctx.stroke();
  // Progress bar.
  text(ctx, 'TO THE DOCK', 420, 202, '700 12px system-ui, sans-serif', '#8fb8c9');
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRectPath(ctx, 520, 190, 340, 13, 6); ctx.fill();
  ctx.fillStyle = '#4ac9d8';
  roundRectPath(ctx, 520, 190, Math.max(10, 340 * f.progress), 13, 6); ctx.fill();
  if (f.warning > 0) {
    text(ctx, 'It is about to surge — let go!', 640, 248, '900 24px Georgia, serif', '#ffd166', 'center');
  } else if (f.surging > 0) {
    text(ctx, 'SURGING!', 640, 248, '900 26px Georgia, serif', '#ff8a6b', 'center');
  }
  prompt(holding ? 'Reeling… watch the tension!' : 'Hold SPACE / mouse to reel',
    'Release to shed tension, especially through a surge');
}

function drawCatchCard() {
  drawPanel(ctx, 415, 168, 450, 356, 0.94);
  text(ctx, card.perfect ? 'Caught — perfect cast!' : 'Caught!', 640, 214, '700 30px Georgia, serif', '#ffd166', 'center');
  drawFish(ctx, 640, 300, 230, card.species, 1, t * 5, 1);
  text(ctx, card.species.name, 640, 392, '700 28px Georgia, serif', '#ffffff', 'center');
  stars(ctx, 640 - 46, 416, card.species.rarity, 10);
  text(ctx, `${card.kg.toFixed(1)} kg   ·   sells for ${card.coins} coins   ·   +${card.points} score`,
    640, 452, '700 16.5px system-ui, sans-serif', '#bfe8f2', 'center');
  text(ctx, card.species.blurb, 640, 480, 'italic 600 15px Georgia, serif', '#cfe6ee', 'center');
  text(ctx, 'Press SPACE to fish on', 640, 508, '700 14.5px system-ui, sans-serif', '#8fb8c9', 'center');
}

function wrapText(str, cx, y, maxW, font, color) {
  ctx.font = font;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxW && line) {
      text(ctx, line, cx, yy, font, color, 'center');
      line = word; yy += 22;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) text(ctx, line, cx, yy, font, color, 'center');
}

function drawTitle() {
  // A great fish breaches under the title.
  const leap = demo ? 0.84 : (t * 0.14) % 1;
  const fx = 640 + leap * 430;
  const fy = SURFACE_Y - Math.sin(leap * Math.PI) * 150 + 6;
  const angle = Math.cos(leap * Math.PI) * -0.65;
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(angle);
  ctx.translate(-fx, -fy);
  drawFish(ctx, fx, fy, 250, SPECIES[10], 1, t * 9, 1);
  ctx.restore();
  if (Math.sin(leap * Math.PI) < 0.35) splash(fx - 60, SURFACE_Y, 2, 0.8);
  ctx.strokeStyle = 'rgba(245,250,250,0.7)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(452, 178);
  ctx.quadraticCurveTo(640, 300, fx - 110, fy + 10);
  ctx.stroke();

  drawPanel(ctx, 300, 66, 680, 212, 0.72);
  text(ctx, 'GLOAMING ANGLER', 640, 148, '900 62px Georgia, serif', '#ffffff', 'center');
  text(ctx, 'One lake · twelve casts · dawn to dusk', 640, 188, 'italic 700 22px Georgia, serif', '#ffd166', 'center');
  text(ctx, 'Cast deep, strike on the plunge, and mind the tension:', 640, 224, '600 16.5px system-ui, sans-serif', '#d8ecf2', 'center');
  text(ctx, 'twelve species wait below, and one of them is a legend.', 640, 248, '600 16.5px system-ui, sans-serif', '#d8ecf2', 'center');
  const pulse = 0.75 + Math.sin(t * 3.2) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, 'Press SPACE or click to begin the day', 640, 632, '900 26px Georgia, serif', '#ffffff', 'center');
  ctx.globalAlpha = 1;
  drawPanel(ctx, 340, 652, 600, 52, 0.78);
  text(ctx, 'Hold & release to cast · strike on “!” · hold/release to reel · B shop · L log · H help',
    640, 685, '600 15px system-ui, sans-serif', '#bfe8f2', 'center');
}

function drawEnd() {
  drawHud();
  drawPanel(ctx, 330, 92, 620, 520, 0.94);
  text(ctx, 'The Day\'s Reckoning', 640, 152, '900 40px Georgia, serif', '#ffffff', 'center');
  text(ctx, dayGrade(day.score, day.caught, Object.keys(day.best).length), 640, 192, 'italic 700 23px Georgia, serif', '#ffd166', 'center');
  text(ctx, `Score ${day.score}    ·    Caught ${day.caught}    ·    Lost ${day.lost}    ·    Coins left ${day.coins}`,
    640, 230, '700 17px system-ui, sans-serif', '#bfe8f2', 'center');
  // Collection grid.
  SPECIES.forEach((sp, i) => {
    const x = 392 + (i % 4) * 132, y = 286 + Math.floor(i / 4) * 92;
    const seen = day.best[sp.id];
    ctx.fillStyle = seen ? 'rgba(255,209,102,0.13)' : 'rgba(255,255,255,0.05)';
    roundRectPath(ctx, x - 58, y - 38, 116, 78, 10); ctx.fill();
    drawFish(ctx, x, y - 8, 74, sp, 1, t * 4 + i, seen ? 1 : 0.22);
    text(ctx, seen ? sp.name : '???', x, y + 24, '700 11.5px system-ui, sans-serif', seen ? '#eef6f4' : '#7d97a8', 'center');
    if (seen) text(ctx, `best ${day.best[sp.id].toFixed(1)} kg`, x, y + 38, '600 11px system-ui, sans-serif', '#ffd166', 'center');
  });
  text(ctx, `Species found ${Object.keys(day.best).length} of ${SPECIES.length} — the deep shelf and the abyss keep the rarest.`,
    640, 578, '600 14.5px system-ui, sans-serif', '#a8d8e6', 'center');
  text(ctx, 'Press SPACE to fish another day', 640, 640, '900 21px Georgia, serif', '#ffffff', 'center');
}

function drawShop(x = 660, y = 104, w = 560, h = 560) {
  drawPanel(ctx, x, y, w, h, 0.95);
  text(ctx, 'Tackle Shop', x + 30, y + 48, '900 30px Georgia, serif');
  text(ctx, `${day.coins} coins`, x + w - 30, y + 48, '700 20px Georgia, serif', '#ffd166', 'right');
  let yy = y + 86;
  for (const bait of BAITS.slice(1)) {
    const afford = day.coins >= bait.cost;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRectPath(ctx, x + 24, yy - 26, w - 48, 62, 10); ctx.fill();
    ctx.fillStyle = bait.color;
    ctx.beginPath(); ctx.ellipse(x + 56, yy + 4, 14, 8, 0.5, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${bait.name}  ×${day.baitCounts[bait.id]}`, x + 84, yy + 2, '700 17px system-ui, sans-serif');
    text(ctx, bait.hint, x + 84, yy + 24, '600 13px system-ui, sans-serif', '#a8d8e6');
    buyButton(x + w - 128, yy - 14, 92, 38, `${bait.cost}c`, afford, () => {
      if (buyBait(day, bait.id)) sfx.coin(); else sfx.denied();
    });
    yy += 76;
  }
  yy += 8;
  for (const up of UPGRADES) {
    const level = day.upgrades[up.id];
    const cost = upgradeCost(up.id, level);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRectPath(ctx, x + 24, yy - 26, w - 48, 62, 10); ctx.fill();
    text(ctx, up.name, x + 44, yy + 2, '700 17px system-ui, sans-serif');
    for (let i = 0; i < up.max; i++) {
      ctx.fillStyle = i < level ? '#ffd166' : 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(x + 44 + i * 20, yy + 20, 6, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, up.hint, x + 120, yy + 25, '600 13px system-ui, sans-serif', '#a8d8e6');
    if (cost === null) text(ctx, 'MAX', x + w - 82, yy + 12, '900 16px system-ui, sans-serif', '#7ef0c9', 'center');
    else buyButton(x + w - 128, yy - 14, 92, 38, `${cost}c`, day.coins >= cost, () => {
      if (buyUpgrade(day, up.id)) sfx.coin(); else sfx.denied();
    });
    yy += 76;
  }
  text(ctx, 'Click to buy · B or Esc to close', x + w / 2, y + h - 22, '600 13.5px system-ui, sans-serif', '#8fb8c9', 'center');
}

function buyButton(x, y, w, h, label, afford, action) {
  ctx.fillStyle = afford ? 'rgba(255,209,102,0.85)' : 'rgba(255,255,255,0.14)';
  roundRectPath(ctx, x, y, w, h, 9); ctx.fill();
  text(ctx, label, x + w / 2, y + h / 2 + 6, '900 16px system-ui, sans-serif', afford ? '#4a2f10' : '#8fb8c9', 'center');
  buttons.push({ x, y, w, h, action });
}

function drawLog(x = 60, y = 104, w = 560, h = 560) {
  drawPanel(ctx, x, y, w, h, 0.95);
  text(ctx, 'Catch Log', x + 30, y + 48, '900 30px Georgia, serif');
  text(ctx, `worth ${day.log.reduce((a, c) => a + c.coins, 0)} coins · score ${day.score}`,
    x + w - 30, y + 48, '700 15.5px system-ui, sans-serif', '#ffd166', 'right');
  if (!day.log.length) {
    text(ctx, 'No catches yet. The lake is waiting.', x + w / 2, y + 130, 'italic 600 17px Georgia, serif', '#a8d8e6', 'center');
  }
  day.log.slice(-9).forEach((entry, i) => {
    const sp = SPECIES.find((s) => s.id === entry.speciesId);
    const yy = y + 96 + i * 44;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.09)';
    roundRectPath(ctx, x + 24, yy - 26, w - 48, 38, 8); ctx.fill();
    drawFish(ctx, x + 86, yy - 7, 56, sp, 1, i * 2, 1);
    text(ctx, sp.name, x + 116, yy, '700 15.5px system-ui, sans-serif');
    stars(ctx, x + 300, yy - 6, sp.rarity, 6.5);
    text(ctx, `${entry.kg.toFixed(1)} kg`, x + w - 118, yy, '700 15px system-ui, sans-serif', '#bfe8f2', 'right');
    text(ctx, `${entry.coins}c`, x + w - 44, yy, '700 15px system-ui, sans-serif', '#ffd166', 'right');
  });
  const yy = y + h - 108;
  text(ctx, `Species discovered ${Object.keys(day.best).length} of ${SPECIES.length}`, x + 30, yy, '700 16px Georgia, serif');
  SPECIES.forEach((sp, i) => {
    const seen = day.best[sp.id];
    drawFish(ctx, x + 58 + i * 45, yy + 34, 36, sp, 1, i, seen ? 1 : 0.16);
  });
  text(ctx, 'L or Esc to close', x + w / 2, y + h - 22, '600 13.5px system-ui, sans-serif', '#8fb8c9', 'center');
}

function drawHelp() {
  drawPanel(ctx, 330, 120, 620, 500, 0.95);
  text(ctx, 'How to Fish the Gloaming', 640, 176, '900 32px Georgia, serif', '#ffffff', 'center');
  const lines = [
    ['Cast', 'Hold SPACE / mouse: the power meter sweeps. Release in the green band for a perfect cast. ←/→ tilts the cast.'],
    ['Depth', 'Farther is deeper: Reed Shallows, Open Midwater, the Deep Shelf, the Lantern Abyss. Rarer fish live deeper — and wake at dusk.'],
    ['Bait', 'Keys 1–4. Worms are free; spinners, glow jigs and royal shrimp draw rarer fish. Buy more in the shop (B).'],
    ['Strike', 'Watch the bobber. When “!” appears, press SPACE at once. Too early or too late loses the bait.'],
    ['Reel', 'Hold to reel, release to shed tension. If the bar fills, the line snaps. Let go through surges.'],
    ['The day', 'Twelve casts, dawn to dusk. Rain stirs the shallows; golden hour wakes the rare ones. Spend coins on rod, line and lantern.'],
  ];
  let yy = 222;
  for (const [head, body] of lines) {
    text(ctx, head, 382, yy, '900 17px Georgia, serif', '#ffd166');
    wrapTextLeft(body, 470, yy, 440);
    yy += 64;
  }
  text(ctx, 'H or Esc to close · M mutes', 640, 596, '600 13.5px system-ui, sans-serif', '#8fb8c9', 'center');
}

function wrapTextLeft(str, x, y, maxW) {
  ctx.font = '600 14.5px system-ui, sans-serif';
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxW && line) {
      text(ctx, line, x, yy, '600 14.5px system-ui, sans-serif', '#d8ecf2');
      line = word; yy += 20;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) text(ctx, line, x, yy, '600 14.5px system-ui, sans-serif', '#d8ecf2');
}

function render() {
  buttons = [];
  ctx.save();
  if (shake > 0) ctx.translate((rng() - 0.5) * shake * 14, (rng() - 0.5) * shake * 10);
  drawScene();
  if (screen === 'title') drawTitle();
  else if (screen === 'end') drawEnd();
  else if (suppressPlay) drawHud();
  else drawPlay();
  if (overlay === 'shop') drawShop();
  else if (overlay === 'log') drawLog();
  else if (overlay === 'help') drawHelp();
  ctx.restore();
}

// --- Demo scenes for screenshots -------------------------------------------
function setupDemo() {
  if (!demo) return;
  if (scene === 'title') {
    screen = 'title';
    day.castIndex = 10; // dusk colours behind the title
    rodAngle = -0.9; rodBend = 0.35;
  } else if (scene === 'cast') {
    screen = 'play'; phase = 'aim';
    day.castIndex = 4; day.coins = 86; day.score = 640; day.caught = 3;
    day.baitId = 'spinner'; day.baitCounts.spinner = 3;
    day.best = { perch: 0.9, trout: 1.8, pike: 3.1 };
    holding = true; holdStart = t - 1.02; // power ≈ 0.87, in the perfect band
    rodAngle = -1.12;
  } else if (scene === 'reel') {
    screen = 'play'; phase = 'fight';
    day.castIndex = 8; day.coins = 142; day.score = 1510; day.caught = 6;
    day.baitId = 'glowjig'; day.baitCounts.glowjig = 2;
    day.best = { perch: 0.9, trout: 2.1, pike: 3.4, koi: 2.2, catfish: 5.6, eel: 1.2 };
    const sp = SPECIES.find((s) => s.id === 'sturgeon');
    hooked = { species: sp, kg: 7.4, fight: newFight(sp, 7.4, { rod: 1, line: 1 }), x: 812, y: 452, startX: 1030, startY: 560 };
    hooked.fight.progress = 0.46;
    hooked.fight.tension = 0.74;
    hooked.fight.warning = 0.5;
    lure = { landX: 1030, bait: BAITS[2], quality: 'perfect', species: sp };
    holding = true;
    rodAngle = -0.62; rodBend = 0.82;
    splash(812, SURFACE_Y, 22, 1.15);
  } else if (scene === 'log') {
    screen = 'play'; phase = 'aim';
    day.castIndex = 11; day.coins = 238; day.score = 2210; day.caught = 8; day.lost = 3;
    day.baitId = 'shrimp'; day.baitCounts = { worm: Infinity, spinner: 2, glowjig: 1, shrimp: 1 };
    day.upgrades = { rod: 1, line: 1, lantern: 1 };
    const catches = [
      ['perch', 0.9], ['trout', 2.1], ['pike', 3.4], ['koi', 2.2],
      ['catfish', 5.6], ['eel', 1.2], ['lantern', 1.1], ['sturgeon', 7.4],
    ];
    for (const [id, kg] of catches) {
      const sp = SPECIES.find((s) => s.id === id);
      day.log.push({ speciesId: id, kg, coins: Math.round(sp.coins * 1.3), cast: day.log.length + 1 });
      day.best[id] = kg;
    }
    rodAngle = -0.72; rodBend = 0.05;
    suppressPlay = true;
  }
}

// --- Input ------------------------------------------------------------------
function fitCanvas() {
  const scale = Math.min(globalThis.innerWidth / W, globalThis.innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
globalThis.addEventListener?.('resize', fitCanvas);
fitCanvas();

function toGameCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}

canvas.addEventListener?.('pointerdown', (event) => {
  canvas.focus?.();
  const { x, y } = toGameCoords(event);
  const hit = [...buttons].reverse().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  if (hit) { hit.action(); return; }
  if (overlay) return;
  pressAction();
});
globalThis.addEventListener?.('pointerup', () => releaseAction());
canvas.addEventListener?.('contextmenu', (e) => e.preventDefault());

globalThis.addEventListener?.('keydown', (event) => {
  if (event.repeat) return;
  const key = event.key;
  if (key === ' ' || key === 'Enter') { event.preventDefault(); pressAction(); }
  else if (key >= '1' && key <= '4') selectBait(Number(key) - 1);
  else if (key === 'ArrowLeft' || key === 'a') aimTilt = Math.max(-1, aimTilt - 0.34);
  else if (key === 'ArrowRight' || key === 'd') aimTilt = Math.min(1, aimTilt + 0.34);
  else if (key === 'b' || key === 'B') overlay = overlay === 'shop' ? null : 'shop';
  else if (key === 'l' || key === 'L') overlay = overlay === 'log' ? null : 'log';
  else if (key === 'h' || key === 'H') overlay = overlay === 'help' ? null : 'help';
  else if (key === 'm' || key === 'M') setMuted(!isMuted());
  else if (key === 'Escape') overlay = null;
});
globalThis.addEventListener?.('keyup', (event) => {
  if (event.key === ' ' || event.key === 'Enter') releaseAction();
});

setupDemo();
if (scene === 'log') {
  // The log scene shows log and shop side by side: render both panels.
  const baseRender = render;
  render = () => { baseRender(); buttons = []; drawLog(36, 104, 596, 560); drawShop(652, 104, 592, 560); };
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
