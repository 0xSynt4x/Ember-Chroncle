// Ancestral Warchief / Protector restored from 3.19 and Deadeye Far
// Shot barrage no-spread (user decisions 2026-12-28).
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {ITEM_BASES} from '../src/data/item-base-data.mjs';
import {applyBase} from '../src/items/item-bases.mjs';
import {createGemInstance, isGemAvailable} from '../src/skills/gem-instances.mjs';
import {ANCESTRAL_TOTEMS, ancestorTotemBuffs, ancestorTotemLevel}
  from '../src/skills/ancestral-totems.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {shopEntry, buyGem} from '../src/items/shop.mjs';
import {post319GemVersion} from '../src/data/version-exclusions.mjs';
import {packMultiplier, barragePackShare} from '../src/core/loot-tuning.mjs';
import {makePobMod, pobMod} from '../src/items/pob-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const WARCHIEF = 'pob-ancestral-warchief';
const PROTECTOR = 'pob-ancestral-protector';

function socketSkill(state, id, level = 20) {
  perform(state, 'gem-unsocket', {slot: 'weapon', index: 0});
  const instance = createGemInstance(state, id, {level});
  const result = perform(state, 'gem-socket', {slot: 'weapon', index: 0, id: instance.id});
  assert.ok(result.ok, result.message);
  return instance;
}

function encounter(id, {level = 20, seed = 4243} = {}) {
  const state = createGame('warrior', seed);
  state.level = 100;
  equipGemAttributes(state);
  socketSkill(state, id, level);
  const stats = getStats(state);
  state.running = true;
  state.autoFlask = false;
  state.mana = stats.manaCap;
  state.playerHp = stats.maxHp;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp: 1e9, maxHp: 1e9, damage: 1, interval: 10});
  return state;
}

test('3.19 level tables carry the supplied endpoints', () => {
  assert.deepEqual(
    (({levelRequirement, manaCost, damagePct, buffPct}) =>
      ({levelRequirement, manaCost, damagePct, buffPct}))(ancestorTotemLevel(WARCHIEF, 1)),
    {levelRequirement: 28, manaCost: 8, damagePct: 110, buffPct: 8});
  assert.deepEqual(
    (({levelRequirement, manaCost, damagePct, buffPct}) =>
      ({levelRequirement, manaCost, damagePct, buffPct}))(ancestorTotemLevel(WARCHIEF, 20)),
    {levelRequirement: 70, manaCost: 11, damagePct: 166, buffPct: 18});
  assert.deepEqual(
    (({levelRequirement, manaCost, damagePct, buffPct}) =>
      ({levelRequirement, manaCost, damagePct, buffPct}))(ancestorTotemLevel(PROTECTOR, 1)),
    {levelRequirement: 4, manaCost: 6, damagePct: 90, buffPct: 10});
  assert.deepEqual(
    (({levelRequirement, manaCost, damagePct, buffPct}) =>
      ({levelRequirement, manaCost, damagePct, buffPct}))(ancestorTotemLevel(PROTECTOR, 20)),
    {levelRequirement: 70, manaCost: 10, damagePct: 180, buffPct: 20});
  assert.equal(ANCESTRAL_TOTEMS[WARCHIEF].duration, 12);
  assert.equal(ANCESTRAL_TOTEMS[PROTECTOR].duration, 12);
  assert.equal(ANCESTRAL_TOTEMS[WARCHIEF].attackSpeedFactor, .9);
  assert.equal(ANCESTRAL_TOTEMS[WARCHIEF].placementSpeedPct, .5);
});

