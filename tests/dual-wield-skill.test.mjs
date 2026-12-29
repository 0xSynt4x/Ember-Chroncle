import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem,
  getStats, perform, previewEquipment, previewSwap, serializeGame,
} from '../src/core/engine.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {SKILLS} from '../src/core/data.mjs';
import {socketInfo, socketHint} from '../src/items/sockets.mjs';
import {gemTileTip,renderSkillTiles} from '../src/ui/skill-tiles.mjs';
import {makeSandbox} from '../src/core/sandbox.mjs';
import {editGear, gearView} from '../src/core/sandbox-gear.mjs';
import {createGemInstance,socketGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const reload = s => deserializeGame(serializeGame(s));
const baseFor = english => ITEM_BASES.find(base => base.english === english);

function installGemGroup(s,item,skillId,supportIds=[]) {
  const socketCount=Math.max(2,supportIds.length+1);
  item.sockets=createSocketLayout(
    Array(socketCount).fill('白'),
    [Array.from({length:socketCount},(_,index)=>index)],
  );
  for(const [index,definitionId] of [skillId,...supportIds].entries()) {
    const instance=createGemInstance(s,definitionId,{level:20});
    const result=s.equipment[item.slot]?.id===item.id
      ? perform(s,'gem-socket',{slot:item.slot,index,id:instance.id})
      : socketGemInstance(s,{itemId:item.id,socketIndex:index,instanceId:instance.id});
    assert.ok(result.ok,result.message);
  }
}

function activeSkillIds(s) {
  return equippedGemGroups(s).flatMap(group=>group.active.map(member=>member.definition.id));
}

function supportIds(s,skillId) {
  const group=equippedGemGroups(s).find(candidate=>candidate.active.some(
    member=>member.definition?.id===skillId,
  ));
  return group?.supports.map(member=>member.definition.id)??[];
}

function replaceActiveSkill(s,skillId) {
  const group=equippedGemGroups(s).find(candidate=>candidate.active.length>0);
  assert.ok(group,'an active gem group is required');
  const active=group.active[0];
  const instance=createGemInstance(s,skillId,{level:20});
  return perform(s,'gem-socket',{slot:group.equipmentSlot,index:active.socketIndex,id:instance.id});
}

function primeActiveCast(s) {
  const group=equippedGemGroups(s).find(candidate=>candidate.active.length>0);
  assert.ok(group,'an active gem group is required');
  const active=group.active[0];
  gemRuntimeFor(s,active.instance.id).actionTimer=getStats(s).interval;
}

function equipWeapon(s, english, slot = 'weapon', gemGroup) {
  const base = baseFor(english);
  assert.ok(base, english);
  const item = generateItem(s, 1, 'normal', 'weapon', base.weaponType);
  applyBase(item, base);
  s.inventory.push(item);
  if(gemGroup)installGemGroup(s,item,gemGroup.skillId,gemGroup.supports??[]);
  const before = structuredClone(s);
  const preview = previewSwap(s, item, slot), after = previewEquipment(s, item, slot);
  assert.deepEqual(s, before);
  const result = perform(s, 'equip', {id:item.id, slot});
  assert.ok(result.ok, result.message);
  assert.equal(preview.ok,true);
  assert.deepEqual(after, getStats(s));
  return {item, result};
}

function attackBuild(seed = 414) {
  const s = createGame('scion', seed);
  s.level = 100;
  equipGemAttributes(s);
  installGemGroup(s,s.equipment.weapon,'heavy',['force']);
  assert.equal(socketInfo(s, getStats(s)).mainActive, true);
  assert.deepEqual(socketInfo(s, getStats(s)).active, ['force']);
  return s;
}

function target(s) {
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e6, maxHp:1e6, damage:0, interval:10});
  s.enemyTimer = 0;
  return s.enemy;
}

test('本地 PoB 对无法使用攻击的副手停用整个技能', (t) => {
  const sourceUrl = new URL('../PathOfBuilding-dev/src/Modules/CalcActiveSkill.lua', import.meta.url);
  if (!existsSync(sourceUrl)) { t.skip('local PoB source snapshot not present'); return; }
  const source = readFileSync(sourceUrl, 'utf8');
  assert.match(source, /weapon2Flags, weapon2Info = getWeaponFlags/);
  const start = source.indexOf('elseif (skillTypes[SkillType.DualWieldOnly] or weapon2Info)');
  assert.ok(start >= 0);
  const branch = source.slice(start, start + 500);
  assert.ok(branch.includes('skillFlags.disable = true'));
  assert.ok(branch.includes('Off Hand weapon is not usable with this skill'));
});

