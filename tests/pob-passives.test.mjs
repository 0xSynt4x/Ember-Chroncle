import test from 'node:test';
import assert from 'node:assert/strict';
import {passiveStats,passiveCombatCondition} from '../src/data/pob-passive-effects.mjs';
import {createLeechState,leechOnHit,advanceLeech} from '../src/combat/leech.mjs';
import {translatePassive} from '../tools/pob-passives.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {ITEM_BASES} from '../src/items/item-bases.mjs';
import {allyCapacity} from '../src/combat/allies.mjs';
import {buildTree,readTree} from '../tools/import-pob-tree.mjs';

// The local PathOfBuilding-dev snapshot is not in the repo; source-backed
// import checks skip when it is absent and run unchanged when present.
function readTreeOrSkip(t) {
  try { return readTree(); }
  catch (error) {
    if (error.code === 'ENOENT') { t.skip('local PoB source snapshot not present'); return null; }
    throw error;
  }
}
function importedNodesOrSkip(t) {
  const source = readTreeOrSkip(t);
  return source && buildTree(source).nodes;
}

function itemFor(predicate) {
  const base = ITEM_BASES.find(predicate);
  assert.ok(base, `Missing test base: ${predicate}`);
  return {baseId:base.id, baseName:base.name, weaponType:base.weaponType, slot:base.slot};
}

test('PoB flat, increased, recovery and conditional lines stay distinct',()=>{
  const node=translatePassive({name:'Constitution',isNotable:true,stats:[
    '+20 to maximum Life','14% increased maximum Life','Regenerate 1.5% of Life per second',
    '12% increased Spell Critical Strike Chance','10% increased Attack Speed when on Full Life',
  ]});
  assert.deepEqual(node.stats,{maxHp:20,hpPct:.14,lifeRegenPct:.015});
  assert.equal(node.unsupported,undefined);
  assert.match(node.description,/最大生命/);
  assert.deepEqual(passiveStats(node,{equipment:{}},{tags:['攻击']}),node.stats);
  assert.equal(passiveStats(node,{equipment:{}},{tags:['法术']}).critChancePct,.12);
});

test('元素异常避免和双倍伤害分别映射到对应运行时几率', () => {
  for (const [id, stats] of [
    [26471, {shockAvoidance:.2}], [55307, {igniteAvoidance:.2}],
    [64241, {chillAvoidance:.2,freezeAvoidance:.2}],
  ]) {
    const node = POB_NODES.find(n => n.pobId === id);
    assert.deepEqual(node.stats, stats);
    assert.equal(node.unsupported, undefined);
    assert.deepEqual(passiveStats(node, {equipment:{}}, {tags:['攻击']}), stats);
    assert.deepEqual(passiveStats(node, {equipment:{}}, {tags:['法术']}), stats);
  }
  const node = POB_NODES.find(n => n.pobId === 35436);
  assert.equal(node.stats.doubleDamageChance, .05);
  assert.equal(node.stats.doubleStunDurationChance, .1);
  assert.equal(node.unsupported, undefined);
  const conditional = translatePassive({name:'Conditional', stats:[
    '20% chance to Avoid being Shocked while on Full Life',
    'Minions have 8% chance to deal Double Damage',
  ]});
  assert.deepEqual(conditional.stats, {minionDoubleDamageChance:.08});
  assert.deepEqual(conditional.unsupported, ['20% chance to Avoid being Shocked while on Full Life']);
});

test('PoB 双倍晕眩持续与施法忽略晕眩保留独立几率和全部主树来源', (t) => {
  const imported = importedNodesOrSkip(t);
  if (!imported) return;
  for (const [id, amount] of [[35436,.1],[2411,.1],[38922,.5]]) {
    const node = imported.find(candidate => candidate.pobId === id);
    assert.equal(node.stats.doubleStunDurationChance, amount);
    assert.equal(node.unsupported, undefined);
    for (const tags of [['攻击'],['法术']]) {
      assert.equal(passiveStats(node, {equipment:{}}, {tags}).doubleStunDurationChance, amount);
    }
  }
  for (const [id, amount] of [[48275,.15],[21184,.15],[11659,.15],[11128,.15],[45945,.3],[8135,.25]]) {
    const node = imported.find(candidate => candidate.pobId === id);
    assert.equal(node.stats.castingStunAvoidance, amount);
    assert.equal(node.stats.stunAvoidance, undefined);
    assert.equal(node.unsupported, undefined);
  }
});

test('PoB 玩家异常持续时间词条从树源导入，并保留持盾条件', (t) => {
  const imported = importedNodesOrSkip(t);
  if (!imported) return;
  const node = id => imported.find(candidate => candidate.pobId === id);
  assert.deepEqual(node(651).stats, {elementalAilmentDurationTakenPct:-.1,chillEffectTakenPct:-.1,shockEffectTakenPct:-.1});
  assert.equal(node(651).unsupported, undefined);
  assert.match(node(651).description, /自身元素异常持续时间 -10%/);
  assert.match(node(651).description, /自身冰缓与感电效果 -10%/);
  assert.equal(node(11820).stats.elementalAilmentDurationTakenPct, -.2);
  assert.equal(node(27623).stats.ailmentDurationTakenPct, -.2);
  assert.deepEqual(node(27623).conditions, [{tags:['法术'],stats:{dotMultiplier:.12}}]);
  assert.deepEqual(node(43057).stats, {igniteDurationTakenPct:-.2});
  assert.deepEqual(node(9149).stats, {chillEffectTakenPct:-.2,freezeDurationTakenPct:-.2});
  assert.match(node(9149).description, /自身冰缓效果 -20%/);
  assert.equal(node(46904).stats.elementalAilmentDurationTakenPct, undefined);
  assert.deepEqual(node(46904).conditions.at(-1), {shield:true,stats:{elementalAilmentDurationTakenPct:-.25}});

  const shieldPassive = node(46904);
  const evaluate = offhand => passiveStats(shieldPassive, {equipment:{offhand}}, {tags:['法术']});
  assert.equal(evaluate(null).elementalAilmentDurationTakenPct, undefined);
  assert.equal(evaluate(itemFor(base => base.type === 'Shield')).elementalAilmentDurationTakenPct, -.25);
});

test('minion critical chance passives map to the stat used by companion damage', () => {
  for (const amount of [20,25,60]) {
    const node = translatePassive({name:'Minion Critical Strike Chance', stats:[
      `Minions have ${amount}% increased Critical Strike Chance`,
    ]});
    assert.deepEqual(node.stats, {minionCritChancePct:amount / 100});
    assert.deepEqual(node.unsupported, undefined);
    assert.equal(passiveStats(node, {equipment:{}}, {tags:['召唤']}).minionCritChancePct, amount / 100);
  }
});

test('PoB 召唤物格挡、格挡回复与双倍伤害按真实源节点导入', (t) => {
  const imported = importedNodesOrSkip(t);
  if (!imported) return;
  for (const [id, stats] of [
    [18359, {minionBlock:.12}],
    [34306, {minionSpellBlock:.12}],
    [21973, {minionBlock:.18,minionSpellBlock:.18,minionLifeOnBlockPct:.02}],
    [27308, {chaosResistance:.07,minionDoubleDamageChance:.08}],
    [10542, {armorPct:.28,meleePhysicalReflect:50}],
  ]) {
    const node = imported.find(candidate => candidate.pobId === id);
    assert.deepEqual(node.stats, stats);
    assert.equal(node.unsupported, undefined);
    const evaluated = passiveStats(node, {equipment:{}}, {tags:['法术','召唤']});
    assert.deepEqual(evaluated, stats);
    assert.equal(evaluated.block, undefined);
    assert.equal(evaluated.spellBlock, undefined);
    assert.equal(evaluated.doubleDamageChance, undefined);
  }
});

