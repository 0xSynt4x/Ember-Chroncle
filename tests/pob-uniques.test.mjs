import test from 'node:test';
import assert from 'node:assert/strict';
import {applyBase, baseDefinition, basesFor, ITEM_BASES, UNIQUE_BASES, validateBase} from '../src/items/item-bases.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';
import {grantCorruption} from '../src/items/corruption.mjs';
import {createGame, generateItem, getStats, serializeGame, deserializeGame, perform, advanceGame, claimOffline, flaskFraction} from '../src/core/engine.mjs';
import {drinkManaFlask, manaFlaskBase} from '../src/combat/mana-flask.mjs';
import {recentWarcryCount} from '../src/skills/active-effects.mjs';
import {effectiveGemLevel} from '../src/core/systems.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {legendView} from '../src/ui/legend-view.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {
  POB_UNIQUES, POB_UNIQUE_SOURCE, POB_UNIQUE_UNSUPPORTED,
  applyPobUnique, applyUniqueAttributes, applyUniqueDefences, pobUniqueDefinition, pobUniquesFor, pobUniquesForSlot,
  pobUniqueLines, pobUniqueStats, rerollPobUnique, validatePobUnique, uniqueInDropPool,
  uniqueLineAnnotation,
} from '../src/items/pob-uniques.mjs';
import {isPreElderUnlockedUnique} from '../src/data/unique-era-data.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);
const finite = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const preparedGames = new WeakSet();
function runAction(game, type, payload) {
  const result = perform(game, type, payload);
  assert.ok(result.ok, result.message);
  return result;
}

function equipActiveGem(game, definitionId, {slot = 'weapon', index = 0, level = 1} = {}) {
  for (const group of equippedGemGroups(game)) {
    for (const active of group.active) {
      if (active.instance) runAction(game, 'gem-unsocket', {slot:group.equipmentSlot, index:active.socketIndex});
    }
  }
  return installGem(game, definitionId, {slot, index, level});
}

function makeGemReady(game, instance) {
  gemRuntimeFor(game, instance.id).actionTimer = 100;
}

function activeGemInstance(game) {
  const active = equippedGemGroups(game).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, '应有已装备的主动技能石实例');
  return active.instance;
}

function readyActiveGem(game) {
  const instance = activeGemInstance(game);
  makeGemReady(game, instance);
  return instance;
}

function resetActiveGem(game) {
  gemRuntimeFor(game, activeGemInstance(game).id).actionTimer = 0;
}

function make(def, roll = 0) {
  const slot = def.slot === 'ring' ? 'ring1' : def.slot;
  const item = {slot, level:def.dropLevel, weaponType:def.weaponType, prefixes:[], suffixes:[]};
  applyBase(item, baseDefinition(def));
  return applyPobUnique(item, def.id, () => roll);
}

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);

function wear(game, name, slot, roll = 0) {
  const def = find(name);
  if (!preparedGames.has(game)) {
    game.level = Math.max(game.level, 65, def.level, baseDefinition(def).requirements.level);
    equipGemAttributes(game);
    preparedGames.add(game);
  } else {
    game.level = Math.max(game.level, def.level, baseDefinition(def).requirements.level);
  }
  const target = slot ?? (def.slot === 'ring' ? 'ring1' : def.slot);
  const previousItem = game.equipment[target];
  const previousLayout = previousItem?.sockets ? {
    colors:[...previousItem.sockets.colors],
    gemIds:[...previousItem.sockets.gemIds],
    linkGroups:previousItem.sockets.linkGroups.map(indexes => [...indexes]),
  } : null;
  const linkedInstances = previousLayout?.gemIds
    .map((id, socketIndex) => id ? {socketIndex, id} : null).filter(Boolean) ?? [];
  for (const member of linkedInstances) runAction(game, 'gem-unsocket', {slot:target, index:member.socketIndex});
  const generated = generateItem(game, 100, 'unique', def.slot === 'weapon' ? 'weapon' : target, def.weaponType, def.id);
  game.equipment[target] = applyPobUnique(generated, def.id, () => roll);
  if (previousLayout) {
    generated.sockets = createSocketLayout([...previousLayout.colors], [...previousLayout.linkGroups]);
    for (const member of linkedInstances) runAction(game, 'gem-socket', {slot:target, index:member.socketIndex, id:member.id});
  }
  return generated;
}

function installGem(game, definitionId, {slot = 'weapon', index = 0, level = 1, quality = 0} = {}) {
  const item = game.equipment[slot];
  assert.ok(item, `cannot socket ${definitionId} into empty ${slot}`);
  if (!item.sockets || item.sockets.colors.length <= index) {
    const count = Math.max(index + 1, 1);
    item.sockets = createSocketLayout(
      Array(count).fill('白'),
      [Array.from({length:count}, (_, socketIndex) => socketIndex)],
    );
  }
  const instance = createGemInstance(game, definitionId, {level, quality});
  const result = perform(game, 'gem-socket', {slot, index, id:instance.id});
  assert.ok(result.ok, result.message);
  return instance;
}

function fight(name, classId = 'witch', level = 65, tier = 9, skillId = classId === 'duelist' ? 'cleave' : classId === 'ranger' ? 'split' : 'fireball') {
  const game = createGame(classId, 37);
  game.level = level;
  equipGemAttributes(game, tier);
  preparedGames.add(game);
  wear(game, name);
  const active = equipActiveGem(game, skillId, {level:Math.min(20, Math.max(1, Math.floor(level / 4)))});
  game.playerHp = getStats(game).maxHp;
  game.mana = getStats(game).manaCap;
  game.autoFlask = false;
  game.running = true;
  advanceGame(game, .25);
  Object.assign(game.enemy, {hp:1e7, maxHp:1e7, damage:1, interval:10});
  makeGemReady(game, active);
  return game;
}

test('战吼宝石释放后触发传奇攻击、施法、移动与元素增伤，四秒后失效', () => {
  const game = createGame('duelist', 46);
  game.level = 70;
  equipGemAttributes(game);
  wear(game, "Debeon's Dirge");
  wear(game, 'Deidbellow');
  const cry = createGemInstance(game, 'pob-enduring-cry', {level:20});
  assert.ok(perform(game, 'gem-socket', {slot:'weapon', index:1, id:cry.id}).ok);
  const before = getStats(game);
  game.playerHp = before.maxHp;
  game.mana = before.manaCap;
  game.autoFlask = false;
  for (const slot of game.flasks) slot.mode = 'off';
  game.running = true;
  advanceGame(game, .25);
  Object.assign(game.enemy, {hp:1e8, maxHp:1e8, damage:1, interval:10});
  near(getStats(game).elementalDamagePct, before.elementalDamagePct);
  advanceGame(game, .75);
  assert.equal(recentWarcryCount(game), 1);
  const during = getStats(game);
  near(during.attackSpeed - before.attackSpeed, .2);
  near(during.castSpeed - before.castSpeed, .2);
  near(during.movementSpeed - before.movementSpeed, .35);
  near(during.elementalDamagePct - before.elementalDamagePct, 1.5);
  assert.ok(during.interval < before.interval);
  assert.ok(during.damageParts.cold > before.damageParts.cold);
  advanceGame(game, 4);
  assert.equal(recentWarcryCount(game), 0);
  near(getStats(game).damageParts.cold, before.damageParts.cold);
  // Redblade Banner 战吼冷却恢复 +50%、Kaom's Command 战吼速度：
  // 以战吼宝石为主技能时应缩短其冷却与施放间隔。
  const cryGame = createGame('duelist', 47);
  cryGame.level = 70;
  equipGemAttributes(cryGame);
  equipActiveGem(cryGame, 'pob-enduring-cry', {level:20});
  const baseline = getStats(cryGame);
  wear(cryGame, 'Redblade Banner');
  wear(cryGame, "Kaom's Command");
  const boosted = getStats(cryGame);
  assert.ok(boosted.interval < baseline.interval,
    `warcry speed should shorten cast interval: ${boosted.interval} !< ${baseline.interval}`);
  near(boosted.cooldown, 8 / (8 / baseline.cooldown + .5));
});

