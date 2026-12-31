// Merged gem catalogue (task C): unique ids and the Chinese override
// results locked as behaviour. Split from the display tests so each
// test process imports only one heavy data graph.
import assert from 'node:assert/strict';
import test from 'node:test';
import {SKILLS, SUPPORTS, pobGemDisplayName} from '../src/skills/skill-data.mjs';

test('merged gem catalogue: unique ids, override results locked', () => {
  assert.equal(new Set(SKILLS.map(gem => gem.id)).size, SKILLS.length);
  assert.equal(new Set(SUPPORTS.map(gem => gem.id)).size, SUPPORTS.length);
  const byId = id => SKILLS.find(gem => gem.id === id);
  // Runtime-shell batches: hand-written Chinese description wins.
  assert.match(byId('pob-bear-trap').description, /捕熊陷阱/);
  assert.match(byId('pob-desecrate').description, /召唤尸体/);
  // Manual Chinese name table applies in the final override pass.
  assert.equal(byId('pob-conversion-trap').name, '转化陷阱');
  // Minion merge overwrote the hand-authored summon shell in place.
  assert.equal(byId('summon').name, '召唤骷髅');
  // Display-name priority ends at the generated label for unknowns.
  assert.equal(pobGemDisplayName('pob-tempest-shield'), '暴风之盾');
  assert.match(pobGemDisplayName('pob-nope-xyz'), /^PoB 主动技能 · /);
  assert.match(pobGemDisplayName('pob-nope-xyz', 'support'), /^PoB 辅助宝石 · /);
});