test('指挥荣耀只在存活友军在场时增加命中，攻击范围仍受技能标签限制', () => {
  const node = POB_NODES.find(candidate => candidate.pobId === 45350);
  assert.equal(node.unsupported, undefined);
  assert.deepEqual(node.conditions, [
    {combat:'hasNearbyAlly',stats:{accuracyPct:.4}},
    {tags:['攻击'],combat:'hasNearbyAlly',stats:{areaOfEffectPct:.15}},
  ]);
  const state = {equipment:{},allies:{units:[]}};
  const read = tags => passiveStats(node, state, {tags});
  assert.deepEqual(read(['攻击']), {});
  state.allies.units.push({hp:0});
  assert.deepEqual(read(['攻击']), {});
  state.allies.units.push({hp:1});
  assert.deepEqual(read(['攻击']), {accuracyPct:.4,areaOfEffectPct:.15});
  assert.deepEqual(read(['法术']), {accuracyPct:.4});
  state.allies.units[1].hp = 0;
  assert.deepEqual(read(['攻击']), {});
});

test('远古之力分别检查生命和魔力药剂剩余效果，攻击元素加成独立生效', () => {
  const node = POB_NODES.find(candidate => candidate.pobId === 36281);
  assert.equal(node.unsupported, undefined);
  const state = {equipment:{},flaskHealing:0,manaFlask:{remaining:0}};
  const read = tags => passiveStats(node, state, {tags});
  assert.deepEqual(read(['攻击']), {elementalDamagePct:.25});
  assert.deepEqual(read(['法术']), {});
  for (const effect of ['life','mana']) {
    state.flaskHealing = effect === 'life' ? 1 : 0;
    state.manaFlask.remaining = effect === 'mana' ? 1 : 0;
    assert.deepEqual(read(['攻击']), {elementalDamagePct:.5});
    assert.deepEqual(read(['法术']), {elementalDamagePct:.25});
  }
  state.flaskHealing = 1;
  assert.deepEqual(read(['法术']), {elementalDamagePct:.25});
  state.flaskHealing = state.manaFlask.remaining = 0;
  assert.deepEqual(read(['法术']), {});
});

test('偷取攻击增伤跟随生命和魔力偷取实例的创建、耗尽与资源填满', () => {
  const node = POB_NODES.find(n => n.pobId === 63727);
  assert.equal(node.unsupported, undefined);
  const state = {equipment:{}, leech:createLeechState()};
  const read = (tags = ['攻击']) => passiveStats(node, state, {tags});
  assert.equal(read().attackPct, undefined);
  for (const resource of ['life','mana']) {
    state.leech = leechOnHit(createLeechState(), {
      damage:100, [resource + 'Rate']:.1, duration:1, hp:50, maxHp:100, mana:50, maxMana:100,
    }).state;
    assert.equal(read().attackPct, .4);
    assert.equal(read(['法术']).attackPct, undefined);
    assert.equal(passiveCombatCondition('leeching', state), true);
    state.leech = advanceLeech(state.leech, {dt:1,hp:50,maxHp:100,mana:50,maxMana:100}).state;
    assert.equal(read().attackPct, undefined);
    state.leech[resource].push({remaining:10,rate:10,time:1});
    state.leech = advanceLeech(state.leech, {dt:.25,hp:100,maxHp:100,mana:100,maxMana:100}).state;
    assert.equal(read().attackPct, undefined);
  }
  state.leech = {life:[{remaining:0,rate:1,time:1}],mana:[{remaining:1,rate:0,time:1}]};
  assert.equal(read().attackPct, undefined);
});

test('敌人感电、流血、满血与护体条件按当前状态独立生效', () => {
  const state = {equipment:{}, enemy:{hp:100,maxHp:100,shock:0,shockTime:0,ailments:[]},fortifyTimer:0};
  const read = (id, tags = ['法术']) => passiveStats(POB_NODES.find(n => n.pobId === id), state, {tags});
  assert.equal(read(58168).critChancePct, undefined);
  assert.deepEqual(read(45283), {});
  assert.equal(read(8920).critChancePct, 1);
  assert.equal(read(5126).stunDuration, 1);
  Object.assign(state.enemy, {hp:99,shock:.1,shockTime:1,ailments:[{kind:'bleed',remaining:1,rate:5}]});
  assert.equal(read(58168).critChancePct, 1);
  assert.deepEqual(read(45283), {critMulti:.3,critChancePct:.8});
  assert.equal(read(8920).critChancePct, undefined);
  assert.equal(read(5126).stunDuration, undefined);
  state.enemy.shockTime = 0;
  state.enemy.ailments[0].remaining = 0;
  assert.deepEqual(read(58168), {});
  assert.deepEqual(read(45283), {});
  state.fortifyTimer = .25;
  assert.equal(read(1340).armorPct, .3);
  assert.equal(read(1340).evasionRatingPct, .3);
  state.fortifyTimer = 0;
  assert.equal(read(1340).armorPct, undefined);
  state.enemy = null;
  for (const condition of ['enemyShocked','enemyBleeding','enemyFullLife']) {
    assert.equal(passiveCombatCondition(condition, state), false);
  }
  assert.throws(() => passiveCombatCondition('unsupported', state), /Unknown passive combat condition/);
});

test('a weapon modifier applies to attacks with the specific weapon and keeps ailment bonuses separate',()=>{
  const node=translatePassive({name:'Axe Damage',stats:[
    '12% increased Physical Damage with Axes','Axe Attacks deal 12% increased Damage with Ailments',
  ]});
  const state={equipment:{weapon:{weaponType:'axe'}}};
  const attack={tags:['攻击']};
  assert.deepEqual(passiveStats(node,state,attack),{physicalAttackPct:.12,poisonPct:.12,bleedPct:.12,ignitePct:.12});
  assert.deepEqual(passiveStats(node,state,{tags:['法术']}),{});
  state.equipment.weapon.weaponType='sword';
  assert.deepEqual(passiveStats(node,state,attack),{});
});

test('passive effects check equipment and skill on every evaluation without mutating the tree',()=>{
  const node={stats:{strength:10},conditions:[
    {weapons:['axe'],tags:['攻击'],stats:{physicalPct:.15}},
    {shield:true,stats:{block:.03}},
  ]};
  const state={equipment:{weapon:{weaponType:'axe'},offhand:itemFor(base=>base.type==='Shield')}};
  const attack={tags:['攻击','近战']};
  assert.deepEqual(passiveStats(node,state,attack),{strength:10,physicalPct:.15,block:.03});
  assert.deepEqual(passiveStats(node,state,{tags:['法术']}),{strength:10,block:.03});
  state.equipment.weapon.weaponType='bow';
  state.equipment.offhand=null;
  assert.deepEqual(passiveStats(node,state,attack),{strength:10});
  assert.deepEqual(node.stats,{strength:10});
});

test('shield and staff alternatives grant a single block bonus and exclude quivers', () => {
  const node = translatePassive({name:'Block', stats:[
    '+3% Chance to Block Attack Damage while Dual Wielding or holding a Shield',
    '+4% chance to Block Spell Damage while holding a Staff or Shield',
  ]});
  const equipment = {weapon:itemFor(base=>base.weaponType==='staff'), offhand:itemFor(base=>base.type==='Shield')};
  const read = () => passiveStats(node, {equipment}, {tags:['法术']});
  assert.deepEqual(read(), {block:.03, spellBlock:.04});
  equipment.offhand = null;
  assert.deepEqual(read(), {spellBlock:.04});
  equipment.weapon = itemFor(base=>base.weaponType==='bow');
  equipment.offhand = itemFor(base=>base.type==='Quiver');
  assert.deepEqual(read(), {});
});

