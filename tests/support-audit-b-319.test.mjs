import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, perform, advanceGame} from '../src/core/engine.mjs';
import {createGemInstance, gemDefinition} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {socketInfo} from '../src/items/sockets.mjs';
import {POB_SUPPORT_SECONDARY, POB_SUPPORT_SUPERSEDES} from '../src/skills/pob-support-link-rules.mjs';
import {pobSupportEligible, resolvePobSupportCandidates} from '../src/skills/pob-support-eligibility.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {applyCurseGems, curseResistReduction, curseCritBonus, equippedCurseGems} from '../src/skills/curse-gems.mjs';
import {blessingForGroup} from '../src/skills/reservation-links.mjs';
import {TRIGGER_SUPPORTS, focusedBallistaMods, totemDamagePct,
  highImpactDoubleDamageChance, highImpactExpectedFactor} from '../src/skills/trigger-totem-rules.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near = (actual, expected, label) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: ${actual} != ${expected}`);

test('Hextouch and Cast while Channelling secondary effects are the 3.19 forms', () => {
  const hextouch = POB_SUPPORT_SECONDARY.SupportHextouch;
  assert.equal(hextouch.values[0], -50);
  assert.equal(hextouch.values[19], -12);
  assert.equal(hextouch.constantStats, undefined);
  assert.deepEqual(hextouch.qualityStats, {'curse_effect_+%': 0.5});
  const cwc = POB_SUPPORT_SECONDARY.SupportCastWhileChannelling;
  assert.equal(cwc.constantStats['support_cast_while_channelling_triggered_skill_damage_+%_final'], -30);
  assert.deepEqual(cwc.qualityStats, {'non_damaging_ailment_effect_+%': 0.5});
  assert.equal(TRIGGER_SUPPORTS['pob-support-cast-while-channelling'].damagePct(20), -30);
});

test('GMP/LMP and Greater Volley/Volley stack instead of superseding', () => {
  assert.equal(POB_SUPPORT_SUPERSEDES.SupportGreaterMultipleProjectiles, undefined);
  assert.equal(POB_SUPPORT_SUPERSEDES.SupportGreaterVolley, undefined);
  const candidates = [
    'pob-support-greater-multiple-projectiles',
    'pob-support-lesser-multiple-projectiles',
    'pob-support-greater-volley',
    'pob-support-volley',
  ].map((definitionId, order) => ({definitionId, instanceId: definitionId, effectiveLevel: 20, order}));
  const types = ['Projectile', 'ProjectilesFromUser', 'ProjectileNumber', 'Attack', 'Damage'];
  assert.deepEqual(resolvePobSupportCandidates(types, candidates), candidates);
});

test('Archmage supports Brand and Orb skills in 3.19 but keeps other exclusions', () => {
  const archmage = GEM_LEVEL_DATA['pob-support-archmage'];
  for (const type of ['Brand', 'Orb']) {
    assert.equal(pobSupportEligible(archmage, ['Damage', 'Spell', type], {}), true, type);
  }
  for (const type of ['Vaal', 'Trapped', 'RemoteMined', 'SummonsTotem', 'HasReservation']) {
    assert.equal(pobSupportEligible(archmage, ['Damage', 'Spell', type], {}), false, type);
  }
});

function setup(gems) {
  const s = createGame('witch', 99);
  s.level = 100; equipGemAttributes(s); s.zoneId = s.highestZone = 6;
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(Array(6).fill('白'), [[0, 1, 2, 3, 4, 5]]);
  s.socketSlot = 'body';
  let index = 0;
  for (const [id, level = 20, quality = 0] of gems) {
    const instance = createGemInstance(s, id, {level, quality});
    const result = perform(s, 'gem-socket', {slot: 'body', index: index++, id: instance.id});
    assert.ok(result.ok, result.message);
  }
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e7, maxHp: 1e7, interval: 10, monsterMods: [], rarity: 'normal', isBoss: false});
  delete s.enemy.curseGems;
  s.mana = getStats(s).manaCap;
  return s;
}

test('weapon-restricted supports check the equipped weapon through socketInfo', () => {
  const s = setup([['heavy'], ['pob-support-close-combat']]);
  s.equipment.weapon = generateItem(s, 1, 'normal', 'weapon', 'sword');
  assert.ok(socketInfo(s).active.includes('pob-support-close-combat'), 'sword allows Close Combat');
  s.equipment.weapon = generateItem(s, 1, 'normal', 'weapon', 'mace');
  assert.ok(!socketInfo(s).active.includes('pob-support-close-combat'), 'mace rejects Close Combat');
});

test('Hextouch deducts curse duration by level and quality adds curse effect', () => {
  const plain = setup([['fireball'], ['pob-flammability']]);
  applyCurseGems(plain, getStats(plain), 'tick');
  const plainDuration = plain.enemy.curseGems['pob-flammability'].duration;

  const s = setup([['fireball'], ['pob-flammability'], ['pob-support-hextouch', 20, 20]]);
  applyCurseGems(s, getStats(s), 'hit');
  const entry = s.enemy.curseGems['pob-flammability'];
  assert.ok(entry, 'hextouch curse applied');
  // Level 20 Hextouch: 12% less duration, no less effect; quality 20
  // grants 10% increased curse effect in the increased pool.
  near(entry.duration, plainDuration * .88, 'hextouch duration');
  near(curseResistReduction(s, s.enemy, 'fire'), .44 * 1.1, 'hextouch quality effect');
});

