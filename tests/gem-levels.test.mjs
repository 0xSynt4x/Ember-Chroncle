import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, deserializeGame, generateItem, getStats, perform, previewEquipment, previewSwap, serializeGame,
} from '../src/core/engine.mjs';
import {
  effectiveGemLevel, gemDamageMultiplier, gemLevelInfo, gemTrainingCap, gemXpForLevel, grantGemXp,
  nativeSkillDamage, supportBonuses,
  linkedGemLevel, supportSource,
} from '../src/core/systems.mjs';
import {gemLevelLabel, gemLevelStat, gemRequirements, gemRequirementReason} from '../src/skills/gem-levels.mjs';
import {socketInfo} from '../src/items/sockets.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {POB_UNIQUES, applyPobUnique} from '../src/items/pob-uniques.mjs';
import {SKILLS, SUPPORTS} from '../src/skills/skill-data.mjs';
import {createGemInstance, socketGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemTileTip, renderSkillTiles} from '../src/ui/skill-tiles.mjs';
import {linkSupports, setGemInstanceProgress} from './support-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

const reload = s => deserializeGame(serializeGame(s));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);

function itemFor(s, name) {
  const base = ITEM_BASES.find(entry => entry.english === name);
  const item = generateItem(s, 90, 'normal', base.slot, base.weaponType);
  applyBase(item, base);
  item.sockets = socketLayoutWithMainLink(['白','白']);
  s.inventory.push(item);
  return item;
}

function equip(s, item, slot = item.slot) {
  const result = perform(s, 'equip', {id:item.id, slot});
  assert.ok(result.ok, result.message);
}

function socketGroupOnItem(s, item, skillId, supportIds = [], levels = {}) {
  const ids = [skillId, ...supportIds];
  item.sockets = socketLayoutWithMainLink(Array(ids.length).fill('白'));
  s.socketSlot = item.slot;
  for (const [index, id] of ids.entries()) {
    const instance = createGemInstance(s, id, levels[id] ?? {});
    const result = socketGemInstance(s, {itemId:item.id, socketIndex:index, instanceId:instance.id});
    assert.ok(result.ok, result.message);
  }
}

function unsocketDefinition(s, definitionId) {
  const member = equippedGemGroups(s).flatMap(group => group.members)
    .find(candidate => candidate.definition?.id === definitionId);
  assert.ok(member, `${definitionId} should be socketed`);
  const result = perform(s, 'gem-unsocket', {slot:member.equipmentSlot, index:member.socketIndex});
  assert.ok(result.ok, result.message);
}

function gemInstance(s, definitionId) {
  const instance = Object.values(s.gemInstances).find(candidate => candidate.definitionId === definitionId);
  assert.ok(instance, `${definitionId} should have a gem instance`);
  return instance;
}

function witch() {
  const s = createGame('witch', 42);
  s.level = 90;
  equipGemAttributes(s);
  s.skillId = 'fireball';
  linkSupports(s, ['faster-casting']);
  setGemInstanceProgress(s, 'fireball', {level:20, xp:0});
  setGemInstanceProgress(s, 'faster-casting', {level:20, xp:0});
  return s;
}

test('PoB 普通、传奇、腐化词条共用等级标签，排除条件词条及没有成长数据的类型', () => {
  for (const [line, stat] of [
    ['+# to Level of Socketed Gems', 'socketedGemLevel'],
    ['+(1-2) to Level of Socketed AoE Gems', 'socketedAoEGemLevel'],
    ['# to Level of Socketed Support Gems', 'socketedSupportGemLevel'],
    ['+1 to Level of Socketed Skill Gems', 'socketedSkillGemLevel'],
    ['+1 to Level of all Fire Spell Skill Gems', 'allFireSpellSkillGemLevel'],
    ['+1 to Level of all Skill Gems', 'allSkillGemLevel'],
    ['+1 to Level of all Critical Support Gems', 'allCriticalSupportGemLevel'],
    ['+2 to Level of Socketed Curse Gems', 'socketedCurseGemLevel'],
    ['+2 to Level of all Curse Skill Gems', 'allCurseSkillGemLevel'],
    ['+2 to Level of Socketed Warcry Gems', 'socketedWarcryGemLevel'],
    ['+2 to Level of Socketed Trap or Mine Gems', 'socketedTrapOrMineGemLevel'],
  ]) {
    assert.equal(gemLevelStat(line), stat);
    assert.match(gemLevelLabel(stat), /宝石等级$/);
  }
  for (const text of ['Socketed Link Gems','Socketed Trap and Mine Gems',
    'Socketed Skill Gems per Socketed Gem','all Elemental Skill Gems if the Stars are aligned']) {
    assert.equal(gemLevelStat(`+1 to Level of ${text}`), null);
  }
});