test('正常穿戴不兼容副手后保留攻击与辅助，预览、存档和界面给出暂停原因', () => {
  const s = attackBuild();
  const {item, result} = equipWeapon(s, 'Glass Shank', 'offhand');
  assert.match(result.message, /副手.*不支持/);
  assert.deepEqual(activeSkillIds(s), ['heavy']);
  assert.deepEqual(supportIds(s,'heavy'), ['force']);
  const stats = getStats(s), layout = socketInfo(s, stats);
  assert.equal(stats.dualWielding, true);
  assert.equal(stats.dps, 0);
  assert.equal(layout.mainActive, false);
  assert.match(layout.mainReason, /副手.*不支持/);
  assert.deepEqual(layout.active, []);
  assert.deepEqual(layout.inactive, ['force']);
  assert.match(layout.inactiveReasons.force, /主技能暂停.*副手/);
  assert.match(socketHint(s, layout), /副手.*不支持/);
  assert.match(renderSkillTiles(s, {icon:()=>'', ruleChip:()=>''}), /主技能暂停.*副手/);
  assert.match(gemTileTip(s, SKILLS.find(skill => skill.id === 'heavy'), 'skill'), /已暂停：副手武器不支持/);
  const restored = reload(s);
  assert.equal(restored.equipment.offhand.id, item.id);
  assert.deepEqual(activeSkillIds(restored), ['heavy']);
  assert.deepEqual(supportIds(restored,'heavy'), ['force']);
  assert.equal(socketInfo(restored, getStats(restored)).mainReason, layout.mainReason);
  assert.equal(getStats(restored).dps, 0);
});

test('自动挂机时不兼容副手暂停真实攻击，卸下后自动恢复原攻击与辅助', () => {
  const s = attackBuild(415);
  const {item} = equipWeapon(s, 'Nailed Fist', 'offhand');
  const enemy = target(s);
  primeActiveCast(s);
  const actions = s.actionCount;
  advanceGame(s, 3);
  // Only the weak default-attack fallback swings; heavy itself is paused.
  assert.ok(enemy.hp < 1e6 && enemy.hp > 999000, `fallback-only damage, hp ${enemy.hp}`);
  assert.ok(s.actionCount > actions);
  assert.ok(perform(s, 'unequip', {id:item.id}).ok);
  assert.equal(s.running, true);
  assert.deepEqual(activeSkillIds(s), ['heavy']);
  assert.deepEqual(supportIds(s,'heavy'), ['force']);
  assert.equal(socketInfo(s, getStats(s)).mainActive, true);
  assert.deepEqual(socketInfo(s, getStats(s)).active, ['force']);
  advanceGame(s, .25);
  assert.ok(s.actionCount > actions);
  assert.ok(enemy.hp < 1e6);
});