test('hand requirements depend on the active base, including one and two handed axes', () => {
  const node = translatePassive({name:'Weapon damage', stats:[
    '12% increased Physical Damage with Two Handed Melee Weapons',
    '8% increased Damage with One Handed Weapons',
    '10% increased Attack Speed with Bows',
  ]});
  const evaluate = weapon => passiveStats(node, {equipment:{weapon}}, {tags:['攻击']});
  assert.deepEqual(evaluate(null), {});
  assert.deepEqual(evaluate(itemFor(b=>b.weaponType==='axe' && b.twoHanded===false)), {attackPct:.08});
  assert.deepEqual(evaluate(itemFor(b=>b.weaponType==='axe' && b.twoHanded===true)), {physicalAttackPct:.12});
  assert.deepEqual(evaluate(itemFor(b=>b.weaponType==='bow')), {attackSpeed:.10});
});

test('主树单手、双手近战、斧剑命中及双持左右手词条分别检查装备和技能', () => {
  const axe = itemFor(b => b.weaponType === 'axe' && !b.twoHanded);
  const sword = itemFor(b => b.weaponType === 'sword' && !b.twoHanded);
  const equipment = {weapon:sword, offhand:axe};
  const read = (id, tags = ['攻击','近战']) => passiveStats(POB_NODES.find(n => n.pobId === id), {equipment}, {tags});
  assert.deepEqual(read(15085), {mainHandAttackPct:.6, offHandAttackSpeed:.3});
  assert.deepEqual(read(15085, ['法术']), {});
  assert.equal(read(52090).accuracy, 200);
  assert.equal(read(25367).accuracy, 200);
  assert.equal(read(52090, ['法术']).accuracy, undefined);
  assert.equal(read(10282).physicalAttackPct, .16);
  assert.equal(read(58069).attackPct, .14);
  assert.equal(read(64816).physicalAttackPct, undefined);
  equipment.offhand = itemFor(b => b.type === 'Shield');
  assert.deepEqual(read(15085), {});
  assert.deepEqual(read(52090), {});
  assert.equal(read(10282).physicalAttackPct, .16);
  equipment.offhand = null;
  equipment.weapon = itemFor(b => b.weaponType === 'axe' && b.twoHanded);
  assert.equal(read(64816).physicalAttackPct, .12);
  assert.deepEqual(read(10282), {});
  assert.deepEqual(read(58069), {});
  equipment.weapon = itemFor(b => b.weaponType === 'bow');
  assert.deepEqual(read(64816, ['攻击','投射物']), {physicalLifeLeech:.004});
});

test('火冰电施法速度、闪电技能暴击与法术中毒加成使用各自的标签', () => {
  const read = (id, ...tags) => passiveStats(POB_NODES.find(n => n.pobId === id), {equipment:{}}, {tags});
  for (const [id, element] of [[34661,'火焰'],[44955,'冰霜'],[30225,'闪电']]) {
    assert.equal(read(id, '法术', element).castSpeed, .05);
    assert.equal(read(id, '攻击', element).castSpeed, undefined);
    assert.equal(read(id, '法术', '混沌').castSpeed, undefined);
  }
  assert.equal(read(52407, '攻击', '闪电').critMulti, .12);
  assert.equal(read(54645, '法术', '闪电').critMulti, .12);
  assert.deepEqual(read(54645, '法术', '火焰'), {});
  assert.deepEqual(read(58032, '法术', '混沌'), {poisonDotMultiplier:.12});
  assert.deepEqual(read(58032, '攻击', '混沌'), {});
  assert.equal(POB_NODES.find(n => n.pobId === 58032).unsupported, undefined);
});

test('武器穿透和魔杖附加闪电只作用于对应攻击，通用增益保留元素类别', () => {
  const equipment = {weapon:itemFor(b => b.weaponType === 'wand')};
  const read = (id, tag = '攻击') => passiveStats(POB_NODES.find(n => n.pobId === id), {equipment}, {tags:[tag]});
  for (const [id, field] of [[57199,'coldPenetration'],[6615,'lightningPenetration'],[30439,'firePenetration']]) {
    assert.equal(read(id)[field], .08);
    assert.equal(read(id, '法术')[field], undefined);
  }
  assert.equal(read(63207).extraPhysLightning, .2);
  assert.equal(read(63207, '法术').extraPhysLightning, undefined);
  equipment.weapon = itemFor(b => b.weaponType === 'sword');
  assert.equal(read(63207).extraPhysLightning, undefined);
  equipment.weapon = null;
  assert.equal(read(57199).coldPenetration, undefined);
  assert.equal(read(43385, '法术').extraPhysCold, .1);
  assert.equal(read(54713).extraPhysChaos, .1);
  assert.equal(read(14665).extraPhysLightning, .05);
  assert.equal(read(14665, '法术').lightningPenetration, .05);
  assert.equal(read(48556, '法术').chaosPenetration, .07);
});

test('三维属性增幅、固定秒回和格挡上限与基础值分开保存', () => {
  const stats = id => POB_NODES.find(n => n.pobId === id).stats;
  for (const [id, key] of [[49772,'strength'],[63921,'dexterity'],[55114,'intelligence']]) {
    assert.deepEqual(stats(id), {[key]:40, [key+'Pct']:.08});
  }
  assert.equal(stats(60085).intelligencePct, .03);
  assert.equal(stats(27163).bonusManaRegen, 5);
  assert.deepEqual(stats(31033), {regen:10, lifeRegenPct:.012});
  assert.equal(stats(30302).lifeRegenRatePct, .15);
  assert.equal(stats(50826).spellBlock, .02);
  assert.equal(stats(18174).spellBlock, .06);
  assert.equal(stats(44191).maxBlock, .03);
  assert.equal(stats(6967).maxSpellBlock, .03);
});

test('per-charge modifiers follow live stack counts and lose their bonuses on consumption', () => {
  const node = translatePassive({name:'Charges', stats:[
    '4% increased Spell Damage per Power Charge',
    '2% increased Attack Speed per Frenzy Charge',
    'Regenerate 0.2% of Life per second per Endurance Charge',
  ]});
  const stacks = {power:[3,4], frenzy:[1], endurance:[2,3,4]};
  const state = {equipment:{}, charges:{enabled:true, stacks}};
  const read = () => passiveStats(node, state, {tags:['法术']});
  assert.deepEqual(read(), {spellDamagePct:.08, attackSpeed:.02, lifeRegenPct:.006});
  stacks.power.length = 0;
  stacks.frenzy.pop();
  assert.deepEqual(read(), {lifeRegenPct:.006});
  state.charges.enabled = false;
  assert.deepEqual(read(), {});
});

test('maximum resistances, flask charge changes and recharge preserve units and conditions', () => {
  const node = translatePassive({name:'Defences', stats:[
    '+1% to all maximum Elemental Resistances', '+1% to maximum Fire Resistance',
    '10% increased Energy Shield Recharge Rate', '5% reduced Flask Charges used',
    '15% increased Flask Charges gained',
    "20% increased Flask Charges gained if you've dealt a Critical Strike Recently",
  ]});
  assert.deepEqual(node.stats, {
    maxFireResistance:.02, maxColdResistance:.01, maxLightningResistance:.01,
    energyShieldRechargePct:.1, flaskChargeUsePct:.05, flaskChargeGainPct:.15,
  });
  assert.equal(node.unsupported, undefined);
  const state = {equipment:{}, elapsed:3.75, recent:{crit:0}};
  assert.equal(passiveStats(node, state, {tags:[]}).flaskChargeGainPct, .15 + .2);
  state.elapsed = 4;
  assert.deepEqual(passiveStats(node, state, {tags:[]}), node.stats);
});