test('时光之潮提高两种药剂回复并每三秒补充充能，等级影响持续时间和药效', () => {
  const game = createGame('witch', 46);
  const belt = wear(game, 'The Tides of Time', 'belt', 1);
  const stats = getStats(game);
  near(flaskFraction(game), .3 * 2 * 1.25);
  game.mana = 0;
  assert.ok(drinkManaFlask(game, stats));
  near(game.manaFlask.rate * game.manaFlask.remaining, manaFlaskBase(game.level).mana * 2 * 1.25);
  game.flaskCharges = game.manaFlask.charges = 0;
  game.running = true;
  advanceGame(game, .25);
  Object.assign(game.enemy, {hp:1e8, maxHp:1e8, damage:1, interval:10});
  advanceGame(game, 2.5);
  assert.equal(game.flaskCharges, 0);
  advanceGame(game, .25);
  assert.equal(game.flaskCharges, 3);
  assert.equal(game.manaFlask.charges, 3);
  assert.ok(pobUniqueLines(belt).some(line => line.text.endsWith('魔力药剂每 3 秒获得充能 +3')));
  wear(game, 'Nevalius Inheritance');
  game.level = 100;
  near(getStats(game).flaskEffectPct, .4);
  near(getStats(game).flaskDurationPct, -.5);
});

test('照亮范围联动攻击火伤、命中与清群先手，低于基础值时取消额外火伤', () => {
  const game = createGame('witch', 46);
  wear(game, 'Eclipse Solaris');
  const base = getStats(game);
  near(base.lightRadiusPct, .15);
  near(base.attackFireMin, 30);
  near(base.attackFireMax, 75);
  wear(game, 'Wreath of Phrecia');
  const bright = getStats(game);
  near(bright.lightRadiusPct, .3);
  near(bright.areaOfEffectPct, .15);
  near(bright.damagePct - base.damagePct, .3);
  near(bright.attackFireMin, 60);
  near(bright.attackFireMax, 150);
  assert.ok(bright.packLead > base.packLead);
  wear(game, 'Black Sun Crest');
  const dark = getStats(game);
  near(dark.lightRadiusPct, -.25);
  near(dark.attackFireMin ?? 0, 0);
  near(dark.attackFireMax ?? 0, 0);
  near(dark.packLead, 0);
  wear(game, 'Corona Solaris');
  const accuracy = getStats(game);
  near(accuracy.accuracyPct, accuracy.lightRadiusPct);
});

test('最终能量护盾影响攻击最大闪电伤害与分档再生，生命魔力取较低者附加火伤', () => {
  const game = createGame('duelist', 46);
  game.level = 100;
  const weapon = wear(game, 'Ephemeral Edge');
  const base = gearStats(weapon, game, true).weapon.attackLightningMax;
  const initial = getStats(game);
  wear(game, 'The Beast Fur Shawl');
  const shielded = getStats(game);
  assert.ok(shielded.damageParts.lightning > initial.damageParts.lightning);
  near(shielded.esRecoveryMod, 1.5);
  wear(game, 'Mask of the Spirit Drinker');
  const raised = getStats(game);
  near(raised.attackLightningMax, base + Math.floor(raised.energyShield * .1));
  assert.ok(raised.energyShield >= 1000 && raised.energyShield < 1500);
  near(raised.regen - shielded.regen, 150);
  const shield = wear(game, 'The Scales of Justice');
  near(gearStats(shield).shield.energyShield, 0);
  const balanced = getStats(game);
  const count = Math.floor(Math.min(balanced.fullLife, balanced.maxMana) / 100);
  near(balanced.fireMin, 3 * count);
  near(balanced.fireMax, 7 * count);
});

test('属性严格比较、低血与左栏魔法戒指分别控制免疫和暴击额外减伤', () => {
  const game = createGame('witch', 46);
  wear(game, 'Cyclopean Coil');
  for (const [values, expected] of [
    [[24, 24, 24], [0, 0, 0]], [[25, 24, 23], [1, 1, 0]], [[23, 24, 25], [0, 0, 1]],
  ]) {
    const [strength, dexterity, intelligence] = values;
    const result = {strength, dexterity, intelligence};
    applyUniqueAttributes(result, game);
    assert.deepEqual([result.igniteAvoidance ?? 0, result.freezeAvoidance ?? 0, result.shockAvoidance ?? 0], expected);
    near(result.damagePct, Math.floor(Math.min(...values) / 5) * .01);
  }
  game.equipment.belt = null;
  wear(game, 'Rise of the Phoenix');
  game.playerHp = getStats(game).maxHp;
  near(getStats(game).igniteAvoidance, 0);
  game.playerHp = 1;
  near(getStats(game).igniteAvoidance, 1);
  wear(game, "Viridi's Veil");
  game.equipment.ring2 = generateItem(game, 1, 'magic', 'ring2');
  near(getStats(game).reducedExtraCritDamageTaken, 0);
  game.equipment.ring1 = generateItem(game, 1, 'magic', 'ring1');
  near(getStats(game).reducedExtraCritDamageTaken, 1);
});

test('暮光长杖根据实际暴击和非暴击分别计时，四秒与八秒效果精确失效', () => {
  const game = fight('Duskdawn');
  const initial = getStats(game);
  near(initial.critMulti, 1.5 + initial.block); // base crit multiplier is 150%
  game.seed = 1;
  advanceGame(game, .25);
  assert.equal(game.lastHit.crit, true);
  near(getStats(game).spellDamagePct - initial.spellDamagePct, 1.2);
  const sinceCrit = game.elapsed;
  game.seed = 10000;
  readyActiveGem(game);
  advanceGame(game, .25);
  assert.equal(game.lastHit.crit, false);
  near(getStats(game).critMulti - initial.critMulti, .6);
  game.elapsed = sinceCrit + 4;
  near(getStats(game).spellDamagePct, initial.spellDamagePct);
  near(getStats(game).critMulti - initial.critMulti, .6);
  game.elapsed += .25;
  near(getStats(game).critMulti, initial.critMulti);
  wear(game, 'Shade of Solaris');
  const shade = getStats(game);
  assert.ok(shade.recentChecks.some(c => c.key === 'crit' && c.seconds === 8 && c.active));
  game.elapsed = sinceCrit + 8;
  near(shade.spellDamagePct - getStats(game).spellDamagePct, 2);
});

