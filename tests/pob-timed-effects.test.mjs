import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, runDummy, serializeGame,
} from '../src/core/engine.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {tickAllies} from '../src/combat/allies.mjs';
import {allyView} from '../src/ui/ally-view.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';

const reload = s => deserializeGame(serializeGame(s));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

function act(s, action, payload) {
  const result = perform(s, action, payload);
  assert.ok(result.ok, result.message);
}

function encounter() {
  const s = createGame('witch', 42);
  s.level = 100;
  equipGemAttributes(s);
  for (const nodeId of ['pob-7688', 'pob-49969']) act(s, 'allocate-path', {nodeId});
  const wand = generateItem(s, 100, 'normal', 'weapon', 'wand');
  applyBase(wand, ITEM_BASES.find(base => base.english === 'Calling Wand'));
  wand.rarity = 'magic';
  wand.suffixes.push(makePobMod(wand, 'MinionGrantsConvocation1', () => .5));
  wand.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  const helmet = generateItem(s, 100, 'unique', 'helmet', undefined, 'pob/unique/helmet/Faithguard');
  for (const item of [wand, helmet]) {
    s.inventory.push(item);
    act(s, 'equip', {id:item.id});
  }
  const summon = createGemInstance(s, 'summon', {level:20});
  act(s, 'gem-socket', {slot:'weapon', index:0, id:summon.id});
  assert.equal(s.allies.mode, 'minion', '召唤主技能来源自动派生 minion army');
  assert.equal(s.allies.sourceSkillId, 'summon');
  const stats = getStats(s);
  assert.equal(stats.convocationLevel, 1);
  assert.ok(stats.ward > 0);
  s.playerHp = stats.maxHp;
  s.mana = stats.manaCap;
  s.autoFlask = false;
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e6, maxHp:1e6, damage:160, interval:10});
  advanceGame(s, 3.75);
  assert.ok(gemRuntimeFor(s, summon.id).castCount > 0, '连组调度器自动施放已装备的召唤宝石');
  assert.ok(s.allies.units.length > 1);
  return s;
}

function activeGemInstance(s) {
  const active = equippedGemGroups(s).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, '战斗中应有已装备的主动技能宝石实例');
  return active.instance;
}

// Force one enemy swing while the player's main skill is still winding up.
function swing(s) {
  s.seed = 20000;
  gemRuntimeFor(s, activeGemInstance(s).id).actionTimer = 0;
  s.enemyTimer = s.enemy.interval - .25;
  advanceGame(s, .25);
  assert.equal(s.lastWound.at, s.elapsed);
}

function minionRuntime() {
  const s = encounter();
  swing(s);
  assert.ok(s.wardBrokenUntil > s.elapsed);
  s.enemy.damage = 0;
  return s;
}

test('信仰之卫吸收一次实际命中，破碎期间受击保持原定恢复时间，读档后恰好两秒恢复', () => {
  const s = encounter();
  const {ward, wardRestorationPct} = getStats(s);
  swing(s);
  // Ward restoration rate from the allocated passives shortens the
  // two-second base delay.
  const delay = 2 / (1 + (wardRestorationPct || 0));
  const deadline = s.elapsed + delay;
  near(s.wardBrokenUntil, deadline);
  assert.equal(s.lastWound.warded, ward);
  near(s.lastWound.amount, s.lastWound.mitigated - ward);
  advanceGame(s, Math.max(0, Math.floor((delay - .25) / .25)) * .25);
  const resumed = reload(s);
  swing(resumed);
  assert.ok(resumed.elapsed < deadline);
  assert.equal(resumed.lastWound.warded, 0);
  near(resumed.lastWound.amount, resumed.lastWound.mitigated);
  near(resumed.wardBrokenUntil, deadline);
  swing(resumed);
  assert.ok(resumed.elapsed >= deadline);
  assert.equal(resumed.lastWound.warded, ward);
  near(resumed.wardBrokenUntil, resumed.elapsed + delay);
});

test('装备授予的号召自动作用于来源部署的 minion army，并在读档后延续回复', () => {
  const s = encounter();
  assert.equal(s.allies.mode, 'minion');
  assert.ok(s.allies.units.length > 1);
  const {manaCap} = getStats(s);
  assert.equal(getStats(s).convocationLevel, 1, '装备提供有效号召来源');
  assert.match(allyView(s, getStats(s).mechanicAccess.allies, getStats(s)), /自动号召/);
  const [unit] = s.allies.units;
  unit.hp = Math.max(1, unit.maxHp * .75);
  s.mana = manaCap;
  tickAllies(s, getStats(s), () => {});
  assert.equal(s.allies.convocationAt, s.elapsed);
  assert.equal(s.mana, manaCap - 6);
  const resumed = reload(s);
  assert.deepEqual(JSON.parse(serializeGame(resumed)).allies, JSON.parse(serializeGame(s)).allies);
  const healed = resumed.allies.units.find(candidate => candidate.id === unit.id);
  advanceGame(resumed, 1.75);
  assert.ok(healed.hp > unit.hp);
});

test('卸下召唤宝石后撤销其来源并清除召唤物', () => {
  const s = encounter();
  assert.equal(s.allies.mode, 'minion');
  assert.ok(s.allies.units.length > 0);
  const summon = activeGemInstance(s);
  assert.equal(summon.definitionId, 'summon');
  act(s, 'gem-unsocket', {slot:'weapon', index:0});
  assert.equal(s.equipment.weapon.sockets.gemIds[0], null);
  assert.equal(s.skillId, null, '卸下最后一颗主动宝石后不回退到默认技能');
  assert.equal(s.allies.sourceSkillId, s.skillId, '召唤来源随装备主技能变化');
  advanceGame(s, .25);
  const unequipped = getStats(s);
  assert.equal(s.allies.mode, 'off');
  assert.equal(s.allies.sourceSkillId, null);
  assert.deepEqual(s.allies.units, []);
  assert.equal(s.allies.convocationAt, undefined);
  assert.doesNotMatch(allyView(s, unequipped.mechanicAccess.allies, unequipped), /自动号召/);
  const resumed = reload(s);
  advanceGame(resumed, 3.25);
  assert.deepEqual(resumed.allies.units, []);
  assert.equal(resumed.allies.convocationAt, undefined);
});

