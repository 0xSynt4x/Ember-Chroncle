import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {warcryInfo} from '../src/skills/warcries.mjs';
import {warcryView} from '../src/ui/warcry-view.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);
const reload = s => deserializeGame(serializeGame(s));

function action(s, type, payload) {
  const outcome = perform(s, type, payload);
  assert.ok(outcome.ok, outcome.message);
}
function socketSkill(s, skillId) {
  const instance=createGemInstance(s,skillId);
  const result=perform(s,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.ok(result.ok,`${skillId}: ${result.message}`);
  return instance;
}
function mainRuntime(s) {
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  assert.ok(active,'combat fixture needs an equipped active gem');
  return gemRuntimeFor(s,active.instance.id);
}

function character(id, nodes = [], classId = 'duelist') {
  const s = createGame(classId, 46);
  // Isolate warcry mana accounting from the starter mana flask's
  // flat slot recovery (covered by flask-recovery-regression).
  for (const slot of s.flasks) if (slot.flask?.baseId.startsWith('mana-')) slot.mode = 'off';
  assert.equal(s.warcries.id, 'off');
  assert.equal(perform(s, 'warcry', {id}).ok, false);
  s.level = 70;
  equipGemAttributes(s);
  socketSkill(s,'heavy');
  for (const node of nodes) action(s, 'allocate-path', {nodeId:`pob-${node}`});
  action(s, 'warcry', {id});
  s.running = true;
  const stats = getStats(s);
  s.playerHp = stats.maxHp;
  s.mana = stats.manaCap;
  return s;
}

function startEncounter(s, boss = false) {
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e6, maxHp:1e6, interval:10, isBoss:boss});
}

test('战吼施放暂停主技能，武器攻击正常计时。中途存档恢复后只扣一次魔力', () => {
  const s = character('intimidating');
  const stats = getStats(s);
  startEncounter(s);
  near(s.mana, stats.manaCap - 19);
  assert.ok(s.warcries.castRemaining > 0);
  assert.equal(s.actionCount, 0);
  assert.equal(s.attackTimer, 0);
  const saved = reload(s);
  const corrupt = structuredClone(saved);
  corrupt.warcries.cooldown = 8;
  assert.throws(() => reload(corrupt), /战吼/);
  advanceGame(saved, .5);
  assert.equal(saved.warcries.casts, 1);
  assert.equal(saved.attackTimer, 0);
  near(saved.mana, stats.manaCap - 19 + stats.manaRegen * .5);
  assert.equal(saved.warcries.power, 10);
  near(getStats(saved).movementSpeed - stats.movementSpeed, .06);
  assert.equal(saved.warcries.exerts, 2);
  assert.deepEqual(reload(saved).warcries, saved.warcries);
  advanceGame(saved, .25);
  near(saved.attackTimer, .25);
  const off = structuredClone(saved);
  action(off, 'warcry', {id:'off'});
  assert.equal(off.warcries.exerts, 0);
  near(getStats(off).movementSpeed, stats.movementSpeed);
  assert.deepEqual(reload(off).warcries, off.warcries);
});

test('自动战吼没有有效敌人时等待目标并保留可施放状态', () => {
  const s = character('intimidating');
  assert.match(warcryView(s, getStats(s)), /战吼.*威吓战吼.*等待目标/);
  assert.equal(s.warcries.casts, 0);
  startEncounter(s);
  assert.ok(s.warcries.castRemaining > 0);
});

test('战吼威力与增益按 PoB 当前目标稀有度结算', () => {
  const powers = [['normal',1],['magic',2],['rare',10],['unique',20]];
  for (const [id, stat, perGroup] of [
    ['intimidating','movementSpeed',.03],
    ['enduring','lifeRegenPct',.02],
    ['ancestral','resistance',.05],
  ]) {
    for (const [rarity, power] of powers) {
      const state = character(id);
      const base = getStats(state);
      startEncounter(state, rarity === 'unique');
      state.enemy.rarity = rarity;
      advanceGame(state, .75);
      assert.equal(state.warcries.power, power, `${id} against ${rarity}`);
      const groups = Math.floor(Math.min(power, 30) / 5);
      near(getStats(state)[stat] - base[stat], groups * perGroup, `${id} buff against ${rarity}`);
      if (id === 'ancestral') {
        const active = getStats(state);
        near(active.maxColdResistance - base.maxColdResistance, Math.floor(groups / 2) * .01);
      }
    }
  }
});

