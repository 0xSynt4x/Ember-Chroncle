import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {activeSupportIds, supportBonuses} from '../src/core/systems.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {POB_SUPPORT_GEMS} from '../src/data/pob-support-gem-catalog.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {compatibleSkillFor, equipTestAttributes, linkSupports} from './support-fixtures.mjs';

const projectileSupports = POB_SUPPORT_GEMS.filter(gem => {
  if (gem.phaseStatus !== 'in-scope') return false;
  const data = GEM_LEVEL_DATA[gem.id];
  return Number.isFinite(data?.sourceSkillDefinition?.constantStats?.value?.number_of_additional_projectiles);
});

function character(skillId, supportId, quality, seed) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipTestAttributes(state);
  const intelligence = makePobMod(state.equipment.ring1, 'Intelligence7', () => .99999);
  assert.ok(intelligence, 'test equipment includes a valid high-tier intelligence modifier');
  state.equipment.ring1.suffixes.push(intelligence);
  const dexterity = makePobMod(state.equipment.ring1, 'Dexterity7', () => .99999);
  assert.ok(dexterity, 'test equipment includes a valid high-tier dexterity modifier');
  state.equipment.ring1.suffixes.push(dexterity);
  const weapon = generateItem(state, 100, 'normal', 'weapon', 'bow');
  const lowRequirementBow = ITEM_BASES.find(base => base.weaponType === 'bow'
    && base.requirements.dex <= 183);
  assert.ok(lowRequirementBow, 'test data includes a bow usable by the level 100 character');
  applyBase(weapon, lowRequirementBow, () => 0);
  state.equipment.weapon = weapon;
  state.skillId = skillId;
  createGemInstance(state, skillId, {level: 20});
  if (supportId) {
    createGemInstance(state, supportId, {level: 20, quality});
    linkSupports(state, [supportId]);
  } else {
    linkSupports(state, []);
  }
  return state;
}

function singleCastDamage(state) {
  assert.ok(perform(state, 'toggle').ok);
  advanceGame(state, .25);
  state.enemy.hp = state.enemy.maxHp = 1e12;
  state.enemy.interval = 10;
  state.enemy.damage = 0;
  state.enemy.directDamage = 0;
  const active = equippedGemGroups(state).flatMap(group => group.active)[0];
  const stats = getStats(state);
  gemRuntimeFor(state, active.instance.id).actionTimer = stats.interval;
  advanceGame(state, .25);
  return state.enemy.directDamage;
}

test('PoB additional-projectile supports resolve source count, quality and single-target hit segments', () => {
  assert.ok(projectileSupports.length > 0);

  for (const [index, support] of projectileSupports.entries()) {
    const data = GEM_LEVEL_DATA[support.id];
    const sourceCount = data.sourceSkillDefinition.constantStats.value.number_of_additional_projectiles;
    const skillId = compatibleSkillFor([support.id], 'pob-spark');
    const baseline = character(skillId, null, 0, 7200 + index);
    const linked = character(skillId, support.id, 20, 7200 + index);
    const stats = getStats(linked);
    const bonuses = supportBonuses(linked, stats);
    const qualityPerPoint = data.sourceSkillDefinition.qualityStats?.value?.['projectile_damage_+%'] ?? 0;

    assert.equal(activeSupportIds(linked).includes(support.id), true, support.id + ' is eligible in the active link');

    assert.equal(bonuses.additionalProjectiles, sourceCount,
      support.id + ' uses its PoB projectile count');
    assert.ok(bonuses.sourceEffects.some(effect => effect.id === support.id
      && effect.fields.some(field => field.target === 'additionalProjectiles'
        && field.status === 'applied' && field.value === sourceCount)),
    support.id + ' records the consumed PoB projectile count');
    assert.equal(bonuses.increased.projectile, qualityPerPoint * 20 / 100,
      support.id + ' quality uses the source projectile damage increase');
    // Pack settlement (user decision 2026-12-28): extra projectiles
    // spread to the pack share, they do not shotgun the current
    // target. The single-target cast therefore lands at the damage
    // penalty expectation, not multiplied by the projectile count.
    const penalty = bonuses.damage * bonuses.projectileMore;
    const linkedDamage = singleCastDamage(linked);
    const baselineDamage = singleCastDamage(baseline);
    assert.ok(linkedDamage < baselineDamage * penalty * 1.35,
      support.id + ' extra projectiles do not repeat-hit the target');
    assert.ok(linkedDamage > baselineDamage * penalty * .6,
      support.id + ' still lands its penalised hit');
  }
});