test('金缮在首次受击后切换为全域闪避，近期记录读档和离线刷新一致', () => {
  const game = fight('Kintsugi');
  // This case checks the first actual hit and timed buff, not an evasion roll.
  // Unwavering Stance preserves evasion rating while preventing evasion.
  game.allocated.push('pob-40907');
  const initial = getStats(game);
  assert.equal(initial.evasion, 0);
  near(initial.lessDamageTaken, .35);
  game.enemy.monsterMods = [];
  game.enemyTimer = game.enemy.interval;
  resetActiveGem(game);
  game.seed = 11928;
  advanceGame(game, .25);
  assert.equal(game.recent.hitTaken, game.elapsed);
  const hit = getStats(game);
  near(hit.lessDamageTaken, 0);
  near(hit.evasionRatingPct - initial.evasionRatingPct, 1);
  assert.ok(hit.evasionRating > initial.evasionRating);
  assert.deepEqual(hit.recentChecks.filter(c => c.key === 'hitTaken'), [{key:'hitTaken', seconds:4, active:true}]);
  const offline = structuredClone(game);
  advanceGame(game, 4);
  claimOffline(offline, 4);
  near(getStats(game).lessDamageTaken, .35);
  near(getStats(offline).lessDamageTaken, .35);
  near(offline.enemy.hp, game.enemy.hp);
  const save = createGame('witch', 62);
  save.level = 100;
  wear(save, 'Wondertrap');
  save.playerHp = 20;
  save.recent = {hitTaken:0,blockAttack:0,blockSpell:0,nonCrit:0,igniteEnemy:0,freezeEnemy:0};
  const restored = deserializeGame(serializeGame(save));
  assert.deepEqual(restored.recent, save.recent);
  near(getStats(restored).itemRarity, 1);
});

test('低血、满血和回满前后的伤害、攻速、恢复及稀有度以当前生命判断', () => {
  const game = fight('Redbeak', 'duelist', 1, 1);
  game.autoFlask = false;
  wear(game, "Ondar's Clasp");
  wear(game, 'Wondertrap');
  wear(game, 'Springleaf');
  game.playerHp = getStats(game).maxHp;
  const full = getStats(game);
  assert.deepEqual(full.uniqueLifeChecks, {low:false, full:true});
  game.playerHp--;
  const middle = getStats(game);
  near(full.attackSpeed - middle.attackSpeed, .3);
  assert.ok(middle.interval > full.interval);
  const low = structuredClone(game);
  low.playerHp = full.fullLife * .5;
  const weak = getStats(low);
  near(weak.damagePct - middle.damagePct, 1);
  near(weak.regen - middle.regen, 100);
  near(weak.itemRarity - middle.itemRarity, 1);
  low.playerHp = 10;
  low.seed = game.seed = 10000;
  advanceGame(game, .25);
  advanceGame(low, .25);
  assert.ok(low.lastHit.amount > game.lastHit.amount);
  advanceGame(low, Math.max(1, (weak.fullLife * .5 - low.playerHp) / Math.max(1, weak.regen) + .25));
  near(getStats(low).itemRarity, middle.itemRarity);
});

test('格挡攻法分开计时，持盾门槛仅取本地格挡，盾牌三防按完整档位折算', () => {
  const game = createGame('witch', 16);
  wear(game, 'Cerberus Limb');
  wear(game, "Daresso's Courage");
  game.playerHp = getStats(game).maxHp;
  const initial = getStats(game);
  assert.ok(initial.block < .3);
  game.recent.blockSpell = game.elapsed;
  near(getStats(game).block, .75);
  near(getStats(game).lifeLeech, 0);
  game.recent = {blockAttack:game.elapsed};
  near(getStats(game).spellBlock, .75);
  near(getStats(game).block, initial.block);
  game.recent = {};
  const shield = wear(game, 'Dawnbreaker');
  const defense = gearStats(shield).global;
  assert.ok(defense.block > .4);
  near(getStats(game).lifeLeech, .005);
  const result = {};
  applyUniqueAttributes(result, game, {armor:204,evasionRating:26,energyShield:24,block:.3});
  assert.deepEqual(result, {energyShield:40,armor:25,evasionRating:80,lifeLeech:.005});
  installGem(game, 'cleave');
  near(getStats(game).lifeLeech, 0);
  game.equipment.offhand = null;
  const empty = {};
  applyUniqueAttributes(empty, game);
  assert.deepEqual(empty, {});
});

test('雾墙近期格挡后失去满格挡，禁格挡与法术击中生命按真实战斗处理', () => {
  const game = fight("Cybil's Paw");
  wear(game, 'Mistwall');
  const before = getStats(game);
  near(before.block, .75);
  game.recent.block = game.elapsed;
  const after = getStats(game);
  assert.ok(after.block < before.block);
  near(before.spellDamagePct - after.spellDamagePct, (15 - Math.floor(after.block * 20)) * .08);
  wear(game, "Saffell's Frame");
  near(getStats(game).block, 0);
  game.playerHp = 40;
  for (const slot of game.flasks) slot.mode = 'off';
  game.seed = 10000;
  readyActiveGem(game);
  advanceGame(game, .25);
  near(game.playerHp, 40 + getStats(game).regen * .25 + 15);
});

test('限攻击、法术、武器种类和空副手的修正只进入对应伤害', () => {
  const game = createGame('ranger', 81);
  const body = wear(game, "Hyrri's Ire");
  assert.equal(pobUniqueStats(body, game, true).global.attackColdMin, 105);
  assert.equal(pobUniqueStats(body, game, false).global.attackColdMin, undefined);
  const weapon = wear(game, 'White Wind');
  assert.equal(pobUniqueStats(body, game, true).global.attackColdMin, undefined);
  near(pobUniqueStats(weapon, game, true).global.coldPct, 1);
  near(pobUniqueStats(weapon, game, true).global.suppression, .3);
  wear(game, 'Aegis Aurora');
  assert.equal(pobUniqueStats(weapon, game, true).global.coldPct, undefined);
  const belt = wear(game, 'Dyadian Dawn');
  near(pobUniqueStats(belt, game, true).global.igniteFaster, .35);
  assert.equal(pobUniqueStats(belt, game, false).global.igniteFaster, undefined);
  const dagger = wear(game, 'Divinarius');
  assert.equal(pobUniqueStats(dagger, game, true).global.critMulti, undefined);
  installGem(game, 'fireball');
  near(pobUniqueStats(dagger, game, false).global.critMulti, .6);
  game.recent.kill = game.elapsed;
  assert.equal(pobUniqueStats(dagger, game, false).global.critMulti, undefined);
  near(pobUniqueStats(dagger, game, false).global.spellCritChancePct, 2);
});

test('相对戒指、势力件数、装备腐化状态按实际穿戴位置判定', () => {
  const game = createGame('witch', 32);
  const elder = wear(game, 'Mark of the Elder', 'ring1');
  const shaper = wear(game, 'Mark of the Shaper', 'ring2');
  const chest = wear(game, 'The Eternity Shroud');
  const gloves = wear(game, "Blasphemer's Grasp");
  near(pobUniqueStats(elder, game).global.attackPct, .6);
  near(pobUniqueStats(shaper, game).global.spellDamagePct, .6);
  assert.deepEqual(pobUniqueDefinition(chest).flags, ['Shaper Item', 'Elder Item']);
  near(pobUniqueStats(chest, game).global.extraElementChaos, .06);
  near(pobUniqueStats(gloves, game).global.bleedDotMultiplier, .12);
  game.equipment.ring2 = null;
  near(pobUniqueStats(chest, game).global.extraElementChaos, .03);
  near(pobUniqueStats(gloves, game).global.bleedDotMultiplier, .12);
  assert.equal(pobUniqueStats(elder, game).global.attackPct, undefined);
  assert.equal(pobUniqueStats(shaper, game).global.spellDamagePct, undefined);
  const revelation = wear(game, "Shavronne's Revelation", 'ring2');
  assert.equal(pobUniqueStats(revelation, game).global.bonusMana, 250);
  game.equipment.ring1 = revelation;
  game.equipment.ring2 = null;
  assert.equal(pobUniqueStats(revelation, game).global.energyShield, 250);
  assert.equal(pobUniqueStats(revelation, game).global.bonusMana, undefined);
  const helm = wear(game, "Voll's Vision");
  assert.equal(pobUniqueStats(helm, game).global.regen, 400);
  revelation.corrupted = true;
  assert.equal(pobUniqueStats(helm, game).global.regen, undefined);
});

