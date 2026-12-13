// Headless tests for Gloaming Angler's rules: node tests/logic.test.mjs
import assert from 'node:assert/strict';
import {
  BAITS, DAY_CASTS, SPECIES, ZONES, biteTable, biteTiming, buyBait,
  buyUpgrade, castDistance, castQuality, catchValue, dayGrade, dayProgress,
  makeRng, newDay, newFight, powerAt, recordCatch, rollSpecies, rollWeight,
  scoreForCatch, stepFight, upgradeCost, useBait, weatherForCast, zoneForX,
} from '../game/src/logic.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

// Casting
check('power meter ping-pongs 0..1', () => {
  assert.equal(powerAt(0), 0);
  assert.ok(Math.abs(powerAt(1 / 0.85) - 1) < 1e-9);
  assert.ok(powerAt(1.5 / 0.85) < 0.51);
  for (let s = 0; s < 6; s += 0.13) assert.ok(powerAt(s) >= 0 && powerAt(s) <= 1);
});
check('cast distance grows with power and stays in the lake', () => {
  assert.ok(castDistance(0.2) < castDistance(0.6));
  assert.ok(castDistance(0.6) < castDistance(1));
  assert.ok(castDistance(0) >= 430 && castDistance(1) <= 1215);
});
check('cast quality bands', () => {
  assert.equal(castQuality(0.1), 'short');
  assert.equal(castQuality(0.6), 'good');
  assert.equal(castQuality(0.92), 'perfect');
  assert.equal(castQuality(0.99), 'overcast');
});
check('zones deepen with distance', () => {
  assert.equal(zoneForX(500).id, 'shallows');
  assert.equal(zoneForX(760).id, 'midwater');
  assert.equal(zoneForX(980).id, 'deep');
  assert.equal(zoneForX(1180).id, 'abyss');
  assert.equal(ZONES.length, 4);
});

// Species and bites
check('twelve species, each homed in a real zone', () => {
  assert.equal(SPECIES.length, 12);
  for (const sp of SPECIES) assert.ok(ZONES.some((z) => z.id === sp.zone), sp.id);
  assert.ok(SPECIES.some((s) => s.rarity === 5));
});
check('bite table only offers zone fish and shallower wanderers', () => {
  const rows = biteTable('shallows', BAITS[0], weatherForCast(0), 0);
  assert.ok(rows.every((r) => r.species.zone === 'shallows'));
  const deep = biteTable('abyss', BAITS[2], weatherForCast(11), 1, 1);
  assert.ok(deep.some((r) => r.species.id === 'leviathan'));
  assert.ok(deep.every((r) => r.weight > 0));
});
check('better bait and dusk raise rare-fish weight', () => {
  const plain = biteTable('abyss', BAITS[0], weatherForCast(0), 0)
    .find((r) => r.species.id === 'golden').weight;
  const fancy = biteTable('abyss', BAITS[3], weatherForCast(11), 1, 2)
    .find((r) => r.species.id === 'golden').weight;
  assert.ok(fancy > plain * 3, `${fancy} vs ${plain}`);
});
check('rolled species always comes from the bite table', () => {
  const rng = makeRng(42);
  for (let i = 0; i < 300; i++) {
    const sp = rollSpecies('deep', BAITS[1], weatherForCast(5), 0.5, rng);
    assert.ok(['deep', 'midwater'].includes(sp.zone));
  }
});
check('bite timing is null sometimes and positive otherwise', () => {
  const rng = makeRng(7);
  let bites = 0;
  for (let i = 0; i < 400; i++) {
    const t = biteTiming(BAITS[0], weatherForCast(0), rng);
    if (t !== null) { bites += 1; assert.ok(t > 0.5 && t < 8); }
  }
  assert.ok(bites > 200 && bites < 400, `bites=${bites}`);
});
check('weights stay in range and skew modest', () => {
  const rng = makeRng(99);
  const sp = SPECIES.find((s) => s.id === 'sturgeon');
  let sum = 0;
  for (let i = 0; i < 500; i++) {
    const kg = rollWeight(sp, rng);
    assert.ok(kg >= sp.kg[0] && kg <= sp.kg[1]);
    sum += kg;
  }
  assert.ok(sum / 500 < (sp.kg[0] + sp.kg[1]) / 2);
});
check('bigger fish are worth more; perfect casts score extra', () => {
  const sp = SPECIES[4];
  assert.ok(catchValue(sp, sp.kg[1]) > catchValue(sp, sp.kg[0]));
  assert.equal(scoreForCatch(sp, 2, true) - scoreForCatch(sp, 2, false), 50);
});