test('召唤物攻击与施法速度独立于玩家属性', () => {
  const node = translatePassive({name:'Minion Attack and Cast Speed', stats:[
    'Minions have 4% increased Attack Speed', 'Minions have 4% increased Cast Speed',
  ]});
  assert.deepEqual(node.stats, {minionAttackSpeed:.04, minionCastSpeed:.04});
  assert.equal(node.unsupported, undefined);
  assert.match(node.description, /召唤物攻击速度/);
});

test('PoB 的固定 20% 召唤物暴击伤害倍率映射到运行时属性', () => {
  const source = 'Minions have +20% to Critical Strike Multiplier';
  const translated = translatePassive({name:'Minion Critical Strike Multiplier', stats:[source]});
  assert.deepEqual(translated.stats, {minionCritMulti:.2});
  assert.equal(translated.unsupported, undefined);
  for (const id of [35791, 35685, 1722]) {
    const node = POB_NODES.find(entry => entry.pobId === id);
    assert.ok(node, `Missing PoB node ${id}`);
    assert.equal(node.stats.minionCritMulti, .2);
    assert.equal(node.unsupported?.includes(source) ?? false, false);
  }
});

test('attack leech keeps its physical portion separate and never applies to spells', () => {
  const node = translatePassive({name:'Life and Mana Leech', stats:[
    '0.8% of Attack Damage Leeched as Life', '1% of Attack Damage Leeched as Mana',
    '1.5% of Physical Attack Damage Leeched as Life', '0.5% of Physical Attack Damage Leeched as Mana',
  ]});
  const state = {equipment:{}};
  assert.deepEqual(passiveStats(node,state,{tags:['攻击']}), {
    lifeLeech:.008, manaLeech:.01, physicalLifeLeech:.015, physicalManaLeech:.005,
  });
  assert.deepEqual(passiveStats(node,state,{tags:['法术']}), {});
  assert.match(node.description, /物理攻击伤害偷取生命 \+1\.5%/);
});

test('weapon penetration requires an equipped weapon and an attack', () => {
  const node = translatePassive({name:'Prism Weave', stats:[
    'Damage with Weapons Penetrates 5% Elemental Resistances',
    'Attack Damage Penetrates 10% of Enemy Elemental Resistances',
    'Mine Damage Penetrates 10% Elemental Resistances',
  ]});
  const state = {equipment:{}};
  const attack = {tags:['攻击']};
  assert.deepEqual(passiveStats(node,state,attack), {elementalPenetration:.1});
  state.equipment.weapon = itemFor(base=>base.weaponType==='wand');
  assert.deepEqual(passiveStats(node,state,attack), {elementalPenetration:.1 + .05});
  assert.deepEqual(passiveStats(node,state,{tags:['法术']}), {});
  assert.deepEqual(node.unsupported, ['Mine Damage Penetrates 10% Elemental Resistances']);
});

test('aura and curse effects retain their source, target and reservation restrictions', () => {
  const restricted = [
    '10% increased Effect of Non-Curse Auras from your Skills on Enemies',
    '18% reduced Effect of Curses on you', '10% increased Mana Reservation Efficiency of Herald Skills',
  ];
  const node = translatePassive({name:'Sovereignty', stats:[
    '10% increased effect of Non-Curse Auras from your Skills', '5% increased Effect of your Curses',
    '8% increased Mana Reservation Efficiency of Skills', '8% increased Reservation Efficiency of Skills',
    ...restricted,
  ]});
  assert.deepEqual(node.stats, {auraEffectPct:.1, curseEffectPct:.05, manaReservationEfficiency:.16});
  assert.deepEqual(node.unsupported, restricted);
});

test('stun and ailment lines preserve individual chances and the chilled-enemy condition', () => {
  const node = translatePassive({name:'Perfectionist', stats:[
    '50% increased Stun and Block Recovery', '30% chance to Avoid being Stunned',
    '15% chance to Freeze, Shock and Ignite', '15% chance to Freeze', '10% chance to Shock',
    '30% chance to Freeze Enemies which are Chilled',
  ]});
  assert.deepEqual(node.stats, {stunRecovery:.5, stunAvoidance:.3, freezeChance:.3, shockChance:.25, igniteChance:.15});
  assert.equal(node.unsupported, undefined);
  assert.deepEqual(node.conditions, [{combat:'enemyChilled',stats:{freezeChance:.3}}]);
  assert.match(node.description, /晕眩恢复/);
});

test('companions, totems, traps and mines keep separate life and damage bonuses', () => {
  const node = translatePassive({name:'Unstable Munitions', stats:[
    'Minions have 10% increased maximum Life', '30% increased Totem Life',
    '24% increased Totem Damage', '30% increased Trap Damage', '16% increased Mine Damage',
  ]});
  assert.deepEqual(node.stats, {minionLifePct:.1, totemLifePct:.3, totemPct:.24, trapPct:.3, minePct:.16});
  assert.match(node.description, /召唤物最大生命 \+10%/);
});

test('Golem and Grave Intentions passive lines keep their own imported stats', () => {
  const small = translatePassive({name:'Golem Life and Buff Effect', stats:[
    '20% increased Effect of Buffs granted by your Golems',
    'Golems have 15% increased Maximum Life',
  ]});
  assert.deepEqual(small.stats, {golemBuffEffectPct:.2, minionGolemLifePct:.15});
  assert.equal(small.unsupported, undefined);

  const commander = translatePassive({name:'Golem Commander', stats:[
    '40% increased Effect of Buffs granted by your Golems',
    '+1 to maximum number of Summoned Golems',
  ]});
  assert.deepEqual(commander.stats, {golemBuffEffectPct:.4, minionGolemLimit:1});
  assert.equal(commander.unsupported, undefined);

  const grave = translatePassive({name:'Grave Intentions', stats:[
    'Minions have +27% to Chaos Resistance',
    'Minions gain 20% of Maximum Life as Extra Maximum Energy Shield',
  ]});
  assert.deepEqual(grave.stats, {minionChaosResistance:.27, minionLifeAsExtraES:.2});
  assert.equal(grave.unsupported, undefined);
});

test('PoB minion movement and Ballista limits use existing summon stats', () => {
  const minion = POB_NODES.find(node => node.pobId === 29381);
  assert.equal(minion.stats.minionMovementSpeed, .3);
  assert.equal(minion.stats.minionOnslaughtOnKillChance, .3);
  assert.equal(minion.stats.onslaughtOnKillChance, undefined);
  assert.equal(minion.unsupported, undefined);
  assert.equal(passiveStats(minion, {equipment:{}}, {tags:['召唤']}).minionMovementSpeed, .3);
  assert.equal(passiveStats(minion, {equipment:{}}, {tags:['召唤']}).minionOnslaughtOnKillChance, .3);
  assert.equal(passiveStats(minion, {equipment:{}}, {tags:['召唤']}).onslaughtOnKillChance, undefined);

  const ballista = POB_NODES.find(node => node.pobId === 544);
  assert.equal(ballista.stats.totemLimit, 1);
  assert.equal(ballista.stats.enemyDamageTakenPctPerTotem, .01);
  assert.equal(ballista.unsupported, undefined);
  assert.match(ballista.description, /每个图腾使附近敌人承受伤害提高 \+1%/);
  const stats = passiveStats(ballista, {equipment:{}}, {tags:['攻击']});
  assert.equal(stats.totemLimit, 1);
  assert.equal(stats.enemyDamageTakenPctPerTotem, .01);
  assert.equal(allyCapacity('totem', stats), 2);
});

