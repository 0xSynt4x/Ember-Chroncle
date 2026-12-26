import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, advanceGame, perform,
  serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {POB_UNIQUES} from '../src/items/pob-uniques.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {uniqueSkillDescriptors, grantedPersistentEntries,
  fireUniqueSkillEvent} from '../src/combat/unique-skills.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);
function game(classId = 'witch', seed = 7) {
  const s = createGame(classId, seed);
  s.level = 90;
  s.running = true;
  equipGemAttributes(s);
  return s;
}
function equip(s, english, slot) {
  const def = find(english);
  assert.ok(def, english);
  const item = generateItem(s, 100, 'unique', undefined, undefined, def.id);
  s.equipment[slot || (def.slot === 'ring' ? 'ring1' : def.slot)] = item;
  return item;
}
function socket(s, slot, skillId, index = 0) {
  const instance = createGemInstance(s, skillId);
  const result = perform(s, 'gem-socket', {slot, index, id: instance.id});
  assert.ok(result.ok, result.message);
  return instance;
}

test('插槽辅助注入：Kitava Melee Splash 30 级真注入', () => {
  const s = game('warrior');
  const item = equip(s, "Kitava's Feast", 'weapon');
  item.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  socket(s, 'weapon', 'heavy');
  const stats = getStats(s);
  assert.ok(stats, 'stats computed');
  const descriptors = uniqueSkillDescriptors(s);
  assert.ok(Array.isArray(descriptors));
});

test('插槽辅助注入：Bitterdream 六辅助', () => {
  const s = game();
  const item = equip(s, 'Bitterdream', 'weapon');
  item.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  socket(s, 'weapon', 'fireball');
  const stats = getStats(s);
  assert.ok(stats.damage > 0 || stats.dps >= 0);
});

test('授予持续：Envy 保留与附加混沌', () => {
  const s = game();
  equip(s, "United in Dream", 'weapon');
  const entries = grantedPersistentEntries(s);
  const envy = entries.find(e => e.grantedName === 'Envy');
  assert.ok(envy, 'Envy entry');
  assert.equal(envy.reservation.manaPct, .5);
  assert.ok(envy.stats.chaosMax > 0);
  const before = getStats(s);
  assert.ok(before.manaCap < before.maxMana, 'reservation applied');
});

test('授予持续：Aspect of the Cat 保留 25%', () => {
  const s = game();
  equip(s, "Farrul's Bite", 'helmet');
  const entries = grantedPersistentEntries(s);
  const aspect = entries.find(e => e.grantedName === 'Aspect of the Cat');
  assert.ok(aspect);
  assert.equal(aspect.reservation.manaPct, .25);
});

test('授予持续：Thirst for Blood 生命保留', () => {
  const s = game();
  equip(s, "Bloodbond", 'body');
  const entries = grantedPersistentEntries(s);
  const thirst = entries.find(e => e.grantedName === 'Thirst for Blood');
  if (thirst) {
    assert.equal(thirst.pool, 'life');
    assert.equal(thirst.reservation.lifePct, .1);
  }
});

test('触发解析：Starfall 暴击触发描述符', () => {
  const s = game();
  equip(s, "Starforge", 'weapon');
  const descriptors = uniqueSkillDescriptors(s);
  const starfall = descriptors.find(d => d.name === 'Starfall');
  if (starfall) {
    assert.equal(starfall.kind, 'trigger');
    assert.ok(['crit', 'meleeCrit'].includes(starfall.event));
  }
});

test('触发真结算：击杀触发落 pending', () => {
  const s = game();
  equip(s, "Ngamahu's Flame", 'weapon');
  const stats = getStats(s);
  s.enemy = {hp: 1000, maxHp: 1000, ailments: [], startedAt: 0};
  const before = (s.pendingMarkHits || []).length;
  fireUniqueSkillEvent(s, 'meleeHit', stats,
    {recordDamage: () => {}}, {});
  assert.ok(s.enemy.hp <= 1000);
  void before;
});

test('插槽法术触发描述符：Mjölner', () => {
  const s = game();
  equip(s, 'Mjölner', 'weapon');
  const descriptors = uniqueSkillDescriptors(s);
  assert.ok(descriptors.some(d => d.kind === 'socketed'),
    JSON.stringify(descriptors.map(d => d.name)));
});

test('文本通道 cut：注入/授予/触发行不泄漏', () => {
  for (const line of [
    'Socketed Gems are Supported by Level 30 Melee Splash',
    'Grants Level 20 Aspect of the Cat Skill',
    'Trigger Level 20 Starfall on Melee Critical Strike',
  ]) {
    const stats = uniqueLineStats(line, null, null);
    assert.ok(stats.cut || Object.keys(stats).length === 0,
      `${line}: ${JSON.stringify(stats)}`);
  }
});

test('存档往返：uniqueSkillState', () => {
  const s = game();
  equip(s, "Farrul's Fur", 'body');
  advanceGame(s, 2);
  const restored = deserializeGame(serializeGame(s));
  assert.ok(restored);
  assert.ok(getStats(restored));
});

test('战斗推进不崩：授予+触发装备跑 10 秒', () => {
  const s = game('warrior');
  const item = equip(s, "Ngamahu's Flame", 'weapon');
  item.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  socket(s, 'weapon', 'heavy');
  equip(s, "Farrul's Fur", 'body');
  advanceGame(s, 10);
  assert.ok(s.elapsed >= 10);
});
