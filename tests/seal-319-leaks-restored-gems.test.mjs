// 2026-12-31 user decision: seal the 11 leaked post-3.19 gems and
// restore the two missing 3.19 gems (Onslaught Support, Vaal
// Ancestral Warchief), aligning acquisition to 3.19.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, getStats, perform} from '../src/core/engine.mjs';
import {post319GemVersion} from '../src/data/version-exclusions.mjs';
import {shopCatalog, shopEntry} from '../src/items/shop.mjs';
import {equipmentLine} from '../src/items/pob-mods.mjs';
import {createGemInstance, isGemAvailable} from '../src/skills/gem-instances.mjs';
import {gainVaalSouls, vaalSkillProfile} from '../src/skills/gem-runtime.mjs';
import {onslaughtSupportLevel} from '../src/skills/restored-319-gems.mjs';
import {ANCESTRAL_TOTEMS, ancestorTotemLevel} from '../src/skills/ancestral-totems.mjs';
import {canSupport, SKILLS, SUPPORTS} from '../src/skills/skill-data.mjs';
import {gemDisplayModel} from '../src/ui/gem-display.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const ONSLAUGHT = 'pob-support-onslaught';
const VAAL_WARCHIEF = 'pob-vaal-ancestral-warchief';

// The 11 leaked gems; Fresh Meat / Divine Sentinel also have pool
// alias ids that must seal with them.
const SEALED = [
  ['pob-support-momentum', '3.21.0'],
  ['vaal-animate-weapon', '3.21.0'],
  ['vaal-absolution', '3.21.0'],
  ['vaal-domination', '3.21.0'],
  ['pob-support-fresh-meat', '3.22.0'],
  ['fresh-meat', '3.22.0'],
  ['pob-bladefall-alt-z', '3.26.0'],
  ['pob-support-divine-sentinel', '3.28.0'],
  ['divine-sentinel', '3.28.0'],
  ['pob-support-annhilation', '3.28.0'],
  ['pob-support-hallow', '3.28.0'],
  ['pob-support-crustaceous-grasp', '3.29.0'],
  ['pob-mana-infused-staff', '3.29.0'],
];

test('the 11 leaked post-3.19 gems are sealed from acquisition', () => {
  const catalogIds = new Set(shopCatalog().map(entry => entry.id));
  for (const [id, version] of SEALED) {
    assert.equal(post319GemVersion(id), version, id);
    assert.equal(shopEntry(id), null, id + ' not sold');
    assert.ok(!catalogIds.has(id), id + ' not in shop catalog');
  }
  assert.equal(post319GemVersion(ONSLAUGHT), null);
  assert.equal(post319GemVersion(VAAL_WARCHIEF), null);
});

test('owned sealed copies stay usable; only acquisition closes', () => {
  const state = createGame('warrior', 5150);
  state.level = 100;
  equipGemAttributes(state);
  // Direct creation of an unowned sealed gem is refused...
  const refused = perform(state, 'support', {id: 'pob-support-momentum'});
  assert.equal(refused.ok, false);
  assert.ok(refused.message.includes('封存'), refused.message);
  // ...but an already-owned copy (old save) still sockets and works.
  const owned = {id: 'owned-momentum', definitionId: 'pob-support-momentum',
    level: 20, xp: 0, quality: 0};
  state.gemInstances[owned.id] = owned;
  const result = perform(state, 'gem-socket',
    {slot: 'weapon', index: 1, id: owned.id});
  assert.ok(result.ok, result.message);
});