test('诗人之笔按角色等级整档提高宝石与攻击伤害，实用主义只数实际装入的宝石', () => {
  const game = createGame('witch', 17);
  const pen = wear(game, "The Poet's Pen");
  for (const [slot, english] of [['helmet', 'Iron Hat'], ['gloves', 'Iron Gauntlets']]) {
    const base = ITEM_BASES.find(entry => entry.english === english);
    const item = applyBase(generateItem(game, 100, 'rare', slot), base);
    item.prefixes = [];
    item.suffixes = [makePobMod(item, 'Strength6', () => .99999)];
    item.sockets = undefined; // generated sockets would pollute empty-socket counts below
    game.equipment[slot] = item;
  }
  pen.sockets = createSocketLayout(['蓝','白','红'], [[0,1],[2]]);
  const gem = installGem(game, 'fireball', {slot:'weapon', index:0});
  game.level = 24;
  equipGemAttributes(game, 3);
  const damage = getStats(game).damage;
  assert.equal(effectiveGemLevel(game, gem.definitionId, getStats(game)), 1);
  game.level++;
  assert.equal(effectiveGemLevel(game, gem.definitionId, getStats(game)), 2);
  assert.ok(getStats(game).damage > damage);
  assert.equal(pobUniqueStats(pen, game, true).local.attackMin, 24);
  assert.equal(pobUniqueStats(pen, game, true).local.attackMax, 40);
  game.level = 49;
  equipGemAttributes(game, 6);
  const body = wear(game, 'Pragmatism');
  body.sockets = createSocketLayout(['蓝','白','绿','红'], [[0,1],[2],[3]]);
  const moved = perform(game, 'gem-socket', {slot:'body', index:0, id:gem.id});
  assert.ok(moved.ok, moved.message);
  const fasterCasting = installGem(game, 'faster-casting', {slot:'body', index:1});
  assert.equal(effectiveGemLevel(game, gem.definitionId, getStats(game)), 9);
  const supports = game.equipment.body.sockets.gemIds;
  assert.ok(supports.includes(fasterCasting.id));
  const unsocketed = perform(game, 'gem-unsocket', {slot:'body', index:1});
  assert.ok(unsocketed.ok, unsocketed.message);
  assert.equal(effectiveGemLevel(game, gem.definitionId, getStats(game)), 11);
  installGem(game, 'faster-casting', {slot:'body', index:1});
  const amulet = wear(game, 'The Untouched Soul');
  const {global} = pobUniqueStats(amulet, game);
  assert.equal(global.maxHp, 80);
  assert.equal(global.accuracy, 225);
  assert.equal(global.bonusMana, 40);
  near(global.resistance, .12);
  body.sockets.colors[2] = '红';
  assert.equal(body.sockets.gemIds[0], gem.id);
  assert.equal(equippedGemGroups(game).flatMap(group => group.active)
    .some(active => active.instance?.id === gem.id), true);
  assert.equal(perform(game, 'socket', {id:'weapon'}).ok, false);
  assert.equal(pobUniqueStats(amulet, game).global.maxHp, 120);
});

test('传奇近战怒火按真实命中获得并折算额外火焰，法术和怒火上限单独验证', () => {
  const game = fight("Kaom's Primacy", 'duelist');
  const belt = wear(game, "Bear's Girdle");
  near(getStats(game).rageCap, 60);
  game.seed = 10000;
  advanceGame(game, .25);
  assert.equal(game.rage.value, 5);
  const after = getStats(game);
  near(after.extraPhysFire, .05);
  assert.ok(after.damageParts.fire > 0);
  const control = structuredClone(game);
  control.rage = {value:0,lastGain:null,lossProgress:0};
  game.seed = control.seed = 10000;
  readyActiveGem(game);
  readyActiveGem(control);
  for (const state of [control, game]) advanceGame(state, .25);
  assert.ok(game.lastHit.amount > control.lastHit.amount);
  game.equipment.belt = null;
  installGem(game, 'fireball');
  assert.equal(getStats(game).rageOnHit, 0);
  assert.equal(pobUniqueStats(belt).global.maxRage, 10);
  const gray = createGame('duelist', 18);
  wear(gray, 'The Grey Wind');
  const stats = getStats(gray);
  assert.equal(stats.attackFireMin, Math.floor(stats.fullLife * .06));
  near(stats.attackFireMax, stats.attackFireMin);
});

test('必定和概率获球传奇词缀保留有限数值并接入自动命中循环', () => {
  const terminus = make(find('Terminus Est'));
  const line = pobUniqueLines(terminus).find(entry => entry.original === 'Gain a Frenzy Charge on Critical Strike');
  assert.equal(line.text, '暴击获得狂怒球');
  assert.equal(line.mapped, true);

  const game = fight('Terminus Est', 'duelist');
  assert.equal(game.charges.enabled,true);
  game.seed = 1;
  advanceGame(game, .25);
  assert.equal(game.lastHit.crit, true);
  assert.equal(game.charges.stacks.frenzy.length, 1);
  assert.equal(getStats(game).frenzyChargeOnCrit, 1);
});

test('遗弃者的白孔稀有度按实际插槽计入掉落属性', () => {
  const game = createGame('witch', 62);
  const ring = wear(game, 'The Pariah', 'ring2');
  ring.sockets = socketLayoutWithMainLink(['白']);
  near(getStats(game).itemRarity, .6);
  ring.sockets.colors[0] = '红';
  assert.equal(getStats(game).itemRarity, 0);
});

test('点燃加速使每秒伤害与持续时间反向变化，总伤害保持一致', () => {
  const game = fight("The Draugur's Lantern");
  const control = structuredClone(game);
  const shield = game.equipment.offhand;
  const index = pobUniqueDefinition(shield).lines.findIndex(l => l.keys?.includes('igniteFaster'));
  shield.uniqueValues[index] = [20];
  for (const state of [game, control]) {
    state.seed = 1;
    advanceGame(state, .25);
    assert.equal(state.recent.igniteEnemy, state.elapsed);
  }
  const effect = game.enemy.ailments.find(a => a.kind === 'ignite');
  const base = control.enemy.ailments.find(a => a.kind === 'ignite');
  near(effect.rate / base.rate, 1.2 / 1.15);
  near(effect.remaining, 4 / 1.2);
  near(effect.rate * effect.remaining, base.rate * base.remaining);
  const helm = wear(game, "Usurper's Penance");
  game.charges.enabled = true;
  game.charges.stacks.frenzy.push(1, 1, 1);
  near(pobUniqueStats(helm, game).global.bleedFaster, .12);
  near(pobUniqueStats(make(find("Apep's Rage"))).global.poisonFaster, .3);
});

