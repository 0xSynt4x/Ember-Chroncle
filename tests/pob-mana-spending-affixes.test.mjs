import test from 'node:test';
import assert from 'node:assert/strict';
import {CHARGE_TYPES, consumeCharges} from '../src/combat/charges.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {makePobMod, pobMod, pobModStats, pobModText} from '../src/items/pob-mods.mjs';
import {orbText} from '../src/ui/orb-view.mjs';
import {paySkillCost} from '../src/combat/survival.mjs';
import {skillWeaponReason} from '../src/skills/skill-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {gemCostInfo} from '../src/core/systems.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

function addAffix(state, english, slot, influence, id) {
  const base = ITEM_BASES.find(row => row.english === english);
  assert.ok(base, english);
  const item = generateItem(state, 100, 'normal', slot, base.weaponType);
  applyBase(item, base);
  item.rarity = 'rare';
  item.influences = [influence];
  const affix = makePobMod(item, id, () => .5);
  assert.ok(affix, id);
  item[pobMod(id).side].push(affix);
  state.inventory.push(item);
  assert.ok(perform(state, 'equip', {id:item.id, slot}).ok);
  return item;
}

function use(state, action, payload) {
  const result = perform(state, action, payload);
  assert.ok(result.ok, result.message);
}

function socketSkillGroup(state,skillId,supportIds=[],slot='weapon',level=20){
  if(!state.equipment[slot])state.equipment[slot]=generateItem(state,100,'normal',slot);
  const item=state.equipment[slot],count=Math.max(2,supportIds.length+1);
  const indexes=Array.from({length:supportIds.length+1},(_,index)=>index);
  item.sockets=createSocketLayout(Array(count).fill('白'),supportIds.length?[indexes]:[[0],[1]]);
  for(const equipped of Object.values(state.equipment)){
    if(equipped?.id!==item.id&&equipped?.sockets)equipped.sockets.gemIds.fill(null);
  }
  const active=createGemInstance(state,skillId,{level});
  const result=perform(state,'gem-socket',{slot,index:0,id:active.id});
  assert.ok(result.ok,result.message);
  for(const [offset,id] of supportIds.entries()){
    const support=createGemInstance(state,id,{level});
    const linked=perform(state,'gem-socket',{slot,index:offset+1,id:support.id});
    assert.ok(linked.ok,linked.message);
  }
  return active;
}

function socketGem(state,slot,index,instanceId){
  const result=perform(state,'gem-socket',{slot,index,id:instanceId});
  assert.ok(result.ok,result.message);
}

test('三个 PoB 普通势力词缀按原文与来源映射，攻击固定费用属性只进入匹配插槽', () => {
  const state = createGame('warrior', 721);
  state.level = 100;
  const sword = addAffix(state, 'Rusted Sword', 'weapon', 'shaper', 'MovementSkillsCostNoManaUber1');
  const body = addAffix(state, 'Plate Vest', 'body', 'warlord', 'SocketedAttacksManaCostInfluence1');
  const wandState = createGame('witch', 722);
  wandState.level = 100;
  const wand = addAffix(wandState, 'Driftwood Wand', 'weapon', 'shaper', 'PowerChargeOnManaSpentUber1');

  for (const [item,id,text] of [
    [body,'SocketedAttacksManaCostInfluence1','Socketed Attacks have -15 to Total Mana Cost'],
    [sword,'MovementSkillsCostNoManaUber1','Socketed Movement Skills Cost no Mana'],
    [wand,'PowerChargeOnManaSpentUber1','Gain a Power Charge after Spending a total of 200 Mana'],
  ]) {
    const definition = pobMod(id);
    const affix = item[definition.side].find(row => row.id === id);
    assert.equal(definition.mapped, true, id);
    assert.deepEqual(definition.lines, [text], id);
    assert.ok(pobModText(affix), id);
  }
  assert.deepEqual(pobModStats(body.suffixes[0]).global, {socketedAttackManaCostFlat:-15});
  assert.deepEqual(pobModStats(sword.suffixes[0]).global, {socketedMovementSkillsCostNoMana:1});
  assert.deepEqual(pobModStats(wand.suffixes[0]).global, {powerChargeOnManaSpent:1});

  sword.sockets = socketLayoutWithMainLink(['白','白']);
  body.sockets = socketLayoutWithMainLink(['白','白']);
  const active=createGemInstance(state,'cleave');
  socketGem(state,'weapon',0,active.id);
  const ordinaryCost = getStats(state).manaCost;
  assert.ok(ordinaryCost > 0 && ordinaryCost <= 15);
  socketGem(state,'body',0,active.id);
  assert.equal(getStats(state).manaCost, 0);
  assert.equal(getStats(state).manaCostFlat, -15);

  socketGem(state,'weapon',0,active.id);
  assert.equal(getStats(state).manaCost, ordinaryCost);
  socketGem(state,'body',0,active.id);
  const suffixes=body.suffixes;
  body.suffixes=[];
  const unmatchedCost=getStats(state).manaCost;
  body.suffixes=suffixes;
  assert.equal(unmatchedCost,ordinaryCost);
  assert.equal(getStats(state).manaCost,0);
});