test('真实法杖前缀在主副手间全局生效，传奇插槽只加成宿主的匹配宝石，换装预览与读档相符', () => {
  const s = witch();
  const baseline = getStats(s);
  const baselineMultiplier = gemDamageMultiplier(s);
  const global = itemFor(s, 'Driftwood Wand');
  global.rarity = 'magic';
  global.prefixes.push(makePobMod(global, 'GlobalFireSpellGemsLevel1_', () => 0));
  equip(s, global, 'offhand');
  assert.deepEqual(gemLevelInfo(s), {base:20, bonus:1, level:21, cap:40});
  assert.equal(effectiveGemLevel(s, 'frost'), 1);
  assert.equal(effectiveGemLevel(s, 'faster-casting'), 20);
  // Fireball's native PoB hit rows carry the level scaling into typed
  // damage, so skillMultiplier stays 1; the trained-damage multiplier
  // still tracks the PoB power table ratio for the +1 level.
  near(gemDamageMultiplier(s) / baselineMultiplier, 2658 / 2354);
  assert.ok(getStats(s).typedDamage > baseline.typedDamage);

  const local = itemFor(s, 'Driftwood Wand');
  applyPobUnique(local, POB_UNIQUES.find(entry => entry.english === 'Lifesprig'));
  socketGroupOnItem(s, local, 'fireball', ['faster-casting'], {
    fireball:{level:20}, 'faster-casting':{level:20},
  });
  const before = structuredClone(s);
  const preview = previewSwap(s, local, 'weapon'), after = previewEquipment(s, local, 'weapon');
  assert.deepEqual(s, before);
  equip(s, local);
  const stats = getStats(s);
  assert.equal(preview.ok,true);
  assert.deepEqual(stats, after);
  near(gemDamageMultiplier(s) / baselineMultiplier, 2999 / 2354);
  assert.ok(stats.typedDamage > baseline.typedDamage);
  assert.equal(effectiveGemLevel(s), 22);
  assert.equal(effectiveGemLevel(s, 'faster-casting'), 21);
  assert.equal(supportBonuses(s).castSpeed, 1.4);
  assert.deepEqual(getStats(reload(s)), stats);
  assert.equal(perform(s, 'socket', {id:'offhand'}).ok, false);
  assert.deepEqual(getStats(s), stats);
  const localGroup = equippedGemGroups(s).find(group => group.itemId === local.id);
  assert.deepEqual(localGroup.active.map(member => member.definition.id), ['fireball']);
  assert.deepEqual(localGroup.supports.map(member => member.definition.id), ['faster-casting']);
  assert.deepEqual(s.gemInstances, before.gemInstances);
});

test('孔色和连线决定局部等级，未镶嵌辅助和暂停宝石不消耗插槽等级', () => {
  const s = witch();
  const local = itemFor(s, 'Driftwood Wand');
  applyPobUnique(local, POB_UNIQUES.find(entry => entry.english === 'Lifesprig'));
  socketGroupOnItem(s, local, 'fireball', ['faster-casting'], {
    fireball:{level:20}, 'faster-casting':{level:20},
  });
  equip(s, local);
  const stats = {socketedGemLevel:2, socketedSupportGemLevel:1, socketedSkillGemLevel:3};
  assert.equal(effectiveGemLevel(s, 'fireball', stats), 25);
  assert.equal(effectiveGemLevel(s, 'faster-casting', stats), 23);
  assert.equal(effectiveGemLevel(s, 'precision', stats), 1);
  assert.equal(supportBonuses(s, stats).crit, 0);
  local.sockets.linkGroups = [[0], [1]];
  assert.equal(effectiveGemLevel(s, 'faster-casting', stats), 20);
  assert.equal(supportBonuses(s, stats).castSpeed, 1);
  local.sockets.colors[0] = '红';
  assert.equal(effectiveGemLevel(s, 'fireball', stats), 25);
  assert.equal(supportBonuses(s, stats).crit, 0);
  assert.equal(effectiveGemLevel(s, 'fireball', {...stats, allFireSkillGemLevel:1}), 26);
});

