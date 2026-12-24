import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ITEM_BASES, applyBase, baseDefinition, basesFor, rollImplicits, validateBase } from '../src/items/item-bases.mjs';
import { ITEM_BASE_EXCLUSIONS, ITEM_BASE_SOURCE, ITEM_BASE_UNSUPPORTED_IMPLICITS } from '../src/data/item-base-data.mjs';
import { POB_BASE_TAG_IDS, POB_MOD_SOURCE } from '../src/data/pob-mod-data.mjs';
import { makePobMod, pobModsForItem } from '../src/items/pob-mods.mjs';
import { CLASS_RULES, WEAPON_TYPES } from '../src/core/class-rules.mjs';
import { advanceGame, claimOffline, createGame, generateItem, getStats, perform, serializeGame, deserializeGame } from '../src/core/engine.mjs';
import { gearStats } from '../src/items/equipment-stats.mjs';
import { outgoing } from '../src/combat/defense.mjs';
import { mitigateDamage } from '../src/combat/mitigation.mjs';
import { equipGemAttributes } from './gem-attribute-fixtures.mjs';
import { createSocketLayout } from '../src/items/socket-layout.mjs';

// Local PoB source snapshot is not in the repo; source-text assertions run
// only when it is present, runtime assertions always run.
const pobSource = path => existsSync(new URL(`../PathOfBuilding-dev/${path}`, import.meta.url));
const readPobSource = path => pobSource(path)
  ? readFileSync(new URL(`../PathOfBuilding-dev/${path}`, import.meta.url), 'utf8')
  : null;

const byEnglish = name => ITEM_BASES.find(base => base.english === name);
const finite = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const near = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-10, `${value} ≠ ${expected}`);

function act(game, type, payload) {
  const result = perform(game, type, payload);
  assert.equal(result.ok, true, `${type}: ${result.message}`);
}

function equippedBase(english, rng = () => 0) {
  const game = createGame('scion', 684);
  game.level = 100;
  equipGemAttributes(game);
  const base = byEnglish(english);
  const item = applyBase(generateItem(game, 100, 'normal', base.slot, base.weaponType), base, rng);
  // Generated items have no sockets; without them the active gem cannot move
  // to the new item and skill switching fails with no available socket.
  if (base.socketLimit > 0) {
    const count = Math.min(2, base.socketLimit);
    item.sockets = createSocketLayout(Array(count).fill('白'), [Array.from({length: count}, (_, i) => i)]);
  }
  game.inventory.push(item);
  act(game, 'equip', {id: item.id});
  return {game, item, base};
}

test('the playable catalogue rebuilds offline from local PoB standard base tables', () => {
  if (pobSource('src/Data/Bases/axe.lua')) {
    const script = fileURLToPath(new URL('../tools/import-pob-bases.mjs', import.meta.url));
    execFileSync(process.execPath, [script, '--check']);
  }
  assert.ok(ITEM_BASES.length >= 600);
  for (const key of ['id', 'name', 'english']) {
    assert.equal(new Set(ITEM_BASES.map(base => base[key])).size, ITEM_BASES.length, key);
  }
  for (const base of ITEM_BASES) {
    assert.match(base.name, /\p{Script=Han}/u, base.english);
    assert.ok(base.dropLevel >= base.requirements.level, base.english);
    assert.ok(Object.values(base.requirements).every(n => Number.isInteger(n) && n >= 0));
    assert.equal(baseDefinition({baseId: base.id}), base);
  }
  for (const name of ['Grasping Mail', 'Keyblade', 'Random One Hand Sword', 'Solarine Bow', 'Breach Ring', 'Stygian Vise', 'Golden Flame']) {
    assert.equal(byEnglish(name), undefined, name);
  }
});

