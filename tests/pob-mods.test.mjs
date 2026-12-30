import assert from 'node:assert/strict';
import test from 'node:test';
import {ITEM_BASES, UNIQUE_BASES} from '../src/data/item-base-data.mjs';
import {applyBase} from '../src/items/item-bases.mjs';
import {advanceGame, createGame, deserializeGame, generateItem, getStats, perform, serializeGame, wearRequirements} from '../src/core/engine.mjs';
import {enemyDefense, incoming} from '../src/combat/defense.mjs';
import {fillCharges} from '../src/combat/charges.mjs';
import {drinkManaFlask, tickManaFlask} from '../src/combat/mana-flask.mjs';
import {takeHit} from '../src/combat/survival.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {POB_BASE_TAG_IDS, POB_UNIQUE_BASE_TAG_IDS, POB_BASE_TAGS, POB_MOD_ROWS, POB_VEILED_ROWS, POB_WEIGHT_TABLES} from '../src/data/pob-mod-data.mjs';
import {
  itemSupportGems, makePobMod, pobMod, pobModsForItem, pobModStats, pobModText, pobSpecialModsForItem,
  rerollPobMod, rollPobMod, stepPobMod, validatePobMod,
} from '../src/items/pob-mods.mjs';
import {POST_319_EXPLICIT_MOD_IDS, EXPLICIT_319_WEIGHT_OVERRIDES,
  EXPLICIT_319_RESIST_WEAPON_GROUPS, POST_319_VEILED_MOD_IDS} from '../src/data/version-exclusions.mjs';
import {RESTORED_319_VEILED_ROWS, RESTORED_319_VEILED_WEIGHTS} from '../src/data/bench-319-restored.mjs';
import {EXPLICIT_319_OVERRIDES, EXPLICIT_319_SEALED, VEILED_319_OVERRIDES,
  VEILED_319_SEALED} from '../src/data/mod-319-overrides.mjs';

const low = () => 0;
const high = () => 1 - Number.EPSILON;
const READY_ACTION_TIMER = 10_000;
function item(english, level = 100, influences = []) {
  const base = ITEM_BASES.find(row => row.english === english);
  assert.ok(base, english);
  return {baseId:base.id, level, influences, slot:base.slot === 'ring' ? 'ring1' : base.slot};
}

function equip(s, english, ids, influences = []) {
  const {baseId,slot} = item(english);
  const base = ITEM_BASES.find(row => row.id === baseId);
  const gear = generateItem(s, 100, 'normal', slot, base.weaponType);
  applyBase(gear, base, low);
  gear.rarity = 'rare';
  if (influences.length) gear.influences = influences;
  for (const id of ids) {
    const affix = makePobMod(gear, id, low);
    assert.ok(affix, `${english} ${id}`);
    gear[pobMod(id).side].push(affix);
  }
  if (slot === 'weapon' && s.equipment.weapon?.sockets) {
    gear.sockets = structuredClone(s.equipment.weapon.sockets);
  }
  s.equipment[slot] = gear;
  return gear;
}

const near = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-8, `${value} ≠ ${expected}`);
const reload = s => deserializeGame(serializeGame(s));

function socketActiveGem(s, definitionId, level = 20) {
  const weapon = s.equipment.weapon;
  assert.ok(weapon, 'an equipped weapon is required for the active gem');
  weapon.sockets = socketLayoutWithMainLink(['白']);
  const instance = createGemInstance(s, definitionId, {level});
  const result = perform(s, 'gem-socket', {slot:'weapon', index:0, id:instance.id});
  assert.ok(result.ok, result.message);
  return instance;
}

function stateWithActiveGem(s, definitionId) {
  const state = structuredClone(s);
  const instance = socketActiveGem(state, definitionId);
  return {state, instance};
}

function readyActiveGem(s) {
  const active = equippedGemGroups(s).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, 'an equipped active gem instance is required');
  gemRuntimeFor(s, active.instance.id).actionTimer = READY_ACTION_TIMER;
  return active.instance;
}

function setElapsed(s, elapsed) {
  s.elapsed = elapsed;
  s.deployments.elapsed = elapsed;
}

test('传奇专属基底共用 PoB 标签表，普通及特殊装备池仅开放普通基底', () => {
  assert.equal(POB_BASE_TAG_IDS.length, ITEM_BASES.length);
  assert.equal(POB_UNIQUE_BASE_TAG_IDS.length, UNIQUE_BASES.length);
  for (const [index,base] of UNIQUE_BASES.entries()) {
    const tagSet = POB_BASE_TAGS[POB_UNIQUE_BASE_TAG_IDS[index]];
    assert.ok(tagSet?.tags.includes('default'), base.english);
    const target = {baseId:base.id, level:100};
    assert.deepEqual(pobModsForItem(target), [], base.english);
    for (const source of ['bench','essence','veiled']) {
      assert.deepEqual(pobSpecialModsForItem(target, source), [], `${base.english} ${source}`);
    }
  }
});

test('手套稀有率前后缀不同组可同现，高阶不上手套', () => {
  const gloves = item('Bronze Gauntlets');
  const pool = pobModsForItem(gloves);
  const ids = pool.filter(def => def.group.startsWith('ItemFoundRarityIncrease'))
    .map(def => def.id).sort();
  assert.deepEqual(ids, [
    'ItemFoundRarityIncrease1', 'ItemFoundRarityIncrease2',
    'ItemFoundRarityIncreasePrefix1', 'ItemFoundRarityIncreasePrefix2',
  ]);
  assert.notEqual(pobMod('ItemFoundRarityIncreasePrefix2').group,
    pobMod('ItemFoundRarityIncrease2').group);
  const used = new Set([pobMod('ItemFoundRarityIncreasePrefix2').group]);
  assert.ok(pobModsForItem(gloves, 'suffixes', used)
    .some(def => def.id === 'ItemFoundRarityIncrease2'));
});

test('局部需求降低只影响本件装备的属性，穿戴仍需满足词缀等级', () => {
  const s = createGame('warrior', 322);
  s.level = 27;
  const gloves = generateItem(s, 36, 'normal', 'gloves');
  applyBase(gloves, ITEM_BASES.find(base => base.english === 'Bronze Gauntlets'), low);
  s.inventory.push(gloves);
  const wear = () => perform(s, 'equip', {id:gloves.id});
  const ordinary = wearRequirements(s, gloves);
  assert.equal(ordinary.available.strength, 32);
  assert.equal(ordinary.required.strength, 36);
  assert.equal(ordinary.missing.strength, 4);
  assert.equal(wear().ok, false);
  gloves.rarity = 'magic';
  gloves.suffixes.push(makePobMod(gloves, 'ReducedLocalAttributeRequirements1', low));
  const reduced = wearRequirements(s, gloves);
  assert.equal(reduced.required.strength, 29);
  assert.equal(reduced.required.level, 28);
  assert.equal(reduced.missing.level, 1);
  assert.equal(wear().ok, false);
  s.level = 28;
  assert.ok(wear().ok);
  const loaded = reload(s);
  assert.equal(loaded.equipment.gloves.id, gloves.id);
  assert.equal(getStats(loaded).strength, 32);
  const shield = generateItem(loaded, 36, 'normal', 'offhand');
  applyBase(shield, ITEM_BASES.find(base => base.english === 'Rawhide Tower Shield'), low);
  assert.equal(wearRequirements(loaded, shield).missing.strength, 1);
});

test('护盾提前充能缩短受击后的等待时间，读档后逐帧恢复速率相同', () => {
  const s = createGame('witch', 322);
  s.level = 100;
  equip(s, 'Twig Spirit Shield', ['FasterStartEnergyShieldRecharge1']);
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e6, maxHp:1e6, interval:10});
  const stats = getStats(s);
  assert.ok(stats.barrierMax > 0);
  s.barrier = stats.barrierMax;
  takeHit(s, stats, s.barrier);
  const fast = reload(s);
  const normal = reload(s);
  normal.equipment.offhand.suffixes = [];
  const control = getStats(normal);
  near(stats.chargeDelay, 2 / 1.27);
  near(control.chargeDelay, 2);
  near(stats.chargeRate, control.chargeRate);
  for (const state of [normal, fast]) {
    advanceGame(state, 1.5);
    assert.equal(state.barrier, 0);
    advanceGame(state, .25);
  }
  near(fast.barrier, stats.chargeRate * .25);
  assert.equal(normal.barrier, 0);
  advanceGame(fast, .25);
  advanceGame(normal, .25);
  near(fast.barrier, stats.chargeRate * .5);
  near(normal.barrier, stats.chargeRate * .25);
});