test('裂风按死亡时的冻结与感电状态独立提高实际掉落稀有度', () => {
  const game = fight('Windripper', 'ranger');
  assert.ok(perform(game, 'allocate-path', {nodeId:'pob-59370'}).ok);
  near(getStats(game).frozenItemRarity, .3);
  near(getStats(game).shockedItemRarity, .3);
  // Quantity is rolled per kill, so compare rarity distributions over fixed
  // seeds instead of a single guaranteed drop.
  const score = {normal:0, magic:1, rare:2, unique:3};
  const tally = (frozen, shocked) => {
    let items = 0, total = 0;
    for (let seed = 1; seed <= 256; seed++) {
      const state = structuredClone(game);
      state.seed = seed;

      const before = state.inventory.length;
      Object.assign(state.enemy, {hp:1, ailments:[{kind:'bleed',rate:1e4,remaining:1}],
        frozen:frozen ? 1 : 0, shockTime:shocked ? 1 : 0, shock:.2});
      advanceGame(state, .25);
      for (const item of state.inventory.slice(before)) { items++; total += score[item.rarity]; }
    }
    return total / items;
  };
  const plain = tally(false, false), frozen = tally(true, false);
  const shocked = tally(false, true), both = tally(true, true);
  assert.ok(frozen > plain, `frozen ${plain} -> ${frozen}`);
  assert.ok(shocked > plain, `shocked ${plain} -> ${shocked}`);
  assert.ok(both >= frozen && both >= shocked, `both ${both} vs ${frozen}/${shocked}`);
});

test('当前传奇按原文区分火焰转混沌、全元素转混沌及额外混沌伤害', () => {
  for (const [english, stat, min, max] of [
    ['Infernal Mantle', 'fireToChaos', 15, 15],
    ['The Consuming Dark', 'fireToChaos', 30, 30],
    ['Original Sin', 'elementToChaos', 100, 100],
    ['Incandescent Heart', 'extraElementChaos', 10, 20],
  ]) {
    for (const [roll, percent] of [[0, min], [1, max]]) {
      const item = make(find(english), roll);
      const {global, local} = pobUniqueStats(item);
      assert.equal(global[stat], percent / 100, english);
      assert.equal(local[stat], undefined, english);
      assert.equal(gearStats(item).global[stat], percent / 100, english);
      const lines = pobUniqueLines(item);
      assert.ok(lines.some(line => line.mapped && line.text.includes(`混沌伤害 +${percent}%`)), english);
      if (english === 'Incandescent Heart') assert.equal(global.elementToChaos, undefined);
    }
  }
});

test('传奇成功获得腐化隐式才覆盖原隐式，显式按原索引结算', () => {
  const item = make(find('Lifesprig'));
  item.level = 100;
  item.corrupted = true;
  const original = pobUniqueLines(item);
  assert.ok(original.some(line => line.implicit));
  assert.equal(pobUniqueStats(item).global.spellDamagePct, .28);
  const rolls = structuredClone(item.uniqueValues);
  grantCorruption({seed:777}, item, 2);
  assert.equal(item.corruptionMods.length, 2);
  assert.deepEqual(pobUniqueLines(item), original.filter(line => !line.implicit));
  assert.equal(pobUniqueStats(item).global.spellDamagePct, .2);
  assert.deepEqual(item.uniqueValues, rolls);
  assert.ok(validatePobUnique(item));
});

test('17 张装备表仅保留当前变体，版本、替换基底与同名分支可追溯', () => {
  assert.equal(POB_UNIQUE_SOURCE.files.length, 17);
  assert.equal(POB_UNIQUE_SOURCE.total, 1075);
  assert.equal(POB_UNIQUES.length + POB_UNIQUE_UNSUPPORTED.length, POB_UNIQUE_SOURCE.total);
  assert.equal(new Set(POB_UNIQUES.map(def => def.id)).size, POB_UNIQUES.length);
  assert.equal(POB_UNIQUES.filter(def => def.english === "Doryani's Delusion").length, 3);
  const wand = find("Apep's Rage");
  assert.equal(wand.baseName, 'Omen Wand');
  assert.deepEqual(wand.lines.filter(line => line.implicit).map(line => line.text), ['(27-31)% increased Spell Damage']);
  assert.equal(pobUniqueStats(make(wand)).global.spellChaosMin, 90);
  assert.equal(pobUniqueStats(make(find("Replica Atziri's Acuity"))).global.critChancePct, .4);
  assert.equal(find("Berek's Grip").baseName, 'Two-Stone Ring (Cold/Lightning)');
  assert.equal(find("Berek's Pass").baseName, 'Two-Stone Ring (Fire/Cold)');
  assert.equal(find('Echoes of Creation').baseName, 'Royal Burgonet');
  assert.deepEqual(find('Echoes of Creation').flags, ['Shaper Item']);
  assert.equal(find("Gorgon's Gaze").baseName, 'Regicide Mask');
  assert.equal(find('Replica Gifts from Above').baseName, 'Diamond Ring');
  assert.deepEqual(POB_UNIQUE_UNSUPPORTED, []);
  assert.equal(find('Duskdawn').baseName, 'Maelström Staff');
  assert.equal(baseDefinition(find('Duskdawn')).english, 'Maelstrom Staff');
});

test('传奇专属基底只通过指定传奇创建，126 件新匹配传奇都可完整读档', () => {
  assert.equal(UNIQUE_BASES.length, 65);
  const newlyMatched = POB_UNIQUES.filter(def => baseDefinition(def).uniqueOnly || def.baseName === 'Maelström Staff');
  assert.equal(newlyMatched.length, 126);
  for (const base of UNIQUE_BASES) {
    assert.ok(!ITEM_BASES.includes(base));
    assert.ok(!basesFor(base.slot, base.weaponType).includes(base));
    // Drop-pool ruling: restricted uniques are in the ordinary pool, but a
    // unique-only base only ever yields its designated uniques.
    assert.ok(pobUniquesFor(base.id).every(def => def.baseId === base.id
      && (def.restricted || isPreElderUnlockedUnique(def))), base.english);
    assert.ok(newlyMatched.some(def => def.baseId === base.id), base.english);
  }
  const game = createGame('witch', 901);
  for (let i = 0; i < newlyMatched.length; i += game.inventoryLimit) {
    game.inventory = newlyMatched.slice(i, i + game.inventoryLimit).map(def =>
      generateItem(game, 100, 'unique', undefined, undefined, def.id));
    assert.deepEqual(deserializeGame(serializeGame(game)).inventory, game.inventory);
  }
  const item = make(find('Faithguard'));
  assert.throws(() => validateBase({...item, rarity:'normal'}, finite), /指定传奇/);
  assert.throws(() => validateBase({...item, base:{ward:48}}, finite), /基底数值/);
});

test('结界在指定传奇、图鉴、读档与远古石变更中保持一致', () => {
  const game = createGame('witch', 30);
  const def = find('Faithguard');
  const item = generateItem(game, 100, 'unique', 'helmet', undefined, def.id);
  assert.deepEqual(baseDefinition(item).properties.ward, {min:41, max:47});
  assert.equal(POB_UNIQUES.filter(row => baseDefinition(row).properties.ward).length, 5);
  assert.ok(item.base.ward >= 41 && item.base.ward <= 47);
  assert.equal(pobUniqueStats(make(def, 1)).local.wardPct, .35);
  const factor = 1 + pobUniqueStats(item).local.wardPct;
  assert.equal(gearStats(item).global.ward, item.base.ward * item.defenseRoll * factor);
  const view = legendView(game, 'helmet', undefined, def.id);
  assert.match(view.body, /信仰之卫 · 符文战盔/);
  assert.match(view.body, /基底结界 41–47/);
  assert.match(view.actions, /兑换「信仰之卫」/);
  game.inventory.push(item);
  game.currency.ancient = 1;
  assert.ok(perform(game, 'craft', {id:item.id, currency:'ancient'}).ok);
  assert.notEqual(item.uniqueId, def.id);
  assert.ok(ITEM_BASES.includes(baseDefinition(item)));
  assert.equal(item.base.ward, undefined);
  assert.ok(validatePobUnique(item));
  assert.deepEqual(deserializeGame(serializeGame(game)).inventory, game.inventory);
});

