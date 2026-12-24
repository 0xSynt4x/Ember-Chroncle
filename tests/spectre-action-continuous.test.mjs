import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {minionActionDotPayload, minionActionSourceStatsAtLevel} from '../src/data/minion-action-dots.mjs';
import {MINION_SCALING_CONSTANTS} from '../src/data/minion-action-data.mjs';
import {SPECTRE_CATALOG} from '../src/data/spectre-catalog.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';

const BOMB_SPECTRE_ID = 'Metadata/Monsters/Pyromaniac/PyromaniacPoison';
const PUNCTURE_SPECTRE_ID = 'Metadata/Monsters/Skeletons/SkeletonBowPuncture';
const BOMB_ACTION_ID = 'MonsterCausticBomb';
const PUNCTURE_ACTION_ID = 'MonsterPuncture';

function character(spectreId, seed) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  createGemInstance(state,'raise-spectre',{level:20});
  assert.ok(perform(state, 'skill', {skillId:'raise-spectre'}).ok);
  assert.ok(perform(state, 'ally', {id:'spectre', spectreId}).ok);
  state.running = true;
  state.autoFlask = false;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
  state.enemyTimer = 0;
  return state;
}

function profileAction(profileId, actionId) {
  const profile = SPECTRE_CATALOG.find(entry => entry.id === profileId);
  assert.ok(profile, `missing PoB spectre profile ${profileId}`);
  const action = profile.actions.find(entry => entry.id === actionId);
  assert.ok(action, `missing PoB spectre action ${actionId}`);
  return action;
}

function useOnlyAction(state, actionId, actorLevel) {
  const actorId = actionId === BOMB_ACTION_ID ? BOMB_SPECTRE_ID : PUNCTURE_SPECTRE_ID;
  let unit = state.allies.units.find(candidate => candidate.actor === actorId);
  for (let step = 0; !unit && step < 12; step++) {
    advanceGame(state, .25);
    unit = state.allies.units.find(candidate => candidate.actor === actorId);
  }
  assert.ok(unit, `missing active spectre for ${actionId}`);
  const action = unit.actionRules.find(candidate => candidate.id === actionId);
  assert.ok(action, `missing active action ${actionId}`);
  unit.actionRules = [action];
  unit.actionCycleIndex = 0;
  unit.actionReadyAt = {};
  unit.accuracy = 100;
  unit.timer = 0;
  unit.travel = 0;
  if (actorLevel) unit.actorLevel = actorLevel;
  state.enemy.ailments = [];
  state.enemy.dotDamage = 0;
  return unit;
}

test('Undying Alchemist Caustic Bomb applies its PoB chaos DoT and resumes after load', () => {
  const action = profileAction(BOMB_SPECTRE_ID, BOMB_ACTION_ID);
  assert.equal(action.sourceFile, 'spectre.lua');
  assert.equal(action.sourceStats.base_skill_effect_duration, 4000);
  assert.equal(action.sourceStats.base_trap_duration, 2500);
  assert.equal(action.sourceStats.base_chaos_damage_to_deal_per_minute, 16.666667039196);
  assert.equal(action.sourceStatsActorLevelScaled, false);
  assert.equal(action.sourceBaseEffectiveness, 2.2667000293732);
  assert.equal(action.sourceIncrementalEffectiveness, 0.038499999791384);
  assert.equal(action.cooldown, 4);
  assert.ok(action.runtimeLimitations.some(entry => entry.id === 'trap-timing'));
  assert.match(action.runtimeLimitations.find(entry => entry.id === 'persistent-damage').reason, /current enemy/);

  const unit = {actorLevel:70, damageScale:2};
  const payload = minionActionDotPayload(unit, action, {triggerBase:100});
  const sourceLevelScale = (MINION_SCALING_CONSTANTS.SkillDamageBaseEffectiveness +
    MINION_SCALING_CONSTANTS.SkillDamageIncrementalEffectiveness * (unit.actorLevel - 1)) *
    (1 + action.sourceIncrementalEffectiveness) ** (unit.actorLevel - 1);
  const scaledSourceStat = Math.round(action.sourceStats.base_chaos_damage_to_deal_per_minute *
    sourceLevelScale * action.sourceBaseEffectiveness);
  assert.equal(payload.kind, 'native-dot');
  assert.equal(payload.damageType, 'chaos');
  assert.equal(payload.duration, 4);
  assert.equal(payload.skipDirectHit, false);
  assert.equal(payload.rate, scaledSourceStat / sourceLevelScale / 60 * 44);

  const state = character(BOMB_SPECTRE_ID, 84801);
  useOnlyAction(state, BOMB_ACTION_ID);
  for (let elapsed = 0; elapsed < 30 && !state.enemy.ailments.some(ailment =>
    ailment.kind === 'native-dot' && ailment.damageType === 'chaos' && ailment.sourceActionId === BOMB_ACTION_ID); elapsed += .25) {
    advanceGame(state, .25);
  }
  assert.ok(state.enemy.ailments.some(ailment => ailment.kind === 'native-dot' && ailment.damageType === 'chaos' &&
    ailment.sourceActionId === BOMB_ACTION_ID && ailment.rate > 0));
  advanceGame(state, .5);
  const restored = deserializeGame(serializeGame(state));
  const savedDot = restored.enemy.ailments.find(ailment => ailment.sourceActionId === BOMB_ACTION_ID);
  assert.ok(savedDot);
  const dotDamageBefore = restored.enemy.dotDamage;
  advanceGame(restored, .5);
  assert.ok(restored.enemy.dotDamage > dotDamageBefore);
});

