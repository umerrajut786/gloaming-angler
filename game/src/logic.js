// Gloaming Angler — pure game rules. No DOM, no canvas: the Node tests import
// this file directly, and main.js drives it from keyboard/mouse input.
//
// A day is twelve casts from dawn to dusk. Where the lure lands picks a depth
// zone, the bait picks which fish care, a timed strike hooks one, and then a
// tension fight decides whether it reaches the dock or snaps the line.

export const DAY_CASTS = 12;
export const SURFACE_Y = 348;          // waterline in the 1280x800 scene
export const DOCK_X = 238;             // where the angler stands
export const CAST_MIN_X = 430;         // nearest a lure can splash down
export const CAST_MAX_X = 1215;        // farthest a perfect cast reaches

// Depth zones by splash-down x: farther casts fish deeper, stranger water.
export const ZONES = [
  { id: 'shallows', name: 'Reed Shallows', until: 640, tint: '#2e7d86' },
  { id: 'midwater', name: 'Open Midwater', until: 880, tint: '#1d5f7a' },
  { id: 'deep', name: 'The Deep Shelf', until: 1080, tint: '#14486b' },
  { id: 'abyss', name: 'Lantern Abyss', until: Infinity, tint: '#0d3358' },
];

export function zoneForX(x) {
  return ZONES.find((z) => x <= z.until) ?? ZONES[ZONES.length - 1];
}

// Twelve species. `depth` is how far below the surface they cruise (0..1),
// `pull` how hard they fight, `rarity` 1 (common) .. 5 (legendary).
export const SPECIES = [
  { id: 'minnow', name: 'Silver Minnow', zone: 'shallows', depth: 0.18, rarity: 1, kg: [0.1, 0.4], coins: 4, pull: 0.25, body: '#c8d8dc', fin: '#7fa8b0', belly: '#eef6f4', pattern: 'plain', blurb: 'Quick as a coin dropped in sunlight.' },
  { id: 'perch', name: 'Reed Perch', zone: 'shallows', depth: 0.34, rarity: 1, kg: [0.3, 1.1], coins: 9, pull: 0.4, body: '#7fae56', fin: '#d97b3f', belly: '#e8e3b0', pattern: 'stripes', blurb: 'Striped like a tiny tiger of the reeds.' },
  { id: 'frogfish', name: 'Pond Frogfish', zone: 'shallows', depth: 0.55, rarity: 2, kg: [0.4, 1.4], coins: 16, pull: 0.5, body: '#5d8f5a', fin: '#3d6b4a', belly: '#d8e6b8', pattern: 'spots', blurb: 'It croaks. Nobody knows why. It croaks.' },
  { id: 'trout', name: 'Ember Trout', zone: 'midwater', depth: 0.3, rarity: 2, kg: [0.6, 2.4], coins: 22, pull: 0.62, body: '#c96f4a', fin: '#8a3b2e', belly: '#f2d8b8', pattern: 'spots', blurb: 'Flecked with sparks from a drowned forge.' },
  { id: 'pike', name: 'Long Pike', zone: 'midwater', depth: 0.5, rarity: 3, kg: [1.2, 4.6], coins: 38, pull: 0.85, body: '#4a7a5e', fin: '#2e5240', belly: '#cfdcb0', pattern: 'stripes', blurb: 'A green torpedo with opinions.' },
  { id: 'koi', name: 'Moon Koi', zone: 'midwater', depth: 0.22, rarity: 3, kg: [0.8, 3.0], coins: 55, pull: 0.55, body: '#e8e2d4', fin: '#d96a4a', belly: '#ffffff', pattern: 'patches', blurb: 'Said to grant one small, damp wish.' },
  { id: 'catfish', name: 'Old Catfish', zone: 'deep', depth: 0.78, rarity: 3, kg: [2.0, 7.5], coins: 60, pull: 1.0, body: '#5a5e78', fin: '#3a3e58', belly: '#b8bccb', pattern: 'plain', blurb: 'Whiskers like a retired sea captain.' },
  { id: 'sturgeon', name: 'Iron Sturgeon', zone: 'deep', depth: 0.62, rarity: 4, kg: [3.0, 11.0], coins: 110, pull: 1.25, body: '#6b7a86', fin: '#43525e', belly: '#d4dde2', pattern: 'plates', blurb: 'Armoured since before the dock was built.' },
  { id: 'eel', name: 'Glass Eel', zone: 'deep', depth: 0.45, rarity: 4, kg: [0.5, 1.8], coins: 95, pull: 0.95, body: '#a8d8d0', fin: '#5eaaa0', belly: '#e6f6f2', pattern: 'plain', blurb: 'You can watch its heart beat. It watches back.' },
  { id: 'lantern', name: 'Lanternfish', zone: 'abyss', depth: 0.7, rarity: 4, kg: [0.4, 1.6], coins: 140, pull: 0.8, body: '#2e4a6b', fin: '#1c3350', belly: '#7ab8c9', pattern: 'glow', blurb: 'Carries its own small moon into the dark.' },
  { id: 'leviathan', name: 'Gloaming Leviathan', zone: 'abyss', depth: 0.85, rarity: 5, kg: [8.0, 22.0], coins: 320, pull: 1.6, body: '#24365e', fin: '#16233f', belly: '#5e7fa8', pattern: 'glow', blurb: 'The lake keeps one secret. This is it.' },
  { id: 'golden', name: 'Golden Carp of Dawn', zone: 'abyss', depth: 0.35, rarity: 5, kg: [1.0, 3.6], coins: 400, pull: 1.1, body: '#e8b23a', fin: '#c47f1e', belly: '#fbe8a8', pattern: 'plates', blurb: 'It only bites for the patient and the kind.' },
];