test('PoB 标签区分技能、辅助、元素、范围和复合标签，未连接辅助不吃插槽等级', () => {
  const s = witch();
  linkSupports(s, ['added-cold', 'elemental-focus']);
  setGemInstanceProgress(s, 'fireball', {level:20, xp:0});
  const stats = {
    socketedAoEGemLevel:1, socketedElementalGemLevel:2, allColdSkillGemLevel:4,
    allFireSpellSkillGemLevel:3, allElementalSupportGemLevel:1, allSpellSkillGemLevel:2,
  };
  assert.equal(effectiveGemLevel(s, 'fireball', stats), 28);
  assert.equal(effectiveGemLevel(s, 'added-cold', stats), 4);
  assert.equal(effectiveGemLevel(s, 'elemental-focus', stats), 1);
  assert.equal(effectiveGemLevel(s, 'frost', stats), 7);
  assert.equal(effectiveGemLevel(s, 'smite', stats), 1);
  assert.equal(effectiveGemLevel(s, 'guard', {socketedGemLevel:10}), 1);
  assert.equal(gemLevelInfo(s, 'mechanic-rune-mine', stats).cap, 40);
  // Awakened supports cap at their 20-row PoB table (the deleted
  // mechanic-curse-rot used to cover the cap-20 case here).
  assert.equal(gemLevelInfo(s, 'pob-support-awakened-added-fire-damage', stats).cap, 20);
});

test('实际装备加成可突破 20 级，训练仍按基础等级累计经验并在满级停止', () => {
  const s = createGame('duelist', 123);
  s.level = 90;
  equipGemAttributes(s);
  const sword = itemFor(s, 'Rusted Sword');
  sword.rarity = 'magic';
  sword.prefixes.push(makePobMod(sword, 'LocalIncreaseSocketedGemLevel1', () => 0));
  socketGroupOnItem(s, sword, 'cleave', ['haste'], {
    cleave:{level:19, xp:gemXpForLevel(19) - 2},
    haste:{level:19, xp:gemXpForLevel(19) - 1},
  });
  equip(s, sword);
  assert.equal(effectiveGemLevel(s), 20);
  assert.deepEqual(grantGemXp(s, 2), ['cleave','haste']);
  assert.equal(effectiveGemLevel(s), 21);
  assert.equal(effectiveGemLevel(s, 'haste'), 21);
  assert.equal(supportBonuses(s).attackSpeed, 1.45);
  assert.deepEqual(grantGemXp(s, 10000), []);
  assert.deepEqual(reload(s).gemInstances, s.gemInstances);
  const normal = itemFor(s, 'Rusted Sword');
  socketGroupOnItem(s, normal, 'cleave', ['haste'], {
    cleave:{level:20}, haste:{level:20},
  });
  equip(s, normal);
  assert.equal(effectiveGemLevel(s), 20);
  assert.equal(supportBonuses(s).attackSpeed, 1.44);
});