test('both totems are selectable and in the shop/drop pools', () => {
  for (const id of [WARCHIEF, PROTECTOR]) {
    assert.ok(isGemAvailable(id), id);
    assert.ok(SKILLS.some(skill => skill.id === id), id + ' in SKILLS (drop pool)');
    assert.equal(post319GemVersion(id), null, id + ' not version-excluded');
    const entry = shopEntry(id);
    assert.ok(entry, id + ' in shop');
    assert.equal(entry.attribute.id, 'red');
  }
  assert.equal(shopEntry(WARCHIEF).unlockLevel, 28);
  assert.equal(shopEntry(PROTECTOR).unlockLevel, 4);
  const state = createGame('warrior', 99);
  state.currency.transmute = 1;
  state.currency.alchemy = 1;
  assert.ok(buyGem(state, PROTECTOR).ok);
  assert.ok(buyGem(state, WARCHIEF).ok);
  assert.equal(Object.values(state.gemInstances)
    .filter(gem => [WARCHIEF, PROTECTOR].includes(gem.definitionId)).length, 2);
});

test('ancestral totems deploy, attack with the weapon and buff while alive', () => {
  for (const [id, buffField, buff, damagePct, manaCost] of [
    [PROTECTOR, 'ancestorAttackSpeedMorePct', .2, 1.8, 10],
    [WARCHIEF, 'ancestorMeleeMorePct', .18, 1.66, 11],
  ]) {
    const state = encounter(id);
    const before = getStats(state);
    assert.equal(before.manaCost, manaCost, id + ' mana');
    assert.equal(before.totemPlacementSpeedPct, .5, id + ' placement speed +50%');
    assert.ok(Math.abs(before.skillMultiplier - damagePct) < 1e-9,
      id + ' weapon damage %');
    assert.equal(before[buffField], 0, id + ' no buff before placement');
    for (let i = 0; i < 40; i++) advanceGame(state, .25);
    const deployments = state.deployments.instances
      .filter(entry => entry.kind === 'totem' && entry.status === 'active');
    assert.equal(deployments.length, 1, id + ' one totem, no recast spam');
    assert.equal(deployments[0].duration, 12, id + ' 12s duration');
    assert.ok(deployments[0].hp > 0, id + ' totem life pool');
    assert.ok(state.enemy.hp < 1e9, id + ' totem pulses hit the enemy');
    const after = getStats(state);
    assert.ok(Math.abs(after[buffField] - buff) < 1e-9, id + ' buff while alive');
    if (id === WARCHIEF)
      assert.ok(Math.abs(deployments[0].interval - before.interval / .9) < 1e-9,
        'warchief attacks at 90% base speed');
  }
});

test('ancestor buffs do not stack with themselves; Tukohama doubles effect', () => {
  const state = {
    gemInstances: {
      a: {id: 'a', definitionId: WARCHIEF, level: 20},
      b: {id: 'b', definitionId: WARCHIEF, level: 10},
      c: {id: 'c', definitionId: PROTECTOR, level: 20},
    },
    deployments: {instances: ['a', 'b', 'c'].map(sourceId =>
      ({kind: 'totem', status: 'active', sourceId}))},
  };
  assert.deepEqual(ancestorTotemBuffs(state), {meleeMorePct: .18, attackSpeedMorePct: .2});
  assert.deepEqual(ancestorTotemBuffs(state, 1), {meleeMorePct: .36, attackSpeedMorePct: .4});
});

test("Tukohama, War's Herald doubles the buff and leeches totem damage", () => {
  const plain = encounter(PROTECTOR);
  const tukohama = encounter(PROTECTOR);
  tukohama.ascendancy = 'chieftain';
  tukohama.ascAllocated = [53095]; // Tukohama, War's Herald
  assert.equal(getStats(tukohama).totemDamageLeechPct, .02);
  assert.equal(getStats(tukohama).lifeLeech, getStats(plain).lifeLeech,
    'leech settles on totem damage, not as player life leech');
  for (const state of [plain, tukohama]) {
    state.playerHp = 100;
    for (let i = 0; i < 20; i++) advanceGame(state, .25);
  }
  assert.ok(Math.abs(getStats(tukohama).ancestorAttackSpeedMorePct - .4) < 1e-9,
    'buff effect +100%');
  assert.ok(tukohama.playerHp > plain.playerHp,
    'totem damage leeches life to the player');
});