test('威吓实际提高重击伤害。重击自身已双倍时仅叠加威吓承伤', () => {
  const s = character('intimidating');
  startEncounter(s);
  advanceGame(s, .5);
  for (const [seed, ratio] of [[20000,2.2],[147,1.1]]) {
    const normal = structuredClone(s);
    const exerted = structuredClone(s);
    action(normal, 'warcry', {id:'off'});
    for (const run of [normal, exerted]) {
      mainRuntime(run).actionTimer = getStats(run).interval;
      run.seed = seed;
      advanceGame(run, .25);
      assert.equal(run.actionCount, 1);
      assert.equal(run.lastHit.crit, false);
    }
    assert.equal(exerted.warcries.exerts, 1);
    const observed = exerted.lastHit.amount / normal.lastHit.amount;
    assert.ok(Math.abs(observed - ratio) < .12, `seed ${seed}: ${observed} ≈ ${ratio}`);
  }
});

test('战吼品质进入实战冷却，正常自动循环比零品质更早完成第二次施放', () => {
  const normal = character('intimidating');
  startEncounter(normal);
  const improved = structuredClone(normal);
  improved.currency.gemcutter = 20;
  for (let i = 0; i < 20; i++) action(improved, 'warcry-quality', {id:'intimidating'});
  const saved = reload(improved);
  assert.equal(saved.warcries.quality.intimidating, 20);
  assert.equal(saved.currency.gemcutter, 0);
  near(warcryInfo(saved, getStats(saved)).cooldown, 8 / 1.4);
  for (let i = 0; i < 29; i++) {
    advanceGame(normal, .25);
    advanceGame(saved, .25);
  }
  assert.equal(normal.warcries.casts, 1);
  assert.equal(saved.warcries.casts, 2);
  assert.ok(normal.actionCount > 0 && saved.actionCount > 0);
  assert.deepEqual(reload(saved).warcries, saved.warcries);
  action(saved, 'warcry', {id:'enduring'});
  action(saved, 'warcry', {id:'intimidating'});
  assert.equal(saved.warcries.quality.intimidating, 20);
  assert.deepEqual(reload(saved).warcries, saved.warcries);
});

test('品质操作经正常入口拒绝未解锁、未知、满品质和缺少棱石，拒绝时状态不变', () => {
  const locked = createGame('duelist', 71);
  locked.currency.gemcutter = 1;
  const lockedBefore = structuredClone(locked);
  assert.equal(perform(locked, 'warcry-quality', {id:'intimidating'}).ok, false);
  assert.deepEqual(locked, lockedBefore);
  const s = character('intimidating');
  for (const id of ['unknown','off','intimidating']) {
    const before = structuredClone(s);
    assert.equal(perform(s, 'warcry-quality', {id}).ok, false);
    assert.deepEqual(s, before);
  }
  s.currency.gemcutter = 21;
  for (let i = 0; i < 20; i++) action(s, 'warcry-quality', {id:'intimidating'});
  const full = structuredClone(s);
  assert.equal(perform(s, 'warcry-quality', {id:'intimidating'}).ok, false);
  assert.deepEqual(s, full);
  assert.equal(s.currency.gemcutter, 1);
});