test('Onslaught Support restored with 3.19 values', () => {
  assert.deepEqual(
    (({killChance, killDuration, uniqueHitChance, uniqueHitDuration, manaMultiplier}) =>
      ({killChance, killDuration, uniqueHitChance, uniqueHitDuration, manaMultiplier}))
      (onslaughtSupportLevel(1)),
    {killChance: .2, killDuration: 3, uniqueHitChance: .1,
      uniqueHitDuration: 3, manaMultiplier: 1.1});
  const l20 = onslaughtSupportLevel(20);
  assert.equal(l20.killChance, .39);
  assert.equal(l20.killDuration, 6.8);
  assert.equal(l20.levelRequirement, 70);
  assert.equal(l20.strength, 48);
  assert.equal(l20.dexterity, 70);
  const l40 = onslaughtSupportLevel(40);
  assert.equal(l40.killChance, .54);
  assert.equal(l40.killDuration, 9.8);

  assert.equal(SUPPORTS.filter(gem => gem.id === ONSLAUGHT).length, 1);
  assert.ok(isGemAvailable(ONSLAUGHT), 'drop/starter pool');
  const entry = shopEntry(ONSLAUGHT);
  assert.ok(entry, 'sold in shop');
  assert.equal(entry.unlockLevel, 1);
  assert.equal(entry.attribute.id, 'green');

  const gem = SUPPORTS.find(row => row.id === ONSLAUGHT);
  const heavy = SKILLS.find(row => row.id === 'heavy');
  const fireball = SKILLS.find(row => row.id === 'fireball');
  assert.ok(canSupport(gem, heavy), 'supports attack hits');
  assert.ok(canSupport(gem, fireball), 'supports spell hits');

  const model = gemDisplayModel(ONSLAUGHT,
    {level: 20, quality: 20, name: gem.name, description: gem.description, tags: gem.tags});
  assert.ok(model.metaLines.some(line => line.includes('110%')), 'cost multiplier shown');
  assert.ok(model.statLines.some(line => line.includes('39%')), 'kill chance shown');
  assert.ok(model.statLines.some(line => line.includes('6.8')), 'duration shown');
  assert.ok(model.statLines.some(line => line.includes('传奇')), 'unique-hit line shown');
  assert.ok(!/[A-Za-z]{4,}/.test(model.statLines.join(' ')), 'no English stat leakage');
});

test('Onslaught Support settles: quality speed global, kill procs onslaught', () => {
  const plain = createGame('warrior', 5151);
  plain.level = 100;
  equipGemAttributes(plain);
  const state = createGame('warrior', 5151);
  state.level = 100;
  equipGemAttributes(state);
  const instance = createGemInstance(state, ONSLAUGHT, {level: 20, quality: 20});
  assert.ok(perform(state, 'gem-socket',
    {slot: 'weapon', index: 1, id: instance.id}).ok);
  const stats = getStats(state);
  assert.deepEqual(stats.onslaughtSupport, {
    killChance: .39, killDuration: 6.8, uniqueHitChance: .1,
    uniqueHitDuration: 3, qualitySpeed: .1,
  });
  const base = getStats(plain);
  assert.ok(Math.abs(stats.attackSpeed - base.attackSpeed - .1) < 1e-9,
    'quality attack speed +10%');
  assert.ok(Math.abs(stats.castSpeed - base.castSpeed - .1) < 1e-9,
    'quality cast speed +10% (global, not only supported skill)');
  state.running = true;
  state.autoFlask = false;
  state.mana = stats.manaCap;
  state.playerHp = stats.maxHp;
  let uptime = 0;
  for (let i = 0; i < 200; i++) {
    advanceGame(state, .25);
    if ((state.onslaughtUntil || 0) > state.elapsed) uptime++;
  }
  assert.ok(state.kills > 0, 'kills happened');
  assert.ok(uptime > 0, 'killing blows proc onslaught');
});

test('granted Onslaught affix resolves to the restored gem, not Momentum', () => {
  const line = equipmentLine(
    'Socketed Gems are supported by Level 20 Onslaught', '', []);
  assert.equal(line.supportId, ONSLAUGHT);
  assert.ok(line.label.includes('猛攻辅助'));
});