test('相同种子击杀同一敌人，稀有度词缀提升背包掉落品质，数量大体相同', () => {
  const s = createGame('witch', 322);
  s.level = 100;
  equip(s, 'Iron Hat', ['ItemFoundRarityIncrease1','ItemFoundRarityIncreasePrefix1']);
  // Observe raw drops: quality/tier auto-sell would salvage most of them.

  s.running = true;
  s.kills = 19;
  advanceGame(s, .25);
  s.enemy.hp = 1;
  readyActiveGem(s);
  const boosted = reload(s);
  const plain = reload(s);
  plain.equipment.helmet.prefixes = [];
  plain.equipment.helmet.suffixes = [];
  near(getStats(boosted).itemRarity, .14);
  assert.equal(getStats(plain).itemRarity, 0);
  // Drop quantity is rolled per kill (no guaranteed single drop), so compare
  // the rarity distribution over fixed seeds: IIR shifts magic towards rare
  // while total quantity stays within noise.
  const score = {normal:0, magic:1, rare:2, unique:3};
  const tally = state => {
    let drops = 0, rares = 0, total = 0, items = 0;
    for (let seed = 1; seed <= 256; seed++) {
      const trial = structuredClone(state);
      trial.seed = seed;
      advanceGame(trial, .25);
      assert.equal(trial.kills, 20);
      drops += trial.lootStats.drops;
      for (const item of trial.inventory) {
        items++;
        total += score[item.rarity];
        if (item.rarity === 'rare' || item.rarity === 'unique') rares++;
      }
    }
    return {drops, rares, mean: total / items};
  };
  const before = tally(plain), after = tally(boosted);
  assert.ok(Math.abs(after.drops - before.drops) <= before.drops * .05,
    `quantity ${before.drops} -> ${after.drops}`);
  assert.ok(after.mean > before.mean, `mean rarity ${before.mean} -> ${after.mean}`);
  assert.ok(after.rares > before.rares, `rare+ ${before.rares} -> ${after.rares}`);
});

test('偷取可按百分之一百分点重骰，生命回复按十分位，存档拒绝额外小数', () => {
  const ring = item('Iron Ring');
  const leech = 'LifeLeechPermyriadSuffix1';
  assert.deepEqual(pobMod(leech).ranges, [{min:0.2,max:0.4,step:0.01}]);
  const affix = makePobMod(ring, leech, () => 1.5 / 21);
  assert.deepEqual(affix.values, [0.21]);
  assert.equal(pobModStats(affix).global.attackPhysicalLifeLeech, 0.21 / 100);
  assert.match(pobModText(affix), /0\.21%/);
  assert.ok(validatePobMod(ring, 'suffixes', JSON.parse(JSON.stringify(affix))));
  assert.throws(() => validatePobMod(ring, 'suffixes', {...affix,values:[0.211],value:0.211 / 100}), /精度/);
  assert.deepEqual(pobMod('LifeRegeneration1').ranges, [{min:1,max:2,step:0.1}]);
  assert.deepEqual(pobMod('LifeRegeneration2').ranges, [{min:2.1,max:8,step:0.1}]);
});

test('按源顺序匹配首个权重和乘数，首个零权重阻止后续命中', () => {
  const weight = (english, id) => pobModsForItem(item(english)).find(def => def.id === id)?.weight ?? 0;
  assert.equal(weight('Glass Shank', 'SpellDamageOnWeapon1'), 0);
  assert.equal(weight('Driftwood Wand', 'SpellDamageOnWeapon1'), 1500);
  assert.equal(weight('Glass Shank', 'LocalAddedPhysicalDamage1'), 1000); // 3.19 one_hand_weapon weight
  assert.equal(weight('Driftwood Wand', 'LocalAddedPhysicalDamage1'), 1000); // 3.19 multiplier: has_attack/has_caster first-match, default 100
  assert.equal(weight('Rusted Hatchet', 'IncreasedLife0'), 0);
  assert.equal(weight('Plate Vest', 'IncreasedLife0'), 1000);
  assert.equal(weight('Rusted Hatchet', 'Strength1'), 1000); // 3.19 attribute weight
  assert.equal(weight('Plate Vest', 'Strength1'), 1000);
  const ring = item('Iron Ring', 1);
  const pool = pobModsForItem(ring, 'suffixes');
  const total = pool.reduce((sum, def) => sum + def.weight, 0);
  let left = 0;
  for (const def of pool) {
    const middle = (left + def.weight / 2) / total;
    assert.equal(rollPobMod(ring, 'suffixes', () => middle).id, def.id);
    left += def.weight;
  }
  assert.equal(rollPobMod(ring, 'suffixes', low, new Set(pool.map(def => def.group))), null);
});

test('普通属性词缀的生成阶级与PoB源行等级一致', () => {
  const target = item('Iron Ring');
  const baseIndex = ITEM_BASES.findIndex(base => base.id === target.baseId);
  const tags = new Set(POB_BASE_TAGS[POB_BASE_TAG_IDS[baseIndex]].tags);
  const spawnable = new Set(sourceWeights(POB_MOD_ROWS, tags, target.level).map(([id]) => id));
  const sourceRows = POB_MOD_ROWS.filter(row => row[5] === 'Strength' && spawnable.has(row[0]));
  const sourceSeries = new Map();
  for (const row of sourceRows) {
    const key = JSON.stringify([row[1], row[10]]);
    if (!sourceSeries.has(key)) sourceSeries.set(key, []);
    sourceSeries.get(key).push(row);
  }

  const expected = new Map();
  for (const rows of sourceSeries.values()) {
    rows.sort((a,b) => b[4] - a[4] || a[0].localeCompare(b[0]));
    let tier = 0;
    let previousLevel;
    for (const row of rows) {
      if (row[4] !== previousLevel) tier++;
      expected.set(row[0], [row[4], tier]);
      previousLevel = row[4];
    }
  }

  const actual = new Map(pobModsForItem(target).filter(def => def.group === 'Strength')
    .map(def => [def.id, [def.level, def.tier]]));
  assert.ok(expected.size > 1);
  assert.deepEqual([...actual].sort(([a],[b]) => a.localeCompare(b)),
    [...expected].sort(([a],[b]) => a.localeCompare(b)));
});

test('百分数显示消除二进制浮点尾数，原始词缀仍按源表取整', () => {
  const mod = makePobMod(item('Iron Ring'),'FireDamagePercent2',low);
  assert.equal(pobModText({...mod,values:[14.3]}),'火焰伤害提高 14.3%');
  assert.equal(pobModText(mod),'火焰伤害提高 8%'); // 3.19 FireDamagePercent2 low roll
});

test('同一生命词缀按基底排阶，物等限制获取与升阶，跨来源按原组排斥', () => {
  const ring = item('Iron Ring', 44);
  const vest = item('Plate Vest', 86);
  const life = makePobMod(ring, 'IncreasedLife7', high);
  assert.equal(life.tier, 1);
  assert.equal(life.value, 79); // 3.19 ring life top tier 70-79
  assert.equal(makePobMod(vest, life.id, low).tier, 6);
  assert.equal(makePobMod(vest, 'IncreasedLife12', high).value, 129); // 3.19 Prime 120-129
  assert.equal(makePobMod(item('Iron Ring', 43), life.id, low), null);
  assert.equal(makePobMod(item('Iron Ring'), 'IncreasedLife8', high), null);
  const lower = stepPobMod(ring, life, 1, low);
  assert.deepEqual([lower.id,lower.tier,lower.value], ['IncreasedLife6',2,60]);
  assert.deepEqual(stepPobMod(ring, lower, -1, high), life);
  assert.equal(stepPobMod(item('Iron Ring', 43), lower, -1, low).id, lower.id);
  const used = new Set([life.group]);
  assert.ok(pobModsForItem(vest, 'prefixes', used).some(def => def.group === 'LocalBaseArmourAndLife'));
  assert.ok(!pobModsForItem(vest, 'prefixes', used).some(def => def.group === life.group));
  assert.ok(!pobSpecialModsForItem(ring, 'bench', 'prefixes', used).some(def => def.id === 'bench:1'));
  assert.throws(() => validatePobMod(vest, 'prefixes', life), /阶级/);
  assert.throws(() => validatePobMod(ring, 'suffixes', life), /词缀/);
  assert.throws(() => validatePobMod(ring, 'prefixes', {...life,modifierGroups:['life']}), /词缀组/);
});

test('复合前缀区分本地防御与全域生命，武器物理和命中各自独立', () => {
  const vest = item('Plate Vest');
  const hybrid = makePobMod(vest, 'LocalBaseArmourAndLife4', low);
  assert.deepEqual(pobModStats(hybrid), {local:{armor:hybrid.values[0]},global:{maxHp:hybrid.values[1]}});
  const axe = item('Rusted Hatchet');
  const weapon = makePobMod(axe, 'LocalIncreasedPhysicalDamagePercentAndAccuracyRating1', low);
  assert.deepEqual(pobModStats(weapon), {local:{physicalPct:0.15,accuracy:16},global:{}});
  assert.deepEqual(pobModStats(makePobMod(axe, 'LocalAddedPhysicalDamage1', high)),
    {local:{attackMin:1,attackMax:3},global:{}});
  const wand = item('Driftwood Wand');
  assert.deepEqual(pobModStats(makePobMod(wand, 'SpellAddedFireDamage1', low)),
    {local:{},global:{spellFireMin:1,spellFireMax:3}});
});

