import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCharges, fillCharges, rollBleedingHitCharge, rollChargeEvent, syncCharges, tickCharges,
} from '../src/combat/charges.mjs';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {makePobMod, pobMod, pobModsForItem, pobModStats, pobModText, rollPobMod} from '../src/items/pob-mods.mjs';
import {POB_UNIQUES, pobUniqueLines, pobUniqueStats} from '../src/items/pob-uniques.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

const MOD = 'GainEnduranceChargeOnHittingBleedingEnemyUber1';
const RED = 'enduranceChargeOnHitBleedingEnemy';
const BLUE = 'powerChargeOnKillFrozenEnemy';
const READY_ACTION_TIMER = 10_000;
const noDraw = () => assert.fail('此事件不应消耗随机数');
const reload = s => deserializeGame(serializeGame(s));
const bleed = (remaining = 2, rate = 1) => ({kind:'bleed', remaining, rate});

function act(s, action, payload) {
  const result = perform(s, action, payload);
  assert.ok(result.ok, result.message);
}

function axe(s, english = 'Rusted Hatchet', influences = ['elder'], level = 100) {
  const base = ITEM_BASES.find(row => row.english === english);
  assert.ok(base, english);
  const item = generateItem(s, level, 'normal', base.slot, base.weaponType);
  applyBase(item, base, () => 0);
  item.rarity = 'rare';
  item.influences = influences;
  return item;
}

function equip(s, item) {
  s.inventory.push(item);
  act(s, 'equip', {id:item.id});
  return item;
}

function activeGem(s) {
  const active = equippedGemGroups(s).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, 'expected an equipped active gem instance');
  return active;
}

function socketGem(s, definitionId, index, {level = 20, replace = false} = {}) {
  const slot = 'body';
  if (replace && s.equipment[slot].sockets.gemIds[index] !== null) {
    act(s, 'gem-unsocket', {slot, index});
  }
  const instance = Object.values(s.gemInstances).find(gem => gem.definitionId === definitionId)
    ?? createGemInstance(s, definitionId);
  instance.level = level;
  act(s, 'gem-socket', {slot, index, id:instance.id});
  return instance;
}

function build(name = 'axe') {
  const s = createGame('scion', 42);
  s.level = 100;
  equipGemAttributes(s);
  const helmet = axe(s, 'Iron Hat', []);
  helmet.suffixes.push(makePobMod(helmet, 'Intelligence9', () => .999999));
  equip(s, helmet);
  let item;
  if (name === 'axe') {
    item = axe(s);
    item[pobMod(MOD).side].push(makePobMod(item, MOD, () => .999999));
  } else {
    const def = POB_UNIQUES.find(row => row.english === name);
    item = generateItem(s, 100, 'unique', 'weapon', 'wand', def.id);
  }
  equip(s, item);
  const body = generateItem(s, 100, 'normal', 'body');
  body.sockets = socketLayoutWithMainLink(Array(6).fill('白'));
  equip(s, body);
  s.socketSlot = 'body';
  const definitionId = name === 'axe' ? 'cleave' : 'fireball';
  const skillGem = socketGem(s, definitionId, 0);
  assert.equal(activeGem(s).instance.id, skillGem.id);
  // The equipped charge source enables charges by itself; no orb action.
  assert.equal(s.charges.enabled, true);
  assert.equal('strategy' in s.charges, false);
  s.running = true;
  s.autoFlask = false;
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e6, maxHp:1e6, interval:10, damage:0});
  return s;
}

function strike(s, seed = 23) {
  s.seed = seed;
  gemRuntimeFor(s, activeGem(s).instance.id).actionTimer = READY_ACTION_TIMER;
  advanceGame(s, .25);
  assert.equal(s.lastHit.at, s.elapsed);
}

test('流血命中耐力球保留 5–10% 整数区间与 PoB Elder 单手斧权重和等级限制', () => {
  const s = createGame('scion', 42), item = axe(s), def = pobMod(MOD);
  assert.equal(def.mapped, true);
  assert.deepEqual(def.ranges, [{min:5, max:10, step:1}]);
  assert.deepEqual(def.weights, [['axe_elder',1000],['default',0]]);
  for (const [roll,value] of [[0,5],[.999999,10]]) {
    const affix = makePobMod(item, MOD, () => roll);
    assert.deepEqual(affix.values, [value]);
    assert.deepEqual(pobModStats(affix), {local:{},global:{[RED]:value / 100}});
    assert.doesNotMatch(pobModText(affix), /未结算/);
  }
  const pool = pobModsForItem(item, def.side), index = pool.findIndex(row => row.id === MOD);
  assert.equal(pool[index].weight, 1000);
  const sum = rows => rows.reduce((total,row) => total + row.weight, 0);
  const rolls = [(sum(pool.slice(0,index)) + 500) / sum(pool), 0];
  assert.equal(rollPobMod(item, def.side, () => rolls.shift()).id, MOD);
  for (const invalid of [
    axe(s, 'Rusted Hatchet', []), axe(s, 'Rusted Hatchet', ['shaper']),
    axe(s, 'Stone Axe'), axe(s, 'Rusted Sword'), axe(s, 'Rusted Hatchet', ['elder'], 67),
  ]) {
    assert.equal(makePobMod(invalid, MOD, () => 0), null, invalid.baseName);
    assert.ok(!pobModsForItem(invalid, def.side).some(row => row.id === MOD));
  }
  assert.ok(!pobModsForItem(item, def.side, new Set([def.group])).some(row => row.id === MOD));
});