for (const id of ['intimidating','enduring','ancestral']) {
  test(`${id} 一级力量需求未满足时暂停已付施放，重新装备后自动续接，暂停中离线和存档保持一致`, () => {
    const s = character(id, [], 'scion');
    const info = warcryInfo(s, getStats(s));
    assert.equal(info.requirements.strength, 155);
    startEncounter(s);
    const remaining = s.warcries.castRemaining;
    assert.ok(remaining > 0);
    const jewellery = ['ring1','ring2','amulet'].map(slot => s.equipment[slot]);
    for (const item of jewellery) action(s, 'unequip', {id:item.id});
    assert.ok(getStats(s).strength < info.requirements.strength);
    const minimum = info.gem.levels[0].attributes.strength;
    assert.equal(warcryInfo(s, getStats(s)).base, 1);
    assert.match(warcryInfo(s, getStats(s)).requirementReason, new RegExp(`力量 ${minimum}`));
    assert.match(warcryView(s, getStats(s)), new RegExp(`已暂停 · 需要力量 ${minimum}`));
    const save = serializeGame(s);
    const live = deserializeGame(save),offline = deserializeGame(save);
    for (let i = 0; i < 20; i++) advanceGame(live, .25);
    claimOffline(offline, 5);
    assert.deepEqual(offline, live);
    assert.equal(live.warcries.casts, 0);
    near(live.warcries.castRemaining, remaining);
    assert.ok(live.actionCount > 0);
    for (const item of jewellery) action(live, 'equip', {id:item.id});
    assert.equal(warcryInfo(live, getStats(live)).requirementReason, '');
    live.mana = 0;
    advanceGame(live, .5);
    assert.equal(live.warcries.casts, 1);
    assert.equal(live.warcries.castRemaining, 0);
    near(live.mana, getStats(live).manaRegen * .5);
    assert.deepEqual(reload(live).warcries, live.warcries);
  });
}

test('换装自动降档保持挂机施放，存取档与在线离线共用当前战吼等级', () => {
  const s = character('intimidating');
  startEncounter(s);
  const ring = s.equipment.ring1;
  action(s, 'unequip', {id:ring.id});
  const info = warcryInfo(s, getStats(s));
  assert.ok(info.base > 1 && info.base < 20);
  assert.equal(info.requirementReason, '');
  assert.ok(info.next.requirements.strength > getStats(s).strength);
  const save = serializeGame(s);
  const live = deserializeGame(save),offline = deserializeGame(save);
  advanceGame(live, 5);
  claimOffline(offline, 5);
  assert.deepEqual(offline, live);
  assert.equal(live.warcries.casts, 1);
  action(live, 'equip', {id:ring.id});
  assert.equal(warcryInfo(live, getStats(live)).base, 20);
});

test('正常分配与撤回力量天赋自动调整战吼等级，配置和已付施放进度保留', () => {
  const s = createGame('duelist', 72);
  for (const slot of s.flasks) if (slot.flask?.baseId.startsWith('mana-')) slot.mode = 'off';
  s.level = 70;
  action(s, 'skill', {skillId:'heavy'});
  action(s, 'allocate-path', {nodeId:'pob-5456'});
  assert.equal(getStats(s).strength, 143);
  assert.equal(warcryInfo(s, getStats(s), 'intimidating').base, 17);
  action(s, 'warcry', {id:'intimidating'});
  s.running = true;
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  startEncounter(s);
  assert.equal(s.warcries.casts, 0);
  const remaining = s.warcries.castRemaining;
  assert.ok(remaining > 0);
  action(s, 'allocate', {nodeId:'pob-34009'});
  assert.equal(getStats(s).strength, 163);
  assert.equal(warcryInfo(s, getStats(s)).base, 20);
  s.currency.regret = 1;
  action(s, 'refund-node', {nodeId:'pob-34009'});
  assert.equal(getStats(s).strength, 143);
  assert.equal(warcryInfo(s, getStats(s)).base, 17);
  assert.equal(s.warcries.castRemaining, remaining);
  assert.equal(s.warcries.casts, 0);
  const resumed = reload(s);
  action(resumed, 'allocate', {nodeId:'pob-34009'});
  resumed.mana = 0;
  advanceGame(resumed, .5);
  assert.equal(resumed.warcries.casts, 1);
  assert.equal(resumed.warcries.id, 'intimidating');
  near(resumed.mana, getStats(resumed).manaRegen * .5);
});