test('every class starts on a level-one base and every supported type has an endgame drop', () => {
  assert.equal(baseDefinition(null), undefined);
  assert.equal(baseDefinition({}), undefined);
  for (const [classId, {weapon, base}] of Object.entries(CLASS_RULES)) {
    const def = basesFor('weapon', weapon).find(row => row.name === base);
    assert.equal(def.requirements.level, 1, base);
    const game = createGame(classId, 29);
    const loaded = deserializeGame(serializeGame(game));
    assert.equal(baseDefinition(loaded.equipment.weapon), def, classId);
    assert.deepEqual(loaded.equipment.weapon, game.equipment.weapon, classId);
  }
  for (const type of Object.keys(WEAPON_TYPES)) {
    assert.ok(basesFor('weapon', type).some(row => row.requirements.level >= 60), type);
  }
  for (const slot of ['offhand', 'body', 'helmet', 'gloves', 'boots']) {
    assert.ok(basesFor(slot).some(row => row.requirements.level >= 60), slot);
  }
  assert.deepEqual(basesFor('ring1'), basesFor('ring2'));
  const wand = byEnglish('Quartz Wand');
  assert.deepEqual(wand.requirements, {level: 18, str: 0, dex: 0, int: 65});
  assert.equal(wand.properties.attack_rate, 1.45);
  assert.equal(wand.properties.critical_strike_chance, 800);
  assert.equal(wand.socketLimit, 3);
  assert.equal(wand.twoHanded, false);
  assert.equal(byEnglish('Vaal Greatsword').twoHanded, true);
  assert.equal(byEnglish('Vaal Greatsword').socketLimit, 6);
  assert.deepEqual(byEnglish('Lacquered Helmet').properties, {armour: {min: 138, max: 155}, evasion: {min: 138, max: 155}});
});

test('source implicit rolls share a value only where the source grants a single compound modifier', () => {
  const amulet = byEnglish('Turquoise Amulet');
  const item = applyBase({slot: 'amulet'}, amulet, () => 0);
  assert.deepEqual(item.implicits.map(a => [a.stat, a.value]), [['dexterity', 16], ['intelligence', 16]]);
  validateBase(item, finite);
  item.implicits[1].value = 17;
  assert.throws(() => validateBase(item, finite), /基底/);
  const rolls = [0, .9999];
  const elemental = rollImplicits(byEnglish('Quartz Wand'), () => rolls.shift());
  assert.deepEqual(elemental.map(a => [a.stat, a.value]), [['coldMin', 2], ['coldMax', 7]]);
  assert.deepEqual(rollImplicits(byEnglish('Gemini Claw')).map(a => [a.stat, a.value]), [['lifeOnHit', 38], ['bonusManaHit', 14]]);
  assert.deepEqual(rollImplicits(byEnglish('Harbinger Bow'), () => 0).map(a => [a.stat, a.value]), [['localCritChancePct', .3]]);
});

test('penetration and area implicits retain exact local PoB source IDs and values', () => {
  const source = readPobSource('src/Data/Bases/mace.lua');
  for (const [english, line, id, stat, value] of [
    ['Horned Sceptre', 'Damage Penetrates 4% Elemental Resistances', 'ElementalPenetrationMarakethSceptreImplicit1', 'elementalPenetration', .04],
    ['Stag Sceptre', 'Damage Penetrates 4% Elemental Resistances', 'ElementalPenetrationMarakethSceptreImplicit1', 'elementalPenetration', .04],
    ['Sambar Sceptre', 'Damage Penetrates 6% Elemental Resistances', 'ElementalPenetrationMarakethSceptreImplicit2', 'elementalPenetration', .06],
    ['Morning Star', '15% increased Area of Effect', 'AreaOfEffectImplicitMarakethTwoHandMace1', 'areaOfEffectPct', .15],
    ['Solar Maul', '15% increased Area of Effect', 'AreaOfEffectImplicitMarakethTwoHandMace1', 'areaOfEffectPct', .15],
  ]) {
    if (source) {
      const block = source.split(`itemBases[${JSON.stringify(english)}] = {`)[1]?.split('\n}')[0];
      assert.ok(block?.includes(`implicit = ${JSON.stringify(line)}`), english);
      assert.ok(block.includes(`implicitIds = { ${JSON.stringify(id)}`), english);
    }
    const base = byEnglish(english);
    assert.ok(base, english);
    assert.deepEqual(rollImplicits(base).map(mod => [mod.id, mod.stat, mod.value, mod.min, mod.max]),
      [[id, stat, value, value, value]], english);
  }
});

