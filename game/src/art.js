// Gloaming Angler — all artwork is drawn with canvas paths at runtime.
// Side-on view: sky and shore above the waterline, the lake's cross-section
// below it, so the line, the lure and the fish are always in frame.

import { SURFACE_Y, ZONES } from './logic.js';

export const W = 1280;
export const H = 800;

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
export function mix(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * clamp01(t)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
// Three-stop ramp: dawn -> midday -> dusk.
function ramp(dawn, noon, dusk, p) {
  return p < 0.5 ? mix(dawn, noon, p * 2) : mix(noon, dusk, (p - 0.5) * 2);
}

export function palette(p) {
  return {
    skyTop: ramp('#7a86c4', '#4a90c9', '#2c2a5e', p),
    skyMid: ramp('#e8a87a', '#a8d4e8', '#8a4a72', p),
    skyLow: ramp('#f7d9a0', '#e4f0e8', '#e8784f', p),
    sun: ramp('#ffd98a', '#fff3c4', '#ff9a4f', p),
    hillFar: ramp('#6a7a9e', '#6f9a94', '#3d3566', p),
    hillNear: ramp('#3f5e58', '#356354', '#232044', p),
    pine: ramp('#2c4a44', '#24503e', '#171631', p),
    waterTop: ramp('#3d8a96', '#2e86a8', '#274a7d', p),
    waterMid: ramp('#256a80', '#1a5f86', '#183a66', p),
    waterDeep: ramp('#123f5c', '#0f4066', '#0a2447', p),
    sand: ramp('#8a7a58', '#7d7050', '#3f3a4a', p),
  };
}

// Deterministic decor hash so reeds/stars don't swim between frames.
function hash(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function drawSky(ctx, p, t, weather) {
  const pal = palette(p);
  const g = ctx.createLinearGradient(0, 0, 0, SURFACE_Y);
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(0.55, pal.skyMid);
  g.addColorStop(1, pal.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, SURFACE_Y);

  // Stars fade in toward dusk.
  if (p > 0.55) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 90; i++) {
      const x = hash(i * 3 + 1) * W, y = hash(i * 7 + 2) * 210;
      ctx.globalAlpha = (p - 0.55) * 1.8 * (0.4 + 0.6 * hash(i + 9)) * (0.75 + 0.25 * Math.sin(t * 2 + i));
      ctx.beginPath();
      ctx.arc(x, y, hash(i + 4) * 1.6 + 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Sun arcs from the left hills to the right; the moon rises at dusk.
  const sunX = 180 + p * 920;
  const sunY = 300 - Math.sin(p * Math.PI) * 215;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
  glow.addColorStop(0, 'rgba(255,214,140,0.85)');
  glow.addColorStop(0.35, 'rgba(255,180,110,0.32)');
  glow.addColorStop(1, 'rgba(255,170,100,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = pal.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();
  if (p > 0.72) {
    const mx = 1090, my = 92 - (p - 0.72) * 60;
    ctx.fillStyle = '#f2ecd8';
    ctx.beginPath();
    ctx.arc(mx, my, 24, Math.PI * 0.32, Math.PI * 1.68);
    ctx.quadraticCurveTo(mx + 16, my, mx + 24 * Math.cos(Math.PI * 0.32), my + 24 * Math.sin(Math.PI * 0.32));
    ctx.closePath();
    ctx.fill();
  }

  // Clouds drift; rain weather darkens and thickens them.
  const cloudTint = weather.id === 'rain' ? 'rgba(90,100,125,0.85)'
    : p > 0.68 ? 'rgba(198,158,190,0.72)' : p < 0.18 ? 'rgba(246,205,180,0.8)' : 'rgba(255,244,230,0.8)';
  ctx.fillStyle = cloudTint;
  for (let i = 0; i < 6; i++) {
    const speed = weather.id === 'breeze' ? 14 : 5;
    const cx = ((hash(i * 13) * 1400 + t * speed * (0.6 + hash(i))) % 1500) - 110;
    const cy = 46 + hash(i * 5) * 120;
    const s = 0.7 + hash(i * 3) * 0.9;
    for (const [ox, oy, rx, ry] of [[0, 0, 74, 20], [-44, 7, 46, 15], [48, 6, 52, 16], [4, -13, 44, 17]]) {
      ctx.beginPath();
      ctx.ellipse(cx + ox * s, cy + oy * s, rx * s, ry * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Birds, except in rain.
  if (weather.id !== 'rain') {
    ctx.strokeStyle = 'rgba(35,35,60,0.75)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const bx = ((hash(i * 17) * 1300 + t * (16 + i * 3)) % 1400) - 60;
      const by = 84 + hash(i * 11) * 90 + Math.sin(t * 1.6 + i * 2) * 6;
      const flap = Math.sin(t * 7 + i * 1.7) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 13, by + flap);
      ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 4, bx + 13, by + flap);
      ctx.stroke();
    }
  }

  // Mountain ridges.
  ridge(ctx, pal.hillFar, 268, 66, 3.1);
  ridge(ctx, pal.hillNear, 316, 44, 7.7);
  // Pine shore on both banks.
  pines(ctx, pal.pine, -30, 420, SURFACE_Y + 2, 1);
  pines(ctx, pal.pine, 1120, 1330, SURFACE_Y + 2, 40);
}

function ridge(ctx, color, baseY, amp, seed) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, SURFACE_Y);
  for (let x = 0; x <= W; x += 32) {
    const y = baseY - Math.abs(Math.sin(x * 0.004 + seed)) * amp - hash(x + seed * 100) * 14;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, SURFACE_Y);
  ctx.closePath();
  ctx.fill();
}

function pines(ctx, color, x0, x1, baseY, seed) {
  ctx.fillStyle = color;
  for (let x = x0; x < x1; x += 26) {
    const hgt = 52 + hash(x + seed) * 74;
    const wdt = 17 + hash(x * 2 + seed) * 12;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x + wdt / 2, baseY - hgt);
    ctx.lineTo(x + wdt, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x + wdt / 2 - 2, baseY - 8, 4, 10);
  }
}

export function drawWater(ctx, p, t, weather) {
  const pal = palette(p);
  const g = ctx.createLinearGradient(0, SURFACE_Y, 0, H);
  g.addColorStop(0, pal.waterTop);
  g.addColorStop(0.45, pal.waterMid);
  g.addColorStop(1, pal.waterDeep);
  ctx.fillStyle = g;
  ctx.fillRect(0, SURFACE_Y, W, H - SURFACE_Y);

  // Sun glitter path on the surface.
  const sunX = 180 + p * 920;
  ctx.fillStyle = 'rgba(255,220,150,0.5)';
  for (let i = 0; i < 46; i++) {
    const y = SURFACE_Y + 4 + hash(i * 3) * 60;
    const spread = 26 + (y - SURFACE_Y) * 1.5;
    const x = sunX + (hash(i * 7 + Math.floor(t * 2)) - 0.5) * 2 * spread;
    ctx.globalAlpha = 0.16 + hash(i) * 0.4;
    ctx.fillRect(x, y, 14 + hash(i * 5) * 30, 2.4);
  }
  ctx.globalAlpha = 1;

  // God rays slanting into the depths.
  ctx.fillStyle = 'rgba(190,235,240,0.07)';
  for (let i = 0; i < 5; i++) {
    const x = 420 + i * 190 + Math.sin(t * 0.3 + i) * 18;
    ctx.beginPath();
    ctx.moveTo(x, SURFACE_Y);
    ctx.lineTo(x + 64, SURFACE_Y);
    ctx.lineTo(x + 190, H - 60);
    ctx.lineTo(x + 60, H - 60);
    ctx.closePath();
    ctx.fill();
  }

  // Depth-zone seams and labels along the lake bed.
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 9]);
  let prevX = 400;
  for (const zone of ZONES) {
    const x = Math.min(zone.until, 1246);
    if (zone.until !== Infinity) {
      ctx.beginPath(); ctx.moveTo(x, SURFACE_Y + 26); ctx.lineTo(x, H - 46); ctx.stroke();
    }
    prevX = x;
  }
  ctx.setLineDash([]);

  // Lake bed: sand shelf sloping down to the abyss, rocks and weed.
  ctx.fillStyle = pal.sand;
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, 700);
  ctx.quadraticCurveTo(420, 726, 760, 756);
  ctx.quadraticCurveTo(1060, 782, W, 776);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 26; i++) {
    const x = 360 + hash(i * 9) * 900;
    const y = 712 + (x - 360) * 0.055 + hash(i * 4) * 26;
    ctx.fillStyle = i % 3 ? 'rgba(40,55,70,0.55)' : 'rgba(70,85,95,0.6)';
    ctx.beginPath();
    ctx.ellipse(x, y, 12 + hash(i) * 26, 7 + hash(i * 2) * 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Weed fronds swaying.
  ctx.strokeStyle = 'rgba(46,140,105,0.75)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 30; i++) {
    const x = 390 + hash(i * 21) * 860;
    const baseY = 724 + (x - 390) * 0.05;
    const hgt = 44 + hash(i * 6) * 88;
    const sway = Math.sin(t * 1.1 + i * 1.3) * 9;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + sway * 0.4, baseY - hgt * 0.6, x + sway, baseY - hgt);
    ctx.stroke();
  }
  // Bubbles.
  ctx.strokeStyle = 'rgba(220,245,250,0.5)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 22; i++) {
    const x = 420 + hash(i * 31) * 820;
    const y = H - 70 - ((hash(i * 7) * 380 + t * (14 + hash(i) * 20)) % 380);
    ctx.beginPath();
    ctx.arc(x + Math.sin(t * 2 + i) * 3, y, 2 + hash(i * 3) * 3.4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Zone names along the bed, over the sand.
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(245,238,214,0.8)';
  let labelX = 400;
  for (const zone of ZONES) {
    const x = Math.min(zone.until, 1246);
    ctx.fillText(zone.name.toUpperCase(), (labelX + x) / 2, H - 94);
    labelX = x;
  }

  // Surface line with moving wavelets.
  ctx.strokeStyle = 'rgba(235,250,250,0.85)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 16) {
    const y = SURFACE_Y + Math.sin(x * 0.035 + t * 2.4) * 2.2;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200,235,240,0.35)';
  ctx.lineWidth = 1.6;
  for (let r = 0; r < 3; r++) {
    ctx.beginPath();
    for (let x = 380; x <= W; x += 22) {
      const y = SURFACE_Y + 12 + r * 13 + Math.sin(x * 0.03 + t * 1.8 + r * 2) * 2;
      if (x === 380) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  if (weather.id === 'rain') {
    ctx.strokeStyle = 'rgba(200,225,245,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = (hash(i * 13) * 1400 + t * 190) % 1400 - 60;
      const y = (hash(i * 7) * 800 + t * 620) % 820;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 17);
    }
    ctx.stroke();
    // Rain rings on the surface.
    ctx.strokeStyle = 'rgba(230,245,250,0.5)';
    for (let i = 0; i < 16; i++) {
      const x = 400 + hash(i * 19 + Math.floor(t * 3)) * 850;
      const r = 4 + ((t * 26 + i * 7) % 13);
      ctx.beginPath();
      ctx.ellipse(x, SURFACE_Y + 3 + hash(i) * 16, r, r * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

export function drawDock(ctx, p, lanternLevel, t) {
  const pal = palette(p);
  // Posts down into the water.
  ctx.fillStyle = mix('#4a3524', '#241a30', p);
  for (const x of [70, 170, 272, 366]) ctx.fillRect(x, 330, 15, 210);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (const x of [70, 170, 272, 366]) ctx.fillRect(x, SURFACE_Y + 60, 15, 150);
  // Planks.
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? mix('#7a5636', '#453254', p) : mix('#8a653f', '#52406a', p);
    ctx.fillRect(28 + i * 42, 322, 40, 15);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(28, 337, 378, 5);
  // Tackle box and bucket of the day's catch.
  ctx.fillStyle = '#b8433a';
  roundRectPath(ctx, 96, 292, 56, 32, 5); ctx.fill();
  ctx.fillStyle = '#8f2f29';
  ctx.fillRect(96, 304, 56, 5);
  ctx.strokeStyle = '#5e201c';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(124, 293, 13, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#5e7a86';
  ctx.beginPath();
  ctx.moveTo(306, 288); ctx.lineTo(344, 288); ctx.lineTo(339, 324); ctx.lineTo(311, 324);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#9fc6d4';
  ctx.beginPath(); ctx.ellipse(325, 289, 19, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  // Lantern post: always there, brighter with upgrades and dusk.
  ctx.fillStyle = mix('#4a3524', '#241a30', p);
  ctx.fillRect(52, 196, 7, 128);
  ctx.fillRect(52, 196, 34, 6);
  const lit = 0.35 + p * 0.65 + lanternLevel * 0.35;
  const glow = ctx.createRadialGradient(84, 224, 4, 84, 224, 92 * lit);
  glow.addColorStop(0, `rgba(255,196,96,${0.55 * Math.min(1, lit)})`);
  glow.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(84 - 110, 224 - 110, 220, 220);
  ctx.fillStyle = '#2e2a3a';
  roundRectPath(ctx, 72, 204, 24, 34, 4); ctx.fill();
  ctx.fillStyle = '#ffce7a';
  const flicker = 0.9 + Math.sin(t * 11) * 0.06 + Math.sin(t * 23) * 0.04;
  ctx.globalAlpha = Math.min(1, lit) * flicker;
  roundRectPath(ctx, 76, 209, 16, 24, 3); ctx.fill();
  ctx.globalAlpha = 1;
  // Reeds at the dock edge.
  ctx.strokeStyle = pal.pine;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const x = 396 + hash(i * 7) * 60;
    const hgt = 44 + hash(i * 3) * 52;
    const sway = Math.sin(t * 1.4 + i) * 4;
    ctx.beginPath();
    ctx.moveTo(x, SURFACE_Y + 26);
    ctx.quadraticCurveTo(x + sway * 0.5, SURFACE_Y - hgt * 0.5, x + sway, SURFACE_Y - hgt);
    ctx.stroke();
    if (i % 3 === 0) {
      ctx.fillStyle = '#6b4a2e';
      ctx.beginPath();
      ctx.ellipse(x + sway, SURFACE_Y - hgt - 6, 4, 11, sway * 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Lily pads.
  for (let i = 0; i < 7; i++) {
    const x = 470 + hash(i * 23) * 330;
    const y = SURFACE_Y + 8 + hash(i * 5) * 22 + Math.sin(t * 1.7 + i * 2) * 1.6;
    ctx.fillStyle = 'rgba(52,125,82,0.9)';
    ctx.beginPath();
    ctx.ellipse(x, y, 17 + hash(i) * 12, 5.5, 0, 0.35, Math.PI * 2 - 0.35);
    ctx.fill();
    if (i % 3 === 0) {
      ctx.fillStyle = '#f2a8c0';
      ctx.beginPath(); ctx.arc(x + 6, y - 4, 4.6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// The angler, side-on, rod bending with `bend` (0 relaxed .. 1 loaded).
// Returns the rod tip so the caller can draw the line from it.
export function drawAngler(ctx, p, rodAngle, bend, t, holding) {
  const x = 238, feet = 322;
  const coat = mix('#31556b', '#1f2a4d', p);
  const coatDark = mix('#24404f', '#16203c', p);
  const skin = '#e0aa7e';
  const bob = Math.sin(t * 1.8) * 1.2;
  // Legs and boots.
  ctx.fillStyle = coatDark;
  ctx.fillRect(x - 13, feet - 52, 11, 48);
  ctx.fillRect(x + 4, feet - 52, 11, 48);
  ctx.fillStyle = '#2a2019';
  ctx.fillRect(x - 15, feet - 7, 17, 7);
  ctx.fillRect(x + 3, feet - 7, 17, 7);
  // Coat with a swinging hem.
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(x - 19, feet - 46 + bob * 0.3);
  ctx.quadraticCurveTo(x - 22, feet - 104, x - 12, feet - 122 + bob);
  ctx.lineTo(x + 15, feet - 122 + bob);
  ctx.quadraticCurveTo(x + 23, feet - 96, x + 19, feet - 44);
  ctx.quadraticCurveTo(x, feet - 36, x - 19, feet - 46 + bob * 0.3);
  ctx.closePath();
  ctx.fill();
  // Scarf.
  ctx.fillStyle = '#c94f3d';
  ctx.fillRect(x - 10, feet - 128 + bob, 24, 9);
  ctx.beginPath();
  ctx.moveTo(x - 9, feet - 120 + bob);
  ctx.quadraticCurveTo(x - 26 - Math.sin(t * 2.6) * 4, feet - 100, x - 20, feet - 78);
  ctx.lineTo(x - 7, feet - 84);
  ctx.quadraticCurveTo(x - 12, feet - 104, x - 2, feet - 119 + bob);
  ctx.closePath();
  ctx.fill();
  // Head and wide-brim hat.
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(x + 3, feet - 140 + bob, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6a3a';
  ctx.beginPath(); ctx.ellipse(x + 3, feet - 150 + bob, 27, 6.5, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 12, feet - 150 + bob);
  ctx.quadraticCurveTo(x + 3, feet - 176 + bob, x + 18, feet - 150 + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c94f3d';
  ctx.fillRect(x - 12, feet - 156 + bob, 30, 5);
  // Arms reaching to the rod grip.
  const gripX = x + 34, gripY = feet - 104 + bob;
  ctx.strokeStyle = coat;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 10, feet - 114 + bob);
  ctx.quadraticCurveTo(x + 30, feet - 96, gripX, gripY);
  ctx.stroke();
  ctx.strokeStyle = coatDark;
  ctx.beginPath();
  ctx.moveTo(x + 4, feet - 108 + bob);
  ctx.quadraticCurveTo(x + 20, feet - 84, gripX - 8, gripY + 9);
  ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(gripX, gripY, 6.5, 0, Math.PI * 2); ctx.fill();
  // Rod: a quadratic whose control point sags as bend grows.
  const len = 235;
  const tipX = gripX + Math.cos(rodAngle) * len;
  const tipY = gripY + Math.sin(rodAngle) * len + bend * 58;
  const midX = gripX + Math.cos(rodAngle) * len * 0.55;
  const midY = gripY + Math.sin(rodAngle) * len * 0.55 + bend * 16;
  ctx.strokeStyle = '#5a3d24';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(gripX - Math.cos(rodAngle) * 26, gripY - Math.sin(rodAngle) * 26 + 8);
  ctx.lineTo(gripX, gripY);
  ctx.stroke();
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(gripX, gripY);
  ctx.quadraticCurveTo(midX, midY, tipX, tipY);
  ctx.stroke();
  // Reel.
  ctx.fillStyle = '#c9a24a';
  ctx.beginPath(); ctx.arc(gripX + 3, gripY + 13, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6a28';
  ctx.beginPath(); ctx.arc(gripX + 3, gripY + 13, 3.4, 0, Math.PI * 2); ctx.fill();
  if (holding) {
    const a = t * 14;
    ctx.strokeStyle = '#e8c96a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(gripX + 3, gripY + 13);
    ctx.lineTo(gripX + 3 + Math.cos(a) * 11, gripY + 13 + Math.sin(a) * 11);
    ctx.stroke();
  }
  return { tipX, tipY, gripX, gripY };
}

// A fish, drawn facing +x when flip=1. `size` is body length in px.
export function drawFish(ctx, x, y, size, species, flip = 1, wiggle = 0, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  ctx.globalAlpha = alpha;
  const L = size, Hh = size * 0.42;
  const tailSwing = Math.sin(wiggle) * L * 0.14;
  // Tail fin.
  ctx.fillStyle = species.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.38, 0);
  ctx.quadraticCurveTo(-L * 0.62, -Hh * 0.85 + tailSwing, -L * 0.66, -Hh * 0.95 + tailSwing);
  ctx.quadraticCurveTo(-L * 0.52, tailSwing * 0.6, -L * 0.66, Hh * 0.95 + tailSwing);
  ctx.quadraticCurveTo(-L * 0.6, Hh * 0.8 + tailSwing, -L * 0.38, 0);
  ctx.closePath();
  ctx.fill();
  // Body.
  const g = ctx.createLinearGradient(0, -Hh, 0, Hh);
  g.addColorStop(0, species.body);
  g.addColorStop(0.62, species.body);
  g.addColorStop(1, species.belly);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-L * 0.44, 0);
  ctx.quadraticCurveTo(-L * 0.1, -Hh * 1.05, L * 0.3, -Hh * 0.52);
  ctx.quadraticCurveTo(L * 0.52, -Hh * 0.16, L * 0.52, 0);
  ctx.quadraticCurveTo(L * 0.52, Hh * 0.2, L * 0.28, Hh * 0.58);
  ctx.quadraticCurveTo(-L * 0.12, Hh * 1.02, -L * 0.44, 0);
  ctx.closePath();
  ctx.fill();
  // Pattern, clipped by eye to the body's middle band.
  if (species.pattern === 'stripes') {
    ctx.fillStyle = 'rgba(20,40,30,0.4)';
    for (let i = 0; i < 4; i++) {
      const sx = -L * 0.26 + i * L * 0.17;
      ctx.beginPath();
      ctx.ellipse(sx, 0, L * 0.045, Hh * (0.78 - Math.abs(i - 1.5) * 0.14), 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species.pattern === 'spots') {
    ctx.fillStyle = 'rgba(40,26,20,0.45)';
    for (let i = 0; i < 9; i++) {
      const sx = -L * 0.32 + hash(i * 7 + L) * L * 0.66;
      const sy = (hash(i * 13 + L) - 0.5) * Hh * 1.1;
      ctx.beginPath(); ctx.arc(sx, sy, L * 0.035, 0, Math.PI * 2); ctx.fill();
    }
  } else if (species.pattern === 'patches') {
    ctx.fillStyle = species.fin;
    ctx.globalAlpha = alpha * 0.85;
    ctx.beginPath(); ctx.ellipse(-L * 0.08, -Hh * 0.3, L * 0.17, Hh * 0.42, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(L * 0.24, Hh * 0.28, L * 0.12, Hh * 0.34, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = alpha;
  } else if (species.pattern === 'plates') {
    ctx.strokeStyle = 'rgba(30,40,50,0.4)';
    ctx.lineWidth = Math.max(1.4, L * 0.02);
    for (let i = 0; i < 5; i++) {
      const sx = -L * 0.3 + i * L * 0.16;
      ctx.beginPath();
      ctx.moveTo(sx, -Hh * 0.72);
      ctx.quadraticCurveTo(sx + L * 0.06, 0, sx, Hh * 0.72);
      ctx.stroke();
    }
  } else if (species.pattern === 'glow') {
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, L * 0.85);
    glow.addColorStop(0, 'rgba(140,240,220,0.4)');
    glow.addColorStop(1, 'rgba(140,240,220,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-L, -L * 0.7, L * 2, L * 1.4);
    ctx.fillStyle = '#aef2dc';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(-L * 0.34 + i * L * 0.14, Hh * 0.34, L * 0.032, 0, Math.PI * 2);
      ctx.fill();
    }
    // The lantern lure.
    ctx.strokeStyle = species.fin;
    ctx.lineWidth = Math.max(1.6, L * 0.025);
    ctx.beginPath();
    ctx.moveTo(L * 0.3, -Hh * 0.5);
    ctx.quadraticCurveTo(L * 0.52, -Hh * 1.25, L * 0.68, -Hh * 0.9);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(L * 0.68, -Hh * 0.9, L * 0.07, 0, Math.PI * 2); ctx.fill();
  }
  // Dorsal + pectoral fins.
  ctx.fillStyle = species.fin;
  ctx.globalAlpha = alpha * 0.9;
  ctx.beginPath();
  ctx.moveTo(-L * 0.18, -Hh * 0.78);
  ctx.quadraticCurveTo(L * 0.02, -Hh * 1.35, L * 0.2, -Hh * 0.62);
  ctx.quadraticCurveTo(0, -Hh * 0.66, -L * 0.18, -Hh * 0.78);
  ctx.closePath(); ctx.fill();
  const finFlap = Math.sin(wiggle * 1.4) * 0.3;
  ctx.beginPath();
  ctx.moveTo(L * 0.12, Hh * 0.34);
  ctx.quadraticCurveTo(-L * 0.04, Hh * (0.95 + finFlap), -L * 0.16, Hh * 0.6);
  ctx.quadraticCurveTo(L * 0.02, Hh * 0.5, L * 0.12, Hh * 0.34);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = alpha;
  // Gill curve, eye, mouth.
  ctx.strokeStyle = 'rgba(20,30,40,0.35)';
  ctx.lineWidth = Math.max(1.4, L * 0.02);
  ctx.beginPath();
  ctx.moveTo(L * 0.26, -Hh * 0.55);
  ctx.quadraticCurveTo(L * 0.16, 0, L * 0.26, Hh * 0.55);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(L * 0.36, -Hh * 0.18, L * 0.062, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14202c';
  ctx.beginPath(); ctx.arc(L * 0.385, -Hh * 0.18, L * 0.034, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,40,0.55)';
  ctx.beginPath();
  ctx.moveTo(L * 0.52, Hh * 0.08);
  ctx.quadraticCurveTo(L * 0.44, Hh * 0.16, L * 0.4, Hh * 0.1);
  ctx.stroke();
  ctx.restore();
}

export function drawPanel(ctx, x, y, w, h, alpha = 0.88) {
  ctx.fillStyle = `rgba(13,24,42,${alpha})`;
  roundRectPath(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(168,216,230,0.4)';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, x, y, w, h, 14);
  ctx.stroke();
}

export function text(ctx, str, x, y, font, color = '#eef6f4', align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

export function stars(ctx, x, y, rarity, size = 9) {
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < rarity ? '#ffd166' : 'rgba(255,255,255,0.22)';
    star(ctx, x + i * (size * 2.3), y, size);
  }
}
function star(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
