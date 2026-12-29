import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {SKILLS} from '../src/core/data.mjs';
import {exertWarcry, canExert} from '../src/skills/warcries.mjs';
import {recordWarcryEvent, recentWarcryCount, empoweredAttackCount,
  exertingWarcryCount} from '../src/skills/active-effects.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const skill = id => SKILLS.find(entry => entry.id === id);
function state(pool, elapsed = 10) {
  return {elapsed, activeEffects: [], warcryExerts: pool, warcryEvents: [],
    enemy: {threat: {taunt: null}}};
}

test('多吼同时竭尽各扣一次各吃收益，通用增伤只算一次', () => {
  const s = state([
    {definitionId: 'pob-intimidating-cry', instanceId: 'a', left: 2},
    {definitionId: 'pob-seismic-cry', instanceId: 'b', left: 3},
    {definitionId: 'pob-ancestral-cry', instanceId: 'c', left: 4},
  ]);
  assert.equal(exertingWarcryCount(s), 3);
  // A slam+strike attack: all three exert (no catalog slam main
  // skill exists yet, so use a synthetic skill shape).
  const r = {exertedAttackDamage: .2,
    'exertedAttackDamage:pob-ancestral-cry': .15};
  const exerted = exertWarcry(s, r,
    {id: 'synthetic-slam', tags: ['攻击', '近战', '猛击', '打击']}, {}, () => .99);
  assert.deepEqual(exerted.warcries.sort(),
    ['pob-ancestral-cry', 'pob-intimidating-cry', 'pob-seismic-cry']);
  assert.equal(exerted.doubleDamage, true, 'Intimidating Cry doubles');
  assert.equal(exerted.increased, .35, 'generic once + ancestral-specific');
  assert.deepEqual(s.warcryExerts.map(entry => entry.left), [1, 2, 3]);
  assert.deepEqual(s.pendingExertWarcries.sort(), exerted.warcries);
  // Cleave is neither slam nor strike: only Intimidating exerts.
  const cleave = exertWarcry(s, r, skill('cleave'), {}, () => .99);
  assert.deepEqual(cleave.warcries, ['pob-intimidating-cry']);
  assert.deepEqual(s.warcryExerts.map(entry => entry.left), [0, 2, 3]);
});

test('竭尽资格：地震只猛击、先祖只打击、瓦尔与引导排除、多重打击可竭尽', () => {
  assert.equal(canExert('pob-seismic-cry',
    {id: 'synthetic-slam', tags: ['攻击', '近战', '猛击']}), true);
  assert.equal(canExert('pob-seismic-cry', skill('heavy')), false,
    'Heavy Strike is a strike, not a slam');
  assert.equal(canExert('pob-seismic-cry', skill('smite')), false);
  assert.equal(canExert('pob-ancestral-cry', skill('smite')), true);
  assert.equal(canExert('pob-ancestral-cry', skill('cleave')), false);
  assert.equal(canExert('pob-intimidating-cry', skill('cyclone')), false,
    'channelled');
  const vaal = SKILLS.find(entry => entry.id.includes('vaal')
    && entry.tags.includes('近战') && entry.tags.includes('攻击'));
  if (vaal) assert.equal(canExert('pob-intimidating-cry', vaal), false, 'vaal');
  const s = state([{definitionId: 'pob-intimidating-cry', instanceId: 'a', left: 1}]);
  assert.deepEqual(exertWarcry(s, {}, skill('heavy'), {repeat: 3}, () => .99).warcries,
    ['pob-intimidating-cry'], 'Multistrike repeats still exert');
});

test('War Bringer 50% more 只给竭尽攻击且献祭须在近期窗', () => {
  const s = state([{definitionId: 'pob-intimidating-cry', instanceId: 'a', left: 2}]);
  const r = {warcryRageSacrifice: 1};
  assert.equal(exertWarcry(s, r, skill('heavy'), {}, () => .99).moreDamage, 1,
    'no sacrifice yet');
  recordWarcryEvent(s, {definitionId: 'pob-intimidating-cry', power: 20,
    sacrificed: true});
  assert.equal(exertWarcry(s, r, skill('heavy'), {}, () => .99).moreDamage, 1.5);
  s.elapsed += 4;
  s.warcryExerts[0].left = 1;
  assert.equal(exertWarcry(s, r, skill('heavy'), {}, () => .99).moreDamage, 1,
    'sacrifice aged out of the 4s window');
});

test('近期事件日志按施放次数计数，重吼与自动威吓都计入', () => {
  const s = state([]);
  recordWarcryEvent(s, {definitionId: 'pob-enduring-cry', power: 10});
  recordWarcryEvent(s, {definitionId: 'pob-enduring-cry', power: 10});
  recordWarcryEvent(s, {definitionId: 'pob-intimidating-cry', power: 10,
    autoexerted: true});
  assert.equal(recentWarcryCount(s), 3);
  s.elapsed += 4;
  assert.equal(recentWarcryCount(s), 0);
});

function setup(ids, {quality = 0} = {}) {
  const s = createGame('witch', 99);
  s.level = 100; equipGemAttributes(s); s.zoneId = s.highestZone = 6;
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(Array(6).fill('白'), [[0, 1, 2, 3, 4, 5]]);
  s.socketSlot = 'body';
  const gems = ids.map((id, i) => {
    const gem = createGemInstance(s, id, {level: 20, quality});
    assert.ok(perform(s, 'gem-socket', {slot: 'body', index: i, id: gem.id}).ok);
    return gem;
  });
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e7, maxHp: 1e7, interval: 10});
  return {s, gems};
}

test('Second Wind 储存次数：战吼连放两次后等回复', () => {
  const {s, gems} = setup(['pob-intimidating-cry', 'pob-support-second-wind']);
  const cry = gems[0];
  advanceGame(s, 2);
  const runtime = gemRuntimeFor(s, cry.id);
  assert.ok(runtime.castCount >= 2, `cast ${runtime.castCount} times`);
  // First two casts come back to back (cast interval apart), not a
  // full cooldown apart.
  assert.ok(empoweredAttackCount(s) > 0);
});

test('自动威吓与手动管线对齐：威力快照、嘲讽、近期、竭尽，不给充能', () => {
  const {s} = setup(['pob-autoexertion', 'pob-enduring-cry']);
  advanceGame(s, 3);
  const effect = s.activeEffects.find(e => e.definitionId === 'pob-enduring-cry');
  assert.ok(effect, 'autoexerted cast happened');
  assert.equal(effect.autoexerted, true);
  assert.equal(effect.power, 10, 'power snapshotted at cast');
  assert.equal(s.enemy.threat?.taunt?.kind, 'player', 'taunt applies');
  assert.ok(recentWarcryCount(s) >= 1, 'counts as recent warcry');
  assert.equal(empoweredAttackCount(s), 0, 'Enduring Cry has no exerts');
  assert.equal(s.charges.stacks.endurance.length, 0,
    'autoexertion grants no endurance charges');
});

test('威力快照：换成首领后增益不按新敌人重算', () => {
  const {s, gems} = setup(['pob-enduring-cry']);
  advanceGame(s, 1);
  const effect = s.activeEffects.find(e => e.definitionId === 'pob-enduring-cry');
  assert.ok(effect);
  assert.equal(effect.power, 10);
  const before = getStats(s).lifeRegenPct;
  s.enemy.boss = true;
  assert.equal(getStats(s).lifeRegenPct, before,
    'buff reads the cast-time snapshot, not the current enemy');
  assert.ok(gems[0]);
});