test('六势力按基底标签解锁，移除势力或篡改来源拒绝读取', () => {
  const cases = {
    crusader:'GlobalEnergyShieldPercentInfluence1', redeemer:'IncreasedAccuracyPercentInfluence1',
    warlord:'GlobalArmourPercentInfluence1', hunter:'LifeGainPerTargetInfluence1',
    shaper:'CriticalStrikeChanceUber3_', elder:'CriticalStrikeMultiplierUber3',
  };
  const ordinary = item('Iron Ring');
  for (const [influence,id] of Object.entries(cases)) {
    const ring = item('Iron Ring', 100, [influence]);
    const def = pobModsForItem(ring).find(entry => entry.id === id);
    assert.equal(def.influence, influence);
    assert.equal(makePobMod(ordinary, id, high), null);
    const affix = makePobMod(ring, id, high);
    assert.equal(affix.influence, influence);
    assert.ok(validatePobMod(ring, def.side, affix));
    assert.throws(() => validatePobMod(ordinary, def.side, affix), /势力/);
    assert.throws(() => validatePobMod(ring, def.side, {...affix,influence:undefined}), /词缀/);
  }
  const dual = item('Iron Ring', 100, ['hunter','crusader']);
  const influences = new Set(pobModsForItem(dual).map(def => def.influence).filter(Boolean));
  assert.deepEqual(influences, new Set(['crusader','hunter']));
});

test('精华可指定自然权重为零的词缀，隐匿与工艺只按各自来源、物等和基底获取', () => {
  const ring = item('Iron Ring');
  for (const [source,id] of [
    ['essence','essence:0:1:ColdDamagePercentEssence1'], ['bench','bench:1'],
    ['veiled','veiled:JunMasterVeiledStrengthAndDexterity'],
  ]) {
    const def = pobSpecialModsForItem(ring, source).find(row => row.id === id);
    assert.equal(def.source, source);
    assert.ok(!pobModsForItem(ring).some(row => row.id === id));
    if (def.level > 1) assert.equal(makePobMod(item('Iron Ring', def.level - 1), id, high), null);
    const rolled = rerollPobMod(ring, makePobMod(ring, id, low), high);
    assert.ok(validatePobMod(ring, def.side, rolled));
    assert.deepEqual(rolled.values, def.ranges.map(range => range.max));
    assert.throws(() => validatePobMod(ring, def.side, {...rolled,artisan:undefined,crafted:undefined}), /词缀/);
    if (source === 'essence') {
      assert.equal(def.essenceName, 'Whispering Essence of Hatred');
      assert.equal(makePobMod(ring, def.sourceId, low), null);
      assert.equal(makePobMod(item('Rusted Hatchet'), id, high), null);
    }
  }
  const partial = pobSpecialModsForItem(item('Rusted Hatchet'), 'veiled').find(def => def.partial);
  const rolled = makePobMod(item('Rusted Hatchet'), partial.id, low);
  assert.match(pobModText(rolled), /未结算/);
  // Unrevealed veiled mods are inert until unveiled (3.19 unveil rules).
  assert.deepEqual(pobModStats(rolled), {local:{},global:{}});
  rolled.unveiled = true;
  assert.notDeepEqual(pobModStats(rolled), {local:{},global:{}});
});

function sourceWeights(rows, tags, level, prefix = '') {
  const expected = [];
  for (const [id,,,,rowRequired,rowGroup,weightId,multiplierId] of rows) {
    // 3.19 pool rules: post-3.19 forms are excluded from rolling pools
    // and PoB v2.21.1 lines/level/group/weights replace the source rows
    // (tools/align-mods-319.mjs).
    if (prefix === '' && (POST_319_EXPLICIT_MOD_IDS.has(id) ||
        EXPLICIT_319_SEALED.includes(id))) continue;
    if (prefix === 'veiled:' && (POST_319_VEILED_MOD_IDS.has(id) ||
        VEILED_319_SEALED.includes(id))) continue;
    const override = prefix === '' ? EXPLICIT_319_OVERRIDES[id]
      : VEILED_319_OVERRIDES[id];
    const required = override?.level ?? rowRequired;
    const group = override?.group || rowGroup;
    let weights = override?.weights || POB_WEIGHT_TABLES[weightId];
    if (prefix === '' && EXPLICIT_319_WEIGHT_OVERRIDES[id])
      weights = EXPLICIT_319_WEIGHT_OVERRIDES[id];
    else if (prefix === '' && EXPLICIT_319_RESIST_WEAPON_GROUPS[group] &&
        !weights.some(([tag]) => tag === 'weapon'))
      weights = [['weapon', EXPLICIT_319_RESIST_WEAPON_GROUPS[group]], ...weights];
    else if (prefix === 'veiled:' && !override?.weights &&
        RESTORED_319_VEILED_WEIGHTS[id])
      weights = RESTORED_319_VEILED_WEIGHTS[id];
    const first = weights.find(([tag]) => tags.has(tag));
    // 3.19 multipliers win wholesale (580 explicit rows, 2026-12-31).
    const multiplier = (override?.multipliers ?? POB_WEIGHT_TABLES[multiplierId])
      .find(([tag]) => tags.has(tag));
    const weight = (first?.[1] ?? 0) * (multiplier?.[1] ?? 100) / 100;
    if (required <= level && weight > 0) expected.push([prefix + id, weight]);
  }
  return expected;
}