test('partially supported bases retain the original implicit and exact missing-runtime reasons', () => {
  assert.equal(ITEM_BASE_EXCLUSIONS.length, ITEM_BASE_SOURCE.excludedBaseCount);
  assert.equal(ITEM_BASE_EXCLUSIONS.length, 0);
  assert.equal(ITEM_BASE_UNSUPPORTED_IMPLICITS.length, ITEM_BASE_SOURCE.unsupportedImplicitBaseCount);
  assert.equal(ITEM_BASE_UNSUPPORTED_IMPLICITS.reduce((count, row) => count + row.unsupported.length, 0), ITEM_BASE_SOURCE.unsupportedImplicitCount);
  assert.equal(ITEM_BASE_UNSUPPORTED_IMPLICITS.length, 12);
  assert.equal(ITEM_BASE_SOURCE.unsupportedImplicitCount, 12);
  for (const row of ITEM_BASE_UNSUPPORTED_IMPLICITS) {
    assert.ok(byEnglish(row.english), row.english);
    if (existsSync(new URL(`../${row.source}`, import.meta.url))) {
      const source = readFileSync(new URL(`../${row.source}`, import.meta.url), 'utf8');
      const block = source.split(`itemBases[${JSON.stringify(row.english)}] = {`)[1]?.split('\n}')[0];
      assert.ok(block?.includes(`implicit = ${JSON.stringify(row.implicit)}`), row.english);
    }
    assert.ok(row.unsupported.length > 0, row.english);
    for (const effect of row.unsupported) {
      assert.ok(row.implicit.split('\n').includes(effect.line), row.english);
      assert.match(effect.reason, /尚未|当前/, row.english);
      assert.ok(effect.id, row.english);
    }
  }
});

test('blocked-hit damage implicits map the three PoB gauntlets to 10% BlockEffect', () => {
  for (const english of ['Preserving Gauntlets', 'Guarding Gauntlets', 'Thwarting Gauntlets']) {
    const base = byEnglish(english);
    const blockedHitEffect = rollImplicits(base).find(mod => mod.stat === 'blockEffect');
    assert.deepEqual(
      blockedHitEffect && [blockedHitEffect.name, blockedHitEffect.value, blockedHitEffect.min, blockedHitEffect.max],
      ['格挡命中承伤比例', .1, .1, .1],
      english,
    );
    assert.equal(ITEM_BASE_UNSUPPORTED_IMPLICITS.some(row => row.english === english), false, english);
  }
});

test('accuracy-scaled lightning boot implicits map their ranges and less accuracy penalty', () => {
  const source = readPobSource('src/Data/Bases/boots.lua');
  const parser = readPobSource('src/Modules/ModParser.lua');
  if (parser) assert.ok(parser.includes('["per (%d+) accuracy rating"] = function(num) return { tag = { type = "PerStat", stat = "Accuracy", div = num } } end'));
  const implicit = '1 to (5-6) Added Attack Lightning Damage per 200 Accuracy Rating\n25% less Accuracy Rating';
  for (const [english, id] of [
    ['Cloudwhisper Boots', 'AddedLightningDamagePerAccuracyReducedAccuracyImplicitR1_'],
    ['Windbreak Boots', 'AddedLightningDamagePerAccuracyReducedAccuracyImplicitR2_'],
    ['Stormrider Boots', 'AddedLightningDamagePerAccuracyReducedAccuracyImplicitR3'],
  ]) {
    if (source) {
      const block = source.split('itemBases["' + english + '"] = {')[1]?.split('\n}')[0];
      assert.ok(block?.includes('implicit = ' + JSON.stringify(implicit)), english);
      assert.ok(block.includes('implicitIds = { "' + id + '"'), english);
    }
    const base = byEnglish(english);
    assert.ok(base, english);
    for (const [rng, maximum] of [[() => 0, 5], [() => .999999, 6]]) {
      assert.deepEqual(rollImplicits(base, rng).map(mod => [mod.id, mod.stat, mod.value, mod.min, mod.max]), [
        [id, 'attackLightningPer200AccuracyMin', 1, 1, 1],
        [id, 'attackLightningPer200AccuracyMax', maximum, 5, 6],
        [id, 'accuracyLessPct', .25, .25, .25],
      ], english);
    }
    assert.equal(ITEM_BASE_UNSUPPORTED_IMPLICITS.some(row => row.english === english), false, english);
  }
});