test('坚决战吼通过实战产球和回复生命。战争召唤瞬发且增益照常', () => {
  const s = character('enduring');
  action(s, 'orb', {id:'retain'});
  const base = getStats(s);
  startEncounter(s, true);
  advanceGame(s, .5);
  assert.equal(s.charges.stacks.endurance.length, 3);
  near(getStats(s).lifeRegenPct - base.lifeRegenPct, .08);
  s.playerHp = base.maxHp / 2;
  const before = s.playerHp;
  advanceGame(s, .25);
  near(s.playerHp - before, getStats(s).regen * .25);
  assert.deepEqual(reload(s).charges, s.charges);
  const keystone = character('enduring', [23090]);
  const core = getStats(keystone);
  assert.ok(core.callToArms);
  startEncounter(keystone, true);
  advanceGame(keystone, .5);
  const active = keystone.warcries;
  assert.equal(active.castRemaining, 0);
  assert.ok(active.buffRemaining > 0);
  assert.ok(active.tauntRemaining > 0);
  assert.ok(keystone.charges.stacks.endurance.length >= 1);
  assert.ok(getStats(keystone).lifeRegenPct > core.lifeRegenPct);
  assert.deepEqual(reload(keystone).warcries, active);
});

test('先祖战吼读取真实天赋，首领威力、抗性、竭尽和近期增伤逐项生效', () => {
  const s = character('ancestral', [34973,50858,31257,49445]);
  // Admonisher's recent-warcry damage is post-3.19; Warcry Mastery 12916
  // carries it in 3.19 at 20% per recent warcry.
  action(s, 'mastery', {group:101, effect:12916});
  const base = getStats(s);
  assert.equal(base.extraExerts, 1);
  near(base.warcryPower, .2);
  near(base.warcryTauntDamageTaken, .06);
  assert.equal(base.meleeDamagePerWarcrySecond, undefined, 'Escalation is post-3.19');
  near(base.damagePerRecentWarcry, .2);
  assert.ok(base.warcryBuffEffect >= .2);
  assert.ok(base.exertedAttackDamage > 0 && base.warcrySpeed >= .5);
  const info = warcryInfo(s, base);
  assert.ok(info.duration > 0);
  near(info.cooldown, 8 / (1 + base.warcryCooldownRecovery));
  startEncounter(s, true);
  advanceGame(s, .25);
  assert.equal(s.warcries.power, 24);
  assert.equal(s.warcries.exerts, 9);
  near(s.warcries.buffRemaining, info.duration);
  const active = getStats(s);
  near(active.damagePct - base.damagePct, .2);
  near(active.resistance - base.resistance, .2 * (1 + base.warcryBuffEffect));
  near(active.maxColdResistance - base.maxColdResistance, .02 * (1 + base.warcryBuffEffect));
  advanceGame(s, 1);
  near(getStats(s).meleePct - active.meleePct, 0);
  advanceGame(s, 1);
  assert.ok(s.warcries.exerts < 9);
});

for (const id of ['intimidating','enduring','ancestral']) {
  test(`${id} 20% 品质施放中读档后一刻钟离线与逐帧在线完整状态一致`, () => {
    const s = character(id, [34973,50858,31257,49445]);
    s.currency.gemcutter = 20;
    for (let i = 0; i < 20; i++) action(s, 'warcry-quality', {id});
    assert.equal(warcryInfo(s, getStats(s)).quality, 20);
    if (id === 'enduring') action(s, 'orb', {id:'retain'});
    s.autoAdvance = true;
    advanceGame(s, .25);
    assert.ok(s.warcries.castRemaining > 0);
    const save = serializeGame(s);
    const live = deserializeGame(save);
    const offline = deserializeGame(save);
    for (let i = 0; i < 3600; i++) advanceGame(live, .25);
    claimOffline(offline, 900);
    assert.ok(live.kills > 10 && live.warcries.casts > 2);
    assert.deepEqual(offline, live);
    assert.deepEqual(reload(offline).warcries, offline.warcries);
  });
}