test('真实主副手、双持、技能类型、等级和传奇件数决定对应效果', () => {
  const axe = make(find('Dyadus'));
  const sword = make(find('Prismatic Eclipse'));
  const game = createGame('duelist', 9);
  game.equipment.weapon = axe;
  game.equipment.offhand = sword;
  assert.equal(pobUniqueStats(axe, game, true).local.attackFireMin, 255);
  assert.equal(pobUniqueStats(axe, game, true).local.attackColdMin, undefined);
  assert.equal(pobUniqueStats(axe, game, true).global.igniteChance, .25);
  assert.equal(pobUniqueStats(sword, game, true).global.block, .08);
  game.equipment.weapon = sword;
  game.equipment.offhand = axe;
  assert.equal(pobUniqueStats(axe, game, true).local.attackFireMin, undefined);
  assert.equal(pobUniqueStats(axe, game, true).local.attackColdMin, 255);
  assert.equal(pobUniqueStats(axe, game, true).global.igniteChance, undefined);
  game.equipment.offhand = null;
  assert.equal(pobUniqueStats(sword, game, true).global.block, undefined);
  const eyes = make(find('Crown of Eyes'));
  assert.equal(pobUniqueStats(eyes, game, true).global.lifeLeech, .004);
  assert.equal(pobUniqueStats(eyes, game, false).global.lifeLeech, undefined);
  const seal = make(find('Perandus Signet'));
  game.equipment.ring1 = seal;
  assert.equal(pobUniqueStats(seal, game).global.intelligencePct, .04);
  game.level = 40;
  assert.equal(pobUniqueStats(make(find('Kikazaru')), game).global.regen, 120);
  assert.equal(pobUniqueStats(make(find('Oni-Goroshi')), game).global.attackMax, 120);
});

test('暴击球起落同步影响潜能魔棒、闪耀的法伤、点伤、暴击和格挡', () => {
  const game = createGame('witch', 711);
  game.level = 100;
  equipGemAttributes(game);
  assert.ok(perform(game, 'allocate-path', {nodeId:'pob-27929'}).ok);
  const wand = make(find('Void Battery'));
  const shimmeron = make(find('Shimmeron'));
  game.equipment.weapon = wand;
  game.charges.enabled = true;
  const initial = getStats(game);
  assert.equal(initial.maxPowerCharges, 1);
  assert.equal(initial.chargeCounts.power, 0);
  game.charges.stacks.power.push(1, 1, 1);
  const charged = getStats(game);
  assert.equal(charged.chargeCounts.power, 3);
  assert.ok(Math.abs(charged.spellDamagePct - initial.spellDamagePct - .3) < 1e-8);
  const {global} = pobUniqueStats(shimmeron, game, false);
  assert.equal(global.spellBlock, .06);
  assert.equal(global.critMulti, .18);
  assert.equal(global.spellCritFlat, .009);
  assert.equal(global.spellLightningMin, 9);
  assert.equal(global.spellLightningMax, 45);
  game.charges.enabled = false;
  assert.equal(pobUniqueStats(shimmeron, game).global.spellBlock, undefined);
});

test('基石、格挡回复、击杀回复、终结、技能石等级和消耗均取当前传奇原文', () => {
  for (const [name, key, value] of [
    ['Aegis Aurora','esOnBlockPerArmour',.02], ['The Anvil','lifeOnBlock',34], ['The Anvil','manaOnBlock',18],
    ['The Anvil','maxBlock',.03], ['Shadowstitch','esOnKillPct',.03], ['Soul Tether','lifeAsExtraES',.04],
    ['Relentless Fury','cullingStrike',.1], ['Lifesprig','socketedSpellGemLevel',1], ['Praxis','manaCostFlat',-4],
    ['Cloak of Defiance','mindOverMatter',1], ["Geofri's Sanctuary",'zealotsOath',1], ['Crown of Thorns','painAttunement',1],
    ['Repentance','ironWill',1], ['Giantsbane','ironGrip',1], ["Kaom's Roots",'unwaveringStance',1],
    ["Cadigan's Crown",'battlemage',1], ["Cadigan's Crown",'noCrit',1], ['Skyforth','noLifeRegen',1],
  ]) assert.equal(pobUniqueStats(make(find(name))).global[key], value, `${name} ${key}`);
  assert.equal(pobUniqueStats(make(find('The Tempestuous Steel'))).local.hitsCantBeEvaded, 1);
  assert.ok(pobUniqueLines(make(find('Lifesprig'))).some(line => line.text === '插槽内法术宝石等级 +1'));
});

test('三维分档在最终属性上取整，达成指定门槛才获得抗性或投射物攻击加成', () => {
  const game = createGame('ranger', 42);
  game.equipment.belt = make(find('The Nomad'));
  game.equipment.gloves = make(find("Shaper's Touch"));
  const below = {strength:199, dexterity:199, intelligence:199};
  applyUniqueAttributes(below, game);
  assert.equal(below.resistance, undefined);
  assert.equal(below.attackPct, undefined);
  assert.equal(below.bonusMana, 49);
  assert.equal(below.maxHp, 49);
  assert.equal(below.accuracy, 198);
  assert.equal(below.energyShieldPct, .19);
  const at = {strength:200, dexterity:200, intelligence:200};
  applyUniqueAttributes(at, game);
  assert.equal(at.resistance, .2);
  assert.equal(at.attackPct, .4);
  assert.equal(at.bonusMana, 50);
  assert.equal(at.maxHp, 50);
  assert.equal(at.accuracy, 200);
  installGem(game, 'cleave');
  const melee = {strength:200, dexterity:200};
  applyUniqueAttributes(melee, game);
  assert.equal(melee.attackPct, undefined);
  assert.equal(melee.physicalAttackPct, .4);
  const text = pobUniqueLines(game.equipment.belt);
  assert.ok(text.some(line => line.text === '力量达到 200 时 · 所有元素抗性 +20%'));
});

test('限定本武器的智慧附加闪电伤害遵守双持交替规则', () => {
  const game = createGame('duelist', 5);
  game.level = 100;
  equipGemAttributes(game);
  const claw = find('Hand of Wisdom and Action');
  game.equipment.weapon = generateItem(game, 100, 'unique', 'weapon', 'claw', claw.id);
  const single = getStats(game);
  const tiers = Math.floor(single.intelligence / 10);
  assert.ok(tiers > 0);
  assert.equal(single.attackLightningMin, tiers);
  assert.equal(single.attackLightningMax, 12 * tiers);
  game.equipment.offhand = generateItem(game, 100, 'normal', 'weapon', 'claw');
  const dual = getStats(game);
  assert.equal(dual.dualWielding, true);
  assert.equal(dual.attackLightningMin, tiers / 2);
  assert.equal(dual.attackLightningMax, 6 * tiers);
  assert.ok(dual.damageParts.lightning < single.damageParts.lightning);
});

