import test from 'node:test';
import assert from 'node:assert/strict';
import {ASCENDANCY_TREES} from '../src/data/ascendancy-data.mjs';
import {ascLineStats, ascNodeExtraStats} from '../src/game/ascendancy-effects.mjs';
import {ascNodePassivePoints} from '../src/core/passive-points.mjs';
import {newAscSys, ascSystemStats, tickAscSystems, ascOnHit} from '../src/game/ascendancy-systems.mjs';

const state = (elapsed = 0) => ({elapsed, level: 80, recent: {}, flasks: [],
  ascSys: newAscSys(), enemy: null, allies: {units: [], corpses: 0},
  deployments: {instances: []}, charges: {enabled: true,
    stacks: {power: [], frenzy: [], endurance: []},
    cap: {power: 3, frenzy: 3, endurance: 3}}});
const node = (asc, pobName) => ASCENDANCY_TREES[asc].find(n => n.pobName === pobName);

test('3.19 ascendancy data: 19 standard trees, 337 nodes, no path-only text', () => {
  assert.equal(Object.keys(ASCENDANCY_TREES).length, 19);
  const all = Object.values(ASCENDANCY_TREES).flat();
  assert.equal(all.length, 337);
  assert.equal(all.filter(n => n.notable).length, 148);
  for (const [asc, nodes] of Object.entries(ASCENDANCY_TREES)) {
    assert.equal(nodes.filter(n => n.start).length, 1, asc);
    const ids = new Set(nodes.map(n => n.id));
    for (const n of nodes) {
      assert.ok(!(n.description || '').includes('仅供路径连接'), `${asc}/${n.pobName}`);
      for (const c of n.connections) assert.ok(ids.has(c), `${asc}/${n.pobName}->${c}`);
    }
  }
  for (const bloodline of ['Primalist', 'Warden', 'Warlock'])
    assert.equal(ASCENDANCY_TREES[bloodline], undefined);
});

test('every unsupported line maps, is labelled not-effective, or is Path of X', () => {
  let total = 0, mapped = 0, labelled = 0, path = 0;
  for (const nodes of Object.values(ASCENDANCY_TREES))
    for (const n of nodes)
      for (const line of n.unsupported || []) {
        total++;
        if (ascLineStats(line)) mapped++;
        else if (/^Can Allocate Passives from the \w+'s starting point$/.test(line.trim())
          || /^Grants \d+ Passive Skill Points?$/.test(line.trim())) path++;
        else {
          labelled++;
          assert.ok((n.description || '').includes('未生效：' + line.replace(/\s+/g, ' ')),
            `${n.pobName}: ${line}`);
        }
      }
  assert.deepEqual({total, mapped, labelled, path},
    {total: 424, mapped: 395, labelled: 5, path: 24});
});

test('Path of X grants exactly +2 passive points once, no stat mapping', () => {
  const paths = ASCENDANCY_TREES.Ascendant.filter(n =>
    (n.lines || []).some(l => /^Can Allocate Passives from/.test(l)));
  assert.equal(paths.length, 6);
  for (const n of paths) {
    assert.equal(ascNodePassivePoints(n), 2, n.pobName);
    assert.equal(ascNodeExtraStats(n).stats.passivePointsBonus, undefined, n.pobName);
    const can = n.lines.find(l => /^Can Allocate Passives from/.test(l));
    assert.equal(ascLineStats(can), null);
  }
});

test('Perfect Crime: damage per trap, extra trigger chance, trap-only cost', () => {
  const extra = ascNodeExtraStats(node('Saboteur', 'Perfect Crime')).stats;
  assert.equal(extra.damagePerTrapPct, .1);
  assert.equal(extra.trapAdditionalTriggerChance, .25);
  assert.equal(extra.trapCostLessPct, .25);
  const s = state();
  s.deployments.instances = [{kind: 'trap', status: 'active', count: 3}];
  assert.equal(ascSystemStats(s, extra).damagePct, .30000000000000004);
  assert.equal(ascSystemStats(s, extra).manaDiscount, undefined);
  s.ascSys.panel = {skillTags: ['陷阱'], trapMode: true};
  assert.equal(ascSystemStats(s, extra).manaDiscount, .25);
});

