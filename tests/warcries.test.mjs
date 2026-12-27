import test from 'node:test';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {readWarcries} from '../tools/import-pob-warcries.mjs';
import {createCharges} from '../src/combat/charges.mjs';
import {createGame, perform, passivePoints, getStats} from '../src/core/engine.mjs';
import {socketInfo} from '../src/items/sockets.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {warcryView} from '../src/ui/warcry-view.mjs';
import {
  WARCRIES, applyWarcryStats, chooseWarcry, exertWarcry, newWarcries, resetWarcries,
  improveWarcryQuality, restoreWarcries, tickWarcries, warcryDamageTaken, warcryInfo,
} from '../src/skills/warcries.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
const skill = id => SKILLS.find(entry => entry.id === id);

function session(id = 'intimidating', level = 10) {
  const s = createGame('duelist', 42);
  s.level = level;
  assert.ok(perform(s, 'skill', {skillId:'heavy'}).ok);
  assert.ok(socketInfo(s).mainOK && socketInfo(s).mainActive, 'The fixture needs a live main gem in a matching linked socket.');
  s.elapsed = 0;
  s.enemy = {isBoss:false, rarity:'normal', startedAt:0, hp:100, maxHp:100};
  s.mana = 100;
  s.playerHp = 200;
  s.barrier = 50;
  s.charges = createCharges({enabled:true, sources:{warcry:true}});
  assert.ok(chooseWarcry(s, id).ok);
  return s;
}

function advance(s, r = {}, ticks = 1) {
  let result;
  for (let i = 0; i < ticks; i++) {
    s.elapsed += .25;
    result = tickWarcries(s, r, .25);
  }
  return result;
}

function bonuses(s, options = {}) {
  const r = {
    damagePct:0, meleePct:0, lifeRegenPct:0, movementSpeed:0, resistance:0,
    maxFireResistance:0, maxColdResistance:0, maxLightningResistance:0, ...options,
  };
  applyWarcryStats(s, r);
  return r;
}

test('战吼源表逐级核对本地宝石，按角色等级解锁并封顶', (t) => {
  if (!existsSync(new URL('../PathOfBuilding-dev/src/Data/Gems.lua', import.meta.url))) { t.skip('local PoB source snapshot not present'); return; }
  assert.deepEqual(WARCRIES, readWarcries());
  for (const gem of WARCRIES) {
    assert.equal(gem.naturalMaxLevel, 20);
    assert.deepEqual(gem.qualityStats, {'base_cooldown_speed_+%':2});
    assert.equal(gem.levels.length, 40);
    const s = session('off', gem.unlockLevel - 1);
    assert.equal(chooseWarcry(s, gem.id).ok, false);
    assert.equal(warcryInfo(s, {}, gem.id), null);
    assert.equal(s.warcries.id, 'off');
    for (const row of gem.levels) {
      assert.deepEqual(row.attributes, {strength:Math.round((20 + (row.requirement - 3) * 3) * .7),dexterity:0,intelligence:0});
      s.level = row.requirement;
      const info = warcryInfo(s, {allWarcrySkillGemLevel:Math.max(0, row.level - gem.naturalMaxLevel)}, gem.id);
      assert.equal(info.level, row.level);
      assert.equal(info.cost, row.cost);
      near(info.castTime, .8 / (1 + row.speed));
      assert.equal(info.duration, row.duration);
      assert.equal(info.cooldown, 8);
    }
    s.level = 100;
    assert.equal(warcryInfo(s, {}, gem.id).level, 20);
  }
  assert.equal(chooseWarcry(session(), 'other').ok, false);
});

