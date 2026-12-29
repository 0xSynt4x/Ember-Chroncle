import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {grantSkillCharge} from '../src/combat/charges.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

function build(classId, targets, level = 75) {
  const s = createGame(classId, 71);
  s.level = level;
  for (const id of targets) {
    const result = perform(s, 'allocate-path', {nodeId: `pob-${id}`});
    assert.ok(result.ok, `${id} ${result.message}`);
  }
  const stats = getStats(s);
  s.playerHp = stats.maxHp;
  s.mana = stats.manaCap;
  s.autoFlask = false;
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e7, maxHp: 1e7, interval: 1.5, damage: 0});
  return s;
}

function refund(s, id) {
  const control = structuredClone(s);
  control.currency.regret = 1;
  assert.ok(perform(control, 'refund-node', {nodeId: `pob-${id}`}).ok);
  return control;
}

function strike(s, seed = 10000) {
  s.seed = seed;
  // Action timing lives on each gem's runtime now; s.attackTimer only
  // mirrors the primary gem, so prime the runtimes directly.
  for (const active of equippedGemGroups(s).flatMap(group => group.active)) {
    gemRuntimeFor(s, active.instance.id).actionTimer = getStats(s).interval;
  }
  advanceGame(s, .25);
  assert.equal(s.lastHit.at, s.elapsed);
  return s.lastHit;
}

function replay(s) {
  const save = serializeGame(s);
  const live = deserializeGame(save), fast = deserializeGame(save), offline = deserializeGame(save);
  assert.deepEqual(live.allocated, s.allocated);
  assert.deepEqual(live.charges, s.charges);
  assert.deepEqual(getStats(live), getStats(s));
  for (let frame = 0; frame < 120; frame++) advanceGame(live, .25);
  advanceGame(fast, 30);
  claimOffline(offline, 30);
  assert.ok(live.actionCount > s.actionCount && live.enemy.hp < s.enemy.hp);
  assert.deepEqual(fast, live);
  assert.deepEqual(offline, live);
  return live;
}

for (const [name, id, compatible, other] of [
  ['Iron Will', 50288, 'witch', 'ranger'],
  ['Iron Grip', 12926, 'ranger', 'warrior'],
]) {
  test(`${name} applies the strength bonus once to the matching skill in combat`, () => {
    const s = build(compatible, [id]), control = refund(s, id);
    const active = getStats(s), base = getStats(control);
    assert.ok(active.strength > 0);
    near(active.damagePct - base.damagePct, active.strength * .002);
    const parts=hit=>Object.values(hit.activeDamageParts).reduce((sum,value)=>sum+value,0);
    assert.ok(parts(strike(s)) > parts(strike(control)));
    replay(s);
    const unchanged = build(other, [id]), plain = refund(unchanged, id);
    assert.ok(getStats(unchanged).strength > 0);
    assert.equal(getStats(unchanged).typedDamage, getStats(plain).typedDamage);
    assert.deepEqual(strike(unchanged), strike(plain));
  });
}

test('Pain Attunement scales spell hits and Soul Drain at half life and expires during regeneration', () => {
  const s = build('witch', [31703]);
  assert.ok(perform(s, 'skill', {skillId: 'soul-drain'}).ok);
  const half = getStats(s).fullLife / 2;
  s.playerHp = half + .01;
  const high = getStats(s);
  s.playerHp = half;
  const low = getStats(s);
  assert.ok(high.nativeDotRate > 0);
  near(low.skillMultiplier, high.skillMultiplier * 1.3);
  near(low.nativeDotRate, high.nativeDotRate * 1.3);
  s.playerHp -= low.regen * 3;
  const control = refund(s, 31703);
  assert.ok(Math.abs(strike(s).raw - strike(control).raw * 1.3) <= 1);
  near(s.enemy.ailments.find(a => a.kind === 'decay').rate, low.nativeDotRate);
  const healed = replay(s);
  assert.ok(healed.playerHp > half);
  near(getStats(healed).skillMultiplier, high.skillMultiplier);
  near(getStats(healed).nativeDotRate, high.nativeDotRate);
  assert.ok(perform(s, 'skill', {skillId: 'summon'}).ok);
  assert.equal(getStats(s).skillMultiplier, getStats(refund(s, 31703)).skillMultiplier);
});

test('Unwavering Stance removes evasion and prevents a guaranteed stun from a heavy hit', () => {
  const s = build('warrior', [40907]), control = refund(s, 40907);
  assert.equal(getStats(s).evasion, 0);
  assert.ok(getStats(control).evasion > 0);
  function wound(target, seed) {
    target.seed = seed;
    target.enemy.damage = getStats(target).maxHp * .72;
    target.enemyTimer = target.enemy.interval;
    advanceGame(target, .25);
    target.enemy.damage = 0;
  }
  const dodge = structuredClone(control), forcedHit = structuredClone(s);
  wound(dodge, 1);
  wound(forcedHit, 1);
  assert.equal(dodge.playerHp, control.playerHp);
  assert.ok(forcedHit.playerHp < s.playerHp);
  wound(s, 10000);
  wound(control, 10000);
  assert.equal(s.playerHp, control.playerHp);
  assert.ok(s.playerHp > 0 && s.playerHp < getStats(s).maxHp / 2);
  assert.ok(control.stunTimer > 0);
  assert.equal(s.stunTimer, 0);
  replay(s);
});