test('两把传奇仍为 variant 4，只映射击杀冰冻敌人获暴击球词条', () => {
  for (const name of ['Tulborn','Tulfall']) {
    const s = build(name), def = POB_UNIQUES.find(row => row.english === name);
    assert.deepEqual(def.variants, [4]);
    const line = def.lines.find(row => row.text === 'Gain a Power Charge on Killing a Frozen Enemy');
    assert.equal(line.mapped, true);
    assert.deepEqual(line.keys, [BLUE]);
    assert.equal(getStats(s)[BLUE], 1);
    assert.equal(pobUniqueStats(s.equipment.weapon).global[BLUE], 1);
    assert.ok(pobUniqueLines(s.equipment.weapon).some(line => /击杀冰冻敌人获得暴击球/.test(line.text) && !/未生效/.test(line.text)));
    for (const other of def.lines.filter(row => /Maximum Power Charges|Mana gained|Cold Exposure/.test(row.text))) {
      assert.equal(other.mapped, false, other.text);
    }
  }
});

test('有效既有流血只判定一次，概率边界、过期和零伤害流血不触发', () => {
  const stats = {[RED]:.05};
  for (const [roll,count] of [[.049999,1],[.05,0],[.99,0]]) {
    const c = createCharges({enabled:true, sources:stats});
    let draws = 0;
    rollBleedingHitCharge(c, {ailments:[bleed(),bleed(3,2)]}, stats, () => { draws++; return roll; });
    assert.equal(draws, 1);
    assert.equal(c.stacks.endurance.length, count);
  }
  for (const ailments of [[], [bleed(0)], [bleed(2,0)], [{kind:'poison',rate:1,remaining:2}]]) {
    rollBleedingHitCharge(createCharges({enabled:true, sources:stats}), {ailments}, stats, noDraw);
  }
  rollBleedingHitCharge(createCharges({enabled:true, sources:stats}), {ailments:[bleed(.25)]}, stats, noDraw, .25);
});

test('条件获球沿用上限、持续时间和开关，满层与必定获得不掷随机数', () => {
  const sources = {[RED]:.1, [BLUE]:1};
  const c = createCharges({enabled:true, sources});
  syncCharges(c, sources, {maxPowerCharges:1,maxEnduranceCharges:2,powerChargeDurationPct:.5,enduranceChargeDurationPct:.25});
  rollChargeEvent(c, 'kill', sources, noDraw);
  rollChargeEvent(c, 'crit', sources, noDraw);
  assert.equal(c.stats.generated, 0);
  rollChargeEvent(c, 'killFrozenEnemy', sources, noDraw);
  assert.deepEqual(c.stacks.power, [15]);
  rollBleedingHitCharge(c, {ailments:[bleed()]}, sources, () => 0);
  assert.deepEqual(c.stacks.endurance, [12.5]);
  fillCharges(c);
  assert.deepEqual(c.stacks.power, [15,15,15,15]);
  assert.deepEqual(c.stacks.endurance, [12.5,12.5,12.5,12.5,12.5]);
  tickCharges(c);
  const snapshot = structuredClone(c);
  rollBleedingHitCharge(c, {ailments:[bleed()]}, sources, noDraw);
  rollChargeEvent(c, 'killFrozenEnemy', sources, noDraw);
  assert.deepEqual(c, snapshot);
  assert.equal(c.stacks.endurance.length, 5);
  assert.equal(c.stacks.power.length, 4);
  // Endurance (12.5s) expires before power (15s); neither is consumed.
  for (let i = 0; i < 49; i++) tickCharges(c);
  assert.deepEqual(c.stacks, {frenzy:[],power:[2.5,2.5,2.5,2.5],endurance:[]});
  for (let i = 0; i < 10; i++) tickCharges(c);
  assert.deepEqual(c.stacks, {frenzy:[],power:[],endurance:[]});
  assert.equal(c.stats.consumed, 0);
  const off = createCharges();
  rollBleedingHitCharge(off, {ailments:[bleed()]}, sources, noDraw);
  rollChargeEvent(off, 'killFrozenEnemy', sources, noDraw);
  assert.equal(off.stats.generated, 0);
});

