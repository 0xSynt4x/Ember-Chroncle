import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats,
  perform, serializeGame,
} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {makePobMod, pobMod} from '../src/items/pob-mods.mjs';
import {effectiveSupports, socketInfo} from '../src/items/sockets.mjs';
import {grantGemXp, supportBonuses, supportManaCount, supportSource} from '../src/core/systems.mjs';
import {runeGemInfo} from '../src/skills/runes.mjs';
import {socketView} from '../src/ui/socket-view.mjs';
import {gemTileTip, renderSkillTiles} from '../src/ui/skill-tiles.mjs';
import {SUPPORTS} from '../src/skills/skill-data.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {prepareSupportSockets} from './support-fixtures.mjs';

const low = () => 0;
const reload = s => deserializeGame(serializeGame(s));
const haste = SUPPORTS.find(gem => gem.id === 'haste');

function act(s, type, id) {
  const result = perform(s, type, type === 'skill' ? {skillId:id} : {id});
  assert.ok(result.ok, `${type} ${id} ${result.message}`);
}

function gemInstance(s, definitionId) {
  const instance = Object.values(s.gemInstances).find(gem => gem.definitionId === definitionId);
  assert.ok(instance, `${definitionId} should have a gem instance`);
  return instance;
}

function gemProgress(s, definitionId) {
  const {level, xp} = gemInstance(s, definitionId);
  return {level, xp};
}

function character(classId = 'duelist') {
  const s = createGame(classId, 42);
  s.level = 100;
  equipGemAttributes(s);
  setGemValue(s,s.skillId,'level',20);
  return s;
}

function setGemValue(s,definitionId,field,value) {
  const member=equippedGemGroups(s).flatMap(group=>group.members)
    .find(candidate=>candidate.definition?.id===definitionId);
  assert.ok(member,definitionId+' should be socketed');
  member.instance[field]=value;
  const result=perform(s,'gem-socket',{
    slot:member.equipmentSlot,index:member.socketIndex,id:member.instance.id,
  });
  assert.ok(result.ok,result.message);
}

function item(s, english, influence, ids, sockets = 2) {
  const base = ITEM_BASES.find(entry => entry.english === english);
  const gear = generateItem(s, 100, 'normal', base.slot, base.weaponType);
  applyBase(gear, base, low);
  gear.rarity = 'rare';
  gear.influences = [influence];
  if (sockets) gear.sockets = socketLayoutWithMainLink(Array(sockets).fill('白'));
  for (const id of ids) {
    const affix = makePobMod(gear, id, low);
    assert.ok(affix, `${english} ${id}`);
    gear[pobMod(id).side].push(affix);
  }
  s.inventory.push(gear);
  return gear;
}

function equip(s, ...args) {
  const gear = item(s, ...args);
  act(s, 'equip', gear.id);
  act(s, 'socket', gear.slot);
  if (gear.sockets?.gemIds?.length) act(s, 'skill', s.skillId);
  return gear;
}

test('长老手套四档迅捷固定等级，独立于手动品质、插槽等级和经验', () => {
  for (const [suffix, level, speed] of [['1',16,1.38], ['2_',18,1.42], ['3',20,1.44], ['Maven',25,1.49]]) {
    const s = character();
    equip(s, 'Iron Gauntlets', 'elder', [`IncreasedAttackSpeedUber${suffix}`]);
    const stats = {socketedGemLevel:5};
    const winner = supportSource(s, 'haste', stats);
    assert.equal(winner.kind, 'affix');
    assert.equal(winner.level, level);
    assert.deepEqual(effectiveSupports(s), ['haste']);
    assert.equal(supportBonuses(s, stats).attackSpeed, speed);
    assert.equal(supportBonuses(s, stats).increased.all, 0);
    assert.equal(supportManaCount(s), 1);
    assert.equal(getStats(s).manaCost, 14);
    grantGemXp(s, 100);
    assert.equal(
      Object.values(reload(s).gemInstances).some(gem => gem.definitionId === 'haste'),
      false,
      'an equipment-provided support does not create a manual gem instance',
    );
  }
});