test('barrage no-spread: extra projectiles leave the pack multiplier for the leader', () => {
  const stats = {additionalProjectiles: 2, additionalArrows: 1, areaOfEffectPct: .4};
  assert.equal(barragePackShare(stats), 0, 'no flag, no share');
  assert.ok(Math.abs(packMultiplier(stats, {}) - (1 + .2 + .75)) < 1e-9);
  const noSpread = {...stats, barrageNoSpreadActive: true};
  assert.ok(Math.abs(barragePackShare(noSpread) - .75) < 1e-9);
  assert.ok(Math.abs(packMultiplier(noSpread, {}) - 1.2) < 1e-9,
    'only the area share still spreads');
});

function barrageEncounter(withFarShot) {
  const state = createGame('ranger', 777);
  state.level = 100;
  equipGemAttributes(state);
  // +1 additional projectile from a warlord weapon affix.
  const base = ITEM_BASES.find(row => row.english === 'Crude Bow');
  const bow = generateItem(state, 100, 'normal', 'weapon', base.weaponType);
  applyBase(bow, base, () => 0);
  bow.rarity = 'rare';
  bow.influences = ['warlord'];
  const affix = makePobMod(bow, 'AdditionalProjectileWeaponInfluence1_', () => 0);
  assert.ok(affix);
  bow[pobMod(affix.id).side].push(affix);
  state.equipment.weapon = bow;
  socketSkill(state, 'pob-barrage', 20);
  if (withFarShot) {
    state.ascendancy = 'deadeye';
    state.ascAllocated = [45313]; // Far Shot
  }
  const stats = getStats(state);
  assert.equal(stats.additionalProjectiles, 1);
  assert.equal(Boolean(stats.barrageNoSpreadActive), withFarShot);
  state.running = true;
  state.autoFlask = false;
  state.mana = stats.manaCap;
  state.playerHp = stats.maxHp;
  advanceGame(state, .25);
  // Rare leader + minion pool, both effectively unkillable here.
  Object.assign(state.enemy, {hp: 1e9, maxHp: 1e9, damage: 1, interval: 10,
    rarity: 'rare', isBoss: false});
  state.enemy.pack = {size: 7, alive: 7, memberHp: 1e6, minionHp: 6e6,
    minionMaxHp: 6e6, leaderAlive: true, phase: 'leader', lastHp: 1e9,
    looted: 0, minionsLooted: 0, summary: {equip: 0, currency: 0}};
  state.enemy.packSize = 7;
  for (let i = 0; i < 20; i++) advanceGame(state, .25);
  return state;
}

test('Far Shot barrage arrows all hit the leader and do not spread to the pack', () => {
  const spread = barrageEncounter(false);
  const noSpread = barrageEncounter(true);
  assert.ok(spread.enemy.pack.minionHp < 6e6,
    'without Far Shot the extra arrow spreads to minions');
  assert.equal(noSpread.enemy.pack.minionHp, 6e6,
    'with Far Shot no barrage damage spreads to minions');
  const leaderDrop = state => 1e9 - state.enemy.hp;
  assert.ok(leaderDrop(noSpread) > leaderDrop(spread) * 1.15,
    'leader takes the converted share as extra hits (on top of Far Shot more)');
});

test('Barrage Support also counts as a barrage for no-spread', () => {
  const state = createGame('ranger', 778);
  state.level = 100;
  equipGemAttributes(state);
  state.ascendancy = 'deadeye';
  state.ascAllocated = [45313];
  assert.ok(!getStats(state).barrageNoSpreadActive, 'plain Split Arrow spreads');
  const support = createGemInstance(state, 'pob-support-barrage', {level: 20});
  const result = perform(state, 'gem-socket',
    {slot: 'weapon', index: 1, id: support.id});
  assert.ok(result.ok, result.message);
  assert.ok(getStats(state).barrageNoSpreadActive,
    'barrage-supported skill has no spread');
});