test('战吼按最终属性选择最高可用 PoB 基础等级，加级保留基础门槛，需求减免逐项取整', () => {
  for (const gem of WARCRIES) {
    const s = session(gem.id, 70);
    const base = warcryInfo(s, {strength:154,dexterity:0,intelligence:0});
    assert.equal(base.base, 19);
    assert.deepEqual(base.requirements, {level:68,strength:151,dexterity:0,intelligence:0});
    assert.equal(base.requirementReason, '');
    assert.deepEqual(base.next, {base:20,requirements:{level:70,strength:155,dexterity:0,intelligence:0}});
    const boosted = warcryInfo(s, {strength:155,allWarcrySkillGemLevel:2});
    assert.equal(boosted.level, 22);
    assert.deepEqual(boosted.requirements, {level:70,strength:155,dexterity:0,intelligence:0});
    assert.equal(boosted.next, null);
    assert.equal(boosted.requirementReason, '');
    const lowerBoosted = warcryInfo(s, {strength:154,allWarcrySkillGemLevel:2});
    assert.equal(lowerBoosted.level, 21);
    assert.deepEqual(lowerBoosted.requirements, base.requirements);
    const reduced = warcryInfo(s, {strength:124,globalAttributeRequirementsPct:-.2});
    assert.equal(reduced.base, 20);
    assert.equal(reduced.requirements.strength, 124);
    assert.equal(reduced.requirementReason, '');
  }
  const s = session('intimidating', 70);
  const paused = {strength:28},ready = {strength:29};
  assert.equal(advance(s, paused, 4).busy, false);
  assert.equal(s.warcries.casts, 0);
  assert.equal(s.mana, 100);
  assert.equal(advance(s, ready).busy, true);
  const paid = s.mana,remaining = s.warcries.castRemaining;
  assert.ok(remaining > 0);
  assert.equal(advance(s, paused, 4).busy, false);
  assert.equal(s.mana, paid);
  assert.equal(s.warcries.castRemaining, remaining);
  restoreWarcries(s);
  assert.equal(advance(s, ready, 3).busy, true);
  assert.equal(s.warcries.casts, 1);
  assert.equal(s.mana, paid);
  assert.match(warcryView(s, paused), /已暂停 · 需要力量 29，当前 28/);
  assert.match(warcryView(s, ready), /下一档基础 2 级需要角色 13 级、力量 35/);
});

test('挂机升级后继续使用属性满足的战吼等级，补属性自动升档', () => {
  const s = session('intimidating', 10);
  const stats = {strength:29};
  assert.equal(warcryInfo(s, stats).base, 1);
  s.level = 70;
  assert.equal(warcryInfo(s, stats).base, 1);
  assert.equal(advance(s, stats, 4).busy, true);
  assert.equal(s.warcries.casts, 1);
  stats.strength = 35;
  assert.equal(warcryInfo(s, stats).base, 2);
  stats.strength = 155;
  assert.equal(warcryInfo(s, stats).base, 20);
});

test('三种战吼品质逐点读取 PoB 冷却恢复速度，棱石支付与状态重置独立', () => {
  const s = session('intimidating', 70);
  s.currency = {gemcutter:60};
  for (const gem of WARCRIES) {
    chooseWarcry(s, gem.id);
    const base = warcryInfo(s, {});
    for (let quality = 0; quality <= 20; quality++) {
      const info = warcryInfo(s, {warcryCooldownRecovery:.3});
      assert.equal(info.quality, quality);
      near(info.qualityCooldownRecovery, quality * .02);
      near(info.cooldown, 8 / (1.3 + quality * .02));
      near(info.castTime, base.castTime);
      assert.equal(info.cost, base.cost);
      assert.equal(info.duration, base.duration);
      assert.equal(info.exerts, base.exerts);
      if (quality < 20) assert.ok(improveWarcryQuality(s, gem.id).ok);
    }
    const before = s.currency.gemcutter;
    assert.equal(improveWarcryQuality(s, gem.id).ok, false);
    assert.equal(s.currency.gemcutter, before);
    advance(s, {}, 4);
    resetWarcries(s);
    assert.equal(s.warcries.quality[gem.id], 20);
    restoreWarcries(s);
  }
  assert.equal(s.currency.gemcutter, 0);
  assert.deepEqual(s.warcries.quality, {intimidating:20,enduring:20,ancestral:20});
  chooseWarcry(s, 'off');
  restoreWarcries(s);
  assert.deepEqual(s.warcries.quality, {intimidating:20,enduring:20,ancestral:20});
  const unpaid = session();
  unpaid.currency = {gemcutter:0};
  assert.equal(improveWarcryQuality(unpaid, 'intimidating').ok, false);
  unpaid.currency.gemcutter = 1;
  assert.equal(improveWarcryQuality(unpaid, 'ancestral').ok, false);
  assert.equal(improveWarcryQuality(unpaid, 'other').ok, false);
  assert.equal(unpaid.currency.gemcutter, 1);
  assert.equal(unpaid.warcries.quality.intimidating, 0);
});

