import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform}
  from '../src/core/engine.mjs';
import {effectiveGemQuality, supportBonuses} from '../src/core/systems.mjs';
import {createGemInstance, gemDefinition} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {
  localGemExperienceFactor, supportedActiveGemBonuses,
} from '../src/skills/gem-levels.mjs';
import {persistentSkillRuntime} from '../src/skills/auras.mjs';
import {equippedCurseGems} from '../src/skills/curse-gems.mjs';
import {canSupport} from '../src/skills/skill-data.mjs';
import {swiftbrandMods, swiftbrandTiming} from '../src/skills/support-state.mjs';
import {
  EARTHBREAKER_ID, TOTEM_SUPPORTS, earthbreakerMods,
  earthbreakerOwnerMeleeAreaPct, totemDamagePct,
} from '../src/skills/trigger-totem-rules.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

// Audit C: Empower/Enhance on non-context gems, exceptional-gem local
// experience, Swiftbrand timing channels, Earthbreaker conversion.
function setup(entries, classId = 'witch') {
  const s = createGame(classId, 7);
  s.level = 100;
  equipGemAttributes(s);
  const slot = entries.length > 3 ? 'body' : 'weapon';
  if (!s.equipment[slot]) s.equipment[slot] = generateItem(s, 90, 'normal', slot);
  s.equipment[slot].sockets = createSocketLayout(
    Array(entries.length).fill('白'), [entries.map((_, index) => index)]);
  const instances = entries.map(([id, level = 20, quality = 0], index) => {
    const instance = createGemInstance(s, id);
    instance.level = level;
    instance.quality = quality;
    const result = perform(s, 'gem-socket', {slot, index, id: instance.id});
    assert.ok(result.ok, result.message);
    return instance;
  });
  s.running = true;
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  advanceGame(s, .25);
  assert.ok(s.enemy);
  Object.assign(s.enemy, {hp: 1e12, maxHp: 1e12, damage: 0, interval: 10,
    monsterMods: []});
  s.mana = getStats(s).manaCap;
  return {s, instances};
}

const memberOf = (s, id) => equippedGemGroups(s)
  .flatMap(group => group.members)
  .find(member => member.definition?.id === id);
const near = (actual, expected, eps = 1e-9) =>
  assert.ok(Math.abs(actual - expected) < eps, `${actual} !~= ${expected}`);

test('Empower and Enhance raise aura level and quality through loadout', () => {
  const {s} = setup([
    ['pob-hatred', 20, 0],
    ['pob-support-empower', 3, 20],
    ['pob-support-enhance', 3, 20],
    ['pob-support-enlighten', 3, 20],
  ]);
  const hatred = memberOf(s, 'pob-hatred');
  assert.equal(hatred.levelBonus, 2);
  assert.equal(hatred.qualityBonus, 16);
  const runtime = persistentSkillRuntime(s, getStats(s))
    .find(entry => entry.id === 'pob-hatred');
  assert.equal(runtime.level, 22);
  assert.equal(runtime.quality, 16);
  // Reservation still pays every linked multiplier:
  // 50% * Empower 1.30 * Enhance 1.20 * Enlighten 0.92.
  near(runtime.reservation.manaPct, .5 * 1.3 * 1.2 * .92);
});

test('Empower and Enhance raise curse level and quality through loadout', () => {
  const {s} = setup([
    ['mechanic-curse-frailty', 20, 0],
    ['pob-support-empower', 3, 0],
    ['pob-support-enhance', 3, 0],
  ]);
  const curse = equippedCurseGems(s, getStats(s))
    .find(entry => entry.id === 'mechanic-curse-frailty');
  assert.equal(curse.level, 22);
  assert.equal(curse.quality, 16);
});

test('ordinary active gems do not receive Empower/Enhance twice', () => {
  const {s} = setup([
    ['fireball', 20, 0],
    ['pob-support-empower', 3, 20],
    ['pob-support-enhance', 3, 20],
  ]);
  const fireball = memberOf(s, 'fireball');
  assert.equal(fireball.levelBonus, 0);
  assert.equal(fireball.qualityBonus, 0);
  assert.equal(getStats(s).gemLevel, 22);
  assert.equal(effectiveGemQuality(s, 'fireball', getStats(s)), 16);
  assert.deepEqual(supportedActiveGemBonuses('pob-support-empower', 1),
    {level: 0, quality: 0});
  assert.deepEqual(supportedActiveGemBonuses('pob-support-enhance', 3),
    {level: 0, quality: 16});
});