test('等级边界限定在每张真实成长表内，多重打击的两项增益与点伤效果独立取值', () => {
  const s = createGame('duelist', 42);
  s.level = 90;
  s.skillId = 'cleave';
  linkSupports(s, ['multistrike','added-cold']);
  for (const id of ['cleave','multistrike','added-cold']) setGemInstanceProgress(s, id, {level:20, xp:0});
  const bonus = supportBonuses(s, {socketedGemLevel:1});
  assert.equal(bonus.speed, 1.45);
  near(bonus.repeatMultipliers[0], .81);
  const scale = (3.885209 + .360246 * 71) * .58050000667572 * (1 + .035900000482798) ** 71;
  assert.deepEqual(bonus.addedCold, {min:Math.round(.8 * scale), max:Math.round(1.2 * scale)});
  const high = {socketedGemLevel:75};
  assert.equal(effectiveGemLevel(s, 'cleave', high), 40);
  assert.equal(effectiveGemLevel(s, 'multistrike', high), 40);
  near(gemDamageMultiplier(s, 'cleave', high), (1 + .018 * 19) * 11.743 / 5.112);
  assert.equal(supportBonuses(s, high).speed, 1.54);
  assert.equal(effectiveGemLevel(s, 'multistrike', {socketedGemLevel:-90}), 1);
  for (const [id, source] of Object.entries(GEM_LEVEL_DATA)) {
    assert.ok(Number.isInteger(source.cap) && source.cap >= 0, id+' cap must be a non-negative integer');
    if(source.levelRows)assert.equal(source.levelRows.length,source.cap,id+' cap must match the source rows');
    if(id==='divine-sentinel')assert.equal(source.cap,15,id);
    for (const series of [source.power,source.requirements,source.min,source.max,source.dot,...source.values ?? []]) {
      if (series) assert.ok(series.length === source.cap && series.every(Number.isFinite), id);
    }
  }
  assert.equal(gemTrainingCap('divine-sentinel'),3);
});

test('PoB 宝石逐级角色与属性需求准确导入，未达角色等级时经验停在下一级门槛', () => {
  assert.deepEqual(gemRequirements('fireball',20), {level:70,strength:0,dexterity:0,intelligence:155});
  assert.deepEqual(gemRequirements('faster-casting',20), {level:70,strength:0,dexterity:0,intelligence:111});
  const game=createGame('witch',42);
  game.skillId='fireball';
  game.level=100;
  linkSupports(game, []);
  const data=GEM_LEVEL_DATA.fireball;
  assert.equal(data.requirements.length,data.cap);
  assert.equal(data.attributeRequirements.length,data.cap);
  setGemInstanceProgress(game, 'fireball', {level:20, xp:0});
  assert.equal(gemRequirementReason(game,'fireball',{strength:0,dexterity:0,intelligence:155}), '');
  assert.equal(gemRequirementReason(game,'fireball',{strength:0,dexterity:0,intelligence:154}), '智慧 155，当前 154');

  game.level=1;
  setGemInstanceProgress(game, 'fireball', {level:1, xp:0});
  grantGemXp(game,1e6);
  assert.equal(gemInstance(game, 'fireball').level, 1);
  assert.equal(gemInstance(game, 'fireball').xp, gemXpForLevel(1)-1);
  game.level=2;
  assert.deepEqual(grantGemXp(game,1),['fireball']);
  assert.equal(gemInstance(game, 'fireball').level, 2);
  assert.equal(gemInstance(game, 'fireball').xp, 0);
});

test('属性不足会暂停主动技能，属性需求满足后恢复实际伤害', () => {
  const game=createGame('witch',43);
  game.level=100;
  game.skillId='fireball';
  linkSupports(game, []);
  setGemInstanceProgress(game, 'fireball', {level:20, xp:0});
  const paused=getStats(game);
  assert.equal(paused.gemLayout.mainActive,false);
  assert.equal(paused.dps,0);
  assert.match(paused.gemLayout.mainReason,/智慧 155/);

  setGemInstanceProgress(game, 'fireball', {level:1, xp:0});
  const active=getStats(game);
  assert.equal(active.gemLayout.mainActive,true);
  assert.ok(active.dps>0);
});

test('辅助宝石用自身等级检查属性需求，满足需求后恢复连接效果',()=>{
  const game=createGame('witch',44);
  game.level=100;
  game.skillId='fireball';
  linkSupports(game, ['faster-casting']);
  setGemInstanceProgress(game, 'faster-casting', {level:20, xp:0});
  const low=socketInfo(game,{strength:0,dexterity:0,intelligence:110});
  assert.deepEqual(low.active,[]);
  assert.deepEqual(low.inactive,['faster-casting']);
  assert.match(low.inactiveReasons['faster-casting'],/智慧 111/);
  const enough=socketInfo(game,{strength:0,dexterity:0,intelligence:111});
  assert.deepEqual(enough.active,['faster-casting']);
  assert.deepEqual(enough.inactive,[]);
});