test('真实 Elder 斧的流血命中概率成功与失败，随机状态保存后继续一致', () => {
  const original = build();
  original.enemy.ailments = [bleed(),bleed(3,2)];
  const outcomes = new Set();
  for (let seed = 1; seed <= 50 && outcomes.size < 2; seed++) {
    const s = structuredClone(original);
    strike(s, seed);
    outcomes.add(s.charges.stacks.endurance.length);
    const restored = reload(s);
    advanceGame(s, 2);
    claimOffline(restored, 2);
    assert.equal(restored.seed, s.seed);
    assert.deepEqual(restored.charges, s.charges);
    assert.equal(restored.enemy.hp, s.enemy.hp);
  }
  assert.deepEqual(outcomes, new Set([0,1]));
});

test('无流血、当次新施加的流血和命中前已过期流血均不获球', () => {
  const original = build();
  for (const ailments of [[], [bleed(.25)], [bleed(2,0)]]) {
    const s = structuredClone(original);
    s.enemy.ailments = ailments;
    strike(s, 23);
    assert.equal(s.charges.stats.generated, 0);
  }
  socketGem(original, 'bleed-support', 1);
  let inflicted = false;
  for (let seed = 1; seed <= 50 && !inflicted; seed++) {
    const s = structuredClone(original);
    strike(s, seed);
    inflicted = s.enemy.ailments.some(a => a.kind === 'bleed' && a.rate > 0 && a.remaining > 0);
    assert.equal(s.charges.stats.generated, 0);
  }
  assert.equal(inflicted, true);
});

for (const name of ['Tulborn','Tulfall']) {
  test(`${name} 仅玩家击杀仍冰冻的目标获得一颗暴击球，普通与解冻击杀无效`, () => {
    const original = build(name);
    for (const [frozen,expected] of [[2,1],[0,0],[.25,0],[.1,0]]) {
      const s = reload(original);
      s.enemy.hp = 1;
      s.enemy.frozen = frozen;
      strike(s);
      assert.equal(s.kills, 1);
      assert.equal(s.charges.stats.generated, expected);
      assert.deepEqual(s.charges.stacks.power, expected ? [10] : []);
    }
    assert.equal(original.charges.sources[BLUE], 1);
    assert.equal(original.charges.duration.power, 10);
  });
}

test('冰冻击杀按怪群口径逐怪结算，满层失去全部蓝球，击杀后保留不清空', () => {
  const original = build('Tulfall');
  fillCharges(original.charges);
  const full = structuredClone(original);
  full.enemy.hp = 1; full.enemy.frozen = 2;
  strike(full, 10000);
  assert.equal(full.lastHit.crit, false);
  // 怪群口径（用户定版）：随从击杀也算、每个怪独立计算；本场只有
  // 领队被冰冻，故冰冻击杀只结算 1 次。generated=7 的构成：
  // Tulfall 狂怒来源已登记，fillCharges 灌满 3 狂怒 + 3 蓝球，
  // 满层失去全部蓝球（lost.power=3，狂怒已满只刷新），
  // 再加冰冻击杀得 1 颗蓝球。
  assert.equal(full.charges.stats.generated, 7);
  assert.equal(full.charges.lost.power, 3);
  assert.deepEqual(full.charges.stacks.power, [10]);
  const s=build('Tulborn');
  assert.equal(perform(s,'orb',{id:'clear'}).ok,false);
  s.enemy.hp=1;s.enemy.frozen=2;
  strike(s);
  assert.equal(s.charges.stats.generated,1);
  // No clear-on-kill strategy: the granted charge stays for 10 seconds.
  assert.deepEqual(s.charges.stacks.power,[10]);
});

test('DoT 击杀按玩家归属结算，按实际死亡时刻检查冻结且不触发流血命中', () => {
  const original = build('Tulborn');
  for (const source of ['player','minion','totem']) {
    for (const [hp,frozen,expected] of [[5,.1,1],[20,.1,0],[10,.1,0],[20,1,1],[20,0,0]]) {
      const s = reload(original);
      s.stunTimer = 10;
      s.enemy.hp = hp; s.enemy.frozen = frozen;
      s.enemy.ailments = [{kind:'decay',rate:100,remaining:1,
        ...(source === 'player' ? {} : {sourceUnitId:source,sourceActionId:'test-dot'})}];
      advanceGame(s, .25);
      assert.equal(s.kills, 1);
      assert.equal(s.charges.stats.generated, expected, `${source}: ${hp} HP / ${frozen}s`);
    }
  }
  const s = build();
  s.stunTimer = 10; s.enemy.hp = 1; s.enemy.ailments = [bleed(2,100)];
  advanceGame(s, .25);
  assert.equal(s.kills, 1);
  assert.equal(s.charges.stats.generated, 0);
});