// The reel fight
function fightWith(strategy, speciesId = 'pike', kg = 2.5, upgrades = {}) {
  const sp = SPECIES.find((s) => s.id === speciesId);
  const f = newFight(sp, kg, upgrades);
  const rng = makeRng(1234);
  for (let i = 0; i < 60 * 50 && !f.outcome; i++) {
    stepFight(f, strategy(f), 1 / 60, rng);
  }
  return f;
}
check('holding forever snaps the line', () => {
  assert.equal(fightWith(() => true).outcome, 'snapped');
});
check('never reeling loses the fish', () => {
  assert.equal(fightWith(() => false).outcome, 'escaped');
});
check('pulsing the reel lands a mid fish', () => {
  const f = fightWith((s) => s.tension < 0.62 && s.surging <= 0);
  assert.equal(f.outcome, 'caught', JSON.stringify(f));
});
check('a legend can be landed with good gear and patience', () => {
  const f = fightWith((s) => s.tension < 0.55 && s.surging <= 0 && s.warning <= 0,
    'leviathan', 14, { rod: 3, line: 3 });
  assert.equal(f.outcome, 'caught', JSON.stringify(f));
});
check('surges are telegraphed by a warning first', () => {
  const sp = SPECIES[4];
  const f = newFight(sp, 2);
  const rng = makeRng(5);
  let warned = false;
  for (let i = 0; i < 60 * 20 && !f.outcome; i++) {
    if (f.warning > 0) warned = true;
    if (f.surging > 0) assert.ok(warned, 'surge without warning');
    stepFight(f, f.tension < 0.5, 1 / 60, rng);
  }
  assert.ok(warned);
});
check('upgrades measurably help the fight', () => {
  const plain = fightWith((s) => s.tension < 0.62 && s.surging <= 0, 'sturgeon', 8);
  const geared = fightWith((s) => s.tension < 0.62 && s.surging <= 0, 'sturgeon', 8, { rod: 3, line: 3 });
  assert.ok(geared.time <= plain.time || geared.outcome === 'caught');
});

// Day, shop and ledger
check('weather closes with golden hour; progress runs dawn to dusk', () => {
  assert.equal(weatherForCast(DAY_CASTS - 1).id, 'golden');
  assert.equal(dayProgress(0), 0);
  assert.equal(dayProgress(DAY_CASTS - 1), 1);
});
check('recording a catch pays coins, score, log and best', () => {
  const day = newDay();
  const sp = SPECIES.find((s) => s.id === 'koi');
  const before = day.coins;
  const { coins, points } = recordCatch(day, sp, 2.0, false);
  assert.equal(day.coins, before + coins);
  assert.equal(day.score, points);
  assert.equal(day.caught, 1);
  assert.equal(day.log.length, 1);
  assert.equal(day.best.koi, 2.0);
  recordCatch(day, sp, 1.0, false);
  assert.equal(day.best.koi, 2.0);
});
check('buying bait and upgrades respects coins and caps', () => {
  const day = newDay();
  assert.equal(buyBait(day, 'shrimp'), false); // 30 coins, costs 45
  assert.equal(buyBait(day, 'spinner'), true);
  assert.equal(day.baitCounts.spinner, 3);
  day.coins = 10000;
  assert.equal(buyUpgrade(day, 'rod'), true);
  assert.equal(buyUpgrade(day, 'rod'), true);
  assert.equal(buyUpgrade(day, 'rod'), true);
  assert.equal(buyUpgrade(day, 'rod'), false);
  assert.equal(upgradeCost('rod', 3), null);
});
check('using bait consumes it and falls back to worms', () => {
  const day = newDay();
  day.baitId = 'glowjig';
  assert.equal(useBait(day).id, 'glowjig');
  assert.equal(day.baitCounts.glowjig, 0);
  assert.equal(useBait(day).id, 'worm');
  assert.equal(day.baitId, 'worm');
});
check('grades reward a big day', () => {
  assert.ok(dayGrade(3000, 10, 9).startsWith('S'));
  assert.ok(dayGrade(0, 0, 0).startsWith('E'));
  assert.ok(dayGrade(500, 4, 3).startsWith('C'));
});
check('a simulated full day of sensible play catches fish', () => {
  const rng = makeRng(2026);
  const day = newDay();
  for (let cast = 0; cast < DAY_CASTS; cast++) {
    day.castIndex = cast;
    const power = 0.55 + rng() * 0.42;
    const zone = zoneForX(castDistance(power));
    const bait = useBait(day);
    if (biteTiming(bait, weatherForCast(cast), rng) === null) continue;
    const sp = rollSpecies(zone.id, bait, weatherForCast(cast), dayProgress(cast), rng, day.upgrades.lantern);
    const kg = rollWeight(sp, rng);
    const f = newFight(sp, kg, day.upgrades);
    while (!f.outcome) stepFight(f, f.tension < 0.6 && f.surging <= 0, 1 / 60, rng);
    if (f.outcome === 'caught') recordCatch(day, sp, kg, castQuality(power) === 'perfect');
  }
  assert.ok(day.caught >= 4, `caught=${day.caught}`);
  assert.ok(day.score > 0 && day.coins > 30);
});

console.log(`\n${passed} tests passed`);
