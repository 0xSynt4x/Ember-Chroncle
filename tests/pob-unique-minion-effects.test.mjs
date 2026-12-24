import test from 'node:test';
import assert from 'node:assert/strict';
import {applyBase, baseDefinition} from '../src/items/item-bases.mjs';
import {applyPobUnique, applyUniqueAttributes, pobUniqueDefinition, pobUniqueStats, POB_UNIQUES} from '../src/items/pob-uniques.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

function make(english, roll = 1) {
  const definition = POB_UNIQUES.find(item => item.english === english);
  assert.ok(definition, `missing unique ${english}`);
  const item = {
    slot:definition.slot, level:definition.dropLevel, weaponType:definition.weaponType,
    prefixes:[], suffixes:[],
  };
  applyBase(item, baseDefinition(definition));
  return applyPobUnique(item, definition.id, () => roll);
}

test('召唤物持续时间、按敏捷缩放的速度与格挡词缀解析为运行时数值', () => {
  const elegy = make('The Broken Elegy');
  assert.equal(pobUniqueDefinition(elegy).lines.find(line => line.keys?.includes('minionDurationPct')).text,
    '(17-31)% increased Minion Duration');
  near(pobUniqueStats(elegy).global.minionDurationPct, .31);

  const speaker = make("Speaker's Wreath");
  const stats = {dexterity:150};
  applyUniqueAttributes(stats, {equipment:{helmet:speaker}});
  near(stats.minionAttackSpeed, .06);
  near(stats.minionMovementSpeed, .06);

  const skullhead = make('Skullhead');
  const block = pobUniqueStats(skullhead).global;
  near(block.minionBlock, .25);
  near(block.minionSpellBlock, .25);
});

test('骷髅、愤怒狂灵与魔像专属词缀只作用于对应技能族', () => {
  const skeletonDuration = make("Queen's Decree");
  const skeletonBuild = {skillId:'summon', equipment:{weapon:skeletonDuration}};
  near(pobUniqueStats(skeletonDuration, skeletonBuild, false).global.minionDurationPct, 2);
  assert.equal(pobUniqueStats(skeletonDuration, {skillId:'summon-zombie',equipment:{weapon:skeletonDuration}}, false)
    .global.minionDurationPct, undefined);

  const spiritAmulet = make('Tavukai');
  const spiritBuild = {skillId:'summon-raging-spirit', equipment:{amulet:spiritAmulet}};
  const spiritStats = pobUniqueStats(spiritAmulet, spiritBuild, false).global;
  near(spiritStats.minionDurationPct, .3);
  near(spiritStats.minionPct, .4);
  near(spiritStats.minionLifePct, .4);
  assert.equal(pobUniqueStats(spiritAmulet, {skillId:'summon-skeletons-archers',equipment:{amulet:spiritAmulet}}, false)
    .global.minionDurationPct, undefined);

  const golemAmulet = make('The Primordial Chain');
  const golemStats = pobUniqueStats(golemAmulet,
    {skillId:'summon-stone-golem',equipment:{amulet:golemAmulet}}, false).global;
  near(golemStats.minionPct, -.35);
  near(golemStats.minionLifePct, -.35);
  near(golemStats.minionMovementSpeed, 1);
  assert.equal(pobUniqueStats(golemAmulet, {skillId:'summon-zombie',equipment:{amulet:golemAmulet}}, false)
    .global.minionPct, undefined);
});