export const BAITS = [
  { id: 'worm', name: 'Garden Worm', cost: 0, lure: 1.0, rare: 0, color: '#c96a7a', hint: 'Free. Honest. Smells of rain.' },
  { id: 'spinner', name: 'Brass Spinner', cost: 12, lure: 1.25, rare: 0.6, color: '#e0a83a', hint: 'Flashes like a falling coin.' },
  { id: 'glowjig', name: 'Glow Jig', cost: 26, lure: 1.15, rare: 1.6, color: '#7ef0c9', hint: 'Deep fish cannot look away.' },
  { id: 'shrimp', name: 'Royal Shrimp', cost: 45, lure: 1.5, rare: 2.4, color: '#ff8a6b', hint: 'Fit for a very small king.' },
];

export const WEATHERS = [
  { id: 'calm', name: 'Calm', bite: 1.0, drift: 0 },
  { id: 'breeze', name: 'Breeze', bite: 0.9, drift: 14 },
  { id: 'rain', name: 'Soft Rain', bite: 1.3, drift: 0 },
  { id: 'golden', name: 'Golden Hour', bite: 1.15, drift: 0 },
];

// Weather for a cast index: golden hour always closes the day.
export function weatherForCast(castIndex) {
  if (castIndex >= DAY_CASTS - 2) return WEATHERS[3];
  return WEATHERS[[0, 0, 1, 2, 0, 1, 2, 2, 1, 0][castIndex % 10]];
}

// 0 at dawn, 1 at dusk.
export function dayProgress(castIndex) {
  return Math.min(1, Math.max(0, castIndex / (DAY_CASTS - 1)));
}

// Power meter ping-pongs 0..1 while held; the sweet spot is high but not max.
export function powerAt(heldSeconds) {
  const cycle = (heldSeconds * 0.85) % 2;
  return cycle <= 1 ? cycle : 2 - cycle;
}

export function castDistance(power) {
  // A feather touch still clears the reeds; full power risks the far rocks.
  return CAST_MIN_X + Math.pow(Math.max(0, Math.min(1, power)), 1.15) * (CAST_MAX_X - CAST_MIN_X);
}

