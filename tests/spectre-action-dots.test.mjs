import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {minionActionDotPayload} from '../src/data/minion-action-dots.mjs';
import {MINION_SCALING_CONSTANTS} from '../src/data/minion-action-data.mjs';
import {SPECTRE_CATALOG} from '../src/data/spectre-catalog.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';

const SPECTRE_ID = 'Metadata/Monsters/Bandits/BanditBowPoisonArrow';
const ACTION_ID = 'MonsterCausticArrowAtAnimationSpeed';

function character() {
  const state = createGame('scion', 78411);
  state.level = 100;
  equipGemAttributes(state);
  createGemInstance(state,'raise-spectre',{level:20});
  assert.ok(perform(state, 'skill', {skillId:'raise-spectre'}).ok);
  assert.ok(perform(state, 'ally', {id:'spectre', spectreId:SPECTRE_ID}).ok);
  state.running = true;
  state.autoFlask = false;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
  state.enemyTimer = 0;
  return state;
}

test('PoB Caustic Arrow source stats produce a level-scaled spectre chaos DoT', () => {
  const profile = SPECTRE_CATALOG.find(entry => entry.id === SPECTRE_ID);
  const action = profile.actions.find(entry => entry.id === ACTION_ID);
  assert.ok(action);
  assert.deepEqual(action.sourceStats, {
    base_skill_effect_duration:2250,
    'physical_damage_%_to_add_as_chaos':34,
    'monster_penalty_against_minions_damage_+%_final_vs_player_minions':-25,
    ground_caustic_art_variation:2,
    'active_skill_area_of_effect_radius_+%_final':-15,
    base_chaos_damage_to_deal_per_minute:25.000000558794,
    projectile_damage_modifiers_apply_to_skill_dot:1,
  });
  assert.equal(action.damageOverTime, true);
  assert.equal(action.skipDirectHit, false);
  assert.equal(action.sourceBaseEffectiveness, 1.0666999816895);
  assert.equal(action.sourceIncrementalEffectiveness, 0.03999999910593);

  const unit = {actorLevel:70, damageScale:2};
  const payload = minionActionDotPayload(unit, action, {triggerBase:100});
  assert.equal(payload.kind, 'native-dot');
  assert.equal(payload.damageType, 'chaos');
  assert.equal(payload.duration, 2.25);
  assert.equal(payload.skipDirectHit, false);

  const expectedRate = actorLevel => {
    const levelScale = (MINION_SCALING_CONSTANTS.SkillDamageBaseEffectiveness +
      MINION_SCALING_CONSTANTS.SkillDamageIncrementalEffectiveness * (actorLevel - 1)) *
      (1 + action.sourceIncrementalEffectiveness) ** (actorLevel - 1);
    const sourceStat = Math.round(action.sourceStats.base_chaos_damage_to_deal_per_minute *
      levelScale * action.sourceBaseEffectiveness);
    return sourceStat / levelScale / 60 * (100 * .22 * unit.damageScale);
  };
  assert.equal(payload.rate, expectedRate(70));
  const levelOnePayload = minionActionDotPayload({...unit, actorLevel:1}, action, {triggerBase:100});
  assert.equal(levelOnePayload.rate, expectedRate(1));
  const actorLevel = 70;
  const sourceLevelScale = (MINION_SCALING_CONSTANTS.SkillDamageBaseEffectiveness +
    MINION_SCALING_CONSTANTS.SkillDamageIncrementalEffectiveness * (actorLevel - 1)) *
    (1 + action.sourceIncrementalEffectiveness) ** (actorLevel - 1);
  const roundingBound = .5 / sourceLevelScale / 60 * (100 * .22 * unit.damageScale);
  const unroundedRate = action.sourceStats.base_chaos_damage_to_deal_per_minute *
    action.sourceBaseEffectiveness / 60 * (100 * .22 * unit.damageScale);
  assert.ok(Math.abs(payload.rate - unroundedRate) <= roundingBound,
    'PoB actor-level effectiveness is normalized once, and the local minion damage baseline and source skill effectiveness each apply once');
});

test("Alira's Deadeye applies and resumes its Caustic Arrow DoT after save restore", () => {
  const state = character();
  advanceGame(state, 20);
  assert.ok(state.allies.hits > 0);
  assert.ok(state.enemy.ailments.some(ailment => ailment.kind === 'native-dot' && ailment.sourceActionId === ACTION_ID &&
    ailment.damageType === 'chaos' && ailment.rate > 0));
  assert.ok(state.enemy.dotDamage > 0);
  state.enemyTimer = 0;

  const restored = deserializeGame(serializeGame(state));
  const sourceAilment = restored.enemy.ailments.find(ailment => ailment.kind === 'native-dot' && ailment.sourceActionId === ACTION_ID);
  assert.ok(sourceAilment);
  const dotDamageBefore = restored.enemy.dotDamage;
  advanceGame(restored, .5);
  assert.ok(restored.enemy.dotDamage > dotDamageBefore);
});
