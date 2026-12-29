import test from 'node:test';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {passiveStats} from '../src/data/pob-passive-effects.mjs';
import {translatePassive} from '../tools/pob-passives.mjs';
import {buildTree,readTree} from '../tools/import-pob-tree.mjs';

test('PoB curse-skill mana cost efficiency applies only to curse skills', () => {
  const source = '20% increased Mana Cost Efficiency of Curse Skills';
  const translated = translatePassive({name:'Curse Mana Cost Efficiency',stats:[source]});
  assert.deepEqual(translated.stats, {});
  assert.deepEqual(translated.conditions, [{tags:['诅咒'],stats:{manaCostEfficiency:.2}}]);
  assert.equal(translated.unsupported, undefined);

  // The 3.19 tree has no curse mana-cost-efficiency node (25431/62480 are
  // later-tree nodes); the conditional wiring above is what remains, and
  // no imported node may carry the stat.
  assert.equal(POB_NODES.some(node => node.pobId === 25431 || node.pobId === 62480), false);
  assert.equal(POB_NODES.some(node =>
    node.stats?.manaCostEfficiency || node.conditions?.some(c => c.stats?.manaCostEfficiency)), false);
  const passive = {stats:translated.stats, conditions:translated.conditions};
  const state = {equipment:{},charges:{enabled:false,stacks:{}}};
  assert.equal(passiveStats(passive,state,{tags:['诅咒']}).manaCostEfficiency,.2);
  assert.equal(passiveStats(passive,state,{tags:['法术']}).manaCostEfficiency,undefined);
});

const treeSource = new URL('../vendor/PathOfBuilding-v2.67.2/src/TreeData/3_19/tree.lua', import.meta.url);
test('imported 3.19 PoB tree carries no curse cost efficiency node', {skip: !existsSync(treeSource) && 'local PoB source snapshot not present'}, () => {
  const imported = buildTree(readTree()).nodes;
  for (const id of [25431,62480]) {
    assert.equal(imported.some(candidate => candidate.pobId === id), false, `3.19 tree should not contain ${id}`);
  }
});