test('全部基底的普通、六势力与隐匿权重符合源表首匹配，各来源上下界均可读回', t => {
  const pools = new Map();
  const visited = new Set();
  const coverage = {};
  const allInfluences = ['crusader','warlord','redeemer','hunter','shaper','elder'];
  for (const [index,base] of ITEM_BASES.entries()) {
    const target = {baseId:base.id,level:100};
    const tagId = POB_BASE_TAG_IDS[index];
    const {tags, influenceTags} = POB_BASE_TAGS[tagId];
    if (!pools.has(tagId)) {
      pools.set(tagId, sourceWeights(POB_MOD_ROWS, new Set(tags), target.level));
      const veiled = pobSpecialModsForItem(target, 'veiled');
      assert.deepEqual(veiled.map(def => [def.id,def.weight]),
        sourceWeights([...POB_VEILED_ROWS, ...RESTORED_319_VEILED_ROWS], new Set(tags), target.level, 'veiled:'), base.english);
      for (const influence of allInfluences) {
        const pool = pobModsForItem({...target, influences:[influence]});
        const expected = sourceWeights(POB_MOD_ROWS, new Set([...tags, influenceTags[influence]]), target.level);
        assert.deepEqual(pool.map(def => [def.id,def.weight]), expected, `${base.english} ${influence}`);
      }
    }
    const natural = pobModsForItem(target);
    assert.deepEqual(natural.map(def => [def.id,def.weight]), pools.get(tagId), base.english);
    target.influences = allInfluences;
    const candidates = [...pobModsForItem(target),
      ...['essence','bench','veiled'].flatMap(source => pobSpecialModsForItem(target, source))];
    for (const def of candidates) {
      if (visited.has(def.id)) continue;
      visited.add(def.id);
      const source = def.influence || def.source;
      const counts = coverage[source] ??= {full:0, partial:0, text:0};
      counts[def.mapped ? 'full' : def.partial ? 'partial' : 'text']++;
      for (const [rng,end] of [[low,'min'],[high,'max']]) {
        const affix = makePobMod(target, def.id, rng);
        assert.deepEqual(affix.values, def.ranges.map(range => range[end]), def.id);
        assert.ok(validatePobMod(target, def.side, JSON.parse(JSON.stringify(affix))));
        const text = pobModText(affix);
        assert.ok(text && !/undefined|NaN/.test(text), def.id);
        if (source === 'explicit' && def.mapped) assert.doesNotMatch(text, /[a-zA-Z#]/, def.id);
        assert.equal(text.includes('未结算'), !def.mapped, def.id);
        if (def.source === 'veiled') affix.unveiled = true; // unrevealed mods are inert
        const stats = Object.values(pobModStats(affix)).flatMap(group => Object.values(group));
        assert.ok(stats.every(Number.isFinite), def.id);
        assert.equal(stats.length > 0, def.mapped || def.partial, def.id);
      }
    }
  }
  assert.equal(visited.size, 4127); // sealed forms leave; 27 signature veiled slot-weight rows enter
  for (const [source, counts] of Object.entries(coverage)) {
    t.diagnostic(`${source} 完整 ${counts.full}，部分 ${counts.partial}，仅文本 ${counts.text}`);
  }
  assert.deepEqual(coverage.explicit, {full:1139,partial:0,text:0}); // sealed post-3.19 forms leave the pool
  assert.ok(coverage.bench.full >= 585);
  assert.ok(coverage.essence.full >= 570);
  assert.ok(coverage.veiled.full >= 100);
  assert.ok(allInfluences.reduce((sum, source) => sum + coverage[source].full, 0) >= 924);
});

test('装备辅助按原词缀授予固定等级，升华与重骰保留独立可变行，存档拒绝伪造等级', () => {
  const s = createGame('ranger', 643);
  s.level = 100;
  assert.deepEqual(itemSupportGems(null), []);
  for (const [base,source,id,gem,level] of [
    ['Iron Gauntlets','elder','IncreasedAttackSpeedUber1','haste',16],
    ['Iron Gauntlets','elder','IncreasedAttackSpeedUber3','haste',20],
    ['Iron Gauntlets','elder','IncreasedAttackSpeedUberMaven','haste',25],
    ['Iron Gauntlets','shaper','TrapDamageUber3','mechanic-rune-trap',22],
    ['Iron Hat','shaper','MineDamageUberMaven','mechanic-rune-mine',25],
  ]) {
    const gear = equip(s,base,[id],[source]);
    const affix = gear.suffixes[0];
    const grant = {id:gem,level,source:pobMod(id).name};
    // Trap/mine supports were restored with the trap/mine systems
    // (2026-12-27), so their item grants resolve like any other support.
    const expectedGrants = [grant];
    assert.deepEqual(itemSupportGems(gear),expectedGrants);
    const rolled = rerollPobMod(gear,affix,high);
    assert.equal(rolled.values[0],level);
    assert.ok(rolled.values[1] > affix.values[1]);
    if (expectedGrants.length) assert.ok(pobModText(rolled).includes(`${level} 级`));
    if (gem === 'haste') assert.deepEqual(pobModStats(rolled).global,{attackSpeed:rolled.values[1] / 100});
    gear.suffixes[0] = rolled;
    assert.deepEqual(itemSupportGems(reload(s).equipment[gear.slot]),expectedGrants);
    rolled.values[0]++;
    assert.throws(() => reload(s),/词缀/);
    rolled.values[0]--;
  }
});

test('六种充能球触发区分击杀与暴击，升华额外延长对应球的持续时间', () => {
  for (const [base,source,id,key,chance] of [
    ['Rusted Hatchet','redeemer','EnduranceChargeOnKillInfluence2','enduranceChargeOnKill',.07],
    ['Rusted Hatchet','redeemer','FrenzyChargeOnKillInfluence2','frenzyChargeOnKill',.07],
    ['Driftwood Sceptre','redeemer','PowerChargeOnKillInfluence2','powerChargeOnKill',.07],
    ['Rusted Hatchet','shaper','GainEnduranceChargeOnCritUber1','enduranceChargeOnCrit',.05],
    ['Crude Bow','shaper','CriticalMultiplierSupportedTwoHandedUber2','powerChargeOnCrit',.09],
    ['Serrated Arrow Quiver','bench','bench:551','frenzyChargeOnCrit',.05],
    ['Serrated Arrow Quiver','veiled','veiled:JunMasterVeiledCriticalChanceAndGainFrenzyChargeOnCriticalStrikePercent','frenzyChargeOnCrit',.06],
  ]) {
    const target = item(base,100,['bench','veiled'].includes(source) ? [] : [source]);
    const affix = makePobMod(target,id,low);
    if (source === 'veiled') affix.unveiled = true; // unrevealed mods are inert
    const stats = pobModStats(affix).global;
    assert.deepEqual(Object.keys(stats).filter(k => /ChargeOn/.test(k)),[key]);
    assert.equal(stats[key],chance,id);
    assert.ok(validatePobMod(target,pobMod(id).side,affix));
  }
  const target = item('Rusted Hatchet',100,['redeemer']);
  const elevated = makePobMod(target,'EnduranceChargeOnKillInfluenceMaven',high);
  assert.deepEqual(pobModStats(elevated).global,{enduranceChargeOnKill:.1,enduranceChargeDurationPct:.5});
});

test('PoB 的两条格挡随机获球词缀映射为必定成功的单次随机球事件',()=>{
  for(const [id,influence] of [
    ['GainRandomChargeOnBlockInfluence1','hunter'],
    ['GainRandomChargeOnBlockUber1__','shaper'],
  ]){
    const target=item('Painted Tower Shield',100,[influence]);
    const affix=makePobMod(target,id,low);
    assert.ok(affix,id);
    const definition=pobMod(id);
    assert.equal(definition.mapped,true,id);
    assert.deepEqual(pobModStats(affix).global,{randomChargeOnBlockChance:1},id);
    assert.equal(pobModText(affix),'格挡时随机获得一种球',id);
  }
});

test('药剂期间的势力、精华和工艺效果只生效一次，两种药剂都结束时全部撤销', () => {
  const s = createGame('ranger', 173);
  s.level = 100;
  equip(s,'Crude Bow',[]);
  equip(s,'Iron Gauntlets',['bench:629']);
  equip(s,'Rustic Sash',[
    'BeltFlaskManaRecoveryRate1_', 'AttackSpeedDuringFlaskEffectUber1',
    'ProjectileAttackDamageDuringFlaskEffectUber1_', 'essence:20:8:ElementalPenetrationDuringFlaskEffectEssence1',
  ],['elder']);
  const before = getStats(s);
  assert.equal(before.anyFlaskActive,false);
  const check = stats => {
    assert.equal(stats.anyFlaskActive,true);
    near(stats.attackSpeed - before.attackSpeed,.08);
    near(stats.attackPct - before.attackPct,.2);
    near(stats.damagePct - before.damagePct,.19 + .2);
    near(stats.elementalPenetration - before.elementalPenetration,.05);
  };
  s.flaskHealing = 1;
  check(getStats(s));
  s.mana = 0;
  assert.ok(drinkManaFlask(s,getStats(s)));
  check(getStats(s));
  s.flaskHealing = 0;
  const loaded = reload(s);
  check(getStats(loaded));
  tickManaFlask(loaded,getStats(loaded),loaded.manaFlask.remaining);
  const expired = getStats(loaded);
  for (const key of ['anyFlaskActive','attackSpeed','attackPct','damagePct','elementalPenetration']) {
    assert.equal(expired[key],before[key],key);
  }
});

test('升华恢复在四秒无击杀时生效，格挡护甲、晕眩双倍伤害独立计时', () => {
  const s = createGame('scion', 191);
  s.level = 100;
  setElapsed(s, 10);
  equip(s,'Rusted Hatchet',[]);
  equip(s,'Plate Vest',['MaximumManaOnKillPercentUberMaven_'],['shaper']);
  equip(s,'Splintered Tower Shield',['GainArmourIfBlockedRecentlyUber1'],['elder']);
  equip(s,'Paua Amulet',['DoubleDamageStunnedRecentlyInfluence1'],['redeemer']);
  const before = getStats(s);
  near(before.manaRecoveryMod,1.05);
  s.recent = {kill:6.25,block:6.5,stunEnemy:7};
  const active = getStats(reload(s));
  near(active.manaRecoveryMod,1);
  near(active.armor - before.armor,500 * (1 + before.armorPct));
  near(active.hitDoubleChance - before.hitDoubleChance,.05);
  setElapsed(s, 10.25);
  near(getStats(s).manaRegen,before.manaRegen);
  setElapsed(s, 10.5);
  near(getStats(s).armor,before.armor);
  near(getStats(s).hitDoubleChance,active.hitDoubleChance);
  setElapsed(s, 11);
  near(getStats(s).hitDoubleChance,before.hitDoubleChance);
});

test('掉落角色存档保留所有词缀值，拒绝伪造次要数值、阶级和重复组', () => {
  const state = createGame('witch', 931);
  const ring = generateItem(state, 100, 'rare', 'ring1');
  state.inventory.push(ring);
  const reload = () => deserializeGame(serializeGame(state)).inventory[0];
  assert.ok(ring.prefixes.length + ring.suffixes.length > 0);
  assert.deepEqual(reload(), ring);
  const craft = makePobMod(ring, 'bench:567', low);
  ring.prefixes = [craft];
  ring.suffixes = [makePobMod(ring, 'LifeLeechPermyriadSuffix1', () => 1.5 / 21)];
  assert.deepEqual(reload(), ring);
  craft.values[3] = 999;
  assert.throws(reload, /词缀/);
  craft.values[3] = 9;
  craft.tier++;
  assert.throws(reload, /阶级/);
  craft.tier--;
  ring.prefixes.push(makePobMod(ring, 'IncreasedLife0', low), makePobMod(ring, 'IncreasedLife1', high));
  assert.throws(reload, /词缀组/);
});

test('压制法术伤害的额外减免由普通势力词缀提供，读档后继续降低实际承伤', () => {
  const s = createGame('templar', 733);
  s.level = 100;
  const amulet = equip(s, 'Paua Amulet', ['SpellDamageSuppressedInfluence1'], ['redeemer']);
  const affix = [...amulet.prefixes,...amulet.suffixes].find(entry => entry.id === 'SpellDamageSuppressedInfluence1');
  assert.deepEqual(pobModStats(affix), {local:{},global:{suppressedDamagePrevented:.02}}); // 3.19 value
  const stats = getStats(s);
  assert.equal(stats.suppressedDamagePrevented, .02);
  // Fixed spell portion (enemy extra fire = 100% of the hit) so the
  // suppressed share is deterministic: 100 physical + 100 fire spell
  // suppressed by .5 + .02 => 100 + 48 = 148 (150 without the affix).
  const combatStats = value => ({...value,reduction:0,fireResistance:0,coldResistance:0,lightningResistance:0,chaosResistance:0,enemyExtraAs:{fire:1}});
  const damage = incoming(s, combatStats(stats), 100, false, false, true);
  near(damage, 148);
  const loaded = reload(s);
  const loadedStats = getStats(loaded);
  assert.equal(loadedStats.suppressedDamagePrevented, stats.suppressedDamagePrevented);
  near(incoming(loaded, combatStats(loadedStats), 100, false, false, true), damage);
});

test('势力击杀猛攻词缀由真实击杀触发四秒猛攻，读档保留触发状态', () => {
  let active;
  let baseAttackSpeed;
  for (let seed = 1; seed <= 100 && !active; seed++) {
    const s = createGame('warrior', seed);
    s.level = 100;
    baseAttackSpeed = getStats(s).attackSpeed;
    const weapon = equip(s, 'Rusted Hatchet', ['OnslaugtOnKillWeaponInfluence1'], ['redeemer']);
    const affix = [...weapon.prefixes,...weapon.suffixes].find(entry => entry.id === 'OnslaugtOnKillWeaponInfluence1');
    assert.deepEqual(pobModStats(affix), {local:{},global:{onslaughtOnKillChance:.15}});
    assert.equal(getStats(s).onslaughtOnKillChance, .15);
    s.running = true;
    advanceGame(s, .25);
    s.enemy.hp = 1;
    readyActiveGem(s);
    advanceGame(s, 1);
    if (s.onslaughtUntil > s.elapsed) active = s;
  }
  assert.ok(active, 'a seeded real enemy kill should trigger the 15% Onslaught affix');
  const loaded = reload(active);
  assert.equal(loaded.onslaughtUntil, active.onslaughtUntil);
  const stats = getStats(loaded);
  assert.equal(stats.onslaughtOnKillChance, .15);
  assert.equal(stats.onslaughtActive, true);
  near(stats.attackSpeed, baseAttackSpeed + .2);
});

test('普通势力偷取期间伤害词缀只在真实偷取时增伤并从存档恢复', () => {
  const s = createGame('warrior', 937);
  s.level = 100;
  equipGemAttributes(s);
  const weapon = equip(s, 'Rusted Sword', ['DamageWhileLeechingWeaponInfluence1_'], ['crusader']);
  const heavyGem = socketActiveGem(s, 'heavy', 1);
  equip(s, 'Iron Ring', ['LifeLeechPermyriadSuffix1']);
  const affix = weapon.suffixes.find(entry => entry.id === 'DamageWhileLeechingWeaponInfluence1_');
  assert.ok(affix);
  assert.deepEqual(pobModStats(affix), {local:{},global:{damageWhileLeeching:.18}});
  assert.equal(pobModsForItem(weapon, 'suffixes').find(def => def.id === affix.id)?.weight, 500);

  const idle = getStats(s);
  assert.equal(idle.damageWhileLeeching, .18);
  const idleBaseline = reload(s);
  idleBaseline.equipment.weapon.suffixes = idleBaseline.equipment.weapon.suffixes.filter(entry => entry.id !== affix.id);
  assert.equal(getStats(idleBaseline).damagePct, idle.damagePct, 'the conditional bonus must not act as a permanent damage stat');
  s.playerHp = idle.maxHp - 100;
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e9,maxHp:1e9,interval:10,damage:0});
  gemRuntimeFor(s, heavyGem.id).actionTimer = READY_ACTION_TIMER;
  advanceGame(s, .25);
  assert.ok(gemRuntimeFor(s, heavyGem.id).castCount > 0, 'the equipped heavy gem is released by the group scheduler');
  readyActiveGem(s);
  s.seed = 41;
  advanceGame(s, .25);
  assert.ok(s.lastHit?.amount > 0);
  assert.ok(s.leech.life.length > 0, 'the attack must create an active life-leech instance');

  const loaded = reload(s);
  assert.deepEqual(loaded.leech, s.leech);
  const activeStats = getStats(loaded);
  assert.equal(activeStats.passiveCombatChecks.find(check => check.condition === 'leeching')?.active, true);
  const plain = reload(loaded);
  plain.equipment.weapon.suffixes = plain.equipment.weapon.suffixes.filter(entry => entry.id !== affix.id);
  const plainStats = getStats(plain);
  near(activeStats.damagePct - plainStats.damagePct, .18);

  const attack = state => {
    state.seed = 41;
    readyActiveGem(state);
    advanceGame(state, .25);
    return state.lastHit;
  };
  const boostedHit = attack(loaded);
  const plainHit = attack(plain);
  assert.ok(boostedHit?.amount > plainHit?.amount);
  assert.equal(getStats(reload(loaded)).damagePct, getStats(loaded).damagePct);

  loaded.leech.life = [];
  assert.equal(getStats(loaded).damagePct, plainStats.damagePct);
});