test('首次施放只支付一次，施放中读档、切换和重选均保留已付费用及共享冷却', () => {
  const s = session();
  assert.deepEqual(advance(s), {busy:true, changed:false});
  assert.equal(s.mana, 87);
  near(s.warcries.castRemaining, .55);
  const copy = structuredClone(s);
  restoreWarcries(copy);
  assert.deepEqual(advance(copy, {}, 3), {busy:true, changed:true});
  assert.equal(copy.mana, 87);
  assert.equal(copy.warcries.casts, 1);
  assert.equal(copy.warcries.exerts, 2);
  near(copy.warcries.cooldown, 7.8);
  chooseWarcry(copy, 'intimidating');
  assert.equal(copy.warcries.exerts, 2);
  chooseWarcry(copy, 'off');
  assert.equal(copy.warcries.exerts, 0);
  assert.equal(copy.warcries.buffRemaining, 0);
  advance(copy, {}, 4);
  chooseWarcry(copy, 'enduring');
  near(copy.warcries.cooldown, 6.8);
  assert.equal(advance(copy).busy, false);
  resetWarcries(copy);
  assert.deepEqual(copy.warcries, {...newWarcries(), id:'enduring', casts:1});
});

test('缺少魔力时不锁定主技能，眩晕等待，血魔法和异能魔力沿用技能付款规则', () => {
  const s = session();
  s.mana = 12;
  assert.deepEqual(advance(s), {busy:false, changed:false});
  assert.equal(s.mana, 12);
  s.stunTimer = .25;
  assert.equal(advance(s, {manaDiscount:.25}).busy, false);
  s.stunTimer = 0;
  assert.equal(advance(s, {manaDiscount:.25, manaCostEfficiency:.2}).busy, true);
  assert.equal(s.mana, 4);
  for (const [talent,pool] of [['bloodMagic','playerHp'],['eldritchBattery','barrier']]) {
    const other = session();
    const before = other[pool];
    advance(other, {[talent]:true}, 4);
    assert.equal(other[pool], before - 13);
    assert.equal(other.mana, 100);
  }
});

test('其他技能施放时战吼等待并保留已付施放进度，冷却和增益照常推进', () => {
  const s = session();
  const occupied = () => tickWarcries(s, {}, .25, true);
  assert.deepEqual(occupied(), {busy:false, changed:false});
  assert.equal(s.mana, 100);
  advance(s);
  const casting = structuredClone(s.warcries);
  occupied();
  assert.deepEqual(s.warcries, casting);
  advance(s, {}, 3);
  assert.equal(s.mana, 87);
  const {cooldown, buffRemaining, tauntRemaining} = s.warcries;
  occupied();
  near(s.warcries.cooldown, cooldown - .25);
  near(s.warcries.buffRemaining, buffRemaining - .25);
  near(s.warcries.tauntRemaining, tauntRemaining - .25);
});

