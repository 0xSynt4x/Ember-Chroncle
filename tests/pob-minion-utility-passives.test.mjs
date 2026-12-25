import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {woundAlly} from '../src/combat/allies.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
import {linkSupports} from './support-fixtures.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);
const reload = state => deserializeGame(serializeGame(state));

function act(state, type, payload) {
  const result = perform(state, type, payload);
  assert.ok(result.ok, `${type}: ${result.message}`);
}

function encounter(classId, passiveIds, skillId, mode) {
  const state = createGame(classId, 418);
  state.level = 100;
  equipGemAttributes(state);
  for (const id of passiveIds) act(state, 'allocate-path', {nodeId:`pob-${id}`});
  act(state, 'skill', {skillId});
  const stats = getStats(state);
  assert.equal(stats.gemLayout.mainActive, true);
  state.playerHp = stats.maxHp;
  state.mana = stats.manaCap;
  state.running = true;
  state.autoFlask = false;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e8,maxHp:1e8,interval:10,damage:0});
  if (mode) {
    if (mode === 'totem') {
      if (state.skillId !== 'fireball') act(state, 'skill', {skillId:'fireball'});
      // mechanic-ally-totem was deleted; Ancestral Bond is the remaining
      // original totem source (capacity 2 with its +1 limit).
      grantMechanicTalent(state, 'ancestralBond');
    }
    advanceGame(state, 4);
    assert.ok(state.allies.units.length > 0);
    assert.equal(state.allies.mode, mode === 'totem' ? 'totem' : 'minion');
  }
  state.stunTimer = 20;
  return state;
}

function refund(state, id) {
  state.currency.regret = 1;
  act(state, 'refund-node', {nodeId:`pob-${id}`});
}

test('墓地契约从真实天赋路径增加骷髅命中伤害，图腾伤害保持独立', () => {
  for (const mode of ['minion','totem']) {
    const state = encounter('witch', [27308], 'summon', mode);
    const control = structuredClone(state);
    refund(control, 27308);
    near(getStats(state).minionDoubleDamageChance, .08);
    assert.equal(getStats(state).doubleDamageChance, getStats(control).doubleDamageChance);
    const before = state.allies.damage;
    const controlBefore = control.allies.damage;
    advanceGame(state, 1.75);
    advanceGame(control, 1.75);
    assert.ok(state.allies.hits > 0);
    assert.equal(state.allies.hits, control.allies.hits);
    if(mode==='minion')assert.ok(state.allies.damage-before>control.allies.damage-controlBefore);
    else near(state.allies.damage-before,control.allies.damage-controlBefore);
    assert.equal(state.seed, control.seed);
  }
});

test('腐朽防护叠加小点格挡，受伤召唤物按格挡分支回复自身最大生命', () => {
  const state = encounter('scion', [18359,34306,21973], 'summon', 'minion');
  const stats = getStats(state);
  near(stats.minionBlock, .3);
  near(stats.minionSpellBlock, .3);
  near(stats.minionLifeOnBlockPct, .02);
  const unit = state.allies.units[0];
  unit.hp = unit.maxHp * .6;
  const before = unit.hp;
  const amount = 20;
  const physical = amount * .65 * (1 - (stats.minionPhysicalReduction || 0));
  const elemental = amount * .35 * (1 - (.4 + (stats.minionResistance || 0)));
  woundAlly(state, stats, amount);
  const blockChance = 1 - .7 * .7;
  near(unit.hp, before - (physical + elemental) * .7 + unit.maxHp * .02 * blockChance);
  assert.ok(state.allies.units.length >= 2);
  assert.equal(state.allies.units[1].hp, state.allies.units[1].maxHp);
});

test('满生命召唤物的格挡回复按各分支溢出，未格挡伤害仍保留', () => {
  const state = encounter('scion', [21973], 'summon', 'minion');
  const stats = getStats(state);
  const unit = state.allies.units[0];
  const amount = .02;
  const physical = amount * .65 * (1 - (stats.minionPhysicalReduction || 0));
  const elemental = amount * .35 * (1 - (.4 + (stats.minionResistance || 0)));
  assert.ok(unit.maxHp * stats.minionLifeOnBlockPct > physical + elemental);
  woundAlly(state, stats, amount);
  const unblocked = (1 - stats.minionBlock) * (1 - stats.minionSpellBlock);
  near(unit.hp, unit.maxHp - (physical + elemental) * unblocked);
  assert.ok(unit.hp < unit.maxHp);
});