test('附近敌人承受元素伤害的势力词缀在火球命中中生效并保留存档', () => {
  const s = createGame('witch', 877);
  s.level = 100;
  equipGemAttributes(s);
  equip(s, 'Calling Wand', []);
  equip(s, 'Iron Hat', [], ['shaper']);
  const fireballGem = socketActiveGem(s, 'fireball');
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e9,maxHp:1e9,interval:10});
  gemRuntimeFor(s, fireballGem.id).actionTimer = READY_ACTION_TIMER;
  advanceGame(s, .25);
  assert.ok(gemRuntimeFor(s, fireballGem.id).castCount > 0, 'the equipped fireball gem is released by the group scheduler');
  readyActiveGem(s);

  const baseline = reload(s);
  const equipped = reload(s);
  const helmet = equipped.equipment.helmet;
  helmet.suffixes.push(makePobMod(helmet, 'EnemyElementalDamageTakenAuraUber1', low));
  const loaded = reload(equipped);
  assert.equal(getStats(loaded).enemyElementalDamageTakenPct, .06);
  advanceGame(baseline, 1);
  advanceGame(loaded, 1);
  assert.ok(baseline.lastHit?.amount > 0);
  near(loaded.lastHit.amount, baseline.lastHit.amount * 1.06);
  near(getStats(reload(loaded)).enemyElementalDamageTakenPct, .06);
});

test('压倒物理减伤的势力词缀（3.19 Overwhelm）由真实物理攻击触发并保留存档', () => {
  const s = createGame('warrior', 5);
  s.level = 100;
  s.zoneId = s.highestZone = 11;
  equip(s, 'Rusted Hatchet', []);
  equip(s, 'Rustic Sash', [], ['hunter']);
  s.running = true;
  advanceGame(s, .25);
  assert.ok(s.enemy);
  Object.assign(s.enemy, {hp:1e9,maxHp:1e9,interval:10});
  readyActiveGem(s);

  const baseline = reload(s);
  const equipped = reload(s);
  const belt = equipped.equipment.belt;
  belt.suffixes.push(makePobMod(belt, 'ArmourPenetrationInfluence1', low));
  const loaded = reload(equipped);
  assert.deepEqual(belt.suffixes.at(-1).values, [8]); // 3.19 Overwhelm 8-11%
  assert.equal(getStats(loaded).overwhelmPct, .08);
  const baseReduction = enemyDefense(baseline, baseline.enemy, getStats(baseline)).physicalReduction;
  const {physicalReduction} = enemyDefense(loaded, loaded.enemy, getStats(loaded));
  near(physicalReduction, Math.max(0, baseReduction - .08));
  advanceGame(baseline, .25);
  advanceGame(loaded, .25);
  assert.ok(baseline.lastHit?.amount > 0);
  assert.equal(loaded.lastHit.crit, baseline.lastHit.crit);
  assert.ok(loaded.lastHit.amount >= baseline.lastHit.amount);
  assert.equal(getStats(reload(loaded)).overwhelmPct, .08);
});

test('额外图腾上限从真实战斗存档读取后增加代施图腾数量与伤害', () => {
  const s = createGame('warrior', 787);
  s.level = 100;
  equip(s, 'Rusted Hatchet', []);
  equip(s, 'Splintered Tower Shield', [], ['shaper']);
  // mechanic-ally-totem was deleted; Ancestral Bond is the remaining
  // original totem source (base capacity 2 with its +1 limit).
  grantMechanicTalent(s, 'ancestralBond');
  assert.equal(s.allies.mode,'totem');

  const baseline = reload(s);
  const equipped = reload(s);
  const shield = equipped.equipment.offhand;
  shield.prefixes.push(makePobMod(shield, 'MaximumTotemUber1', low));
  const loaded = reload(equipped);
  assert.deepEqual(shield.prefixes.at(-1).values, [1]);
  assert.equal(getStats(loaded).totemLimit, 1);

  for (const state of [baseline, loaded]) {
    state.running = true;
    advanceGame(state, .25);
    assert.ok(state.enemy);
    Object.assign(state.enemy, {hp:1e9,maxHp:1e9,interval:10,damage:0});
    advanceGame(state, 8);
  }
  assert.equal(baseline.allies.units.length, 2);
  assert.equal(loaded.allies.units.length, 3);
  assert.equal(baseline.allies.hits, 4);
  assert.equal(loaded.allies.hits, 6);
  near(loaded.allies.damage, baseline.allies.damage * 1.5);
  assert.equal(getStats(reload(loaded)).totemLimit, 1);
});