test('护甲、闪避与命中按最终数值计算分档，森林之后的移速受上限约束', () => {
  const game = createGame('duelist', 51);
  game.equipment.gloves = make(find('Oskarm'));
  game.equipment.body = make(find('Queen of the Forest'));
  game.equipment.belt = make(find('Perseverance'));
  const stats = {armor:999, evasionRating:50000, accuracy:999};
  applyUniqueDefences(stats, game);
  assert.equal(stats.attackPct, .04);
  assert.equal(stats.critChancePct, .08);
  assert.equal(stats.movementSpeed, .75);
  installGem(game, 'fireball');
  const caster = {accuracy:999};
  applyUniqueDefences(caster, game);
  assert.equal(caster.critChancePct, undefined);
});

test('夜之触按总计结界的 10% 附加混沌点伤，进入实际技能伤害', () => {
  const game = createGame('witch', 47);
  game.level = 100;
  equipGemAttributes(game);
  game.running = true;
  advanceGame(game, .25);
  game.enemy.hp = game.enemy.maxHp = 1e6;
  const gloves = generateItem(game, 100, 'unique', 'gloves', undefined, find('Nightgrip').id);
  const control = structuredClone(game);
  game.equipment.gloves = gloves;
  const stats = getStats(game);
  assert.ok(stats.ward > 0);
  assert.equal(stats.chaosMin, Math.floor(stats.ward * .1));
  assert.equal(stats.chaosMax, stats.chaosMin);
  assert.ok(stats.damageParts.chaos > 0);
  assert.equal(getStats(control).damageParts.chaos, 0);
  advanceGame(game, 1.25);
  advanceGame(control, 1.25);
  assert.ok(game.enemy.hp < control.enemy.hp);
});

test('破晓盾有超过 40% 的本地格挡，双持终结使用最高比例，装备禁止暴击覆盖基础暴击', () => {
  const game = createGame('duelist', 52);
  game.level = 100;
  equipGemAttributes(game);
  const shield = generateItem(game, 100, 'unique', 'offhand', undefined, find('Dawnbreaker').id);
  for (const [roll, percent] of [[0,43], [1,48]]) {
    applyPobUnique(shield, shield.uniqueId, () => roll);
    assert.equal(Math.round(gearStats(shield).global.block * 100), percent);
  }
  const fury = () => generateItem(game, 100, 'unique', 'weapon', 'axe', find('Relentless Fury').id);
  game.equipment.weapon = fury();
  assert.equal(getStats(game).cullingStrike, .1);
  game.equipment.offhand = fury();
  assert.equal(getStats(game).cullingStrike, .1);
  installGem(game, 'cleave', {level:20});
  game.playerHp = getStats(game).maxHp;
  game.mana = getStats(game).manaCap;
  game.running = true;
  advanceGame(game, .25);
  for (const fraction of [.15, .1]) {
    const copy = structuredClone(game);
    const enemy = copy.enemy;
    enemy.maxHp = 1e6;
    enemy.hp = enemy.maxHp * fraction;
    readyActiveGem(copy);
    copy.mana = getStats(copy).manaCap;
    advanceGame(copy, .25);
    assert.ok(enemy.directDamage > 0);
    assert.equal(enemy.cullDamage > 0, fraction === .1);
    assert.equal(enemy.hp === 0, fraction === .1);
  }
  game.equipment.helmet = generateItem(game, 100, 'unique', 'helmet', undefined, find("Cadigan's Crown").id);
  assert.equal(getStats(game).critChance, 0);
});

test('普通池严格按具体基底、等级、部位、武器类别与原作来源过滤', () => {
  const headhunter = find('Headhunter');
  assert.equal(headhunter.level, 40);
  assert.ok(!pobUniquesFor(headhunter.baseId, 39).includes(headhunter));
  assert.ok(pobUniquesFor(headhunter.baseId, 40).includes(headhunter));
  assert.ok(pobUniquesFor(headhunter.baseId).includes(find('Replica Headhunter'))); // 传奇全部接入，仿品也进池
  assert.match(find('Dreadsurge').source, /No longer obtainable/);
  assert.ok(pobUniquesFor(find('Dreadarc').baseId).includes(find('Dreadsurge'))); // 已绝版件也进池
  // Tabula Rasa 快照已按 ≤3.1 年代解锁名单重建，特殊插槽来源仍保留。
  assert.equal(find('Tabula Rasa').restricted, false);
  assert.ok(isPreElderUnlockedUnique(find('Tabula Rasa')));
  assert.ok(find('Tabula Rasa').restrictions.length > 0);
  assert.ok(pobUniquesForSlot('body').includes(find('Tabula Rasa')));
  assert.ok(pobUniquesForSlot('weapon', 1, 'wand').includes(find('Lifesprig')));
  assert.deepEqual(pobUniquesForSlot('ring1'), pobUniquesForSlot('ring2'));
  assert.ok(pobUniquesForSlot('weapon', 100, 'axe').every(def => def.weaponType === 'axe'));
  assert.equal(POB_UNIQUES.filter(def => !def.restricted).length, POB_UNIQUE_SOURCE.ordinary);
  for (const def of POB_UNIQUES) {
    assert.equal(pobUniquesFor(def.baseId).includes(def), uniqueInDropPool(def), def.english);
    if ((def.source || def.english.startsWith('Replica ')) && !isPreElderUnlockedUnique(def)) {
      assert.ok(def.restricted, def.english);
    }
  }
});

test('所有可创建传奇的上下限、显示、基底校验和读档结构一致', () => {
  for (const def of POB_UNIQUES) {
    for (const roll of [0, 1]) {
      const item = JSON.parse(JSON.stringify(make(def, roll)));
      assert.equal(pobUniqueDefinition(item), def);
      assert.ok(validatePobUnique(item));
      validateBase(item, finite);
      const lines = pobUniqueLines(item);
      assert.equal(lines.length, def.lines.length);
      for (const [i, line] of lines.entries()) {
        assert.equal(line.original, def.lines[i].text);
        // 标注由注册表驱动：生效/纯外观 flavour 不标，工艺系统标未开放，
        // 未实现标未生效，不做系统标本游戏不做X。
        assert.equal(line.note, uniqueLineAnnotation(def, i).note, `${def.english} ${line.text}`);
        assert.equal(line.text.includes('（未生效）'), line.note === '未生效', `${def.english} ${line.text}`);
        assert.equal(line.text.includes('（工艺系统未开放）'), line.note === '工艺系统未开放', `${def.english} ${line.text}`);
        assert.doesNotMatch(line.text, /undefined|NaN/);
        assert.deepEqual(item.uniqueValues[i], def.lines[i].ranges.map(range => roll ? range.max : range.min));
      }
      for (const stats of Object.values(pobUniqueStats(item))) assert.ok(Object.values(stats).every(Number.isFinite), def.english);
    }
  }
});

test('传奇召唤物持续时间、速度与格挡词缀进入挂机运行数值', () => {
  const game = createGame('witch', 46);
  game.level = 100;
  wear(game, "Speaker's Wreath", undefined, 1);
  let stats = getStats(game);
  near(stats.minionAttackSpeed, Math.floor(stats.dexterity / 50) * .02);
  near(stats.minionMovementSpeed, Math.floor(stats.dexterity / 50) * .02);

  wear(game, 'The Broken Elegy', undefined, 1);
  stats = getStats(game);
  near(stats.minionDurationPct, .31);
  wear(game, 'Skullhead', undefined, 1);
  stats = getStats(game);
  near(stats.minionBlock, .25);
  near(stats.minionSpellBlock, .25);

  const spiritGem = installGem(game, 'summon-raging-spirit');
  gemRuntimeFor(game, spiritGem.id).actionTimer = 100;
  game.playerHp = stats.maxHp;
  game.mana = stats.manaCap;
  game.autoFlask = false;
  game.running = true;
  advanceGame(game, .25);
  Object.assign(game.enemy, {hp:1e8, maxHp:1e8, damage:0, interval:100});
  advanceGame(game, .25);
  const spirit = game.allies.units.find(unit => unit.family === 'summon-raging-spirit');
  assert.ok(spirit, 'the equipped summon gem should summon a raging spirit');
  assert.ok(spirit.ttl > 6, '31% minion duration should keep the spirit alive for more than 6 seconds');
});

