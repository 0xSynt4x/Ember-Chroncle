import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, createGame, deserializeGame, generateItem, getStats, serializeGame,
} from '../src/core/engine.mjs';
import {gemXpForLevel, grantGemXp} from '../src/core/systems.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {gemTileTip} from '../src/ui/skill-tiles.mjs';
import {linkSupports, setGemInstanceProgress} from './support-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function icicleMineGame() {
  const s = createGame('witch', 42);
  s.level = 15;
  const ringBase = ITEM_BASES.find(entry => entry.english === 'Iron Ring');
  const ring = generateItem(s, 10, 'magic', 'ring1');
  applyBase(ring, ringBase);
  ring.prefixes = [];
  ring.suffixes = [makePobMod(ring, 'Dexterity1', () => .99999)];
  s.equipment.ring1 = ring;
  s.skillId = 'pob-icicle-mine';
  linkSupports(s, []);
  const instance = setGemInstanceProgress(s, 'pob-icicle-mine', {level:2, xp:190});
  const base = ITEM_BASES.find(entry => entry.english === 'Yew Spirit Shield');
  const shield = generateItem(s, 10, 'magic', 'offhand');
  applyBase(shield, base);
  shield.prefixes = [makePobMod(shield, 'GlobalColdSpellGemsLevel1_', () => 0)];
  shield.suffixes = [];
  s.equipment.offhand = shield;
  return {s, instance};
}

test('+1 宝石等级只抬效果等级，2 级冰锥地雷在 15 级仍可丢雷', () => {
  const {s, instance} = icicleMineGame();
  const stats = getStats(s);
  assert.equal(instance.level, 2);
  assert.equal(stats.gemLevel, 3);
  assert.equal(stats.gemLayout.mainActive, true);
  assert.equal(stats.gemLayout.mainReason, '');
  assert.equal(stats.persistentSkillStatus[instance.id].active, true);
  assert.equal(stats.persistentSkillStatus[instance.id].level, 3);
  const tip = gemTileTip(s, SKILLS.find(skill => skill.id === 'pob-icicle-mine'),
    'skill', () => '', stats);
  assert.match(tip, /等级3 \(2\+1\)/);
  assert.match(tip, /需求：<span class="">等级 15<\/span>/);
  assert.doesNotMatch(tip, /等级 19/);

  s.running = true;
  advanceGame(s, 3);
  assert.ok(s.kills > 0 || s.deployments.instances.length > 0,
    '地雷应实际部署或已经击杀');
});

test('本体等级需求真不够时暂停原因进布局，满经验不升级', () => {
  const {s, instance} = icicleMineGame();
  grantGemXp(s, 100000, getStats(s));
  assert.equal(instance.level, 2);
  assert.equal(instance.xp, gemXpForLevel(2));
  const tip = gemTileTip(s, SKILLS.find(skill => skill.id === 'pob-icicle-mine'),
    'skill', () => '', getStats(s));
  assert.match(tip, /暂缓升级：角色等级19，当前等级15/);
  assert.match(tip, /经验已满/);
  assert.equal(deserializeGame(serializeGame(s)).gemInstances[instance.id].xp,
    gemXpForLevel(2));

  s.level = 19;
  grantGemXp(s, 1, getStats(s));
  assert.equal(instance.level, 3);
  assert.equal(instance.xp, 1);

  s.level = 15;
  const paused = getStats(s);
  assert.equal(paused.gemLayout.mainActive, false);
  assert.equal(paused.gemLayout.mainReason, '角色等级19，当前等级15');
  assert.equal(paused.persistentSkillStatus[instance.id].active, false);
  assert.equal(paused.persistentSkillStatus[instance.id].pauseReason,
    '角色等级19，当前等级15');
});

test('19 级满经验停升级可存读档，满足需求后升 20', () => {
  const {s, instance} = icicleMineGame();
  s.level = 70;
  setGemInstanceProgress(s, 'pob-icicle-mine', {level:19, xp:0});
  grantGemXp(s, gemXpForLevel(19) * 2, getStats(s));
  assert.equal(instance.level, 19);
  assert.equal(instance.xp, gemXpForLevel(19));
  const restored = deserializeGame(serializeGame(s));
  assert.equal(restored.gemInstances[instance.id].xp, gemXpForLevel(19));
  restored.level = 100;
  equipGemAttributes(restored);
  grantGemXp(restored, 1, getStats(restored));
  assert.equal(restored.gemInstances[instance.id].level, 20);
  assert.equal(restored.gemInstances[instance.id].xp, 0);
});