test('普通弓后缀保留真实抽取区间与同组排斥，照明、魔力药剂、异常避免和暴击减伤均按比例结算', () => {
  const bow = item('Crude Bow');
  const pool = pobModsForItem(bow, 'suffixes');
  const total = pool.reduce((sum, def) => sum + def.weight, 0);
  let position = 0;
  const seen = new Set();
  for (const def of pool) {
    if (def.effects.some(line => line.stats.includes('lightRadiusPct')) || def.stat === 'projectileSpeedPct') {
      // Sample both ends, safely inside the original weight interval.
      for (const raw of [position + .01, position + def.weight - .01]) {
        const affix = rollPobMod(bow, 'suffixes', () => raw / total);
        assert.equal(affix.id, def.id);
        seen.add(def.id);
      }
    }
    position += def.weight;
  }
  assert.ok(seen.has('ProjectileSpeed1') && seen.has('LocalLightRadiusAndAccuracy3'));
  const speed = makePobMod(bow, 'ProjectileSpeed1', high);
  assert.equal(speed.tier, 5);
  assert.deepEqual(speed.values, [17]);
  assert.equal(pobModText(speed), '投射物速度提高 17%');
  assert.deepEqual(pobModStats(speed), {local:{}, global:{projectileSpeedPct:.17}});
  assert.equal(stepPobMod(bow, speed, -1, low).id, 'ProjectileSpeed2');
  assert.ok(!pobModsForItem(bow, 'suffixes', new Set([speed.group])).some(def => def.id === 'ProjectileSpeed2'));
  const hybrid = makePobMod(bow, 'LocalLightRadiusAndAccuracy3', low);
  assert.deepEqual(pobModStats(hybrid).global, {accuracyPct:.16,lightRadiusPct:.15});
  assert.equal(pobModText(hybrid), '全域命中值提高 16% · 照亮范围提高 15%');
  for (const [base,id,expected,stats] of [
    ['Rustic Sash','BeltFlaskManaRecoveryRate6','药剂魔力恢复速度提高 40%',{flaskManaRecoveryRatePct:.4}],
    ['Splintered Tower Shield','ChanceToAvoidElementalStatusAilments4','避免元素异常状态几率 +35%',{elementalAilmentAvoidance:.35}],
    ['Splintered Tower Shield','ReducedExtraDamageFromCrits4__','受到的暴击额外伤害降低 60%',{reducedExtraCritDamageTaken:.6}],
  ]) {
    const affix = makePobMod(item(base), id, high);
    assert.equal(pobModText(affix), expected);
    assert.deepEqual(pobModStats(affix), {local:{},global:stats});
    assert.equal(pobMod(id).mapped, true);
  }
});

test('弓箭数量保留无数字原文与固定值两种来源，箭袋只开放单箭阶级', () => {
  const bow = item('Crude Bow'), quiver = item('Serrated Arrow Quiver');
  const single = makePobMod(bow, 'AdditionalArrowBow1_', low);
  const double = stepPobMod(bow, single, -1, high);
  assert.deepEqual([single.tier,single.values,single.value], [2,[],1]);
  assert.deepEqual([double.id,double.tier,double.values,double.value], ['AdditionalArrowBow2_',1,[2],2]);
  assert.deepEqual(pobModStats(single).global, {additionalArrows:1});
  assert.deepEqual(pobModStats(double).global, {additionalArrows:2});
  assert.equal(pobModText(single), '弓攻击额外箭矢 +1');
  assert.equal(pobModText(double), '弓攻击额外发射 2 枚箭矢');
  assert.equal(makePobMod(item('Crude Bow',85), double.id, low), null);
  assert.equal(makePobMod(quiver, double.id, low), null);
  assert.equal(makePobMod(quiver, 'AdditionalArrowQuiver1_', high).tier, 1);
  assert.throws(() => validatePobMod(bow, 'suffixes', {...single,values:[1]}), /数值数量/);
});

test('药剂持续与生命恢复速度、承伤补偿、近战反伤和号召按来源区分比例与整数', () => {
  for (const [base,id,stats,text] of [
    ['Rustic Sash','BeltIncreasedFlaskDuration5_',{flaskDurationPct:.33},'药剂效果持续时间提高 33%'],
    ['Rustic Sash','BeltFlaskLifeRecoveryRate6',{flaskLifeRecoveryRatePct:.4},'药剂生命恢复速度提高 40%'],
    ['Iron Ring','DamageTakenGainedAsLife4_',{lifeRecoup:.15},'承受伤害补偿为生命 +15%'],
    ['Paua Amulet','bench:480',{bonusMana:30,manaRecoup:.04},'最大魔力 +30 · 承受伤害补偿为魔力 +4%'],
    ['Splintered Tower Shield','AttackerTakesDamage4',{meleePhysicalReflect:50},'对近战攻击者反射 50 点物理伤害'],
    ['Calling Wand','MinionGrantsConvocation1',{convocationLevel:1},'授予 1 级号召技能'],
  ]) {
    const target = item(base);
    const rolled = rerollPobMod(target, makePobMod(target, id, low), high);
    assert.deepEqual(pobModStats(rolled), {local:{},global:stats});
    assert.equal(pobModText(rolled), text);
    assert.ok(validatePobMod(target, pobMod(id).side, JSON.parse(JSON.stringify(rolled))));
  }
});

test('普通腰带真实掉落与工艺、精华共用药剂原组，恢复速度和持续时间可并存', () => {
  const s = createGame('ranger', 917);
  const found = new Map();
  for (let i = 0; i < 128; i++) {
    const belt = generateItem(s, 100, 'rare', 'belt');
    const affixes = [...belt.prefixes,...belt.suffixes];
    assert.equal(new Set(affixes.map(mod => mod.group)).size, affixes.length);
    for (const affix of affixes) {
      if (affix.stat === 'flaskDurationPct' || affix.stat === 'flaskLifeRecoveryRatePct') {
        found.set(affix.stat, {belt,affix});
      }
    }
  }
  for (const [stat,source] of [['flaskDurationPct','bench'],['flaskLifeRecoveryRatePct','essence']]) {
    assert.ok(found.has(stat), stat);
    const {belt,affix} = found.get(stat);
    const blocked = new Set([affix.group]);
    const recipes = pobSpecialModsForItem(belt, source).filter(def => def.group === affix.group);
    assert.ok(recipes.length > 0);
    assert.ok(recipes.every(def => def.stat === stat));
    assert.ok(!pobSpecialModsForItem(belt, source, undefined, blocked).some(def => def.group === affix.group));
    const other = stat === 'flaskDurationPct' ? 'flaskLifeRecoveryRatePct' : 'flaskDurationPct';
    assert.ok(pobModsForItem(belt, undefined, blocked).some(def => def.stat === other));
    s.inventory = [belt];
    assert.deepEqual(reload(s).inventory[0], belt);
  }
});

test('势力格挡恢复、持续恢复、法术击回与作用范围按权重掉落，原组阻止再抽', () => {
  for (const [base,influence,id,weight,expected] of [
    ['Splintered Tower Shield','warlord','RecoverLifePercentOnBlockInfluence1__',250,{lifeOnBlockPct:.03}],
    ['Splintered Tower Shield','redeemer','RecoverManaPercentOnBlockInfluence1_',250,{manaOnBlockPct:.03}],
    ['Splintered Tower Shield','crusader','RecoverEnergyShieldPercentOnBlockInfluence1',250,{esOnBlockPct:.03}],
    ['Splintered Tower Shield','warlord','AreaOfEffectInfluence1',500,{areaOfEffectPct:.07}],
    ['Plate Vest','warlord','LifeRecoveryRateBodyInfluence1',500,{lifeRecoveryRatePct:.08}],
    ['Plate Vest','crusader','EnergyShieldRecoveryRateBodyInfluence1',500,{energyShieldRecoveryRatePct:.08}],
    ['Iron Ring','crusader','LifeGainedOnSpellHitInfluence1',500,{spellLifeOnHit:8}],
  ]) {
    const target = item(base, 100, [influence]);
    const {side,group,level} = pobMod(id);
    const pool = pobModsForItem(target, side);
    const index = pool.findIndex(def => def.id === id);
    assert.equal(pool[index]?.weight, weight, id);
    const sum = rows => rows.reduce((total,def) => total + def.weight, 0);
    const rolls = [(sum(pool.slice(0,index)) + weight / 2) / sum(pool)];
    const rolled = rollPobMod(target, side, () => rolls.shift() ?? 0);
    assert.deepEqual([rolled.id,rolled.influence], [id,influence]);
    assert.deepEqual(pobModStats(rolled), {local:{},global:expected});
    assert.equal(makePobMod(item(base), id, high), null);
    assert.equal(makePobMod(item(base,level - 1,[influence]), id, high), null);
    assert.ok(!pobModsForItem(target, side, new Set([group])).some(def => def.group === group));
  }
});