test('威吓嘲讽绑定当前目标，增益和近期计时独立，竭尽只消耗合格的近战行动', () => {
  const s = session();
  s.enemy.rarity = 'rare';
  const r = {
    extraExerts:1, warcryTauntDamageTaken:.08, warcryBuffEffect:.2, damagePerRecentWarcry:.15,
    meleeDamagePerWarcrySecond:.1, exertedAttackDamage:.2,
  };
  advance(s, r, 4);
  near(bonuses(s, r).movementSpeed, .072);
  near(warcryDamageTaken(s, s.enemy, r, true), .18);
  near(warcryDamageTaken(s, s.enemy, r, false), .08);
  assert.equal(warcryDamageTaken(s, {startedAt:1}, r, true), 0);
  assert.equal(advance(s, r, 4).changed, true);
  near(bonuses(s, r).meleePct, .1);
  assert.equal(advance(s, r, 6).changed, true);
  assert.equal(bonuses(s, r).movementSpeed, 0);
  assert.equal(bonuses(s, r).meleePct, 0);
  assert.equal(warcryDamageTaken(s, s.enemy, r, true), 0);
  near(bonuses(s, r).damagePct, .15);
  assert.equal(advance(s, r, 6).changed, true);
  assert.equal(bonuses(s, r).damagePct, 0);
  for (const [id,repeat] of [['cyclone',1],['split',1],['fireball',1],['heavy',3]]) {
    assert.deepEqual(exertWarcry(s, r, skill(id), {repeat}), {doubleDamage:false, increased:0});
  }
  assert.equal(s.warcries.exerts, 3);
  for (const id of ['double','heavy','cleave']) {
    assert.deepEqual(exertWarcry(s, r, skill(id), {}), {doubleDamage:true, increased:.2});
  }
  assert.equal(s.warcries.exerts, 0);
  assert.deepEqual(exertWarcry(s, r, skill('heavy'), {}), {doubleDamage:false, increased:0});
});

test('坚决按威力回复生命，产球遵守来源、上限和战争召唤', () => {
  const s = session('enduring');
  s.enemy.rarity = 'rare';
  advance(s, {}, 4);
  near(bonuses(s).lifeRegenPct, .04);
  assert.deepEqual(s.charges.stacks.endurance, [4,4]);
  assert.equal(s.charges.stats.hits, 0);
  assert.equal(s.warcries.exerts, 0);
  for (const callToArms of [true,false]) {
    const boss = session('enduring');
    boss.enemy.isBoss = true;
    const r = {callToArms, warcryPower:.5, warcryBuffEffect:.2, warcryDuration:.2, warcryTauntDamageTaken:.08};
    // Call to Arms (3.19): instant cast, shared cooldown; duration, buff
    // and charge grant are unchanged. Instant cast completes on the
    // first tick, so after 4 ticks 2.25s of the 3s buff remain.
    advance(boss, r, 4);
    assert.equal(boss.warcries.power, 30);
    assert.equal(boss.warcries.tauntRemaining, callToArms ? 2.25 : 3);
    assert.equal(boss.warcries.buffRemaining, callToArms ? 2.25 : 3);
    assert.equal(boss.charges.stacks.endurance.length, 3);
    near(bonuses(boss, r).lifeRegenPct, .12);
    assert.equal(warcryInfo(boss, r).castTime, callToArms ? 0 : warcryInfo(boss, {}).castTime);
    near(warcryDamageTaken(boss, boss.enemy, r, true), .08);
  }
});

test('先祖战吼按威力提高元素抗性和上限，仅打击可用，战争召唤保留竭尽', () => {
  const s = session('ancestral', 16);
  s.enemy.isBoss = true;
  const r = {warcryPower:.25, warcryBuffEffect:.2, exertedAttackDamage:.35};
  advance(s, r, 4);
  const stats = bonuses(s, r);
  near(stats.resistance, .3);
  for (const type of ['Fire','Cold','Lightning']) near(stats[`max${type}Resistance`], .024);
  assert.equal(s.warcries.exerts, 8);
  assert.equal(exertWarcry(s, r, skill('cleave')).increased, 0);
  assert.equal(s.warcries.exerts, 8);
  assert.deepEqual(exertWarcry(s, r, skill('smite')), {doubleDamage:false, increased:.35});
  assert.equal(s.warcries.exerts, 7);
  resetWarcries(s);
  advance(s, {...r,callToArms:true}, 4);
  assert.ok(bonuses(s, r).resistance > 0, 'Call to Arms keeps the buff');
  assert.equal(s.warcries.exerts, 8);
  // Shared cooldown: switching warcry does not refresh it.
  const shared = session('enduring');
  advance(shared, {callToArms:true}, 1);
  assert.ok(shared.warcries.cooldown > 0);
  const cooldown = shared.warcries.cooldown;
  assert.ok(chooseWarcry(shared, 'intimidating').ok);
  assert.equal(shared.warcries.cooldown, cooldown);
});