test('PoB block charge, spell block recovery and ailment avoidance lines map to distinct fields', () => {
  const byId = id => POB_NODES.find(node => node.pobId === id);
  for (const [id, stat] of [
    [33725,'frenzyChargeOnBlock'], [15437,'enduranceChargeOnBlock'],
    [42917,'powerChargeOnBlock'], [59151,'frenzyChargeOnBlockAttack'],
    [65273,'powerChargeOnBlockSpell'],
  ]) {
    const node = byId(id);
    assert.equal(node.unsupported, undefined, `#${id}`);
    const amount = node.stats[stat] ?? node.conditions?.find(condition => condition.stats[stat])?.stats[stat];
    assert.ok(amount > 0, `#${id} ${stat}`);
  }

  const recovery = byId(6967);
  assert.equal(recovery.stats.esOnSpellBlock, 50);
  assert.deepEqual(recovery.unsupported, undefined);
  assert.ok(recovery.conditions.some(condition => condition.stats.spellBlock === .1));

  for (const [id, expected] of [
    [57746,{chaosResistance:.07,poisonAvoidance:.1,bleedAvoidance:.1}],
    [57044,{bleedAvoidance:.2}], [62490,{poisonAvoidance:.2}],
    [10511,{chaosResistance:.19,poisonAvoidance:.3,bleedAvoidance:.3}],
  ]) {
    assert.deepEqual(byId(id).stats, expected, `#${id}`);
    assert.equal(byId(id).unsupported, undefined, `#${id}`);
  }
});

test('核心天赋保留独立机制及关键数值', () => {
  for (const [id, effect, description] of [
    [56116, 'magebane', /15 点敏捷.*1%/],
    [34098, 'mindOverMatter', /40%.*魔力/],
    [43988, 'hexMaster', /无限.*20%/],
    [23950, 'wickedWard', /充能.*40%/],
    [39085, 'elementalEquilibrium', /移除.*曝露.*其他元素.*25%/],
    [11455, 'chaosInoculation', /最大生命.*1.*免疫混沌伤害/],
    [49639, 'supremeEgo', /仅影响自己.*2%.*1%.*40%/],
    [23090, 'callToArms', /增益或能量球.*100%/],
    [41970, 'ancestralBond', /无法亲自.*图腾.*\+1/],
    [45175, 'necromanticAegis', /盾牌.*召唤物/],
    [57257, 'theImpaler', /5 次穿刺.*5 秒/],
    [40351, 'roilingTempest', /25%.*50%.*只能造成闪电伤害/],
    [63903, 'voraciousFlame', /1 层.*1 秒.*25%.*只能造成火焰伤害/],
    [21210, 'arsenalOfVengeance', /反击技能.*6 次/],
    [13019, 'bloodsoakedBlade', /酊剂.*魔力灼烧/],
  ]) {
    const node = POB_NODES.find(n => n.pobId === id);
    assert.equal(node.effect, effect);
    assert.match(node.description, description);
    assert.equal(node.unsupported, undefined);
  }
});

test('生命与魔力偷取分别提高每秒回复速度与回复上限', () => {
  const life = POB_NODES.find(n => n.pobId === 22356);
  const mana = POB_NODES.find(n => n.pobId === 65053);
  assert.deepEqual(life.stats, {lifeLeechSpeedPct:1, lifeLeechCapPct:.4});
  assert.deepEqual(mana.stats, {manaLeechSpeedPct:1, manaLeechCapPct:.5});
  assert.equal(passiveStats(mana, {equipment:{}}, {tags:['攻击']}).manaLeech, .005);
  assert.deepEqual(passiveStats(mana, {equipment:{}}, {tags:['法术']}), mana.stats);
});

test('PoB 能量护盾偷取源节点分别映射法术命中比例、每秒恢复速度和总恢复上限', (t) => {
  const source = readTreeOrSkip(t);
  if (!source) return;
  const imported = buildTree(source).nodes;
  const node = id => imported.find(candidate => candidate.pobId === id);
  for (const [id, rate] of [[51219,.003],[25789,.003],[9567,.008],[15852,.01]]) {
    assert.ok(source.nodes[id].stats.includes(`${rate * 100}% of Spell Damage Leeched as Energy Shield`));
    const passive = node(id);
    assert.equal(passive.unsupported, undefined, `PoB ${id}`);
    assert.deepEqual(passive.conditions[0], {tags:['法术'],stats:{spellEnergyShieldLeech:rate}});
    assert.equal(passiveStats(passive, {equipment:{}}, {tags:['法术']}).spellEnergyShieldLeech, rate);
    assert.equal(passiveStats(passive, {equipment:{}}, {tags:['攻击']}).spellEnergyShieldLeech, undefined);
    assert.equal(passiveStats(passive, {equipment:{}}, {tags:['攻击']}).lifeLeech, undefined);
    assert.equal(passive.stats.spellEnergyShieldLeech, undefined);
  }
  for (const [id, cap] of [[43328,.15],[59699,.15],[9567,.3],[15852,.4]]) {
    const passive = node(id);
    assert.ok(source.nodes[id].stats.includes(`${cap * 100}% increased Maximum total Energy Shield Recovery per second from Leech`));
    assert.deepEqual(passive.stats, {energyShieldLeechCapPct:cap});
    for (const tags of [['攻击'],['法术']]) {
      const stats = passiveStats(passive, {equipment:{}}, {tags});
      assert.equal(stats.energyShieldLeechCapPct, cap);
      assert.equal(stats.energyShieldLeechSpeedPct, undefined);
    }
  }
  for (const [id, speed] of [[13232,.3],[54452,.8]]) {
    const passive = node(id);
    assert.ok(source.nodes[id].stats.includes(`${speed * 100}% increased total Recovery per second from Energy Shield Leech`));
    assert.deepEqual(passive.stats, {energyShieldLeechSpeedPct:speed});
    assert.equal(passive.unsupported, undefined);
    assert.equal(passiveStats(passive, {equipment:{}}, {tags:['法术']}).energyShieldLeechCapPct, undefined);
    assert.match(passive.description, /能量护盾偷取每秒回复速度/);
  }
  const state = {equipment:{},barrier:100};
  const full = passiveStats(node(9567), state, {tags:['法术']}, {barrierMax:100});
  assert.deepEqual(full, {energyShieldLeechCapPct:.3,spellEnergyShieldLeech:.008,damagePct:.24});
  state.barrier = 99;
  const damaged = passiveStats(node(9567), state, {tags:['法术']}, {barrierMax:100});
  assert.deepEqual(damaged, {energyShieldLeechCapPct:.3,spellEnergyShieldLeech:.008});
  const attackSource = '1% of Attack Damage Leeched as Energy Shield';
  const unsupported = translatePassive({name:'Attack Energy Shield Leech',stats:[attackSource]});
  assert.deepEqual(unsupported.stats, {});
  assert.deepEqual(unsupported.unsupported, [attackSource]);
});

test('有效能量护盾偷取实例激活偷取条件，耗尽与零速实例立即失效', () => {
  const node = POB_NODES.find(candidate => candidate.pobId === 63727);
  const state = {equipment:{},leech:createLeechState()};
  state.leech.energyShield = [{remaining:2,rate:2,time:1}];
  assert.equal(passiveCombatCondition('leeching', state), true);
  assert.equal(passiveStats(node, state, {tags:['攻击']}).attackPct, .4);
  assert.equal(passiveStats(node, state, {tags:['法术']}).attackPct, undefined);
  for (const instance of [
    {remaining:0,rate:2,time:1}, {remaining:2,rate:0,time:1}, {remaining:2,rate:2,time:0},
  ]) {
    state.leech.energyShield = [instance];
    assert.equal(passiveCombatCondition('leeching', state), false);
    assert.equal(passiveStats(node, state, {tags:['攻击']}).attackPct, undefined);
  }
  state.leech.energyShield = [];
  assert.equal(passiveCombatCondition('leeching', state), false);
});