test('Blasphemy quality adds curse effect in the increased pool', () => {
  const s = setup([['fireball'], ['mechanic-curse-abyss'], ['pob-support-blasphemy', 20, 20]]);
  assert.equal(equippedCurseGems(s, getStats(s))[0].mode, 'blasphemy');
  applyCurseGems(s, getStats(s), 'tick');
  // Despair -29% chaos resistance, (1 + 10% quality) increased, then
  // Blasphemy's 25% less effect.
  near(curseResistReduction(s, s.enemy, 'chaos'), .29 * 1.1 * .75, 'blasphemy quality');
});

test('Mark on Hit needs a rare or unique enemy, cools down, and scales by level and quality', () => {
  const s = setup([['fireball'], ['pob-assassins-mark'], ['pob-support-mark-on-hit', 20, 20]]);
  const stats = getStats(s);
  applyCurseGems(s, stats, 'hit');
  assert.equal(s.enemy.curseGems?.['pob-assassins-mark'], undefined, 'normal enemy is not marked');
  s.enemy.rarity = 'rare';
  applyCurseGems(s, stats, 'hit');
  assert.ok(s.enemy.curseGems['pob-assassins-mark'], 'rare enemy is marked');
  // Level 20 row -21% plus quality 20 * 0.25% = -16% increased pool.
  near(curseCritBonus(s, s.enemy).chance, .015 * .84, 'mark effect scale');
  delete s.enemy.curseGems['pob-assassins-mark'];
  applyCurseGems(s, stats, 'hit');
  assert.equal(s.enemy.curseGems['pob-assassins-mark'], undefined, 'cooldown blocks retrigger');
  s.elapsed += 4.01;
  applyCurseGems(s, stats, 'hit');
  assert.ok(s.enemy.curseGems['pob-assassins-mark'], 'mark retriggers after 4s cooldown');
});

test('Increased Duration support extends a linked curse', () => {
  const plain = setup([['fireball'], ['mechanic-curse-frailty']]);
  applyCurseGems(plain, getStats(plain), 'tick');
  const plainDuration = plain.enemy.curseGems['mechanic-curse-frailty'].duration;
  const s = setup([['fireball'], ['mechanic-curse-frailty'], ['pob-support-more-duration', 20, 20]]);
  applyCurseGems(s, getStats(s), 'tick');
  // Level 20 row 64% + quality 20 * 0.5% = 74% increased duration.
  near(s.enemy.curseGems['mechanic-curse-frailty'].duration,
    plainDuration * 1.74, 'more duration curse');
});

function blessingGroup(supportId, extra = []) {
  const member = ([id, level = 20, quality = 20]) => ({
    definition: gemDefinition(id),
    instance: {id: id + '-instance', level, quality},
    levelBonus: 0, qualityBonus: 0,
  });
  return {active: [], supports: [member([supportId]), ...extra.map(member)]};
}

test('Blessing quality adds aura effect and Increased Duration extends Divine Blessing', () => {
  const aura = gemDefinition('pob-hatred');
  const stats = {};
  near(blessingForGroup(blessingGroup('pob-support-divine-blessing'), aura, stats).auraEffectPct,
    .34, 'divine blessing quality');
  near(blessingForGroup(blessingGroup('pob-support-eternal-blessing'), aura, stats).auraEffectPct,
    .24, 'eternal blessing quality');
  near(blessingForGroup(blessingGroup('pob-support-guardians-blessing'), aura, stats).auraEffectPct,
    .32, 'guardian blessing quality');
  const divine = blessingForGroup(
    blessingGroup('pob-support-divine-blessing', [['pob-support-more-duration']]), aura, stats);
  near(divine.durationIncreasedPct, .74, 'more duration blessing');
  near(divine.costMultiplier, 1.3, 'more duration blessing cost multiplier');
});

test('totem more multipliers multiply and Focused Ballista quality is increased damage', () => {
  // Spell Totem 20 (-40%) * Multiple Totems 20 (-21%) = 47.4% damage.
  near(1 + totemDamagePct('pob-support-spell-totem', 20, 20) / 100, .6 * .79, 'totem multiply');
  near(1 + totemDamagePct('pob-support-spell-totem', 20) / 100, .6, 'totem alone');
  const focused = focusedBallistaMods(20, 20);
  near(focused.damageMore, 1.09, 'focused more');
  near(focused.damageIncreasedPct, .10, 'focused quality increased pool');
});

test('High-Impact Mine double damage chance shrinks with remaining mines', () => {
  near(highImpactDoubleDamageChance(.02, 10), .20, 'ten mines');
  near(highImpactDoubleDamageChance(.02, 1), .02, 'last mine');
  // Average factor over a 10-mine sequence: counts 10..1, not 10 each.
  near(highImpactExpectedFactor(.02, 10), 1 + .02 * 5.5, 'sequence expectation');
  assert.equal(highImpactExpectedFactor(.02, 0), 1);
});