test('位移不耗魔只作用于当前槽内有效位移标签，保留现有武器限制', () => {
  const state = createGame('scion', 723);
  state.level = 100;
  equipGemAttributes(state);
  const sword = addAffix(state, 'Rusted Sword', 'weapon', 'shaper', 'MovementSkillsCostNoManaUber1');
  sword.sockets = socketLayoutWithMainLink(['白','白']);
  const movementSkills = SKILLS.filter(skill => skill.tags.includes('位移'));
  assert.ok(movementSkills.some(skill => skill.id === 'bodyswap-sacrifice'));
  assert.ok(movementSkills.some(skill => skill.id === 'blink-arrow'));
  assert.match(skillWeaponReason(SKILLS.find(skill => skill.id === 'blink-arrow'), {weapon:sword}), /武器/);

  socketSkillGroup(state,'pob-flame-dash',[],'weapon',1);
  assert.equal(getStats(state).socketedMovementSkillsCostNoMana, 1);
  assert.equal(getStats(state).manaCost, 0);

  const fireball=socketSkillGroup(state,'fireball');
  if(!state.equipment.body)state.equipment.body=generateItem(state,100,'normal','body');
  state.equipment.body.sockets=createSocketLayout(['白'],[[0]]);
  socketGem(state,'body',0,fireball.id);
  assert.ok(getStats(state).manaCost > 0);
});

test('插槽攻击减费在辅助费用乘积取整与效率后结算总费用，正值按固定值减免，低值归零', () => {
  const state=createGame('ranger',727);
  state.level=100;
  equipGemAttributes(state);
  const body=addAffix(state,'Plate Vest','body','warlord','SocketedAttacksManaCostInfluence1');
  const linked=['brutality','deadly-ailments','swift-affliction','controlled','guard'];
  socketSkillGroup(state,'tornado',linked,'body');

  const withAffix=gemCostInfo(state,getStats(state));
  const affixes=body.suffixes;
  body.suffixes=[];
  const withoutAffix=getStats(state);
  const baseline=withoutAffix.manaCost;
  body.suffixes=affixes;

  assert.equal(withAffix.cost,Math.floor(withAffix.base*withAffix.multiplier));
  assert.ok(withoutAffix.gemLayout.mainActive);
  assert.ok(baseline>15);
  assert.equal(getStats(state).manaCostFlat,-15);
  assert.equal(getStats(state).manaCost,baseline-15);
  assert.ok(Number.isInteger(getStats(state).manaCost));
});

test('Mana 每满 200 点获一颗暴击球，支付余数保留并受球体上限约束', () => {
  const state = createGame('witch', 724);
  state.level = 100;
  addAffix(state, 'Driftwood Wand', 'weapon', 'shaper', 'PowerChargeOnManaSpentUber1');
  use(state, 'orb', {id:'retain'});
  state.mana = 2000;
  const cost = manaCost => ({manaCost, manaCostRefundChance:0, manaCap:2000});

  assert.equal(paySkillCost(state, cost(199), 'mana'), true);
  assert.equal(state.charges.manaSpent, 199);
  assert.equal(state.charges.stacks.power.length, 0);
  assert.equal(paySkillCost(state, cost(2), 'mana'), true);
  assert.equal(state.charges.manaSpent, 1);
  assert.equal(state.charges.stacks.power.length, 1);

  assert.equal(paySkillCost(state, cost(200), 'mana'), true);
  assert.equal(state.charges.manaSpent, 1);
  assert.equal(state.charges.stacks.power.length, 2);
  assert.equal(paySkillCost(state, cost(200), 'mana'), true);
  assert.equal(state.charges.manaSpent, 1);
  assert.equal(state.charges.stacks.power.length, 3);
  assert.equal(state.charges.stats.generated, 3);
  assert.equal(paySkillCost(state, cost(600), 'mana'), true);
  assert.equal(state.charges.manaSpent, 1);
  assert.equal(state.charges.stacks.power.length, 3);
  assert.equal(state.charges.stats.generated, 3);
  consumeCharges(state.charges, 'power', 2);
  assert.equal(paySkillCost(state, cost(200), 'mana'), true);
  assert.equal(state.charges.stacks.power.length, 2);
  assert.equal(state.charges.stats.generated, 4);
  assert.equal(state.charges.manaSpent, 1);
  assert.equal(state.charges.stats.consumed, 2);
  assert.equal(paySkillCost(state, cost(37), 'mana'), true);
  assert.equal(state.charges.manaSpent, 38);

  const saved = deserializeGame(serializeGame(state));
  assert.deepEqual(saved.charges, state.charges);
  assert.match(orbText(saved), /累计支付魔力：38\/200/);
  for (const manaSpent of [undefined, -1, 0.5, 200, NaN]) {
    const tampered = JSON.parse(serializeGame(state));
    if (manaSpent === undefined) delete tampered.charges.manaSpent;
    else tampered.charges.manaSpent = manaSpent;
    assert.throws(() => deserializeGame(serializeGame(tampered)), /三色球记录无效/);
  }
  const tamperedSource = JSON.parse(serializeGame(state));
  tamperedSource.charges.sources.powerChargeOnManaSpent = false;
  assert.throws(() => deserializeGame(serializeGame(tamperedSource)), /三色球/);
});