test('cold crowns retain local PoB flat ranges and the exact negative hit penetration mapping', () => {
  const source = readPobSource('src/Data/Bases/helmet.lua');
  const parser = readPobSource('src/Modules/ModParser.lua');
  if (parser) assert.ok(parser.includes('mod("ColdPenetration", "BASE", -num, nil, 0, KeywordFlag.Hit)'));
  for (const [english, line, id, min, max] of [
    ['Gale Crown', 'Adds (3-4) to (5-6) Cold Damage', 'AddedColdDamageColdPenetration1', [3,4], [5,6]],
    ['Winter Crown', 'Adds (15-20) to (28-35) Cold Damage', 'AddedColdDamageColdPenetration2', [15,20], [28,35]],
    ['Blizzard Crown', 'Adds (75-85) to (115-128) Cold Damage', 'AddedColdDamageColdPenetration3', [75,85], [115,128]],
  ]) {
    if (source) {
      const block = source.split(`itemBases[${JSON.stringify(english)}] = {`)[1]?.split(String.fromCharCode(10) + '}')[0];
      const implicit = [line, 'Your Hits treat Cold Resistance as 10% higher than actual value'].join(String.fromCharCode(10));
      assert.ok(block?.includes(`implicit = ${JSON.stringify(implicit)}`), english);
      assert.ok(block.includes(`implicitIds = { ${JSON.stringify(id)}`), english);
    }
    const base = byEnglish(english);
    assert.equal(base.slot, 'helmet');
    assert.equal(base.socketLimit, 4);
    for (const [rng, index] of [[()=>0, 0], [()=>.999999, 1]]) {
      assert.deepEqual(rollImplicits(base, rng).map(mod => [mod.id, mod.stat, mod.value, mod.min, mod.max]), [
        [id, 'coldMin', min[index], min[0], min[1]],
        [id, 'coldMax', max[index], max[0], max[1]],
        [id, 'coldPenetration', -.1, -.1, -.1],
      ], english);
    }
  }
  assert.deepEqual(ITEM_BASES.slice(-35,-27).map(base => base.english), [
    'Horned Sceptre', 'Stag Sceptre', 'Sambar Sceptre', 'Morning Star', 'Solar Maul',
    'Gale Crown', 'Winter Crown', 'Blizzard Crown',
  ]);
});

test('ordinary cold crown equip, spell/attack stats, load and unequip consume every implicit', () => {
  for (const [english, min, max] of [['Gale Crown',3,5], ['Winter Crown',15,28], ['Blizzard Crown',75,115]]) {
    const {game, item} = equippedBase(english);
    const plain = structuredClone(game);
    act(plain, 'unequip', {id:item.id});
    for (const skillId of ['cleave', 'fireball']) {
      act(game, 'skill', {skillId});
      act(plain, 'skill', {skillId});
      const stats = getStats(game), before = getStats(plain);
      near(stats.coldMin - (before.coldMin || 0), min);
      near(stats.coldMax - (before.coldMax || 0), max);
      near(stats.coldPenetration - (before.coldPenetration || 0), -.1);
      const gear = gearStats(item, game, skillId === 'cleave');
      assert.deepEqual([gear.global.coldMin, gear.global.coldMax, gear.global.coldPenetration], [min,max,-.1]);
      const loaded = deserializeGame(serializeGame(game));
      assert.deepEqual(loaded.equipment.helmet.implicits, item.implicits);
      assert.deepEqual(getStats(loaded), stats);
      act(loaded, 'unequip', {id:item.id});
      assert.deepEqual(getStats(loaded), before);
    }
  }
});