test('最终属性暂停的辅助不会残留速度或宝石来源，主技能暂停时机制也停用', () => {
  const game = createGame('witch', 45);
  game.level = 100;
  linkSupports(game, ['faster-casting']);
  setGemInstanceProgress(game, 'faster-casting', {level:20, xp:0});
  const inactive = getStats(game);
  assert.equal(inactive.gemLayout.mainActive, true);
  assert.deepEqual(inactive.gemLayout.active, []);
  assert.equal(supportBonuses(game, inactive).castSpeed, 1);
  assert.equal(supportSource(game, 'faster-casting', inactive), null);
  assert.equal(linkedGemLevel(game, 'faster-casting', inactive), null);

  setGemInstanceProgress(game, 'faster-casting', {level:1, xp:0});
  const amulet = generateItem(game, 100, 'normal', 'amulet');
  applyBase(amulet, ITEM_BASES.find(base => base.english === 'Lapis Amulet'));
  game.inventory.push(amulet);
  equip(game, amulet);
  const active = getStats(game);
  assert.ok(supportBonuses(game, active).castSpeed > 1);
  assert.ok(active.interval < inactive.interval);

  linkSupports(game, []);
  const clarity = createGemInstance(game, 'pob-clarity', {level:20});
  const socketed = perform(game, 'gem-socket', {slot:'weapon', index:1, id:clarity.id});
  assert.ok(socketed.ok, socketed.message);
  setGemInstanceProgress(game, 'fireball', {level:20, xp:0});
  setGemInstanceProgress(game, 'pob-clarity', {level:20, xp:0});
  const paused = getStats(game);
  assert.equal(paused.gemLayout.mainActive, false);
  assert.equal(paused.persistentSkillStatus[clarity.id].active, false);
  assert.equal(paused.auraReservations[clarity.id], undefined);
  setGemInstanceProgress(game, 'fireball', {level:1, xp:0});
  setGemInstanceProgress(game, 'pob-clarity', {level:1, xp:0});
  const clarityStats = getStats(game);
  assert.equal(clarityStats.persistentSkillStatus[clarity.id].active, true);
  assert.ok(clarityStats.auraReservations[clarity.id]);
});

test('原生腐蚀地面与灵魂汲取的 21 级伤害使用 PoB 对应行', () => {
  for (const [classId, id, dot] of [['ranger','poison',2179.15], ['witch','soul-drain',4396.2]]) {
    const s = createGame(classId, 77);
    s.skillId = id;
    linkSupports(s, []);
    setGemInstanceProgress(s, id, {level:20, xp:0});
    const native = nativeSkillDamage(s, undefined, {allChaosSkillGemLevel:1});
    assert.equal(native.dot, dot);
    assert.equal(native.hit, id === 'poison' ? null : 1298);
    assert.ok(native.dot > nativeSkillDamage(s).dot);
    assert.equal(gemInstance(s, id).level, 20);
  }
});

test('技能卡与悬浮详情显示实际等级及基础训练进度，未连接辅助按试配结果预览', () => {
  const s = witch();
  applyPobUnique(s.equipment.weapon, POB_UNIQUES.find(entry => entry.english === 'Lifesprig'));
  const fireball = SKILLS.find(entry => entry.id === 'fireball');
  const faster = SUPPORTS.find(entry => entry.id === 'faster-casting');
  const before = structuredClone(s);
  const html = renderSkillTiles(s, {icon:() => '', ruleChip:() => ''});
  assert.match(html, /data-gem-level="fireball">21</);
  assert.match(html, /data-gem-level="faster-casting">21</);
  const fireballTip=gemTileTip(s, fireball, 'skill');
  assert.match(fireballTip, /等级21 \(20\+1\)/);
  assert.doesNotMatch(fireballTip, /当前经验|当前不可用|伤害倍率|施放间隔/);
  assert.match(gemTileTip(s, faster, 'support'), /40% 提高施法速度/);
  assert.deepEqual(s, before);
  unsocketDefinition(s, 'faster-casting');
  assert.equal(gemInstance(s, faster.id).level, 20);
  assert.equal(supportSource(s, faster.id, getStats(s)), null);
  assert.match(gemTileTip(s, faster, 'support'), /施法速度/);
  const currentStats = getStats(s);
  assert.match(gemTileTip(s, faster, 'support', () => '', currentStats), /施法速度/);
});