test('Puncture selects PoB bleed levels and applies the current actor-level more multiplier', () => {
  const action = profileAction(PUNCTURE_SPECTRE_ID, PUNCTURE_ACTION_ID);
  assert.equal(action.sourceFile, 'spectre.lua');
  assert.equal(action.sourceStats['bleed_on_hit_with_attacks_%'], 100);
  assert.equal(action.baseMultiplier, 1.2);
  assert.deepEqual(action.sourceLevelRows, [
    {level:1, levelRequirement:9, statValues:{'active_skill_bleeding_damage_+%_final':112}},
    {level:2, levelRequirement:30, statValues:{'active_skill_bleeding_damage_+%_final':155}},
    {level:3, levelRequirement:60, statValues:{'active_skill_bleeding_damage_+%_final':197}},
  ]);
  assert.equal(minionActionSourceStatsAtLevel(action, 20)['active_skill_bleeding_damage_+%_final'], 112);
  assert.equal(minionActionSourceStatsAtLevel(action, 30)['active_skill_bleeding_damage_+%_final'], 155);
  assert.equal(minionActionSourceStatsAtLevel(action, 70)['active_skill_bleeding_damage_+%_final'], 197);

  const runAtActorLevel = actorLevel => {
    const state = character(PUNCTURE_SPECTRE_ID, 84802);
    useOnlyAction(state, PUNCTURE_ACTION_ID, actorLevel);
    for (let elapsed = 0; elapsed < 30 && !state.enemy.ailments.some(ailment =>
      ailment.kind === 'bleed' && ailment.sourceActionId === PUNCTURE_ACTION_ID); elapsed += .25) {
      advanceGame(state, .25);
    }
    const bleed = state.enemy.ailments.find(ailment => ailment.kind === 'bleed' &&
      ailment.sourceActionId === PUNCTURE_ACTION_ID);
    assert.ok(bleed?.rate > 0, `Puncture should bleed at actor level ${actorLevel}`);
    assert.ok(bleed.remaining > 0 && bleed.remaining <= 5);
    return {state, bleed};
  };

  const low = runAtActorLevel(20);
  const high = runAtActorLevel(70);
  assert.ok(Math.abs(high.bleed.rate / low.bleed.rate - 2.97 / 2.12) < 1e-10);
  assert.match(action.runtimeLimitations.find(entry => entry.id === 'persistent-damage').reason, /current enemy/);

  const restored = deserializeGame(serializeGame(high.state));
  assert.ok(restored.enemy.ailments.some(ailment => ailment.kind === 'bleed' &&
    ailment.sourceActionId === PUNCTURE_ACTION_ID));
  const dotDamageBefore = restored.enemy.dotDamage;
  advanceGame(restored, .5);
  assert.ok(restored.enemy.dotDamage > dotDamageBefore);
});