test('图腾放置、攻击和施法速度独立，药剂与酊剂加成各自结算', () => {
  const totem = POB_NODES.find(n => n.pobId === 63933);
  const flask = POB_NODES.find(n => n.pobId === 53882);
  assert.deepEqual(totem.stats, {totemAttackSpeed:.10, totemCastSpeed:.08, totemPlacementSpeed:.3});
  assert.equal(totem.unsupported, undefined);
  assert.deepEqual(flask.stats, {flaskEffectPct:.05, tinctureEffectPct:.05});
  assert.equal(flask.unsupported, undefined);
});

test('反击和酊剂根据各自的事件时间戳获得额外加成', () => {
  const byId = id => POB_NODES.find(n => n.pobId === id);
  assert.deepEqual(byId(42106).stats, {retaliationDamagePct:.15, retaliationStunThresholdReduction:.10});
  assert.deepEqual(byId(15226).stats, {retaliationSpeed:.20});
  assert.deepEqual(byId(15226).unsupported, ['Every fourth Retaliation Skill you use always Critically Strikes']);
  assert.deepEqual(byId(59976).stats, {});
  const state = {equipment:{}, elapsed:10, recent:{retaliation:6.25,lifeFlask:6}};
  const read = id => passiveStats(byId(id), state, {tags:[]});
  assert.deepEqual(read(59976), {block:.1, spellBlock:.1});
  assert.deepEqual(byId(26763).stats, {tinctureAvoidBurn:.15, tinctureBurnReduction:.10});
  assert.deepEqual(byId(34978).stats, {tinctureEffectPct:.15});
  assert.deepEqual(read(34978), {tinctureEffectPct:.15});
  state.elapsed = 10.25;
  state.recent.lifeFlask = 10.25;
  assert.deepEqual(read(59976), {});
  assert.deepEqual(read(34978), {tinctureEffectPct:.3});
});

test('近期未被命中和已被命中互斥，命中敌人的法术压制使用独立计时', () => {
  const node = POB_NODES.find(n => n.pobId === 49969);
  const state = {equipment:{}, elapsed:0, recent:{}};
  const read = () => passiveStats(node, state, {tags:[]});
  assert.deepEqual(read(), {evasionRatingPct:.3});
  state.recent.hitTaken = 0;
  state.recent.hitEnemy = 1;
  assert.deepEqual(read(), {armorPct:.3});
  state.elapsed = 3.75;
  assert.deepEqual(read(), {armorPct:.3, suppression:.15});
  state.elapsed = 4;
  assert.deepEqual(read(), {evasionRatingPct:.3, suppression:.15});
  state.elapsed = 5;
  assert.deepEqual(read(), {evasionRatingPct:.3});
});

test('近期击杀、晕眩、感电、格挡、召唤和药剂条件仅在对应时间窗生效', () => {
  for (const [id, event, key, value, duration = 4] of [
    [10016, 'kill', 'areaOfEffectPct', .15], [28878, 'stunEnemy', 'lifeRegenPct', .01],
    [24721, 'stunEnemy', 'areaOfEffectPct', .15], [26557, 'shockEnemy', 'damagePct', .3],
    [36859, 'block', 'armor', 800], [32738, 'block', 'armor', 300],
    [7688, 'minionSkill', 'minionPct', .3], [22702, 'crit', 'block', .05],
    [65210, 'lifeFlask', 'lifeRegenPct', .02, 10],
  ]) {
    const node = POB_NODES.find(n => n.pobId === id);
    const state = {equipment:{}, elapsed:duration - .25, recent:{[event]:0}};
    const read = () => passiveStats(node, state, {tags:[]});
    assert.equal(read()[key], (node.stats[key] ?? 0) + value, `#${id}`);
    state.elapsed = duration;
    assert.deepEqual(read(), node.stats, `#${id}`);
  }
});

test('击杀回复、护盾提前启动与最大生命附加能盾按原文区分固定量和比例', () => {
  const stats = id => POB_NODES.find(n => n.pobId === id).stats;
  assert.equal(stats(18865).lifeAsExtraES, .03);
  assert.equal(stats(61982).lifeAsExtraES, undefined);
  assert.equal(stats(23690).fasterESRecharge, .15);
  assert.equal(stats(42795).fasterESRecharge, .1);
  assert.equal(stats(62577).fasterESRecharge, .2);
  assert.equal(stats(49379).lifeOnKillPct, .02);
  assert.equal(stats(11784).lifeOnKillPct, .03);
  assert.equal(stats(45067).manaOnKillPct, .02);
  assert.equal(stats(32176).esOnKillPct, .02);
  assert.equal(stats(1767).esOnKill, 15);
  assert.equal(stats(44207).lifeOnBlock, 30);
  assert.deepEqual(stats(64401), {lifeOnCursedKillPct:.01, manaOnCursedKillPct:.01});
  assert.deepEqual(stats(55558), {lifeOnCursedKillPct:.02});
  assert.deepEqual(stats(61283), {manaOnCursedKillPct:.02});
});

test('盾牌防御加成随副手盾牌的穿脱生效', () => {
  const node = POB_NODES.find(n => n.pobId === 2355);
  const equipment = {offhand:itemFor(base => base.type === 'Shield')};
  const read = () => passiveStats(node, {equipment}, {tags:['法术']});
  assert.deepEqual(read(), {shieldDefencesPct:.5});
  equipment.offhand = itemFor(base => base.type === 'Quiver');
  assert.deepEqual(read(), {});
  equipment.offhand = null;
  assert.deepEqual(read(), {});
});

test('双持检查两只手的武器类型，同类武器与持盾替代条件各生效一次', () => {
  const node = translatePassive({name:'Dual Wielding', stats:[
    '4% increased Attack Speed while Dual Wielding',
    '20% increased Attack Critical Strike Chance while Dual Wielding',
    '12% increased Physical Damage with Axes',
    '+3% Chance to Block Attack Damage while Dual Wielding or holding a Shield',
  ]});
  const axe = itemFor(base => base.weaponType === 'axe' && !base.twoHanded);
  const sword = itemFor(base => base.weaponType === 'sword' && !base.twoHanded);
  const equipment = {weapon:sword, offhand:axe};
  const read = (tag = '攻击') => passiveStats(node, {equipment}, {tags:[tag]});
  const dual = {attackSpeed:.04, critChancePct:.2, physicalAttackPct:.12, block:.03};
  assert.deepEqual(read(), dual);
  assert.deepEqual(read('法术'), {attackSpeed:.04, block:.03});
  equipment.weapon = axe;
  assert.deepEqual(read(), dual);
  equipment.offhand = sword;
  assert.deepEqual(read(), dual);
  equipment.weapon = null;
  assert.deepEqual(read(), {});
  equipment.weapon = sword;
  equipment.offhand = itemFor(base => base.type === 'Shield');
  assert.deepEqual(read(), {block:.03});
});

test('穿刺几率与效果受攻击标签和双手武器条件限制', () => {
  const node = translatePassive({name:'Impale', stats:[
    '10% chance to Impale Enemies on Hit with Attacks',
    '20% chance to Impale Enemies on Hit with Two Handed Weapons',
    '10% increased Effect of Impales you inflict with Two Handed Weapons',
    '30% increased Effect of Impales you inflict with Two Handed Weapons on Non-Impaled Enemies',
  ]});
  const equipment = {weapon:itemFor(base => base.weaponType === 'axe' && base.twoHanded)};
  const read = (tag, enemy={}) => passiveStats(node, {equipment,enemy}, {tags:[tag]});
  assert.deepEqual(read('攻击'), {impaleChance:.1+.2, impaleEffect:.1, impaleEffectNonImpaled:.3});
  assert.deepEqual(read('法术'), {});
  equipment.weapon = itemFor(base => base.weaponType === 'axe' && !base.twoHanded);
  assert.deepEqual(read('攻击'), {impaleChance:.1});
  assert.equal(node.unsupported, undefined);

  const harpooner = POB_NODES.find(candidate => candidate.pobId === 24858);
  assert.equal(harpooner.unsupported, undefined);
  assert.deepEqual(harpooner.conditions.at(-1), {
    tags:['攻击'], twoHanded:true, stats:{impaleEffectNonImpaled:.3},
  });
  const twoHanded = itemFor(base => base.weaponType === 'axe' && base.twoHanded);
  const oneHanded = itemFor(base => base.weaponType === 'axe' && !base.twoHanded);
  const resolve = (weapon, tag='攻击') => passiveStats(harpooner, {equipment:{weapon}}, {tags:[tag]});
  assert.deepEqual(resolve(twoHanded), {impaleDurationPct:.5, impaleChance:.2, impaleEffectNonImpaled:.3});
  assert.deepEqual(resolve(oneHanded), {impaleDurationPct:.5});
  assert.deepEqual(resolve(twoHanded, '法术'), {impaleDurationPct:.5});
});

