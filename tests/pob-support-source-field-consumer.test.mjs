import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {DAMAGE_BASE, DAMAGE_INCREMENT, GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {POB_SUPPORT_GEMS} from '../src/data/pob-support-gem-catalog.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {equipTestAttributes, linkSupports, setGemInstanceProgress} from './support-fixtures.mjs';

const SUPPORT_ID = 'added-cold';
const SKILL_ID = 'heavy';

function linkedSkill(withSupport, quality = 20) {
  const state = createGame('scion', withSupport ? 48103 : 48102);
  state.level = 100;
  const skill = SKILLS.find(candidate => candidate.id === SKILL_ID);
  assert.ok(skill, 'Heavy Strike definition');

  const weapon = generateItem(state, 1, 'normal', 'weapon', skill.weapons[0]);
  state.inventory.push(weapon);
  assert.ok(perform(state, 'equip', {id: weapon.id}).ok);
  equipTestAttributes(state);
  createGemInstance(state, SKILL_ID, {level: 1});
  state.skillId = SKILL_ID;
  if (withSupport) {
    createGemInstance(state, SUPPORT_ID, {level: 1, quality});
    linkSupports(state, [SUPPORT_ID]);
    setGemInstanceProgress(state, SUPPORT_ID, {level: 1, quality});
  }
  return state;
}

test('PoB Added Cold source fields feed the reducer and linked attack cold damage', () => {
  const source = GEM_LEVEL_DATA[SUPPORT_ID];
  const sourceRow = source.sourceLevelRows[0];
  const sourceCatalogRow = POB_SUPPORT_GEMS.find(row => row.effectId === 'SupportAddedColdDamage');
  const baselineState = linkedSkill(false);
  const linkedState = linkedSkill(true);
  const linkedWithoutQualityState = linkedSkill(true, 0);
  const baseline = getStats(baselineState);
  const linked = getStats(linkedState);
  const linkedWithoutQuality = getStats(linkedWithoutQualityState);
  const bonuses = supportBonuses(linkedState);
  const sourceTrace = bonuses.sourceEffects.find(effect => effect.id === SUPPORT_ID);
  const levelRequirement = sourceRow.levelRequirement;
  const effectivenessSteps = levelRequirement - 1;
  const scale = (DAMAGE_BASE + DAMAGE_INCREMENT * effectivenessSteps)
    * source.effectiveness * (1 + source.increment) ** effectivenessSteps;

  assert.equal(source.effect, 'SupportAddedColdDamage');
  assert.equal(sourceCatalogRow.projectSupportId, SUPPORT_ID);
  assert.equal(source.min[0], sourceRow.statValues.global_minimum_added_cold_damage);
  assert.equal(source.max[0], sourceRow.statValues.global_maximum_added_cold_damage);
  assert.ok(linked.gemLayout.active.includes(SUPPORT_ID), 'Added Cold is active in the main link');
  assert.ok(sourceTrace, 'canonical linked support reaches the PoB source reducer');
  assert.equal(bonuses.addedCold.min, Math.round(sourceRow.statValues.global_minimum_added_cold_damage * scale));
  assert.equal(bonuses.addedCold.max, Math.round(sourceRow.statValues.global_maximum_added_cold_damage * scale));
  assert.ok(sourceTrace.fields.some(field => field.stat === 'global_minimum_added_cold_damage'
    && field.target === 'addedCold.min' && field.status === 'applied'));
  assert.ok(sourceTrace.fields.some(field => field.stat === 'global_maximum_added_cold_damage'
    && field.target === 'addedCold.max' && field.status === 'applied'));
  assert.ok(sourceTrace.fields.some(field => field.stat === 'cold_damage_+%'
    && field.sourceKind === 'quality' && field.target === 'increased.cold'
    && field.value === 10 && field.status === 'applied'));
  assert.equal(bonuses.increased.cold, 0.1, 'nested PoB quality applies through the source reducer');
  assert.ok(linked.damageParts.cold > linkedWithoutQuality.damageParts.cold,
    'source quality increases the linked skill cold damage through the normal stat path');
  assert.ok(linked.damageParts.cold > baseline.damageParts.cold,
    'the linked Added Cold support increases Heavy Strike cold hit damage');
});