test('传奇光环范围词缀提高挂机战斗中的友军光环覆盖率', () => {
  const definitions = POB_UNIQUES.flatMap(def => def.lines
    .filter(line => line.text.includes('increased Area of Effect of Aura Skills'))
    .map(line => ({def,line})));
  assert.equal(definitions.length, 9);
  for (const {def,line} of definitions) {
    const item = make(def, 1);
    const active = pobUniqueLines(item).find(entry => entry.original === line.text);
    assert.equal(active.mapped, true, def.english + ' ' + line.text);
    assert.doesNotMatch(active.text, /未生效|NaN/);
  }

  const game = createGame('witch', 78);
  game.level = 100;
  wear(game, "Victario's Influence", undefined, 1);
  const stats = getStats(game);
  near(stats.auraAreaPct, .4);
  near(stats.allyAuraCoverage, .7);
});

test('传奇对流血敌人的攻击伤害词缀只在敌人流血时生效', () => {
  const game = createGame('shadow', 79);
  game.enemy = {ailments:[]};
  for (const name of ['Goredrill','Sanguine Gambol','Haemophilia']) {
    const item = make(find(name), 1);
    assert.equal(pobUniqueStats(item, game, true).global.attackPct, undefined, name);
    game.enemy.ailments = [{kind:'bleed',remaining:2,rate:10}];
    near(pobUniqueStats(item, game, true).global.attackPct, .4);
    assert.equal(pobUniqueStats(item, game, false).global.attackPct, undefined, name);
    const line = pobUniqueLines(item).find(entry => entry.original.includes('Attack Damage against Bleeding Enemies'));
    assert.equal(line.mapped, true, name);
    assert.doesNotMatch(line.text, /未生效|NaN/);
    game.enemy.ailments = [];
  }
});

test('武器和盾牌局部属性与全域修正分离，复合词条共享数值', () => {
  assert.deepEqual(pobUniqueStats(make(find('Dreadarc'))), {
    local:{attackMin:5, attackMax:20, attackFireMin:5, attackFireMax:20, localAttackSpeed:.07},
    global:{fireResistance:.15, movementSpeed:.05},
  });
  assert.deepEqual(pobUniqueStats(make(find('Aegis Aurora'))).local, {armorPct:3, energyShieldPct:3, block:.06});
  const grip = pobUniqueStats(make(find("Berek's Grip"), 1)).global;
  assert.equal(grip.coldResistance, .16);
  assert.equal(grip.lightningResistance, .16);
  assert.equal(grip.lightningMin, 1);
  assert.equal(grip.lightningMax, 70);
  const conditional = make(find('Dusktoe'));
  assert.equal(pobUniqueStats(conditional).global.chaosResistance, undefined);
  // 药剂期间才生效的条件词条：数值受条件门控，但词条本身已生效，不标未生效。
  assert.match(pobUniqueLines(conditional).at(-1).text, /任意药剂效果期间/);
  assert.doesNotMatch(pobUniqueLines(conditional).at(-1).text, /未生效/);
  assert.equal(pobUniqueStats(make(find('Echoforge'))).global.maxHp, -200);
  assert.equal(pobUniqueStats(make(find('Echoforge'))).local.localAttackSpeed, .16);
});

test('传奇物品全局调整物品与宝石属性需求，指定装备可免除自身需求', () => {
  for (const [name, expected] of [
    ["Atziri's Foible", -.25], ["Replica Atziri's Foible", -.25],
    ["Rashkaldor's Patience", .1], ["Zerphi's Heart", .5],
  ]) {
    assert.equal(pobUniqueStats(make(find(name))).global.globalAttributeRequirementsPct, expected, name);
  }
  for (const name of ["Dialla's Malefaction", 'Wreath of Phrecia']) {
    assert.equal(pobUniqueStats(make(find(name))).local.ignoreAttributeRequirements, 1, name);
  }
});

test('无物理伤害令当前武器品质加成后的物伤归零，保留元素伤害', () => {
  const weapons = POB_UNIQUES.filter(def => def.lines.some(line => line.text === 'No Physical Damage'));
  assert.equal(weapons.length, 8);
  for (const def of weapons) {
    for (const quality of [0, 20, 30]) {
      const item = {...make(def), quality};
      const {weapon, properties} = gearStats(item);
      assert.equal(weapon.damage, 0, `${def.english}, quality ${quality}`);
      assert.equal(weapon.physicalSpread, 0, def.english);
      assert.equal(properties.weapon.physicalMin, 0, def.english);
      assert.equal(properties.weapon.physicalMax, 0, def.english);
      assert.equal(pobUniqueStats(item).local.noPhysicalDamage, 1);
      assert.equal(pobUniqueStats(item).global.physicalPct, undefined);
      if (def.english === 'Storm Cloud') {
        assert.equal(weapon.attackLightningMin, 1);
        assert.equal(weapon.attackLightningMax, 85);
      }
    }
  }
});

test('祝福与神圣分别重掷隐式与显式，包括小数、负数和固定值', () => {
  const item = make(find('Headhunter'));
  const base = structuredClone(item.implicits);
  assert.equal(pobUniqueStats(item).global.maxHp, 75);
  rerollPobUnique(item, () => 1);
  assert.equal(pobUniqueStats(item).global.maxHp, 85);
  rerollPobUnique(item, () => 1, true);
  assert.equal(pobUniqueStats(item).global.maxHp, 100);
  assert.deepEqual(item.implicits, base);
  assert.equal(pobUniqueStats(make(find('Crest of Perandus'), 1)).global.regen, 7.5);
  const before = structuredClone(item);
  assert.throws(() => applyPobUnique(item, find('Dreadarc')), /基底/);
  assert.throws(() => rerollPobUnique(item, () => NaN), /随机值/);
  assert.deepEqual(item, before);
  assert.deepEqual(pobUniqueStats({rarity:'rare'}), {global:{}, local:{}});
  assert.deepEqual(pobUniqueLines(null), []);
});

test('伪造身份、普通前后缀、数量、数值边界和小数步长均被拒绝', () => {
  const item = make(find('Crest of Perandus'));
  const index = pobUniqueDefinition(item).lines.findIndex(line => line.text.includes('5-7.5'));
  for (const mutate of [
    i => i.uniqueId = '__proto__', i => i.name = '伪造', i => i.baseId = 'bad', i => i.level = 0,
    i => i.rarity = 'rare', i => i.slot = 'ring1', i => i.prefixes.push({}), i => i.uniqueValues.pop(),
    i => i.uniqueValues[index] = [5.05], i => i.uniqueValues[index] = ['5'], i => i.uniqueValues[index] = [7.6],
    i => i.uniqueValues[index] = [NaN], i => i.uniqueValues[index].push(5),
  ]) {
    const forged = structuredClone(item);
    mutate(forged);
    assert.throws(() => validatePobUnique(forged), /传奇/);
  }
});