test('投射物加速与减速按原文保留正负号，距离增伤保留独立条件', () => {
  for (const [id, speed] of [[50338,.2], [60002,.2], [44306,.1], [52288,-.1], [8458,.3], [31513,-.1]]) {
    const node = POB_NODES.find(n => n.pobId === id);
    assert.equal(node.stats.projectileSpeedPct, speed, `#${id}`);
    if (id === 8458 || id === 31513) {
      assert.deepEqual(node.stats, {projectileSpeedPct:speed});
      assert.match(node.unsupported[0], /travel farther/);
    }
  }
  const slow = POB_NODES.find(n => n.pobId === 52288);
  assert.equal(slow.stats.projectilePct, .1);
  assert.match(slow.description, /投射物速度 -10%/);
});

test('多重射击只要求投射物攻击，制箭大师额外检查弓类武器', () => {
  const bow = itemFor(base => base.weaponType === 'bow');
  const wand = itemFor(base => base.weaponType === 'wand');
  const nodes = [13375, 51881].map(id => POB_NODES.find(n => n.pobId === id));
  const extras = (weapon, tags) => nodes.map(node => passiveStats(node, {equipment:{weapon}}, {tags}));
  assert.deepEqual(extras(bow, ['攻击','投射物']), [{additionalProjectiles:1},{additionalArrows:1}]);
  assert.deepEqual(extras(wand, ['攻击','投射物']), [{additionalProjectiles:1},{}]);
  assert.deepEqual(extras(bow, ['法术','投射物']), [{},{}]);
  assert.deepEqual(extras(bow, ['攻击','近战']), [{},{}]);
  for (const node of nodes) assert.match(node.description, /\+1$/);
});

test('恶意意图仅提高诅咒技能石等级，连接技能石保留自身限制', () => {
  const curse = POB_NODES.find(n => n.pobId === 34591);
  const link = POB_NODES.find(n => n.pobId === 28034);
  assert.deepEqual(curse.stats, {allCurseSkillGemLevel:2});
  assert.equal(link.stats.allCurseSkillGemLevel, undefined);
});

test('药剂持续时间、生命回复量和回复速度分别保留来源', () => {
  const stats = id => POB_NODES.find(n => n.pobId === id).stats;
  for (const id of [24974, 16602, 53809, 23438, 16882]) assert.equal(stats(id).flaskDurationPct, .1);
  for (const id of [51440, 41420]) assert.equal(stats(id).flaskDurationPct, .2);
  assert.equal(stats(14400).flaskDurationPct, .15);
  assert.deepEqual(stats(16602), {flaskPct:.1, flaskDurationPct:.1});
  assert.deepEqual(stats(19858), {hpPct:.1, flaskRecoveryRatePct:.3});
});

test('魔力药剂回复与周期充能保留数值，饮用后十秒的击回仅对攻击有效', () => {
  const byId = id => POB_NODES.find(node => node.pobId === id);
  for (const [id, amount] of [[21634,.3], [17546,.15], [60648,.1], [42981,.1]]) {
    assert.equal(byId(id).stats.flaskManaRecoveryPct, amount);
  }
  for (const id of [42041,42133]) assert.equal(byId(id).stats.lifeFlaskChargesPer3s, 1);
  for (const id of [21634,57259]) assert.equal(byId(id).stats.manaFlaskChargesPer3s, 1);
  assert.equal(byId(50690).stats.manaFlaskChargesPer3s, 2);
  assert.equal(byId(50690).stats.lifeFlaskChargesPer3s, 2);
  assert.equal(byId(53802).stats.manaRecoveryDuringManaFlaskPct, .15);
  const node = byId(25178);
  const state = {equipment:{}, elapsed:10, recent:{}};
  const read = tag => passiveStats(node, state, {tags:[tag]});
  assert.deepEqual(read('攻击'), node.stats);
  state.recent.manaFlask = .25;
  assert.deepEqual(read('攻击'), {...node.stats, attackManaOnHit:4});
  assert.deepEqual(read('法术'), node.stats);
  state.elapsed += .25;
  assert.deepEqual(read('攻击'), node.stats);
});

test('元素异常避免、暴击额外伤害减免、守护与冰缓天赋按原文类型保留', () => {
  const stats = id => POB_NODES.find(node => node.pobId === id).stats;
  for (const [id, chance] of [[15837,.1], [40743,.2], [34678,.04], [58271,.04], [26528,.04], [19069,.08]]) {
    assert.equal(stats(id).elementalAilmentAvoidance, chance);
  }
  assert.equal(stats(27137).reducedExtraCritDamageTaken, .3);
  for (const id of [21170,53290,40483,30427,2959]) assert.equal(stats(id).chillEffectPct, .2);
  for (const id of [41026,10073,49147]) assert.equal(stats(id).guardCooldownRecovery, .2);
  assert.equal(stats(24256).guardDurationPct, .4);
  assert.equal(stats(49416).guardDurationPct, .25);
  assert.equal(stats(45317).nonDamagingAilmentEffect, .3);
  assert.equal(stats(17171).chillEffectPct, .3);
  assert.equal(stats(11645).shockEffectPct, .5);
});

test('技能范围与光环范围分开，按暴击球层数实时更新', () => {
  const node = translatePassive({name:'Area of Effect', stats:[
    '10% increased Area of Effect', '30% increased Area of Effect of Aura Skills',
    '3% increased Area of Effect per Power Charge', 'Melee Skills have 5% increased Area of Effect',
  ]});
  const state = {equipment:{}, charges:{enabled:true, stacks:{power:[1, 2]}}};
  const read = tags => passiveStats(node, state, {tags});
  assert.deepEqual(read(['法术']), {areaOfEffectPct:.16, auraAreaPct:.3});
  state.charges.stacks.power.length = 0;
  assert.deepEqual(read(['攻击','近战']), {areaOfEffectPct:.1+.05, auraAreaPct:.3});
});

test('主树战吼、三色球、图腾和符阵的数量与百分比使用源节点数值', () => {
  const byId = id => POB_NODES.find(n => n.pobId === id);
  assert.deepEqual(byId(50858).stats, {warcrySpeed:.5, damagePerRecentWarcry:.15});
  assert.deepEqual(byId(59423).stats, {meleeDamagePerWarcrySecond:.1});
  assert.match(byId(59423).description, /60%/);
  assert.deepEqual(byId(34973).stats, {extraExerts:1});
  assert.deepEqual(byId(20528).stats, {maxPowerCharges:1});
  assert.deepEqual(byId(38508).stats, {enduranceChargeDurationPct:.2});
  assert.deepEqual(byId(63150).stats, {totemLifePct:.4, totemPhysicalReduction:.4});
  assert.deepEqual(byId(46965).stats, {trapPct:.3, minePct:.3, trapLimit:2, mineLimit:2});
  assert.deepEqual(byId(39904).stats, {impaleExtraHits:1});
});