test('炼狱军团的召唤物燃烧击杀按玩家 DoT 归属触发冰冻击杀球', () => {
  const s = build('Tulfall');
  socketGem(s, 'summon-zombie', 0, {replace:true});
  socketGem(s, 'infernal-legion', 1);
  const infernalLegion = Object.values(s.gemInstances).find(instance => instance.definitionId === 'infernal-legion');
  assert.ok(infernalLegion);
  infernalLegion.level = 20;
  for (let i = 0; i < 60 && !s.allies.units.length; i++) advanceGame(s, .25);
  assert.ok(s.allies.units.length);
  for (const unit of s.allies.units) { unit.travel = 0; unit.targetAt = s.enemy.startedAt; }
  s.enemy.hp = .01; s.enemy.frozen = 2; s.stunTimer = 60;
  advanceGame(s, .25);
  assert.equal(s.kills, 1);
  assert.equal(s.charges.stats.generated, 1);
  assert.ok(s.combatTelemetry.at(-1).dot > 0);
});

function proxy(s, mode) {
  if (mode === 'totem') grantMechanicTalent(s, 'ancestralBond');
  else socketGem(s, mode === 'minion' ? 'summon-zombie' : 'summon', 0, {replace:true});
  advanceGame(s, 4.25);
  assert.ok(s.allies.units.length);
  s.stunTimer = 60;
  for (const unit of s.allies.units) {
    unit.travel = 0; unit.timer = 10;
  }
}

for (const mode of ['pack','minion','totem']) {
  test(`${mode} 的直接命中与击杀不为玩家触发这两类球体`, () => {
    const red = build();
    proxy(red, mode);
    red.enemy.ailments = [bleed()];
    const hits = red.allies.hits;
    advanceGame(red, .25);
    assert.ok(red.allies.hits > hits);
    assert.equal(red.charges.stats.generated, 0);
    const blue = build('Tulfall');
    proxy(blue, mode);
    blue.enemy.hp = 1; blue.enemy.frozen = 2;
    advanceGame(blue, .25);
    assert.equal(blue.kills, 1);
    assert.equal(blue.charges.stats.generated, 0);
  });
}

test('换装重算两个来源，关闭预览与保存读取后新效果保持一致', () => {
  for (const name of ['axe','Tulborn','Tulfall']) {
    const s = build(name), item = s.equipment.weapon, key = name === 'axe' ? RED : BLUE;
    const restored = reload(s);
    assert.deepEqual(restored.charges.sources, s.charges.sources);
    assert.deepEqual(restored.gemInstances, s.gemInstances);
    assert.deepEqual(restored.gemRuntime, s.gemRuntime);
    assert.equal(getStats(restored)[key], name === 'axe' ? .1 : 1);
    fillCharges(s.charges);
    act(s, 'unequip', {id:item.id});
    assert.equal(getStats(s)[key] || 0, 0);
    assert.equal(s.charges.enabled, false);
    assert.equal(s.charges.sources[key], 0);
    equip(s, s.inventory.splice(s.inventory.findIndex(row => row.id === item.id), 1)[0]);
    assert.equal(s.charges.enabled,true);
    assert.equal(s.charges.sources[key], name === 'axe' ? .1 : 1);
    assert.equal(getStats(s).mechanicAccess.orbs[key], name === 'axe' ? .1 : 1);
    assert.deepEqual(s.charges.duration, {frenzy:10, power:10, endurance:10});
    const saved = reload(s);
    assert.deepEqual(saved.charges.sources, restored.charges.sources);
    assert.deepEqual(saved.gemRuntime, s.gemRuntime);
    s.running = true; restored.running = true;
    if (name === 'axe') {
      s.enemy.ailments = [bleed()];
      restored.enemy.ailments = [bleed()];
    } else {
      s.enemy.hp = restored.enemy.hp = 1;
      s.enemy.frozen = restored.enemy.frozen = 2;
    }
    strike(s, 23); strike(restored, 23);
    // 球计时容差 ±0.5 秒（用户定版）：sinceGain/sinceLoss 允许一个
    // tick 量级的推进顺序差异，其余字段仍须完全一致。
    const chargesA = structuredClone(s.charges), chargesB = structuredClone(restored.charges);
    for (const field of ['sinceGain', 'sinceLoss']) {
      for (const type of ['frenzy', 'power', 'endurance']) {
        assert.ok(Math.abs(chargesA[field][type] - chargesB[field][type]) <= .5,
          `${field}.${type}: ${chargesA[field][type]} vs ${chargesB[field][type]}`);
        chargesA[field][type] = chargesB[field][type] = 0;
      }
    }
    assert.deepEqual(chargesA, chargesB);
    assert.deepEqual(s.gemRuntime, restored.gemRuntime);
    assert.equal(s.seed, restored.seed);
  }
});