test('Vaal Ancestral Warchief restored with 3.19 values', () => {
  const totem = ANCESTRAL_TOTEMS[VAAL_WARCHIEF];
  assert.equal(totem.duration, 6);
  assert.equal(totem.attackSpeedFactor, .8);
  assert.equal(totem.additionalTotemLimit, 1);
  assert.deepEqual(totem.vaal,
    {soulCost: 20, storedUseCapacity: 2, soulPreventionDuration: 9});
  assert.equal(ancestorTotemLevel(VAAL_WARCHIEF, 1).damagePct, 100);
  assert.equal(ancestorTotemLevel(VAAL_WARCHIEF, 1).levelRequirement, 28);
  assert.equal(ancestorTotemLevel(VAAL_WARCHIEF, 1).strength, 67);
  assert.equal(ancestorTotemLevel(VAAL_WARCHIEF, 20).damagePct, 154);
  assert.equal(ancestorTotemLevel(VAAL_WARCHIEF, 20).buffPct, 32);
  assert.equal(ancestorTotemLevel(VAAL_WARCHIEF, 20).strength, 155);

  assert.equal(SKILLS.filter(skill => skill.id === VAAL_WARCHIEF).length, 1);
  assert.ok(isGemAvailable(VAAL_WARCHIEF), 'drop pool');
  assert.equal(shopEntry(VAAL_WARCHIEF), null, 'Vaal gems are not sold');

  const model = gemDisplayModel(VAAL_WARCHIEF, {level: 20, quality: 20});
  assert.ok(model.metaLines.some(line => line.includes('灵魂 20')), 'soul cost shown');
  assert.ok(model.metaLines.some(line => line.includes('受阻 9')), 'prevention shown');
  assert.ok(model.statLines.some(line => line.includes('154%')), 'damage shown');
  assert.ok(model.statLines.some(line => line.includes('32%')), 'buff shown');
  assert.ok(model.qualityLines.some(line => line.includes('图腾伤害')), 'quality shown');
});

test('Vaal Ancestral Warchief falls back without souls, then deploys two Vaal totems', () => {
  const state = createGame('warrior', 123);
  state.level = 100;
  equipGemAttributes(state);
  perform(state, 'gem-unsocket', {slot: 'weapon', index: 0});
  const instance = createGemInstance(state, VAAL_WARCHIEF, {level: 20, quality: 20});
  assert.ok(perform(state, 'gem-socket',
    {slot: 'weapon', index: 0, id: instance.id}).ok);
  assert.deepEqual(vaalSkillProfile(state, instance.id),
    {soulCost: 20, storedUseCapacity: 2, soulPreventionDuration: 9});
  const stats = getStats(state);
  assert.equal(stats.manaCost, 0, 'Vaal cast costs souls, not mana');
  assert.ok(Math.abs(stats.skillMultiplier - 1.54) < 1e-9, '154% weapon damage');
  assert.equal(stats.deploymentCount, 2, 'panel counts base 1 + 1 additional');
  assert.ok(Math.abs(stats.totemPct - .2) < 1e-9,
    'quality 20 = +20% increased totem damage');
  state.running = true;
  state.autoFlask = false;
  state.mana = stats.manaCap;
  state.playerHp = stats.maxHp;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp: 1e9, maxHp: 1e9, damage: 0, interval: 10, monsterMods: []});
  // Exercise each soul state from the same encounter. A normal totem
  // already on the field occupies a slot, so it cannot be used as the
  // starting point for the two-stored-use capacity check.
  const withoutSouls = structuredClone(state);
  for (let i = 0; i < 8; i++) advanceGame(withoutSouls, .25);
  const normal = withoutSouls.deployments.instances.filter(entry => entry.status === 'active');
  assert.equal(normal.length, 1, 'one normal totem without souls');
  assert.equal(normal[0].skillId, 'pob-ancestral-warchief');
  assert.equal(withoutSouls.gemRuntime[instance.id].storedUses, 0);
  assert.equal(withoutSouls.gemRuntime[instance.id].soulPreventionRemaining, 0);
  gainVaalSouls(state, instance.id, 40);
  for (let i = 0; i < 16; i++) advanceGame(state, .25);
  const deployments = state.deployments.instances
    .filter(entry => entry.kind === 'totem' && entry.status === 'active'
      && entry.skillId === VAAL_WARCHIEF);
  assert.equal(deployments.length, 2, 'two stored uses deploy two totems');
  assert.equal(state.gemRuntime[instance.id].storedUses, 0, 'both Vaal uses consumed');
  assert.ok(deployments.every(entry => entry.duration === 6), '6s duration');
  assert.ok(Math.abs(getStats(state).ancestorMeleeMorePct - .32) < 1e-9,
    '32% more melee while alive, strongest only');
  assert.ok(state.gemRuntime[instance.id].soulPreventionRemaining > 0,
    'soul-gain prevention running after cast');
});