test('猛攻和自身异常持续时间修正保留独立引擎属性与持盾条件', () => {
  for (const [id, stats, unsupported] of [
    [53002, {armorPct:.1, evasionRatingPct:.1, onslaughtEffectPct:.15}, undefined],
    [4944, {armorPct:.1, evasionRatingPct:.1, onslaughtEffectPct:.15}, undefined],
    [18703, {onslaughtEffectPct:.3, onslaughtArmourPct:.3, onslaughtEvasionPct:.3, onslaughtOnKillChance:.1}, undefined],
    [651, {elementalAilmentDurationTakenPct:-.1, chillEffectTakenPct:-.1, shockEffectTakenPct:-.1}, undefined],
    [11820, {maxFireResistance:.01, maxColdResistance:.01, maxLightningResistance:.01, elementalAilmentDurationTakenPct:-.2, chillEffectTakenPct:-.2, shockEffectTakenPct:-.2}, undefined],
    [27623, {ailmentDurationTakenPct:-.2}, undefined],
    [43057, {igniteDurationTakenPct:-.2}, undefined],
    [9149, {chillEffectTakenPct:-.2, freezeDurationTakenPct:-.2}, undefined],
    [3398, {shockEffectTakenPct:-.2}, undefined],
  ]) {
    const node = POB_NODES.find(candidate => candidate.pobId === id);
    assert.ok(node, `missing PoB node ${id}`);
    assert.deepEqual(node.stats, stats, `#${id}`);
    assert.deepEqual(node.unsupported, unsupported, `#${id}`);
  }
  const shield = POB_NODES.find(candidate => candidate.pobId === 46904);
  assert.deepEqual(shield.stats, {});
  assert.deepEqual(shield.conditions, [
    {shield:true,stats:{spellBlock:.08}},
    {shield:true,stats:{spellDamagePct:.25}},
    {shield:true,stats:{elementalAilmentDurationTakenPct:-.25}},
  ]);
  assert.deepEqual(shield.unsupported, undefined);
});

test('玩家满血、低血和满能盾天赋以最终资源上限独立判定', () => {
  const byId = id => POB_NODES.find(node => node.pobId === id);
  const state = {equipment:{}, playerHp:100, barrier:30};
  const stats = {fullLife:100, maxHp:100, barrierMax:30};
  const read = (id, tags = ['攻击']) => passiveStats(byId(id), state, {tags}, stats);
  assert.equal(read(63727).attackSpeed, .1);
  assert.equal(read(63727, ['法术']).attackSpeed, .1);
  assert.equal(read(53114).suppression, .1);
  assert.equal(read(48698).suppression, .1);
  assert.equal(read(9567).damagePct, .24);
  assert.equal(read(62802).lifeRegenPct, undefined);
  assert.deepEqual(byId(63727).conditions[0], {combat:'playerFullLife',stats:{attackSpeed:.1}});
  assert.deepEqual(byId(48698).conditions.at(-1), {combat:'playerFullEnergyShield',stats:{suppression:.1}});
  assert.deepEqual(byId(62802).conditions, [{combat:'playerLowLife',stats:{lifeRegenPct:.04}}]);

  state.playerHp = 99.99;
  state.barrier = 29.99;
  assert.equal(read(63727).attackSpeed, undefined);
  assert.equal(read(53114).suppression, undefined);
  assert.equal(read(48698).suppression, undefined);
  assert.equal(read(9567).damagePct, undefined);
  state.playerHp = 50;
  assert.equal(read(62802).lifeRegenPct, .04);
  state.playerHp = 50.01;
  assert.equal(read(62802).lifeRegenPct, undefined);
  state.playerHp = 0;
  assert.equal(read(62802).lifeRegenPct, undefined);

  // Full Life refers to maximum Life before reservation.
  Object.assign(stats, {fullLife:100,maxHp:80});
  state.playerHp = 80;
  assert.equal(read(63727).attackSpeed, undefined);
  assert.equal(read(53114).suppression, undefined);
  Object.assign(stats, {fullLife:1,maxHp:1,chaosImmune:true});
  state.playerHp = 1;
  assert.equal(read(63727).attackSpeed, .1);
  assert.equal(read(62802).lifeRegenPct, undefined);
  stats.barrierMax = 0;
  state.barrier = 0;
  assert.equal(read(48698).suppression, undefined);
  assert.equal(read(9567).damagePct, undefined);
  for (const condition of ['playerFullLife','playerLowLife','playerFullEnergyShield']) {
    assert.equal(passiveCombatCondition(condition, state), false);
  }
});

test('对异常敌人的冻结几率、抗性和元素承伤保留当前状态条件', () => {
  const byId = id => POB_NODES.find(node => node.pobId === id);
  const state = {equipment:{},enemy:{hp:100,maxHp:100,chill:0,chillTime:0,shock:0,shockTime:0,frozen:0,ailments:[]}};
  const read = id => passiveStats(byId(id), state, {tags:['法术']});
  assert.deepEqual(read(42649), {firePct:.25,coldPct:.25});
  assert.deepEqual(read(32455), {coldPct:.25,lightningPct:.25});
  assert.equal(read(58198).freezeChance, undefined);
  assert.equal(read(58032).enemyChaosResistance, undefined);
  assert.deepEqual(byId(41870).stats, {freezeDurationPct:.6});
  assert.deepEqual(byId(42649).conditions, [{combat:'enemyIgnitedOrChilled',stats:{enemyElementalResistance:-.05}}]);
  assert.deepEqual(byId(32455).conditions, [{combat:'enemyShockedOrFrozen',stats:{enemyElementalDamageTakenPct:.05}}]);
  assert.deepEqual(byId(58032).conditions[0], {combat:'enemyPoisoned',stats:{enemyChaosResistance:-.05}});

  Object.assign(state.enemy, {chill:.1,chillTime:1,shock:.1,shockTime:1});
  assert.equal(read(58198).freezeChance, .3);
  assert.equal(read(42649).enemyElementalResistance, -.05);
  assert.equal(read(32455).enemyElementalDamageTakenPct, .05);
  Object.assign(state.enemy, {chillTime:0,shockTime:0,frozen:1,ailments:[
    {kind:'ignite',remaining:1,rate:5}, {kind:'poison',remaining:1,rate:2},
  ]});
  assert.equal(read(58198).freezeChance, undefined);
  assert.equal(read(42649).enemyElementalResistance, -.05);
  assert.equal(read(32455).enemyElementalDamageTakenPct, .05);
  assert.equal(read(58032).enemyChaosResistance, -.05);

  state.enemy.frozen = 0;
  for (const ailment of state.enemy.ailments) ailment.remaining = 0;
  assert.equal(read(42649).enemyElementalResistance, undefined);
  assert.equal(read(32455).enemyElementalDamageTakenPct, undefined);
  assert.equal(read(58032).enemyChaosResistance, undefined);
  Object.assign(state.enemy, {chillTime:1,shockTime:1,chill:0,shock:0});
  assert.equal(read(58198).freezeChance, undefined);
  assert.equal(read(42649).enemyElementalResistance, undefined);
  assert.equal(read(32455).enemyElementalDamageTakenPct, undefined);
  Object.assign(state.enemy, {hp:0,chill:.1,shock:.1,frozen:1,ailments:[
    {kind:'ignite',remaining:1,rate:5}, {kind:'poison',remaining:1,rate:2},
  ]});
  const deadEnemy = state.enemy;
  for (const condition of ['enemyChilled','enemyIgnitedOrChilled','enemyShockedOrFrozen','enemyPoisoned']) {
    state.enemy = deadEnemy;
    assert.equal(passiveCombatCondition(condition, state), false);
    state.enemy = null;
    assert.equal(passiveCombatCondition(condition, state), false);
  }
});