test('exceptional gem quality is local experience for that gem only', () => {
  for (const id of ['pob-support-empower', 'pob-support-enhance',
    'pob-support-enlighten']) {
    assert.equal(localGemExperienceFactor(id, 0), 1);
    near(localGemExperienceFactor(id, 1), 1.05);
    assert.equal(localGemExperienceFactor(id, 20), 2);
  }
  const {s} = setup([
    ['pob-hatred', 20, 0],
    ['pob-support-empower', 3, 20],
    ['pob-support-enhance', 3, 20],
    ['pob-support-enlighten', 3, 20],
  ]);
  assert.equal(memberOf(s, 'pob-hatred').xpFactor, 1);
  for (const id of ['pob-support-empower', 'pob-support-enhance',
    'pob-support-enlighten']) {
    assert.equal(memberOf(s, id).xpFactor, 2, id);
  }
});

test('Swiftbrand frequency and duration channels carry original values', () => {
  const mods = swiftbrandMods(20, 20);
  near(mods.activationMore, 1.44);
  near(mods.activationFrequencyPct, .05);
  near(mods.attachedDurationMore, .35);
  near(mods.detachedDurationMore, .35);
  const timing = swiftbrandTiming(mods, {
    baseInterval: .5, attachedDuration: 5, detachedDuration: 6,
  });
  near(timing.interval, .5 / 1.05 / 1.44);
  near(timing.attachedDuration, 1.75);
  near(timing.detachedDuration, 2.1);

  const {s} = setup([
    ['pob-storm-brand', 20, 0],
    ['pob-support-swiftbrand', 20, 20],
  ]);
  const bonuses = supportBonuses(s, getStats(s));
  near(bonuses.brand.activationMore, 1.44);
  near(bonuses.brand.frequencyPct, .05);
  near(bonuses.brandActivationMore, 1.44);
  near(bonuses.brandActivationFrequencyPct, .05);
  near(bonuses.brandAttachedDurationMore, .35);
  near(bonuses.brandDetachedDurationMore, .35);
  assert.equal(canSupport(gemDefinition('pob-support-swiftbrand'),
    gemDefinition('pob-storm-brand')), true);
  assert.equal(canSupport(gemDefinition('pob-support-swiftbrand'),
    gemDefinition('fireball')), false);
});

test('Earthbreaker converts a slam to an ancestor totem', () => {
  assert.deepEqual(TOTEM_SUPPORTS[EARTHBREAKER_ID],
    {kind: 'earthbreaker', speedFinal: -30, extraLimit: 0, duration: 12});
  const level1 = earthbreakerMods(1, 20);
  near(level1.damageMore, .81);
  near(level1.ownerMeleeAreaPct, .10);
  near(level1.damageIncreasedPct, .10);
  assert.equal(level1.actorLevel, 8);
  const level20 = earthbreakerMods(20, 20);
  near(level20.duration, 12);
  near(level20.attackSpeedMore, .7);
  near(level20.damageMore, 1);
  near(level20.ownerMeleeAreaPct, .19);
  near(level20.placementSpeedPct, .5);
  assert.equal(level20.actorLevel, 70);
  near(totemDamagePct(EARTHBREAKER_ID, 1), -19);
  near(totemDamagePct(EARTHBREAKER_ID, 20), 0);
  // Multiple Totems multiplies as its own final row.
  near(totemDamagePct(EARTHBREAKER_ID, 20, 20), -21);
  assert.equal(canSupport(gemDefinition(EARTHBREAKER_ID),
    gemDefinition('pob-ground-slam')), true);
  assert.equal(canSupport(gemDefinition(EARTHBREAKER_ID),
    gemDefinition('fireball')), false);

  const {s, instances} = setup([
    ['pob-ground-slam', 20, 0],
    [EARTHBREAKER_ID, 20, 20],
  ], 'warrior');
  const stats = getStats(s);
  assert.equal(stats.deploymentCount, 1);
  near(stats.deploymentDamageFactor, 1.1); // Default quality: 20 * 0.5% totem damage.
  near(stats.totemPlacementSpeedPct, .5);
  const bonuses = supportBonuses(s, stats);
  near(bonuses.totem.damagePct, .10);
  near(bonuses.totemDamageIncreasedPct, .10);
  near(bonuses.ancestorOwnerMeleeAreaPct, .19);
  assert.equal(earthbreakerOwnerMeleeAreaPct(s), 0);
  advanceGame(s, 5);
  const totems = s.deployments.instances
    .filter(deployment => deployment.kind === 'totem');
  assert.ok(totems.length >= 1, 'Earthbreaker totem should be placed');
  assert.equal(totems[0].sourceId, instances[0].id);
  assert.ok(s.enemy.hp < s.enemy.maxHp, 'totem slam pulses should deal damage');
  near(earthbreakerOwnerMeleeAreaPct(s), .19);
});