test('PoB 格挡词缀映射到已有的三色球事件并由实际格挡触发', () => {
  const cases = [
    ['Splintered Tower Shield','essence:21:8:PowerChargeOnBlockEssence1',{powerChargeOnBlock:.25}],
    ['Rusted Sword','AdditionalBlockChancePerEnduranceChargeUber1_',
      {enduranceChargeOnBlock:.2,blockPerEnduranceCharge:.01},['elder']],
    ['Rusted Sword','AccuracyRatingPerFrenzyChargeUber1',
      {accuracyPerFrenzyChargePct:.05,frenzyChargeOnBlock:.2},['shaper']],
  ];
  for (const [base,id,expected,influences=[]] of cases) {
    const target = item(base,100,influences);
    const modifier = makePobMod(target,id,low);
    assert.ok(modifier,id);
    assert.deepEqual(pobModStats(modifier).global,expected,id);
  }

  const endurance=createGame('ranger',401);
  endurance.level=100;
  equip(endurance,'Rusted Sword',['AdditionalBlockChancePerEnduranceChargeUber1_'],['elder']);
  // mechanic-orb-* gems were deleted; the block affix itself is the
  // original endurance-charge source. A build action reconciles it.
  endurance.running=true;advanceGame(endurance,.25);
  assert.equal(endurance.charges.enabled,true);
  endurance.charges.stacks.endurance=[10,10];
  const enduranceBase=structuredClone(endurance);
  enduranceBase.equipment.weapon.suffixes=[];
  near(getStats(endurance).block-getStats(enduranceBase).block,.02);

  const frenzy=createGame('ranger',402);
  frenzy.level=100;
  equip(frenzy,'Rusted Sword',['AccuracyRatingPerFrenzyChargeUber1'],['shaper']);
  frenzy.running=true;advanceGame(frenzy,.25);
  assert.equal(frenzy.charges.enabled,true);
  frenzy.charges.stacks.frenzy=[10,10];
  const frenzyBase=structuredClone(frenzy);
  frenzyBase.equipment.weapon.suffixes=[];
  near(getStats(frenzy).accuracyPct-getStats(frenzyBase).accuracyPct,.1);

  let succeeded=false;
  for (let seed=1;seed<=100&&!succeeded;seed++) {
    const state=createGame('ranger',seed);
    state.level=100;
    equip(state,'Splintered Tower Shield',['essence:21:8:PowerChargeOnBlockEssence1']);
    assert.equal(getStats(state).powerChargeOnBlock,.25);
    state.running=true;
    advanceGame(state,.25);
    assert.equal(state.charges.enabled,true);
    Object.assign(state.enemy,{hp:1e9,maxHp:1e9,damage:100,interval:.25});
    state.enemyTimer=0;
    advanceGame(state,.25);
    succeeded=state.charges.stacks.power.length>0;
  }
  assert.ok(succeeded,'a real blocked attack should roll the imported Power Charge on Block chance');
});

test('暴击与被击中条件互相独立，顺风和双值附伤读档后满四秒一起失效', () => {
  const s = createGame('ranger', 558);
  s.level = 100;
  setElapsed(s, 14);
  equip(s, 'Crude Bow', []);
  equip(s, 'Serrated Arrow Quiver', ['bench:555']);
  equip(s, 'Iron Greaves', ['TailwindOnCriticalStrikeInfluence1','bench:486'], ['hunter']);
  equip(s, 'Iron Gauntlets', ['AddedPhysicalDamageCritRecentlyInfluence1','AilmentDurationInfluence1_'], ['redeemer','hunter']);
  equip(s, 'Iron Ring', ['AttackSpeedHitRecentlyInfluence1_'], ['redeemer']);
  const before = getStats(s);
  assert.equal(before.actionSpeedPct, 0);
  assert.deepEqual([before.ailmentDurationPct,before.igniteDurationPct,before.bleedDurationPct,before.poisonDurationPct], [.1,0,0,0]); // generic only; engine adds it to each ailment
  s.recent = {crit:10.25,hitTaken:11};
  const active = getStats(reload(s));
  near(active.attackSpeed - before.attackSpeed, .08);
  near(before.movementSpeed - active.movementSpeed, .06);
  assert.deepEqual([active.chaosMin,active.chaosMax], [10,14]);
  assert.deepEqual([active.attackMin - before.attackMin,active.attackMax - before.attackMax], [4,6]);
  assert.equal(active.actionSpeedPct, .08);
  assert.equal(active.recentChecks.filter(check => check.key === 'crit').length, 1);
  assert.ok(active.recentChecks.filter(check => ['crit','hitTaken'].includes(check.key))
    .every(check => check.active && check.seconds === 4));
  setElapsed(s, 14.25);
  const expired = getStats(reload(s));
  near(expired.interval, active.interval * 1.08);
  assert.equal(expired.actionSpeedPct, 0);
  assert.deepEqual(expired.damageParts, before.damageParts);
  assert.equal(expired.attackSpeed, active.attackSpeed);
  setElapsed(s, 15);
  const reset = getStats(reload(s));
  near(reset.interval, before.interval);
  near(reset.movementSpeed, before.movementSpeed);
});

test('格挡类型、通用格挡、击杀三类条件分别触发，力量换算命中与击杀恢复独立', () => {
  const s = createGame('warrior', 558);
  s.level = 100;
  setElapsed(s, 11);
  equip(s, 'Rusted Hatchet', ['AttackSpeedIfKilledRecentlyInfluence1','FasterBleedDamageInfluence1_'], ['warlord','hunter']);
  equip(s, 'Splintered Tower Shield', ['AttackBlockIfBlockedAttacksInfluence1','SpellBlockIfBlockedSpellsInfluence1_',
    'essence:20:8:AddedFireDamageIfBlockedRecentlyEssence1'], ['warlord','crusader']);
  equip(s, 'Plate Vest', ['LifeOnKillPercentInfluence1_','EnergyShieldOnKillPercentInfluence1_'], ['warlord','crusader']);
  const plain = getStats(s);
  equip(s, 'Iron Hat', ['GainAccuracyEqualToStrengthInfluence1'], ['warlord']);
  s.recent = {blockAttack:10,block:10,kill:10};
  const attack = getStats(reload(s));
  assert.equal(attack.accuracy - plain.accuracy, plain.strength);
  assert.deepEqual([attack.lifeOnKillPct,attack.esOnKillPct,attack.bleedFaster], [.03,.03,.08]);
  near(attack.attackSpeed - plain.attackSpeed, .13);
  near(attack.block - plain.block, .05);
  assert.equal(attack.spellBlock, plain.spellBlock);
  assert.deepEqual([attack.fireMin,attack.fireMax], [60,100]);
  s.recent = {blockSpell:11,block:11};
  const spell = getStats(reload(s));
  assert.equal(spell.attackSpeed, plain.attackSpeed);
  assert.equal(spell.block, plain.block);
  near(spell.spellBlock - plain.spellBlock, .07);
  assert.deepEqual([spell.fireMin,spell.fireMax], [60,100]);
});

test('五类伤害偷取保留百分之一百分点，魔力消耗按引导技能标签区分', () => {
  for (const [type,influence] of [['Physical','hunter'],['Chaos','hunter'],['Fire','warlord'],['Cold','redeemer'],['Lightning','crusader']]) {
    const amulet = item('Paua Amulet', 100, [influence]);
    const id = `${type}DamageLifeLeechSuffixInfluence1${type === 'Chaos' ? '_' : ''}`;
    const affix = makePobMod(amulet, id, () => 1.5 / 21);
    assert.deepEqual(affix.values, [.31]);
    assert.deepEqual(pobModStats(affix).global, {[`${type.toLowerCase()}LifeLeech`]:.0031});
  }
  const s = createGame('witch', 311);
  s.level = 100;
  const costs = () => ['divine','fireball'].map(definitionId => {
    const {state} = stateWithActiveGem(s, definitionId);
    return getStats(state).manaCost;
  });
  const [channel,cast] = costs();
  equip(s, 'Paua Amulet', ['bench:614']);
  assert.deepEqual(costs(), [channel - 1,cast]);
  equip(s, 'Paua Amulet', ['bench:617']);
  assert.deepEqual(costs(), [channel,cast - 4]);
});

test('持续伤害加成按基底分阶，工艺与隐匿互斥只使用同一源组', () => {
  const sceptre = item('Driftwood Sceptre');
  const fire = makePobMod(sceptre, 'FireDamageOverTimeMultiplier1', low);
  assert.equal(fire.tier, 5);
  assert.deepEqual(pobModStats(fire).global, {fireDotMultiplier:.14});
  const series = pobModsForItem(sceptre).filter(def => def.group === fire.group);
  assert.deepEqual(series.map(def => [def.level,def.tier,def.weight]),
    [[4,5,300],[12,4,220],[36,3,140],[64,2,70],[78,1,35]]);
  const used = new Set([fire.group]);
  for (const [source,id] of [['bench','bench:386'],['veiled','veiled:JunMasterVeiledFireDamageOverTimeMultiplier']]) {
    const available = pobSpecialModsForItem(sceptre, source, 'suffixes');
    assert.ok(available.some(def => def.id === id));
    const remaining = pobSpecialModsForItem(sceptre, source, 'suffixes', used);
    assert.ok(!remaining.some(def => def.group === fire.group));
    assert.ok(remaining.some(def => def.stat === 'coldDotMultiplier'));
  }
  assert.ok(pobModsForItem(sceptre, 'suffixes', used).some(def => def.stat === 'dotMultiplier'));
});

