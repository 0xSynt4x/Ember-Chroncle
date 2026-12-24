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


  const passive = POB_NODES.find(node => node.pobId === 25431);
  const state = {equipment:{},charges:{enabled:false,stacks:{}}};
  assert.equal(passiveStats(passive,state,{tags:['诅咒']}).manaCostEfficiency,.2);
  assert.equal(passiveStats(passive,state,{tags:['法术']}).manaCostEfficiency,undefined);
});

const treeSource = new URL('../PathOfBuilding-dev/src/TreeData/3_29/tree.lua', import.meta.url);
test('imported PoB tree carries the curse cost efficiency condition', {skip: !existsSync(treeSource) && 'local PoB source snapshot not present'}, () => {
  const source = '20% increased Mana Cost Efficiency of Curse Skills';
  const imported = buildTree(readTree()).nodes;
  for (const id of [25431,62480,15400]) {
    const node = imported.find(candidate => candidate.pobId === id);
    assert.ok(node, `Missing PoB passive ${id}`);
    assert.deepEqual(node.conditions, [{tags:['诅咒'],stats:{manaCostEfficiency:.2}}]);
    assert.equal((node.unsupported ?? []).includes(source), false);
  }
});
