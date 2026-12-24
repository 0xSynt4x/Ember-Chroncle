import test from 'node:test';
import assert from 'node:assert/strict';
import {POB_UNIQUES, POB_UNIQUE_SOURCE} from '../src/data/pob-unique-data.mjs';
import {pobUniqueStats} from '../src/items/pob-uniques.mjs';
import {runeClock} from '../src/skills/runes.mjs';

const lines = POB_UNIQUES.flatMap(def => def.lines.map(line => ({def,line})));

test('generated unique coverage count includes runtime parity mappings', () => {
  const mapped = lines.filter(({line}) => line.mapped).length;
  assert.equal(mapped, POB_UNIQUE_SOURCE.mapped);
});

test('physical hit damage taken as elemental or chaos damage matches the defense consumer', () => {
  const converted = lines.filter(({line}) => line.text.includes('Physical Damage from Hits taken as'));
  assert.deepEqual(converted.map(({def}) => def.english).sort(), ['Crystal Vault', 'Darkscorn', 'Lightning Coil']);
  for (const {def,line} of converted) {
    assert.equal(line.mapped, true, def.english);
    assert.equal(line.local, false, def.english);
    assert.equal(line.scale, .01, def.english);
    assert.equal(line.keys.length, 1, def.english);
  }
  assert.deepEqual(converted.map(({line}) => line.keys[0]).sort(),
    ['physicalTakenAsChaos', 'physicalTakenAsCold', 'physicalTakenAsLightning']);
});

test('weapon-specific reduced enemy stun threshold uses the live attack stat', () => {
  const stunThreshold = lines.filter(({line}) => line.text.endsWith('reduced Enemy Stun Threshold with this Weapon'));
  assert.deepEqual(stunThreshold.map(({def}) => def.english).sort(), [
    'Callinellus Malleus', 'Mortem Morsu', "Tawhoa's Felling", 'Tidebreaker',
  ]);
  for (const {def,line} of stunThreshold) {
    assert.equal(line.mapped, true, def.english);
    assert.deepEqual(line.keys, ['stunThresholdReduction'], def.english);
    assert.equal(line.label, '本武器击中降低敌人晕眩门槛', def.english);
    assert.equal(line.local, false, def.english);
    assert.equal(line.scale, -.01, def.english);
    assert.equal(line.attackOnly, true, def.english);
  }
});

test('aura area and bleeding attack mappings match runtime semantics', () => {
  const auraArea = lines.filter(({line}) => line.text.includes('increased Area of Effect of Aura Skills'));
  assert.equal(auraArea.length, 9);
  for (const {def,line} of auraArea) {
    assert.equal(line.mapped, true, def.english);
    assert.deepEqual(line.keys, ['auraAreaPct'], def.english);
    assert.equal(line.label, '光环技能范围', def.english);
    assert.equal(line.local, false, def.english);
    assert.equal(line.scale, .01, def.english);
  }

  const bleedingAttack = lines.filter(({line}) => line.text.includes('Attack Damage against Bleeding Enemies'));
  assert.equal(bleedingAttack.length, 3);
  for (const {def,line} of bleedingAttack) {
    assert.equal(line.mapped, true, def.english);
    assert.deepEqual(line.keys, ['attackPct'], def.english);
    assert.equal(line.label, '对流血敌人的攻击伤害', def.english);
    assert.equal(line.local, false, def.english);
    assert.equal(line.scale, .01, def.english);
    assert.equal(line.attackOnly, true, def.english);
    assert.equal(line.condition, 'enemyBleeding', def.english);
  }
});

test('droppable trap uniques feed exact throwing and recovery stats to the rune runtime', () => {
  const deerstalker = POB_UNIQUES.find(def => def.english === 'Deerstalker');
  const tinkerskin = POB_UNIQUES.find(def => def.english === 'Tinkerskin');
  for (const [def, slot, baseName, dropLevel] of [
    [deerstalker, 'boots', 'Deerskin Boots', 22],
    [tinkerskin, 'body', 'Sadist Garb', 68],
  ]) {
    assert.ok(def, baseName);
    assert.equal(def.slot, slot, def.english);
    assert.equal(def.baseName, baseName, def.english);
    assert.equal(def.dropLevel, dropLevel, def.english);
    assert.equal(def.restricted, false, def.english);
    assert.equal(def.source, undefined, def.english);
    assert.equal(def.league, undefined, def.english);
  }

  const throwing = deerstalker.lines.find(line => line.text === '(14-18)% increased Trap Throwing Speed');
  assert.ok(throwing);
  assert.deepEqual(throwing.ranges, [{min:14,max:18,step:1}]);
  assert.equal(throwing.mapped, true);
  assert.deepEqual(throwing.keys, ['trapThrowSpeed']);
  assert.equal(throwing.label, '陷阱投掷速度');
  assert.equal(throwing.local, false);
  assert.equal(throwing.scale, .01);

  const recovery = tinkerskin.lines.find(line => line.text === '(10-15)% increased Cooldown Recovery Rate for throwing Traps');
  assert.ok(recovery);
  assert.deepEqual(recovery.ranges, [{min:10,max:15,step:1}]);
  assert.equal(recovery.mapped, true);
  assert.deepEqual(recovery.keys, ['trapCooldownRecovery']);
  assert.equal(recovery.label, '陷阱投掷冷却恢复速度');
  assert.equal(recovery.local, false);
  assert.equal(recovery.scale, .01);

  const globalStats = def => pobUniqueStats({
    uniqueId:def.id, uniqueValues:def.lines.map(line => line.ranges.map(({max}) => max)),
  }).global;
  const clock = runeClock('trap', {...globalStats(deerstalker), ...globalStats(tinkerskin)});
  assert.equal(clock.throwSpeed, 1.18);
  assert.equal(clock.regenSpeed, 1.15);

  for (const name of ["Architect's Hand", "Slavedriver's Hand"]) {
    const def = POB_UNIQUES.find(item => item.english === name);
    const conversion = def.lines.find(line =>
      line.text === 'Increases and Reductions to Cast Speed also Apply to Trap Throwing Speed');
    assert.ok(conversion, name);
    assert.equal(conversion.mapped, true, name);
    assert.deepEqual(conversion.keys, ['castSpeedAppliesToTrapThrowingSpeed'], name);
    assert.equal(conversion.label, '施法速度增减也作用于陷阱投掷速度', name);
    assert.equal(conversion.local, false, name);
    assert.equal(conversion.scale, 1, name);
    assert.equal(conversion.flag, true, name);

    const penalty = def.lines.find(line => line.text === '(20-30)% reduced Trap Throwing Speed');
    assert.ok(penalty, name);
    assert.equal(penalty.mapped, true, name);
    assert.deepEqual(penalty.keys, ['trapThrowSpeed'], name);
    assert.equal(penalty.scale, -.01, name);
    const values = def.lines.map(line => line.ranges.map(({max}) => max));
    const stats = pobUniqueStats({uniqueId:def.id, uniqueValues:values}).global;
    assert.equal(stats.castSpeedAppliesToTrapThrowingSpeed, 1, name);
    assert.equal(stats.trapThrowSpeed, -.3, name);
    assert.equal(runeClock('trap', {...stats, castSpeed:.15}).throwSpeed, .85, name);
    assert.equal(runeClock('trap', {...stats, castSpeed:-.1}).throwSpeed, .6, name);
    assert.equal(runeClock('mine', {...stats, castSpeed:.15, mineThrowSpeed:.2}).throwSpeed, 1.2, name);
  }
});