test('derived PoB base tags expose real affix pools and normal alchemy for every restored crown', () => {
  assert.equal(POB_MOD_SOURCE.baseCount, ITEM_BASES.length);
  assert.equal(POB_BASE_TAG_IDS.length, ITEM_BASES.length);
  for (const english of ['Gale Crown', 'Winter Crown', 'Blizzard Crown']) {
    const {game, item} = equippedBase(english);
    const implicits = structuredClone(item.implicits);
    const pools = Object.fromEntries(['prefixes', 'suffixes'].map(side =>
      [side, new Set(pobModsForItem(item, side).map(mod => mod.id))]));
    assert.ok(pools.prefixes.size > 0, english);
    assert.ok(pools.suffixes.size > 0, english);
    game.currency.alchemy = 1;
    game.gold = 1e9;
    act(game, 'craft', {id:item.id, currency:'alchemy'});
    assert.equal(item.rarity, 'rare');
    assert.equal(game.currency.alchemy, 0);
    const count = item.prefixes.length + item.suffixes.length;
    assert.ok(count >= 4 && count <= 6, `${english}: ${count}`);
    for (const side of ['prefixes', 'suffixes']) {
      for (const mod of item[side]) assert.ok(pools[side].has(mod.id), `${english}: ${mod.id}`);
    }
    assert.deepEqual(item.implicits, implicits);
    const loaded = deserializeGame(serializeGame(game));
    assert.deepEqual(loaded.equipment.helmet, item);
    assert.deepEqual(getStats(loaded), getStats(game));
  }
});

test('cold crown penalty changes real direct mitigation, combines with penetration and leaves cold DoT alone', () => {
  const {game} = equippedBase('Blizzard Crown');
  const stats = getStats(game);
  const enemy = {isBoss:false, shock:0, shockTime:0, ailments:[]};
  near(outgoing(game, enemy, 100, {cold:1}, undefined, stats), 90);
  near(outgoing(game, enemy, 100, {cold:1}, undefined, {...stats,coldPenetration:0}), 100);
  near(outgoing(game, enemy, 100, {cold:1}, undefined, {...stats,coldPenetration:stats.coldPenetration+.15}), 105);
  near(outgoing(game, enemy, 100, {fire:1}, undefined, stats), 100);
  near(mitigateDamage({damageParts:{cold:100},penetration:{cold:stats.coldPenetration},mode:'dot'}).total,100);
  game.running = true;
  advanceGame(game, .25);
  Object.assign(game.enemy, {hp:1e6,maxHp:1e6,damage:0,interval:10});
  game.seed = 10000;
  for (let i = 0; i < 40 && !game.lastHit; i++) advanceGame(game, .05);
  assert.ok(game.lastHit, 'a real hit lands');
  assert.ok(game.lastHit.at <= game.elapsed);
  near(game.lastHit.mitigated, outgoing(game, game.enemy, game.lastHit.raw, game.lastHit.activeDamageParts, undefined, stats));
  const saved = serializeGame(game), live = deserializeGame(saved), offline = deserializeGame(saved);
  for (let i = 0; i < 40; i++) advanceGame(live, .25);
  claimOffline(offline, 10);
  assert.deepEqual(offline, live);
});

test('normal sceptres equip and unequip exact elemental penetration, including after reload', () => {
  for (const [english, value] of [['Horned Sceptre', .04], ['Stag Sceptre', .04], ['Sambar Sceptre', .06]]) {
    const {game, item} = equippedBase(english);
    const stats = getStats(game);
    near(stats.elementalPenetration, value);
    const control = {...stats, elementalPenetration: 0};
    const enemy = {isBoss: false};
    for (const type of ['fire', 'cold', 'lightning']) {
      const amount = outgoing(game, enemy, 100, {[type]: 100}, null, stats);
      const unpenetrated = outgoing(game, enemy, 100, {[type]: 100}, null, control);
      near(amount - unpenetrated, value * 100);
    }
    near(outgoing(game, enemy, 100, {physical: 100}, null, stats),
      outgoing(game, enemy, 100, {physical: 100}, null, control));
    near(outgoing(game, enemy, 100, {fire: 100}, 'ignite', stats),
      outgoing(game, enemy, 100, {fire: 100}, 'ignite', control));
    act(game, 'skill', {skillId: 'fireball'});
    near(getStats(game).elementalPenetration, value);
    const loaded = deserializeGame(serializeGame(game));
    assert.deepEqual(loaded.equipment.weapon, item);
    near(getStats(loaded).elementalPenetration, value);
    act(loaded, 'unequip', {id: item.id});
    near(getStats(loaded).elementalPenetration, 0);
    act(loaded, 'equip', {id: item.id});
    near(getStats(loaded).elementalPenetration, value);
  }
});