test('单次支付超过 200 Mana 时按每个完整门槛获得球并保留余数', () => {
  const state = createGame('witch', 729);
  state.level = 100;
  addAffix(state, 'Driftwood Wand', 'weapon', 'shaper', 'PowerChargeOnManaSpentUber1');
  use(state, 'orb', {id:'retain'});
  state.mana = 1000;

  assert.equal(paySkillCost(state, {manaCost:450, manaCostRefundChance:0, manaCap:1000}, 'mana'), true);
  assert.equal(state.charges.stacks.power.length, 2);
  assert.equal(state.charges.manaSpent, 50);
});

test('生命、结界、零费用与支付失败不增加 Mana 进度', () => {
  const state = createGame('witch', 725);
  state.level = 100;
  addAffix(state, 'Driftwood Wand', 'weapon', 'shaper', 'PowerChargeOnManaSpentUber1');
  use(state, 'orb', {id:'retain'});
  state.mana = 50;
  state.playerHp = 500;
  state.barrier = 500;
  const cost = manaCost => ({manaCost, manaCostRefundChance:0, manaCap:500});

  assert.equal(paySkillCost(state, cost(80), 'mana'), false);
  assert.equal(paySkillCost(state, cost(50), 'mana'), true);
  assert.equal(state.charges.manaSpent, 50);
  assert.equal(paySkillCost(state, cost(100), 'playerHp'), true);
  assert.equal(paySkillCost(state, cost(100), 'barrier'), true);
  assert.equal(paySkillCost(state, cost(0), 'mana'), true);
  assert.equal(state.charges.manaSpent, 50);
  assert.deepEqual(CHARGE_TYPES, ['frenzy','power','endurance']);
});

test('卸下耗魔获球词缀后清除未达门槛的进度并同步球体来源', () => {
  const state = createGame('witch', 728);
  state.level = 100;
  const wand = addAffix(state, 'Driftwood Wand', 'weapon', 'shaper', 'PowerChargeOnManaSpentUber1');
  use(state, 'orb', {id:'retain'});
  assert.equal(state.charges.sources.powerChargeOnManaSpent, true);

  assert.equal(paySkillCost(state, {manaCost:50, manaCostRefundChance:0, manaCap:500}, 'mana'), true);
  assert.equal(state.charges.manaSpent, 50);
  use(state, 'unequip', {id:wand.id});

  assert.equal(state.charges.sources.powerChargeOnManaSpent, false);
  assert.equal(state.charges.manaSpent, 0);
  assert.doesNotMatch(orbText(state), /累计支付魔力/);
});

test('PoB wand 词缀启用球体来源，技能重复命中只记一次支付，在线离线模拟一致', () => {
  const state = createGame('witch', 726);
  state.level = 100;
  equipGemAttributes(state);
  const wand = addAffix(state, 'Driftwood Wand', 'weapon', 'shaper', 'PowerChargeOnManaSpentUber1');
  const active=socketSkillGroup(state,'fireball',['echo'],'weapon',1);
  state.mana=getStats(state).manaCap;
  use(state, 'orb', {id:'retain'});
  assert.equal(getStats(state).mechanicAccess.orbs.powerChargeOnManaSpent, true);
  assert.equal(state.charges.sources.powerChargeOnManaSpent, true);

  state.running = true;
  state.autoFlask = false;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e8, maxHp:1e8, damage:0, interval:10});
  const cost = getStats(state).manaCost;
  gemRuntimeFor(state,active.id).actionTimer=getStats(state).interval;
  gemRuntimeFor(state,active.id).cooldownRemaining=0;
  advanceGame(state, .25);
  assert.equal(state.actionCount, 1);
  assert.equal(state.charges.manaSpent, cost);
  assert.equal(state.charges.stacks.power.length, 0);

  const save = serializeGame(state);
  const offline = deserializeGame(save);
  const online = deserializeGame(save);
  const seconds = 120;
  claimOffline(offline, seconds);
  for (let tick=0; tick<seconds*4; tick++) advanceGame(online, .25);
  assert.ok(offline.charges.stats.generated > 0);
  assert.equal(offline.charges.stats.generated, online.charges.stats.generated);
  assert.deepEqual(offline.charges, online.charges);
  assert.deepEqual(offline, online);
});