test('召唤物专属格挡和回复不会进入图腾受击，真实敌人命中会调用召唤物格挡', () => {
  const totem = encounter('witch', [21973], 'summon', 'totem');
  const totemStats = getStats(totem);
  const totemUnit = totem.allies.units[0];
  totemUnit.hp *= .6;
  const totemHp = totemUnit.hp;
  const amount = 20;
  const expected = amount * .4 * (
    .65 * (1 - (totemStats.totemPhysicalReduction || 0)) +
    .35 * (1 - (totemStats.totemResistance || 0))
  );
  woundAlly(totem, totemStats, amount);
  near(totemHp - totemUnit.hp, expected);

  const state = encounter('scion', [21973], 'summon', 'minion');
  state.allies.units[0].hp *= .6;
  const control = structuredClone(state);
  refund(control, 21973);
  for (const target of [state,control]) {
    target.seed = 20000;
    // Keep the front-line skeleton alive so the passive's expected block
    // recovery can be compared instead of both samples dying in one hit.
    target.enemy.damage = 1;
    target.enemyTimer = target.enemy.interval - .25;
    advanceGame(target, .25);
    assert.ok(target.lastWound?.mitigated > 0);
  }
  near(state.playerHp, control.playerHp);
  assert.ok(state.allies.units[0].hp > control.allies.units[0].hp);
});

test('指挥荣耀通过部署、撤回和阵亡友军刷新正常角色属性缓存', () => {
  const state = encounter('templar', [45350], 'heavy');
  grantMechanicTalent(state, 'ancestralBond');
  const before = getStats(state);
  near(getStats(state).accuracyPct || 0, before.accuracyPct || 0);
  advanceGame(state, 4);
  const active = getStats(state);
  near(active.accuracyPct - before.accuracyPct, .4);
  near(active.areaOfEffectPct - before.areaOfEffectPct, .15);
  for (const unit of state.allies.units) unit.hp = 0;
  near(getStats(state).accuracyPct || 0, before.accuracyPct || 0);
  state.currency.regret = 1;
  act(state, 'refund-node', {nodeId:'pob-41970'});
  near(getStats(state).areaOfEffectPct || 0, before.areaOfEffectPct || 0);
});

test('远古之力随实际生命药剂喝下和效果结束增减元素伤害', () => {
  const state = encounter('ranger', [36281], 'ice-shot');
  grantMechanicTalent(state, 'flaskBlood');
  const before = getStats(state);
  state.playerHp = before.maxHp * .5;
  act(state, 'flask');
  assert.ok(state.flaskHealing > 0);
  near(getStats(state).elementalDamagePct - before.elementalDamagePct, .25);
  const duration = state.flaskHealing;
  advanceGame(state, Math.ceil(duration * 4) / 4);
  assert.equal(state.flaskHealing, 0);
  near(getStats(state).elementalDamagePct, before.elementalDamagePct);
});

test('远古之力识别正常自动攻击触发的魔力药剂效果', () => {
  const state = encounter('witch', [36281,25178], 'fireball');
  linkSupports(state, ['echo','faster-casting']);
  const before = getStats(state);
  assert.ok(before.manaRegen / 4 < before.manaCost);
  state.stunTimer = 0;
  state.attackTimer = before.interval;
  state.mana = 0;
  advanceGame(state, .25);
  assert.ok(state.manaFlask.remaining > 0);
  near(getStats(state).elementalDamagePct - before.elementalDamagePct, .25);
  state.mana = getStats(state).manaCap;
  state.stunTimer = 1;
  advanceGame(state, .25);
  assert.equal(state.manaFlask.remaining, 0);
  near(getStats(state).elementalDamagePct, before.elementalDamagePct);
});

test('尖刺壁垒在普通敌人近战命中入口反射真实节点的 50 点物理伤害', () => {
  const state = encounter('warrior', [10542], 'heavy');
  const control = structuredClone(state);
  refund(control, 10542);
  for (const target of [state,control]) {
    target.seed = 20000;
    target.enemy.damage = 10;
    target.enemyTimer = target.enemy.interval - .25;
    advanceGame(target, .25);
    assert.ok(target.lastWound?.mitigated > 0);
  }
  near(state.lastWound.reflected, 50);
  near(control.enemy.hp - state.enemy.hp, 50);
  assert.equal(control.lastWound.reflected, undefined);
});

test('真实召唤物格挡和双倍伤害天赋读档后在线与离线结算一致', () => {
  const state = encounter('witch', [27308,21973], 'summon', 'minion');
  state.stunTimer = 0;
  state.enemy.damage = 15;
  state.allies.units[0].hp *= .6;
  const saved = reload(state);
  for (let tick = 0; tick < 120; tick++) advanceGame(state, .25);
  claimOffline(saved, 30);
  assert.deepEqual(saved.allies, state.allies);
  assert.deepEqual(saved.enemy, state.enemy);
  for (const key of ['elapsed','seed','playerHp','mana','kills','actionCount']) assert.equal(saved[key], state[key], key);
});