test('normal area bases increase automatic encounter coverage and preserve their effect on reload', () => {
  for (const english of ['Morning Star', 'Solar Maul']) {
    const {game, item} = equippedBase(english);
    // Cyclone is a discarded movement gem; fireball carries the area tag.
    act(game, 'skill', {skillId: 'fireball'});
    const stats = getStats(game);
    near(stats.areaOfEffectPct, .15);
    const withoutImplicit = structuredClone(game);
    withoutImplicit.equipment.weapon.implicits = [];
    withoutImplicit.equipment.weapon.implicit = null;
    near(stats.packLead - getStats(withoutImplicit).packLead, .15 * .35);
    near(stats.damagePct, getStats(withoutImplicit).damagePct);
    const loaded = deserializeGame(serializeGame(game));
    assert.deepEqual(loaded.equipment.weapon, item);
    near(getStats(loaded).packLead, stats.packLead);
    act(loaded, 'unequip', {id: item.id});
    near(getStats(loaded).areaOfEffectPct, 0);
    act(loaded, 'equip', {id: item.id});
    near(getStats(loaded).areaOfEffectPct, .15);
  }
});

test('weapon attack-speed and critical implicits change the local weapon rate and critical base', () => {
  for (const [english, stat, value, skillId] of [['Wyrm Mace', 'localAttackSpeed', .04, 'heavy'], ['Decimation Bow', 'localCritChancePct', .3, 'split']]) {
    const {game, item, base} = equippedBase(english);
    act(game, 'skill', {skillId});
    const stats = getStats(game), gear = gearStats(item, game, true);
    assert.equal(gear.global[stat], undefined, english);
    if (stat === 'localAttackSpeed') {
      near(gear.speed, base.properties.attack_rate * (1 + value));
      near(stats.weaponRate, gear.speed);
      const withoutImplicit = structuredClone(game);
      withoutImplicit.equipment.weapon.implicits = [];
      withoutImplicit.equipment.weapon.implicit = null;
      near(getStats(withoutImplicit).interval / stats.interval, 1 + value);
    } else {
      near(gear.crit, base.properties.critical_strike_chance / 10000 * (1 + value));
      near(stats.critChance, gear.crit * (1 + stats.critChancePct));
    }
    const loaded = deserializeGame(serializeGame(game));
    near(getStats(loaded).interval, stats.interval);
    near(getStats(loaded).critChance, stats.critChance);
    act(loaded, 'unequip', {id: item.id});
    act(loaded, 'equip', {id: item.id});
    near(getStats(loaded).weaponRate, stats.weaponRate);
    near(getStats(loaded).critChance, stats.critChance);
  }
});

test('flat accuracy, bleed chance and attack leech implicits belong to their own hand', () => {
  const itemSource = readPobSource('src/Classes/Item.lua');
  if (itemSource) {
    assert.ok(itemSource.includes('-- Convert accuracy, L/MGoH and PAD Leech modifiers to local'));
    assert.ok(itemSource.includes('mod.name == "BleedChance"'));
  }
  for (const [english, stat, value] of [
    ['Copper Sword', 'accuracy', 45],
    ['Smallsword', 'bleedChance', .15],
    ["Tiger's Paw", 'physicalLifeLeech', .016],
  ]) {
    const {game, item} = equippedBase(english);
    if (english === "Tiger's Paw") act(game, 'skill', {skillId: 'viper'});
    const gear = gearStats(item, game, true);
    near(gear.weapon[stat], value);
    assert.equal(gear.global[stat], undefined, english);
    const before = getStats(game);
    const offhandBase = byEnglish('Awl');
    const offhand = applyBase(generateItem(game, 100, 'normal', 'weapon', 'claw'), offhandBase);
    game.inventory.push(offhand);
    act(game, 'equip', {id: offhand.id, slot: 'offhand'});
    const dual = getStats(game);
    assert.equal(dual.dualWielding, true);
    if (stat === 'accuracy') near(before.accuracy - dual.accuracy, value / 2 * (1 + dual.accuracyPct));
    else near(dual[stat], value / 2);
    const loaded = deserializeGame(serializeGame(game));
    near(getStats(loaded)[stat], dual[stat]);
    act(loaded, 'unequip', {id: offhand.id});
    near(getStats(loaded)[stat], before[stat]);
  }
});