test('Pyromaniac regen only after trap/mine events and capped; Chain Reaction mapped', () => {
  const s = state(10);
  const flags = {lifeRegenPerTrapMinePct: .02, lifeRegenPerTrapMineCapPct: .1};
  assert.equal(ascSystemStats(s, flags).lifeRegenPct, undefined);
  s.ascSys.trapMineEvents = [9, 9.5, 9.9];
  assert.equal(ascSystemStats(s, flags).lifeRegenPct, .06);
  s.ascSys.trapMineEvents = Array(20).fill(9.9);
  assert.equal(ascSystemStats(s, flags).lifeRegenPct, .1);
  const chain = node('Saboteur', 'Chain Reaction');
  assert.ok(!chain.description.includes('未生效：When your Traps Trigger'));
  assert.deepEqual(
    ascLineStats('When your Traps Trigger, your nearby Traps also Trigger'),
    {trapChainTrigger: 1});
});

test('conditional damage/defence settle only under their condition', () => {
  const s = state();
  assert.equal(ascSystemStats(s, {moreDamageVsUniquePct: .2}).moreDamagePct, undefined);
  s.enemy = {hp: 100, maxHp: 100, isBoss: true, rareCount: 0};
  assert.equal(ascSystemStats(s, {moreDamageVsUniquePct: .2}).moreDamagePct, .2);
  assert.equal(ascSystemStats(s, {moreDamageAtMostOneRarePct: .25}).moreDamagePct, .25);
  s.enemy.rareCount = 1;
  assert.equal(ascSystemStats(s, {moreDamageAtMostOneRarePct: .25}).moreDamagePct, undefined);
  assert.equal(ascSystemStats(s, {movementSpeedFlaskPct: .2}).movementSpeed, undefined);
  s.flasks = [{flask: {kind: 'utility'}, activeUntil: 99}];
  assert.equal(ascSystemStats(s, {movementSpeedFlaskPct: .2}).movementSpeed, .2);
  assert.equal(ascSystemStats(s, {attackSpeedFortifiedPct: .2}).attackSpeed, undefined);
  s.fortifyTimer = 5;
  assert.equal(ascSystemStats(s, {attackSpeedFortifiedPct: .2}).attackSpeed, .2);
});

test('charge duration is per-type and Masterful Form uses the real flag', () => {
  assert.deepEqual(ascLineStats('20% increased Charge Duration'), {
    enduranceChargeDurationPct: .2, frenzyChargeDurationPct: .2,
    powerChargeDurationPct: .2});
  assert.deepEqual(
    ascLineStats('Your Maximum Endurance Charges is equal to your Maximum Frenzy Charges'),
    {maxEnduranceEqualsFrenzy: 1});
});

test('convergence only after unique hit; area bonus only without it', () => {
  const s = state();
  const flags = {convergenceOnUniqueHit: 1, areaWithoutConvergencePct: .5};
  s.ascSys.panel = {elementalShare: 1};
  assert.equal(ascSystemStats(s, flags).areaOfEffectPct, .5);
  ascOnHit(s, flags, {hp: 10, isBoss: true});
  const out = ascSystemStats(s, flags);
  assert.equal(out.moreDamagePct, .3);
  assert.equal(out.areaOfEffectPct, undefined);
});