test('Precise Technique requires accuracy strictly above full life and prevents critical hits', () => {
  const equal = build('ranger', [63620, 50338], 35);
  // The PoE life formula moved full life off the old exact-equality point;
  // close the remaining gap with a flat-life belt so accuracy == full life.
  const gap = getStats(equal).accuracy - getStats(equal).fullLife;
  assert.ok(gap > 0, 'fixture starts above the boundary');
  const belt = generateItem(equal, 1, 'normal', 'belt');
  belt.prefixes.push({id:'IncreasedLife1', group:'IncreasedLife', modifierGroups:[],
    tier:1, name:'生命', stat:'maxHp', value:gap, values:[gap]});
  equal.inventory.push(belt);
  assert.ok(perform(equal, 'equip', {id:belt.id, slot:'belt'}).ok);
  equal.playerHp = getStats(equal).maxHp;
  const threshold = getStats(equal);
  assert.equal(threshold.accuracy, threshold.fullLife);
  assert.equal(threshold.skillMultiplier, 1);
  assert.equal(threshold.critChance, 0);
  assert.equal(strike(refund(equal, 63620), 1).crit, true);
  assert.equal(strike(equal, 1).crit, false);
  const s = build('ranger', [63620, 52230], 14), control = refund(s, 63620);
  const active = getStats(s);
  assert.ok(active.accuracy > active.fullLife);
  near(active.skillMultiplier, getStats(control).skillMultiplier * 1.4);
  assert.ok(Math.abs(strike(s).raw - strike(control).raw * 1.4) <= 1);
  replay(s);
});

for (const [classId, ascendancy, ascNode] of [
  ['scion', 'ascendant', [31598, 38689, 49532, 8656]], // Raider: frenzy on rare/unique hit
  ['shadow', 'assassin', [12850, 4242]], // Unstable Infusion: power on non-crit
]) {
  test(`${classId} updates per-charge stats during boss combat, consumption, expiry and replay`, () => {
    const s = build(classId, [56158, 16213, 48109, 12888, 16954, 12783]);
    // Custom orb supports were removed; charge-granting ascendancy
    // procs are the real source that enables the charge system.
    s.ascendancy = ascendancy;
    s.ascAllocated = ascNode;
    // No orb strategy action: the next combat tick reconciles the
    // ascendancy source and enables charges by itself.
    assert.equal(perform(s, 'orb', {id: 'retain'}).ok, false);
    advanceGame(s, .25);
    assert.equal(s.charges.enabled, true);
    Object.assign(s.enemy, {isBoss: true, damage: 8});
    const base = getStats(s);
    s.playerHp = base.maxHp * .7;
    s.mana = base.manaCap * .5;
    for (let count = 1; count <= 3; count++) {
      s.enemyTimer = s.enemy.interval;
      strike(s);
      // Frenzy/power come from the ascendancy procs above; endurance
      // has no guaranteed on-hit source any more (the old orb guard
      // granted it), so grant it directly to test the per-charge folds.
      grantSkillCharge(s.charges, 'endurance');
      const stats = getStats(s);
      assert.deepEqual(stats.chargeCounts, {frenzy: count, power: count, endurance: count});
      // Per-frenzy passive 2% plus the charge's own 4% attack speed.
      near(stats.attackSpeed - base.attackSpeed, .06 * count + (classId === 'scion' && count === 3 ? .2 : 0)); // Raider Onslaught on full frenzy
      near(stats.spellDamagePct - base.spellDamagePct, .04 * count);
      // Per-power passive 8% plus the charge's own 40% increased crit.
      near(stats.critChancePct - base.critChancePct, .48 * count);
      near(stats.critMulti - base.critMulti, .05 * count);
      near(stats.manaRegenPct - base.manaRegenPct, .08 * count);
      near(stats.regen - base.regen, base.fullLife * .002 * count);
      assert.ok(stats.interval < base.interval);
    }
    const after = replay(s);
    // Gaining at cap refreshes the proc colour for another 10 seconds,
    // so it stays full through the 30s replay without new generation;
    // the colours without a live source expire.
    assert.deepEqual(getStats(after).chargeCounts,
      {frenzy: 3, power: classId === 'shadow' ? 4 : 3, endurance: 0});
    assert.equal(after.charges.stats.consumed, s.charges.stats.consumed);
    const spent = structuredClone(s);
    spent.enemyTimer = spent.enemy.interval;
    strike(spent);
    // Assassin's Unstable Infusion also grants +1 maximum power charge.
    // Full stacks are never auto-consumed by the strike or the reply hit.
    const power = classId === 'shadow' ? 4 : 3;
    assert.deepEqual(getStats(spent).chargeCounts, {frenzy: 3, power, endurance: 3});
    near(getStats(spent).spellDamagePct - base.spellDamagePct, .04 * power);
    assert.equal(spent.charges.stats.consumed, 0);
    near(getStats(spent).attackSpeed - base.attackSpeed,
      .18 + (classId === 'scion' ? .2 : 0));
    near(getStats(spent).regen - base.regen, base.fullLife * .006);
    const expiring = structuredClone(s);
    expiring.enemy.interval = 10;
    // Keep both combatants between swings until the final stack times
    // out (10 second duration, refreshed by the last gain).
    for (let frame = 0; frame < 48; frame++) {
      for (const active of equippedGemGroups(expiring).flatMap(group => group.active)) {
        gemRuntimeFor(expiring, active.instance.id).actionTimer = 0;
      }
      advanceGame(expiring, .25);
    }
    const expired = getStats(expiring);
    assert.deepEqual(expired.chargeCounts, {frenzy: 0, power: 0, endurance: 0});
    near(expired.attackSpeed, base.attackSpeed);
    near(expired.regen, base.regen);
    near(expired.manaRegen, base.manaRegen);
    near(expired.spellDamagePct, base.spellDamagePct);
  });
}