test('工艺与召唤物的同值复用、独立副行、负向数值和常量按原文结算', () => {
  const cases = [
    ['Splintered Tower Shield','bench:14',{fireResistance:.1,coldResistance:.1}],
    ['Splintered Tower Shield','bench:683',{fireResistance:.09,chaosResistance:.09}],
    ['Splintered Tower Shield','MaximumAllResist1_',
      {maxFireResistance:.01,maxColdResistance:.01,maxLightningResistance:.01,maxChaosResistance:.01}],
    ['Calling Wand','MinionAttackAndCastSpeed1',{minionAttackSpeed:.05,minionCastSpeed:.05}],
    ['Calling Wand','MinionCriticalStrikeChanceIncrease1',{minionCritChancePct:.1}],
    ['Calling Wand','MinionCriticalStrikeMultiplier1',{minionCritMulti:.1}],
    ['Bone Spirit Shield','MinionMaxElementalResistance1',{minionMaxResistance:.03}],
    ['Rusted Hatchet','bench:350',{spellDamagePct:.38,extraNonChaosChaos:.02}],
    ['Crude Bow','LocalIncreaseSocketedBowGemLevel1',{socketedBowGemLevel:1}],
    ['Serrated Arrow Quiver','bench:495',{armor:105,evasionRating:105}],
    ['Iron Hat','ItemFoundRarityIncrease1',{itemRarity:.06}],
  ];
  for (const [english,id,global] of cases) {
    assert.deepEqual(pobModStats(makePobMod(item(english), id, low)), {local:{},global}, id);
  }
  const axe = item('Rusted Hatchet');
  assert.deepEqual(pobModStats(makePobMod(axe, 'ReducedLocalAttributeRequirements1', low)),
    {local:{requirementsReduction:.18},global:{}});
  const always = makePobMod(axe, 'bench:628', low);
  assert.deepEqual(always.values, []);
  assert.equal(always.value, 1);
  assert.deepEqual(pobModStats(always), {local:{hitsCantBeEvaded:1},global:{}});
  assert.equal(pobModText(always, {multiplier:1.2}), '本武器击中无法被闪避');
  const belt = item('Rustic Sash');
  const flask = makePobMod(belt, 'bench:504', high);
  assert.deepEqual(flask.values, [20,10]);
  assert.equal(flask.value, -.2);
  assert.deepEqual(pobModStats(flask).global, {flaskChargeGainPct:-.2,flaskEffectPct:.10});
  assert.equal(pobModText(flask), '药剂充能获取降低 20% · 药剂效果提高 10%');
  assert.throws(() => validatePobMod(belt, pobMod(flask.id).side, {...flask,value:.2}), /词缀/);
});

test('双持只按持有该局部词缀的武器折算穿透、击回与穿刺，法术不继承', () => {
  const s = createGame('warrior', 211);
  s.level = 100;
  const main = equip(s, 'Rusted Hatchet', ['LocalWeaponElementalPenetrationInfluence1_',
    'LifeGainPerTargetLocal1','bench:305','BlockWhileDualWieldingInfluence1__'], ['hunter','redeemer']);
  const one = getStats(reload(s));
  assert.deepEqual([one.firePenetration,one.coldPenetration,one.lightningPenetration,one.chaosPenetration], [.06,.06,.06,0]);
  assert.equal(one.lifeOnHit, 2);
  assert.equal(one.impaleChance, .13);
  const other = generateItem(s, 1, 'normal', 'weapon', 'axe');
  applyBase(other, ITEM_BASES.find(base => base.id === main.baseId), low);
  s.equipment.offhand = other;
  const two = getStats(s);
  assert.equal(two.firePenetration, .03);
  assert.equal(two.lifeOnHit, 1);
  assert.equal(two.impaleChance, .065);
  near(two.block - one.block, .15 + .02);
  const {state:castState} = stateWithActiveGem(s, 'fireball');
  const cast = getStats(castState);
  assert.equal(cast.firePenetration || 0, 0);
  assert.equal(cast.lifeOnHit, 0);
  assert.equal(cast.impaleChance || 0, 0);
});

test('攻击限定倍率与混沌持续伤害分别作用于腐蚀箭和中毒，存档可复现', () => {
  const s = createGame('ranger', 711);
  s.level = 100;
  equipGemAttributes(s);
  const bow = equip(s, 'Crude Bow', [], ['hunter']);
  const quiver = equip(s, 'Serrated Arrow Quiver', []);
  const poisonGem = socketActiveGem(s, 'poison');
  const releaseProbe = reload(s);
  releaseProbe.running = true;
  advanceGame(releaseProbe, .25);
  Object.assign(releaseProbe.enemy, {hp:1e9,maxHp:1e9,interval:10,damage:0});
  gemRuntimeFor(releaseProbe, poisonGem.id).actionTimer = READY_ACTION_TIMER;
  advanceGame(releaseProbe, .25);
  assert.ok(gemRuntimeFor(releaseProbe, poisonGem.id).castCount > 0,
    'the equipped poison gem is released by the group scheduler');
  const base = getStats(s);
  quiver.suffixes.push(makePobMod(quiver, 'GlobalDamageOverTimeMultiplierWithAttacks1h1', low));
  const attack = getStats(s);
  near(attack.nativeDotRate, base.nativeDotRate * 1.07);
  near(attack.ailmentRates.poison, base.ailmentRates.poison * 1.07);
  bow.prefixes.push(makePobMod(bow, 'PoisonDamagePrefixInfluence1__', low));
  const both = getStats(reload(s));
  near(both.nativeDotRate, attack.nativeDotRate * 1.6);
  near(both.ailmentRates.poison, attack.ailmentRates.poison * 1.6);
  assert.deepEqual(both.damageParts, base.damageParts);
  const {state:spellState} = stateWithActiveGem(s, 'soul-drain');
  const spell = getStats(spellState);
  assert.equal(spell.dotMultiplier || 0, 0);
  assert.equal(spell.chaosDotPct, .6);
});

test('势力按最终属性取整、魔力百分比回复与狂怒球独立双值随实战状态结算', () => {
  const s = createGame('templar', 211);
  s.level = 100;
  const sceptre = equip(s, 'Driftwood Sceptre', ['BaseManaRegenerationInfluence1_____',
    'SpellDamagePer16StrengthInfluence1','bench:511'], ['warlord','hunter']);
  const ring = equip(s, 'Iron Ring', ['AddedColdDamagePerFrenzyChargeInfluence1'], ['redeemer']);
  const withoutStrength = getStats(s);
  ring.suffixes.push(makePobMod(ring, 'Strength1', high));
  const withStrength = getStats(s);
  assert.deepEqual(sceptre.prefixes[0].values, [1,16]);
  assert.ok(withStrength.strength >= 32 && withoutStrength.strength < 32);
  near(withStrength.spellDamagePct - withoutStrength.spellDamagePct,
    (Math.floor(withStrength.strength / 16) - Math.floor(withoutStrength.strength / 16)) * .01);
  near(withStrength.manaRegen, (5 + withStrength.maxMana * .025 + withStrength.bonusManaRegen) * (1 + withStrength.manaRegenPct));
  // mechanic-orb-frenzy was deleted; elder gloves granting frenzy charges
  // on kill are the original charge source here.
  equip(s, 'Iron Gauntlets', ['ChanceToGainFrenzyChargeOnKillUberElder1'], ['elder']);
  assert.ok(perform(s,'skill',{skillId:s.skillId}).ok);
  assert.equal(s.charges.enabled,true);
  const base = getStats(s);
  fillCharges(s.charges);
  const charged = getStats(reload(s));
  assert.equal(charged.chargeCounts.frenzy, 3);
  near(charged.damagePct - base.damagePct, .09);
  near(charged.coldMin - (base.coldMin || 0), 6);
  near(charged.coldMax - (base.coldMax || 0), 12);
  equip(s, 'Iron Gauntlets', []);
  assert.ok(perform(s,'skill',{skillId:s.skillId}).ok);
  assert.equal(s.charges.enabled, false);
  near(getStats(s).damagePct, base.damagePct);
  near(getStats(s).coldMax || 0, base.coldMax || 0);
});

test('工艺戒指的双元素附加伤害全域生效，四个数值独立重骰并逐个校验', () => {
  const ring = item('Iron Ring');
  const def = pobSpecialModsForItem(ring, 'bench').find(entry => entry.id === 'bench:567');
  assert.equal(def.group, 'AddedFireAndColdDamage');
  const rolls = [0,0.99,0.99,0];
  const affix = makePobMod(ring, def.id, () => rolls.shift());
  assert.deepEqual(affix.values, [6,10,7,9]);
  assert.deepEqual(pobModStats(affix), {local:{}, global:{fireMin:6,fireMax:10,coldMin:7,coldMax:9}});
  assert.equal(affix.crafted, true);
  const rerolled = rerollPobMod(ring, affix, high);
  assert.deepEqual(rerolled.values, [7,10,7,10]);
  assert.deepEqual(affix.values, [6,10,7,9]);
  assert.ok(validatePobMod(ring, def.side, rerolled));
  for (let index = 0; index < 4; index++) {
    const forged = structuredClone(rerolled);
    forged.values[index]++;
    assert.throws(() => validatePobMod(ring, def.side, forged), /词缀/);
  }
});