test('主手兼容的攻击可在双持不兼容时选配，切换为兼容攻击即时恢复', () => {
  const s = attackBuild(416);
  equipWeapon(s, 'Glass Shank', 'offhand');
  assert.ok(replaceActiveSkill(s,'double').ok);
  const tiles = renderSkillTiles(s, {icon:()=>'', ruleChip:()=>''});
  const heavyTile = tiles.match(/<button class="gem-tile skill[^>]*data-id="heavy"[^>]*>/)?.[0];
  assert.ok(heavyTile);
  assert.doesNotMatch(heavyTile, /locked/);
  assert.match(heavyTile, /data-action="gem-preview"/);
  assert.doesNotMatch(gemTileTip(s, SKILLS.find(skill => skill.id === 'heavy'), 'skill'), /切换主技能|切换后主技能|选中后主技能/);
  assert.equal(socketInfo(s, getStats(s)).mainActive, true);
  assert.ok(replaceActiveSkill(s,'heavy').ok);
  assert.deepEqual(activeSkillIds(s), ['heavy']);
  assert.equal(socketInfo(s, getStats(s)).mainActive, false);
  assert.ok(replaceActiveSkill(s,'double').ok);
  assert.equal(socketInfo(s, getStats(s)).mainActive, true);
  assert.ok(getStats(s).dps > 0);
});

test('普通法术允许爪主手和匕首副手，兼容双持攻击同样保持可用', () => {
  const s = attackBuild(417);
  equipWeapon(s, 'Rusted Hatchet', 'offhand');
  assert.equal(socketInfo(s, getStats(s)).mainActive, true);
  equipWeapon(s, 'Nailed Fist','weapon',{skillId:'heavy',supports:['force']});
  equipWeapon(s, 'Glass Shank', 'offhand');
  const result = replaceActiveSkill(s,'fireball');
  assert.ok(result.ok, result.message);
  assert.equal(socketInfo(s, getStats(s)).mainActive, true);
  assert.ok(getStats(s).dps > 0);
  assert.doesNotMatch(gemTileTip(s, SKILLS.find(skill => skill.id === 'fireball'), 'skill'), /副手武器不支持/);
  const enemy = target(s);
  primeActiveCast(s);
  advanceGame(s, .25);
  assert.ok(s.actionCount > 0);
  assert.ok(enemy.hp < 1e6);
  assert.equal(socketInfo(reload(s), getStats(s)).mainActive, true);
});

test('主手回退与原技能恢复沿用已有流程，恢复时继续检查不兼容副手', () => {
  const s = attackBuild(418), original = s.equipment.weapon;
  const originalGemIds=[...original.sockets.gemIds];
  equipWeapon(s, 'Glass Shank','weapon',{skillId:'viper',supports:[]});
  assert.deepEqual(activeSkillIds(s), ['viper']);
  const {item:claw} = equipWeapon(s, 'Nailed Fist', 'offhand');
  assert.equal(socketInfo(s, getStats(s)).mainActive, true);
  const restored = perform(s, 'equip', {id:original.id});
  assert.ok(restored.ok, restored.message);
  assert.deepEqual(original.sockets.gemIds, originalGemIds);
  assert.deepEqual(activeSkillIds(s), ['heavy']);
  assert.deepEqual(supportIds(s,'heavy'), ['force']);
  assert.equal(s.equipment.offhand.id, claw.id);
  assert.equal(socketInfo(s, getStats(s)).mainActive, false);
  equipWeapon(s, 'Driftwood Wand','weapon',{skillId:'fireball',supports:[]});
  assert.deepEqual(activeSkillIds(s), ['fireball']);
  assert.equal(s.equipment.offhand, null);
  assert.ok(perform(s, 'equip', {id:original.id}).ok);
  assert.deepEqual(activeSkillIds(s), ['heavy']);
  assert.deepEqual(supportIds(s,'heavy'), ['force']);
  assert.equal(socketInfo(s, getStats(s)).mainActive, true);
});

test('暂停的双持构筑在离线与在线执行相同，卸下副手后恢复相同攻击', () => {
  const live = attackBuild(419);
  equipWeapon(live, 'Glass Shank', 'offhand');
  target(live);
  const offline = reload(live);
  claimOffline(offline, 3);
  for (let i = 0; i < 12; i++) advanceGame(live, .25);
  assert.ok(offline.enemy.hp < 1e6 && offline.enemy.hp > 999000);
  assert.equal(offline.enemy.hp, live.enemy.hp);
  assert.equal(offline.actionCount, live.actionCount);
  assert.equal(offline.mana, live.mana);
  assert.equal(offline.seed, live.seed);
  for (const s of [live, offline]) {
    assert.ok(perform(s, 'unequip', {id:s.equipment.offhand.id}).ok);
    primeActiveCast(s);
  }
  claimOffline(offline, 3);
  for (let i = 0; i < 12; i++) advanceGame(live, .25);
  assert.ok(live.enemy.hp < 1e6);
  assert.equal(offline.enemy.hp, live.enemy.hp);
  assert.equal(offline.actionCount, live.actionCount);
  assert.equal(offline.seed, live.seed);
});

test('沙盒试配显示相同双持暂停原因，更换兼容副手后恢复原配置', () => {
  const live = attackBuild(420);
  equipWeapon(live, 'Glass Shank', 'offhand');
  const before = structuredClone(live), s = makeSandbox(live, true);
  assert.match(gearView(s, String, 'offhand'), /主技能暂停.*副手/);
  const result = editGear(s, {slot:'offhand', op:'blank', baseId:baseFor('Splintered Tower Shield').id});
  assert.ok(result.ok, result.message);
  assert.equal(socketInfo(s, getStats(s)).mainActive, true);
  assert.deepEqual(activeSkillIds(s), ['heavy']);
  assert.deepEqual(supportIds(s,'heavy'), ['force']);
  assert.doesNotMatch(gearView(s, String, 'offhand'), /主技能暂停.*副手/);
  assert.deepEqual(live, before);
});