test('dead-key lines now settle truly or stay labelled', () => {
  // Searing Purity split by element into real taken-as channels.
  assert.deepEqual(ascLineStats('45% of Chaos Damage taken as Fire Damage'),
    {chaosTakenAsFire: .45});
  assert.deepEqual(ascLineStats('45% of Chaos Damage taken as Lightning Damage'),
    {chaosTakenAsLightning: .45});
  // Overwhelm: -30% enemy crit multiplier via reduced extra crit.
  const s = state();
  s.ascSys.panel = {enemyCritExtra: .3};
  assert.equal(ascSystemStats(s, {enemyCritMultiDown: .3}).reducedExtraCritDamageTaken, 1);
  s.ascSys.panel = {enemyCritExtra: .6};
  assert.equal(ascSystemStats(s, {enemyCritMultiDown: .3}).reducedExtraCritDamageTaken, .5);
  // Master Toxicist flask poison chance only during flask effect.
  assert.equal(ascSystemStats(s, {poisonMoreFlaskChance: .2}).poisonMoreChance, undefined);
  s.flasks = [{flask: {kind: 'utility'}, activeUntil: 99}];
  const poison = ascSystemStats(s, {poisonMoreFlaskChance: .2});
  assert.equal(poison.poisonMoreChance, .2);
  assert.equal(poison.poisonMorePct, 1);
  // Frigid Wake periodic freeze of chilled non-unique enemy.
  const f = state(0);
  f.enemy = {hp: 100, chillTime: 5, isBoss: false, frozen: 0};
  tickAscSystems(f, {freezeChilledPeriodic: 1}, 4, () => 0);
  assert.equal(f.enemy.frozen, .6);
  // Labelled, not fake-mapped: no engine system exists for these.
  for (const line of [
    'Your Counterattacks deal Double Damage',
    'Mirage Archers are not attached to you',
    'Nearby Enemies cannot gain Power, Frenzy or Endurance Charges',
    'Non-Damaging Elemental Ailments you inflict spread to nearby enemies in a radius of 20',
    // Activation range has no distance model in the pack abstraction:
    // labelled not-effective, the buff itself is always active.
    'Ancestor Totems have 100% increased Activation range',
  ]) assert.equal(ascLineStats(line), null, line);
  // Formerly labelled, now truly settled (45-line batch).
  // Far Shot barrage no-spread and Tukohama ancestor buff effect
  // wired 2026-12-28 (user decision).
  assert.deepEqual(ascLineStats('Projectile Barrages have no spread'),
    {barrageNoSpread: 1});
  assert.deepEqual(ascLineStats(
    '100% increased Effect of Buffs your Ancestor Totems grant while Active'),
    {ancestorTotemBuffEffectPct: 1});
  assert.deepEqual(ascLineStats('Cannot be Stunned by Hits you Block'),
    {blockedHitNoStun: 1});
  assert.deepEqual(
    ascLineStats('Critical Strikes which inflict Bleeding also inflict Rupture'),
    {ruptureOnCritBleed: 1});
  assert.deepEqual(
    ascLineStats('Poison you inflict with Critical Strikes deals 25% more Damage'),
    {poisonCritMorePct: .25});
  assert.deepEqual(
    ascLineStats('Non-Critical Strikes Penetrate 10% of Enemy Elemental Resistances'),
    {nonCritElementalPenetration: .1});
});

test('fanatic and blitz gains are gated by their own lines', () => {
  const s = state(0);
  s.recent.hitEnemy = 0;
  tickAscSystems(s, {fanaticism: 1, fanaticMaxBonus: 3, fanaticDuration: 5}, 1, () => 0);
  assert.equal(s.ascSys.fanatic, 0);
  tickAscSystems(s, {fanaticism: 1, fanaticGainPerSecond: 1, fanaticLoseOnMax: 1,
    fanaticMaxBonus: 0, fanaticDuration: 5}, 1, () => 0);
  assert.equal(s.ascSys.fanatic, 0);
  assert.equal(s.ascSys.fanaticUntil, 5);
  const b = state(0);
  b.recent.crit = 0;
  tickAscSystems(b, {blitzMax: 5}, .25, () => 0);
  assert.equal(b.ascSys.blitz, 0);
  tickAscSystems(b, {blitzMax: 5, blitzOnCrit: 1}, .25, () => 0);
  assert.equal(b.ascSys.blitz, 1);
});
