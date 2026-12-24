import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, monsterStats, perform} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {
  POB_PERSISTENT_EFFECT_GEMS, readPobPersistentSourceValue, resolvePobPersistentAuraGem,
} from '../src/skills/pob-persistent-effect-rules.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near = (actual, expected, label) => assert.ok(
  Number.isFinite(actual) && Math.abs(actual - expected) < 1e-9,
  label + ': expected ' + expected + ', got ' + actual,
);

function preparedState() {
  const state = createGame('witch', 8841);
  state.level = 100;
  state.skillId = 'soul-drain';
  equipGemAttributes(state);
  const weapon = generateItem(state, 1, 'normal', 'weapon', 'wand');
  const wandBase = ITEM_BASES
    .filter(item => item.slot === 'weapon' && item.weaponType === 'wand')
    .sort((a, b) => {
      const requirements = item => Object.values(item.requirements || {}).reduce((sum, value) => sum + value, 0);
      return requirements(a) - requirements(b);
    })[0];
  applyBase(weapon, wandBase, () => 0);
  weapon.sockets = createSocketLayout(['白', '白'], [[0], [1]]);
  state.equipment.weapon = weapon;
  return state;
}

function socketGem(state, definitionId, index) {
  const instance = createGemInstance(state, definitionId, {level: 20});
  const result = perform(state, 'gem-socket', {slot: 'weapon', index, id: instance.id});
  assert.equal(result.ok, true, result.message);
  return instance;
}

test('equipped Malevolence extends an active native damage-over-time effect from its PoB duration field', () => {
  const state = preparedState();
  const activeSkill = socketGem(state, 'soul-drain', 0);
  const baseline = getStats(state);
  near(baseline.nativeDotDuration, 0.6, 'Soul Drain duration before Malevolence');

  const instance = socketGem(state, 'pob-malevolence', 1);
  const sourceId = 'delirium_skill_effect_duration_+%';
  const rule = POB_PERSISTENT_EFFECT_GEMS
    .find(gem => gem.id === 'pob-malevolence')
    .supportedEffectRules.find(entry => entry.statId === sourceId);
  assert.deepEqual(rule, {
    statId: sourceId,
    sourcePath: 'levelRows[level - 1].statValues["delirium_skill_effect_duration_+%"]',
    unit: 'percentage-points', scale: 0.01, targetStatsField: 'skillDurationPct',
  });
  const sourceValue = readPobPersistentSourceValue(instance.definitionId, rule.sourcePath, instance.level);
  assert.equal(sourceValue, 19, 'PoB level 20 provides 19 percentage points of skill-effect duration');
  const resolved = resolvePobPersistentAuraGem(instance.definitionId, instance.level, instance.quality);
  near(resolved.stats.skillDurationPct, sourceValue * rule.scale, 'Malevolence resolved skill duration increase');

  const active = getStats(state);
  assert.equal(active.persistentSkillStatus[instance.id].active, true);
  near(active.skillDurationPct, 0.19, 'equipped Malevolence skill duration stat');
  near(active.nativeDotDuration, baseline.nativeDotDuration * 1.19, 'Soul Drain duration with equipped Malevolence');

  state.enemy = {
    ...monsterStats({id: 0, level: 1}),
    name: '恶意持续时间验收靶', isBoss: false, actions: 0, ailments: [], chill: 0, chillTime: 0,
    shock: 0, shockTime: 0, stun: 0, intimidateUntil: 0, blindUntil: 0, blindEvasionReduction: 0,
    startedAt: state.elapsed, directDamage: 0, dotDamage: 0, cullDamage: 0, hp: 1e9, maxHp: 1e9, interval: Infinity,
  };
  state.running = true;
  gemRuntimeFor(state, activeSkill.id).actionTimer = active.interval;
  advanceGame(state, 0.25);
  const decay = state.enemy.ailments.find(ailment => ailment.kind === 'decay');
  assert.ok(decay, 'the equipped active skill applied its native damage-over-time effect');
  near(decay.remaining, baseline.nativeDotDuration * 1.19, 'applied DoT keeps the Malevolence-extended duration');

  const malevolence = POB_PERSISTENT_EFFECT_GEMS.find(gem => gem.id === 'pob-malevolence');
  assert.ok(malevolence.unsupportedMechanics.some(item => item.statId === 'active_skill_base_radius_+'),
    'aura coverage radius remains explicitly unsupported');
  assert.ok(malevolence.unsupportedMechanics.some(item => item.statId === 'base_deal_no_damage'),
    'the source no-hit marker remains explicitly unsupported');
});