test('近期击中、受击与召唤事件的四秒窗口读档后逐项到期', () => {
  const s = encounter();
  // Seed recent-hit events directly so this case isolates their expiry clocks.
  s.recent.hitEnemy = s.elapsed;
  s.recent.nonCrit = s.elapsed;
  assert.equal(s.recent.hitEnemy, s.elapsed);
  assert.equal(s.recent.nonCrit, s.elapsed);
  const before = getStats(s);
  swing(s);
  assert.equal(s.recent.hitTaken, s.elapsed);
  const hit = getStats(s);
  near(hit.armorPct, before.armorPct + .3);
  near(hit.evasionRatingPct, before.evasionRatingPct - .3);
  advanceGame(s, .25);
  // The army is already at its cap, so no fresh summon cast lands
  // this frame; seed the event like the hit events above.
  s.recent.minionSkill = s.elapsed;
  assert.equal(s.recent.minionSkill, s.elapsed);
  act(s, 'gem-unsocket', {slot:'weapon', index:0});
  act(s, 'skill', {skillId:'fireball'});
  s.stunTimer = .35;
  const resumed = reload(s);
  assert.deepEqual(resumed.recent, s.recent);
  function idleFrames(count) {
    for (let i = 0; i < count; i++) {
      gemRuntimeFor(resumed, activeGemInstance(resumed).id).actionTimer = 0;
      resumed.stunTimer = .35;
      advanceGame(resumed, .25);
    }
    return getStats(resumed);
  }
  const active = idleFrames(13);
  near(active.suppression, hit.suppression);
  const hitExpired = idleFrames(1);
  near(hitExpired.suppression, active.suppression - .15);
  near(hitExpired.armorPct, hit.armorPct);
  const takenExpired = idleFrames(1);
  near(takenExpired.armorPct, before.armorPct);
  near(takenExpired.evasionRatingPct, before.evasionRatingPct);
  near(takenExpired.minionPct, active.minionPct);
  near(idleFrames(1).minionPct, active.minionPct - .3);
});

test('自动部署召唤物与结界恢复期间存档，在线和离线得到相同状态', () => {
  const runtime = minionRuntime();
  if (runtime.allies.units[0]) runtime.allies.units[0].hp *= .5;
  const save = serializeGame(runtime);
  const live = deserializeGame(save), away = deserializeGame(save);
  const start = live.elapsed;
  for (let i = 0; i < 240; i++) advanceGame(live, .25);
  claimOffline(away, 60);
  assert.equal(live.allies.mode, 'minion');
  assert.ok(live.allies.convocationAt > start && live.allies.convocationAt <= live.elapsed);
  assert.equal(away.allies.convocationAt, live.allies.convocationAt);
  assert.ok(live.allies.hits > 0 && live.recent.hitTaken > start);
  assert.deepEqual(away, live);
});

test('木桩从独立的结界、近期事件与侍从状态起步，实战状态和随机数保持一致', () => {
  const s = minionRuntime();
  const snapshot = structuredClone(s);
  const empty = structuredClone(s);
  empty.wardBrokenUntil = 0;
  empty.recent = {};
  delete empty.allies.convocationAt;
  empty.allies.units = [];
  for (const full of [false, true]) {
    const options = {seconds:10, boss:true, full};
    const report = runDummy(s, options);
    assert.ok(report.total > 0, '木桩必须计入来源自动部署的召唤物伤害');
    assert.deepEqual(report, runDummy(empty, options));
    assert.deepEqual(s, snapshot);
  }
});

test('死亡立即重置结界、近期事件和自动召唤物，复苏存档保留重置结果', () => {
  const s = minionRuntime();
  s.enemy.damage = 1e6;
  swing(s);
  assert.equal(s.deaths, 1);
  for (const state of [s, reload(s)]) {
    assert.equal(state.recovery, 0, '首个剧情区在营火立即复苏');
    assert.equal(state.running, false);
    assert.equal(state.playerHp, getStats(state).maxHp);
    assert.equal(state.wardBrokenUntil, 0);
    assert.deepEqual(state.recent, {});
    assert.equal(state.allies.convocationAt, undefined);
    assert.deepEqual(state.allies.units, []);
  }
});

test('读档拒绝无效计时并将召唤来源对齐到已装备宝石', () => {
  const s = minionRuntime();
  for (const value of [-1, s.elapsed + 2.25, '1', null]) {
    assert.throws(() => reload({...s, wardBrokenUntil:value}), /结界/);
  }
  for (const recent of [null, [], {unknown:0}, {hitEnemy:-1}, {crit:'0'}, {minionSkill:s.elapsed + .25}]) {
    assert.throws(() => reload({...s, recent}), /近期/);
  }
  assert.throws(() => reload({...s, allies:{...s.allies, convocationAt:s.elapsed+.25}}), /号召/);
  const mismatchedSource = structuredClone(s);
  mismatchedSource.allies.sourceSkillId = 'fireball';
  const reconciled = reload(mismatchedSource);
  assert.equal(reconciled.allies.mode, 'minion');
  assert.equal(reconciled.allies.sourceSkillId, 'summon');
  assert.deepEqual(reconciled.allies.units.map(unit => unit.id), s.allies.units.map(unit => unit.id));
});