export function castQuality(power) {
  if (power >= 0.86 && power <= 0.97) return 'perfect';
  if (power > 0.97) return 'overcast';
  if (power < 0.25) return 'short';
  return 'good';
}

// Deterministic RNG so tests (and demo scenes) are stable.
export function makeRng(seed = 1234567) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Which species can bite here, weighted by bait, weather and time of day.
export function biteTable(zoneId, bait, weather, progress, lanternLevel = 0) {
  const rows = [];
  for (const sp of SPECIES) {
    let w = 0;
    if (sp.zone === zoneId) w = 10 / (sp.rarity * sp.rarity);
    else if (zoneIndex(sp.zone) === zoneIndex(zoneId) - 1) w = 1.2 / sp.rarity; // wanderers from shallower water
    if (w <= 0) continue;
    w *= bait.lure;
    if (sp.rarity >= 3) w *= 1 + bait.rare * 0.35;
    if (sp.rarity >= 4) w *= 0.55 + progress * 0.9 + lanternLevel * 0.35; // rare things wake at dusk
    if (weather.id === 'rain' && sp.depth < 0.4) w *= 1.5;
    if (weather.id === 'golden' && sp.rarity >= 3) w *= 1.4;
    rows.push({ species: sp, weight: w });
  }
  return rows;
}

function zoneIndex(id) { return ZONES.findIndex((z) => z.id === id); }

export function rollSpecies(zoneId, bait, weather, progress, rng, lanternLevel = 0) {
  const rows = biteTable(zoneId, bait, weather, progress, lanternLevel);
  const total = rows.reduce((a, r) => a + r.weight, 0);
  let pick = rng() * total;
  for (const r of rows) { pick -= r.weight; if (pick <= 0) return r.species; }
  return rows[rows.length - 1].species;
}

// Seconds until a bite, and whether anything bites at all this cast.
export function biteTiming(bait, weather, rng) {
  const chance = Math.min(0.97, 0.78 * bait.lure * weather.bite);
  if (rng() > chance) return null;
  return 1.6 + rng() * 3.4 / (bait.lure * weather.bite);
}

export function rollWeight(species, rng) {
  const [lo, hi] = species.kg;
  const t = Math.pow(rng(), 1.6); // most fish are modest; a few are stories
  return Math.round((lo + t * (hi - lo)) * 10) / 10;
}

export function catchValue(species, kg) {
  const sizeBonus = Math.round(species.coins * 0.6 * (kg / species.kg[1]));
  return species.coins + sizeBonus;
}

export function scoreForCatch(species, kg, perfectCast) {
  return catchValue(species, kg) * species.rarity + (perfectCast ? 50 : 0);
}

// --- The reel fight -------------------------------------------------------
// State: progress 0..1 (fish to dock), tension 0..1 (line about to snap).
// Holding reels in but loads the line; releasing sheds tension while the
// fish runs. Surges are telegraphed so a good angler lets go in time.
export function newFight(species, kg, upgrades = {}) {
  const heft = 0.7 + 0.6 * (kg / species.kg[1]);
  return {
    species, kg,
    progress: 0.08,
    tension: 0.18,
    pull: species.pull * heft,
    rod: upgrades.rod ?? 0,
    line: upgrades.line ?? 0,
    surgeIn: 2.2,       // seconds until the next surge warning
    surging: 0,         // seconds of surge remaining
    warning: 0,         // seconds of warning remaining
    time: 0,
    outcome: null,      // 'caught' | 'snapped' | 'escaped'
  };
}