test('手动宝石低级时训练仍继续，同级取手动品质，等级加成可反超装备辅助', () => {
  const s = character();
  equip(s, 'Rusted Sword', 'shaper', ['LocalIncreasedAttackSpeedFasterAttacksUber2','LocalIncreaseSocketedGemLevel1']);
  act(s, 'support', 'haste');
  setGemValue(s,'haste','level',18);
  setGemValue(s,'haste','quality',20);
  assert.equal(supportSource(s, 'haste').kind, 'affix');
  assert.equal(supportBonuses(s).attackSpeed, 1.44);
  assert.equal(supportBonuses(s).increased.all, 0);
  assert.equal(supportManaCount(s), 1);
  grantGemXp(s, 100);
  assert.equal(gemInstance(s,'haste').xp, 50);
  setGemValue(s,'haste','level',19);
  assert.equal(supportSource(s, 'haste').kind, 'manual');
  assert.equal(supportBonuses(s).attackSpeed, 1.44);
  assert.equal(supportBonuses(s).increased.all, .1);
  assert.match(socketView(s), /采用手动宝石 Lv.20/);
  setGemValue(s,'haste','xp',0);
  setGemValue(s,'haste','level',20);
  assert.equal(supportBonuses(reload(s)).attackSpeed, 1.45);
  assert.equal(supportManaCount(s), 1);
});

test('装备辅助只随宿主首孔启停，失配、无孔和技能不兼容均显示原因', () => {
  const s = character();
  const gloves = equip(s, 'Iron Gauntlets', 'elder', ['IncreasedAttackSpeedUber3'], 0);
  assert.match(socketView(s), /迅捷辅助 Lv.20 · 尚未开孔/);
  assert.equal(supportManaCount(s), 0);
  s.currency.augment = 1;
  s.currency.transmute = 2;
  act(s, 'socket', 'add');
  act(s, 'skill', s.skillId);
  assert.equal(supportBonuses(s).attackSpeed, 1.44);
  act(s, 'socket', 'paint0');
  act(s, 'socket', 'paint0');
  assert.equal(gloves.sockets.colors[0], '绿');
  assert.equal(supportBonuses(s).attackSpeed, 1.44);
  assert.match(socketView(s), /迅捷辅助 Lv.20/);
  gloves.sockets.colors[0] = '白';
  act(s, 'socket', 'weapon');
  assert.deepEqual(effectiveSupports(reload(s)), []);
  act(s, 'socket', 'gloves');
  assert.equal(supportBonuses(s).attackSpeed, 1.44);
  const witch = character('witch');
  equip(witch, 'Iron Gauntlets', 'elder', ['IncreasedAttackSpeedUber3']);
  assert.match(socketView(witch), /迅捷辅助 Lv.20 · 不支持当前主技能/);
  assert.equal(supportManaCount(witch), 0);
});

test('多个装备辅助独立计费，重名只取一次，技能详情与实战使用同一来源', () => {
  const s = character();
  equip(s, 'Iron Gauntlets', 'elder', ['IncreasedAttackSpeedUber3','BleedingDamageUber3']);
  act(s, 'support', 'haste');
  assert.deepEqual(effectiveSupports(s), ['haste','bleed-support']);
  assert.equal(supportManaCount(s), 2);
  assert.equal(getStats(s).manaCost, 17);
  const bonus = supportBonuses(s);
  assert.equal(bonus.attackSpeed, 1.44);
  assert.equal(bonus.bleedChance, .25);
  assert.match(gemTileTip(s, haste, 'support'), /装备词缀 of the Elder · 固定 Lv.20.*攻击速度 \+44%/);
  assert.match(renderSkillTiles(s, {ruleChip:() => '', icon:() => ''}), /迅捷辅助 Lv.20 · 生效.*流血辅助 Lv.20 · 生效/);
  act(s, 'support', 'haste');
  assert.equal(supportSource(s, 'haste').kind, 'affix');
  assert.equal(supportManaCount(s), 2);
  assert.equal(getStats(s).manaCost, 17);
});