test('claw life and mana gained on hit are averaged per attacking hand and never reach spells', () => {
  const cache = readPobSource('src/Data/ModCache.lua');
  if (cache) for (const line of ['Grants 38 Life per Enemy Hit', 'Grants 14 Mana per Enemy Hit']) {
    const sourceLine = cache.split('\n').find(row => row.startsWith(`c[${JSON.stringify(line)}]`));
    assert.ok(sourceLine?.includes('var="{Hand}Attack"'), line);
  }
  const {game, item} = equippedBase('Gemini Claw');
  act(game, 'skill', {skillId: 'viper'});
  const gear = gearStats(item, game, true);
  assert.deepEqual([gear.weapon.lifeOnHit, gear.weapon.attackManaOnHit], [38, 14]);
  assert.equal(gear.global.lifeOnHit, undefined);
  assert.equal(gear.global.bonusManaHit, undefined);
  const single = getStats(game);
  near(single.lifeOnHit, 38);
  near(single.attackManaOnHit, 14);
  near(single.manaPerHit, 15);
  const offhand = applyBase(generateItem(game, 100, 'normal', 'weapon', 'claw'), byEnglish('Awl'));
  game.inventory.push(offhand);
  act(game, 'equip', {id: offhand.id, slot: 'offhand'});
  const dual = getStats(game);
  near(dual.lifeOnHit, (38 + 7) / 2);
  near(dual.attackManaOnHit, 7);
  near(dual.manaPerHit, 8);
  const loaded = deserializeGame(serializeGame(game));
  near(getStats(loaded).manaPerHit, 8);
  act(loaded, 'unequip', {id: offhand.id});
  near(getStats(loaded).lifeOnHit, 38);
  near(getStats(loaded).manaPerHit, 15);

  const caster = equippedBase('Glass Shank').game;
  const spellOffhand = applyBase(generateItem(caster, 100, 'normal', 'weapon', 'claw'), byEnglish('Gemini Claw'));
  caster.inventory.push(spellOffhand);
  act(caster, 'equip', {id: spellOffhand.id, slot: 'offhand'});
  act(caster, 'skill', {skillId: 'fireball'});
  near(getStats(caster).lifeOnHit, 0);
  near(getStats(caster).manaPerHit, 0);
  near(getStats(deserializeGame(serializeGame(caster))).manaPerHit, 0);
});

test('newly supported PoB base implicits feed existing character and combat stats', () => {
  const game = createGame('scion', 317);
  game.level = 100;
  equipGemAttributes(game);
  const rawhideGloves = applyBase(generateItem(game, 100, 'rare', 'gloves'), byEnglish('Rawhide Gloves'));
  rawhideGloves.prefixes = [];
  rawhideGloves.suffixes = [makePobMod(rawhideGloves, 'Dexterity9', () => .99999)];
  game.equipment.gloves = rawhideGloves;
  const equip = (english, skillId) => {
    const base = byEnglish(english);
    const item = generateItem(game, 100, 'normal', 'weapon', base.weaponType);
    applyBase(item, base);
    if (base.socketLimit > 0) item.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
    game.inventory.push(item);
    act(game, 'equip', {id: item.id});
    act(game, 'skill', {skillId});
    return getStats(game);
  };

  // Cyclone is a discarded movement gem; fireball carries the area tag.
  assert.equal(equip('Colossus Mallet', 'fireball').areaPct, .3);
  assert.ok(getStats(game).damagePct >= .3);

  assert.equal(equip('Dragoon Sword', 'reave').bleedChance, .2);
  assert.equal(equip("Tiger's Paw", 'reave').physicalLifeLeech, .016);
});

test('all playable bases preserve their identity and rolled stats in a current save', () => {
  const game = createGame('scion', 211);
  for (let i = 0; i < ITEM_BASES.length; i += game.inventoryLimit) {
    game.inventory = ITEM_BASES.slice(i, i + game.inventoryLimit).map(base => {
      const slot = base.slot === 'ring' ? 'ring1' : base.slot;
      const item = generateItem(game, 100, 'normal', slot, base.weaponType);
      return applyBase(item, base);
    });
    assert.deepEqual(deserializeGame(serializeGame(game)).inventory, game.inventory);
  }
});