export function stepFight(f, holding, dt, rng) {
  if (f.outcome) return f;
  f.time += dt;
  // Surge cycle: warn, surge, rest.
  if (f.warning > 0) {
    f.warning -= dt;
    if (f.warning <= 0) f.surging = 0.9 + rng() * 0.5;
  } else if (f.surging > 0) {
    f.surging -= dt;
    if (f.surging <= 0) f.surgeIn = 2.4 + rng() * 2.2;
  } else {
    f.surgeIn -= dt;
    if (f.surgeIn <= 0) f.warning = 0.65;
  }
  const surge = f.surging > 0 ? 1.9 : 1;
  const tolerance = 1 + f.line * 0.18;
  if (holding) {
    f.progress += dt * (0.16 + f.rod * 0.03) / (0.6 + f.pull * 0.55);
    f.tension += dt * 0.34 * f.pull * surge / tolerance;
  } else {
    f.progress -= dt * 0.055 * f.pull * surge;
    f.tension -= dt * (0.55 + f.rod * 0.08);
  }
  // Even resting, a surging fish loads the line a little.
  if (f.surging > 0 && !holding) f.tension += dt * 0.10 * f.pull / tolerance;
  f.progress = Math.max(0, Math.min(1, f.progress));
  f.tension = Math.max(0, f.tension);
  if (f.tension >= 1) f.outcome = 'snapped';
  else if (f.progress >= 1) f.outcome = 'caught';
  else if (f.progress <= 0 && f.time > 4) f.outcome = 'escaped';
  else if (f.time > 45) f.outcome = 'escaped';
  return f;
}

// --- Shop -----------------------------------------------------------------
export const UPGRADES = [
  { id: 'rod', name: 'Willow Rod', max: 3, costs: [60, 120, 220], hint: 'Reels faster, sheds tension quicker.' },
  { id: 'line', name: 'Silk Line', max: 3, costs: [50, 110, 200], hint: 'Holds more tension before snapping.' },
  { id: 'lantern', name: 'Dock Lantern', max: 2, costs: [80, 180], hint: 'Rare fish gather in its light at dusk.' },
];

export function upgradeCost(id, level) {
  const u = UPGRADES.find((x) => x.id === id);
  return level >= u.max ? null : u.costs[level];
}

export function dayGrade(score, caught, speciesSeen) {
  if (score >= 2600) return 'S — Legend of the Lake';
  if (score >= 1600) return 'A — Master Angler';
  if (score >= 900) return 'B — Fine Day\'s Fishing';
  if (score >= 400) return 'C — A Respectable Basket';
  if (caught > 0) return 'D — Supper, at Least';
  return speciesSeen > 0 ? 'E — The Fish Tell Stories About You' : 'E — A Quiet Day';
}

// A fresh day's ledger.
export function newDay() {
  return {
    castIndex: 0, coins: 30, score: 0, caught: 0, lost: 0,
    baitCounts: { worm: Infinity, spinner: 2, glowjig: 1, shrimp: 0 },
    baitId: 'worm',
    upgrades: { rod: 0, line: 0, lantern: 0 },
    log: [],            // {speciesId, kg, coins, cast}
    best: {},           // speciesId -> best kg
  };
}

export function recordCatch(day, species, kg, perfectCast) {
  const coins = catchValue(species, kg);
  const points = scoreForCatch(species, kg, perfectCast);
  day.coins += coins;
  day.score += points;
  day.caught += 1;
  day.log.push({ speciesId: species.id, kg, coins, cast: day.castIndex + 1 });
  if (!day.best[species.id] || kg > day.best[species.id]) day.best[species.id] = kg;
  return { coins, points };
}

export function buyBait(day, baitId) {
  const bait = BAITS.find((b) => b.id === baitId);
  if (!bait || bait.cost === 0 || day.coins < bait.cost) return false;
  day.coins -= bait.cost;
  day.baitCounts[baitId] += 1;
  return true;
}

export function buyUpgrade(day, id) {
  const cost = upgradeCost(id, day.upgrades[id]);
  if (cost === null || day.coins < cost) return false;
  day.coins -= cost;
  day.upgrades[id] += 1;
  return true;
}

export function useBait(day) {
  const id = day.baitId;
  if (day.baitCounts[id] === Infinity) return BAITS[0];
  if (day.baitCounts[id] <= 0) { day.baitId = 'worm'; return BAITS[0]; }
  day.baitCounts[id] -= 1;
  return BAITS.find((b) => b.id === id);
}