test('五个手动辅助均连接时装备仍提供额外辅助，存档结算一致', () => {
  const s = character();
  const gear = item(s, 'Corroded Blade', 'elder', ['SupportedByFortifyWeaponUber1'], 6);
  act(s, 'equip', gear.id);
  prepareSupportSockets(s, 5, 'weapon');
  // Ruthless (force) only supports melee strikes, not Cleave; use Melee Physical.
  for (const id of ['haste','precision','melee-physical','guard','leech']) act(s, 'support', id);
  const before = getStats(s);
  assert.equal(supportBonuses(s).fortify, 1);
  assert.equal(socketInfo(s).active.length, 5);
  assert.equal(supportManaCount(s), 6);
  assert.equal(getStats(s).manaCost, before.manaCost);
  assert.equal(getStats(reload(s)).dps, getStats(s).dps);
});

for (const [mode, base, mod, factor] of [
  ['trap','Iron Gauntlets','TrapDamageUber3',95/80],
  ['mine','Iron Hat','MineDamageUber3',45/40],
]) {
  test(`装备授予 ${mode} 符阵及真实等级，切换插槽后撤销解锁`, () => {
    // Trap/Mine supports require a Trappable/Mineable skill; Cleave is
    // neither, so host them on the witch's Fireball.
    const s = character('witch');
    equip(s, base, 'shaper', [mod]);
    assert.equal(getStats(s).mechanicAccess.runes[mode], true);
    assert.equal(s.runes.mode, mode, '装备来源自动选择有效符阵');
    const info = runeGemInfo(s, mode, getStats(s));
    assert.equal(info.level, 22);
    assert.equal(info.multiplier, factor);
    assert.equal(info.throwSpeed, mode === 'trap' ? .21 : 0);
    act(s, 'support', `mechanic-rune-${mode}`);
    assert.equal(supportManaCount(s), 1);
    assert.equal(runeGemInfo(s, mode, getStats(s)).level, 22);
    act(s, 'support', `mechanic-rune-${mode}`);
    assert.equal(reload(s).runes.mode, mode);
    act(s, 'socket', 'weapon');
    act(s, 'skill', s.skillId);
    assert.equal(getStats(s).mechanicAccess.runes[mode], false);
    assert.equal(reload(s).runes.mode, 'off');
    assert.equal(runeGemInfo(s, mode, getStats(s)), null);
  });
}

test('装备辅助在线和离线执行同一攻击、费用和宝石成长规则', () => {
  const s = character();
  // Keep this growth check in a level-matched zone so normal kills award
  // enough XP to survive the game's integer rounding.
  s.zoneId = s.highestZone = 11;
  s.bosses[11] = 1;
  equip(s, 'Iron Gauntlets', 'elder', ['IncreasedAttackSpeedUberMaven','BleedingDamageUber3']);
  act(s, 'support', 'melee-physical');
  s.running = true;
  const offline = reload(s);
  claimOffline(offline, 60);
  for (let i = 0; i < 240; i++) advanceGame(s, .25);
  assert.ok(s.kills > 0);
  assert.equal(offline.kills, s.kills);
  assert.equal(offline.mana, s.mana);
  assert.deepEqual(offline.gemInstances, s.gemInstances);
  assert.ok(gemInstance(s,'melee-physical').xp > 0);
  assert.equal(Object.values(s.gemInstances).some(gem => gem.definitionId === 'haste'), false);
  assert.equal(Object.values(s.gemInstances).some(gem => gem.definitionId === 'bleed-support'), false);
});
