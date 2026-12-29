// The Infinite Pursuit 流血三条（用户定版 2026-12-27）：流血时不能被
// 中毒、不能被眩晕、移动速度提高 20%。此前条件通道已产出
// poisonImmune/stunImmune/movementSpeed，但眩晕结算只认 cannotBeStunned、
// 自中毒通道不查 poisonImmune，属假生效；本批接线并锁定。
// 「移动时流血消退慢 75%」用户定版不做，保持未生效标注。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats} from '../src/core/engine.mjs';
import {POB_UNIQUES, pobUniqueLines} from '../src/items/pob-uniques.mjs';
import {uniqueStates, uniqueStatesOnHitTaken}
  from '../src/combat/unique-states.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);
function game() {
  const s = createGame('warrior', 813);
  s.level = 100;
  s.running = true;
  equipGemAttributes(s);
  const astramentis = find('Astramentis');
  s.equipment.amulet = generateItem(s, 100, 'unique', undefined,
    undefined, astramentis.id);
  const def = find('The Infinite Pursuit');
  s.equipment.boots = generateItem(s, 100, 'unique', undefined,
    undefined, def.id);
  return s;
}
const bleed = s => { s.playerAilments.bleeds = [{remaining: 5, rate: 10}]; };

test('流血时移速 +20% 进面板与清图通道，无流血只有基础 20%', () => {
  const s = game();
  const dry = getStats(s);
  assert.equal(dry.movementSpeed, .2);
  bleed(s);
  const wet = getStats(s);
  assert.equal(wet.movementSpeed, .4);
  assert.ok(wet.packLead > dry.packLead,
    `packLead ${dry.packLead} -> ${wet.packLead}`);
});

test('流血时不能被中毒/眩晕：免疫键随流血开关', () => {
  const s = game();
  let stats = getStats(s);
  assert.ok(!stats.poisonImmune);
  assert.ok(!stats.stunImmune);
  bleed(s);
  stats = getStats(s);
  assert.equal(stats.poisonImmune, 1);
  assert.equal(stats.stunImmune, 1);
});

test('流血中毒免疫挡自中毒通道（Apep 受击自中毒）', () => {
  const s = game();
  const apep = find("Apep's Supremacy");
  assert.ok(apep, "Apep's Supremacy");
  s.equipment.shield = generateItem(s, 100, 'unique', undefined,
    undefined, apep.id);
  const ctx = {physicalDamage: 0, crit: false, raw: 100, rng: () => 0};
  // 无流血：自中毒照常施加
  uniqueStatesOnHitTaken(s, getStats(s), ctx);
  assert.equal(uniqueStates(s).poisons.length, 1);
  // 流血中：poisonImmune 挡下
  uniqueStates(s).poisons.length = 0;
  bleed(s);
  uniqueStatesOnHitTaken(s, getStats(s), ctx);
  assert.equal(uniqueStates(s).poisons.length, 0);
});

test('词条标注：三条生效中文说明，两条移动相关保持未生效', () => {
  const s = game();
  const lines = pobUniqueLines(s.equipment.boots);
  const byOriginal = Object.fromEntries(lines.map(l => [l.original, l]));
  assert.equal(byOriginal['Cannot be Poisoned while Bleeding'].code, '.');
  assert.equal(byOriginal['Cannot be Poisoned while Bleeding'].text,
    '流血时不会被中毒');
  assert.equal(byOriginal['Cannot be Stunned while Bleeding'].code, '.');
  assert.equal(byOriginal['Cannot be Stunned while Bleeding'].text,
    '流血时不会被晕眩');
  assert.equal(
    byOriginal['20% increased Movement Speed while Bleeding'].code, '.');
  assert.equal(
    byOriginal['20% increased Movement Speed while Bleeding'].text,
    '流血时移动速度提高 20%');
  assert.equal(byOriginal[
    "Moving while Bleeding doesn't cause you to take extra Damage"].code, 'x');
  assert.equal(byOriginal[
    'Bleeding on you expires 75% slower while Moving'].code, 'x');
  assert.match(byOriginal[
    'Bleeding on you expires 75% slower while Moving'].text, /未生效/);
});