test('战吼速度和冷却小数跨帧保留，连续施放次数与实际周期吻合', () => {
  const s = session('intimidating', 70);
  s.mana = 1e5;
  const r = {warcrySpeed:.15, warcryCooldownRecovery:.47};
  const {castTime, cooldown} = warcryInfo(s, r);
  near(castTime, .8 / 1.53);
  near(cooldown, 8 / 1.47);
  advance(s, r, 4000);
  assert.equal(s.warcries.casts, 1 + Math.floor((s.elapsed - castTime) / (castTime + cooldown)));
  restoreWarcries(s);
});

test('战吼存档拒绝伪造的种类、等级、时间、次数、目标和竭尽', () => {
  const s = session();
  advance(s, {}, 4);
  restoreWarcries(s);
  for (const patch of [
    {id:'invalid'}, {id:'ancestral'}, {id:'off'}, {castRemaining:.3}, {cooldown:Infinity},
    {casts:-1}, {recent:[5]}, {recent:[2,3]}, {exerts:4}, {power:1.5}, {targetStartedAt:3},
    {buffElapsed:8}, {buffRemaining:10}, {tauntRemaining:NaN}, {id:'enduring',exerts:1},
    {quality:null}, {quality:{intimidating:0,enduring:0}},
    {quality:{intimidating:21,enduring:0,ancestral:0}},
    {quality:{intimidating:.5,enduring:0,ancestral:0}},
    {quality:{intimidating:0,enduring:0,ancestral:0,other:0}},
  ]) {
    assert.throws(() => restoreWarcries({...s, warcries:{...s.warcries, ...patch}}), /战吼记录/);
  }
});

test('技能页显示解锁等级、费用、计时、竭尽和当前构筑限制', () => {
  const s = session();
  const first = warcryView(s, {});
  assert.match(first, /data-action="warcry" data-id="intimidating" aria-pressed="true"/);
  assert.match(first, /disabled>先祖战吼<\/button>/);
  assert.doesNotMatch(first, /级解锁/);
  assert.match(first, /13 魔力 · 施放 0.8 秒 · 冷却 8 秒 · 持续 2.5 秒/);
  advance(s);
  assert.match(warcryView(s, {}), /施放中 0.55 秒/);
  advance(s, {}, 3);
  const active = warcryView(s, {supportRepeats:3});
  assert.match(active, /剩余竭尽 2 次/);
  assert.match(active, /重复辅助无法消耗竭尽/);
  assert.match(warcryView(s, {callToArms:true}), /战争召唤/);
  s.currency = {gemcutter:1};
  assert.match(warcryView(s, {}), /data-action="warcry-quality" data-id="intimidating">威吓战吼 · 品质 0% · 棱石 \+1%/);
  improveWarcryQuality(s, 'intimidating');
  const quality = warcryView(s, {});
  assert.match(quality, /品质 1%/);
  assert.match(quality, /冷却 7.84 秒/);
  assert.match(quality, /每 1% 战吼品质提高 2% 冷却恢复速度/);
  assert.match(quality, /data-action="warcry-quality" data-id="intimidating" disabled/);
});

test('战争召唤基石真消费天赋点', () => {
  const s = createGame('duelist', 42);
  s.level = 100;
  const before = passivePoints(s);
  const result = perform(s, 'allocate-path', {nodeId:'pob-23090'});
  assert.ok(result.ok, result.message);
  assert.ok(s.allocated.includes('pob-23090'));
  // Every node on the route, keystone included, spends a real point.
  assert.equal(before - passivePoints(s), s.allocated.length - 1);
  assert.equal(getStats(s).callToArms, 1);
});
