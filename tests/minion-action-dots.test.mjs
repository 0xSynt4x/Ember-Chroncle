import assert from 'node:assert/strict';
import test from 'node:test';
import {MINION_ACTION_DATA, MINION_SCALING_CONSTANTS} from '../src/data/minion-action-data.mjs';
import {MINION_ACTION_DOT_SOURCES, minionActionDotPayload, minionActionDotPayloads} from '../src/data/minion-action-dots.mjs';

function actionFromSource(id, flags = {}) {
  const source = MINION_ACTION_DATA[id];
  assert.ok(source, `missing PoB action ${id}`);
  return {
    ...source, ...flags,
    sourceStats:{...source.constantStats, ...source.levelRows[0].statValues},
  };
}

const unit = {damageScale:2};
const stats = {triggerBase:100};

test('Chaos Golem Sandstorm reads PoB per-minute chaos damage and duration', () => {
  const ordinary = minionActionDotPayload(unit,
    actionFromSource('SandstormChaosElementalSummoned', {damageOverTime:true}), stats);
  const empowered = minionActionDotPayload(unit,
    actionFromSource('SandstormChaosElementalSummonedEmpowered', {damageOverTime:true}), stats);

  assert.deepEqual(ordinary, {
    kind:'native-dot', damageType:'chaos', damageParts:{chaos:1},
    rate:16.666667039196 / MINION_SCALING_CONSTANTS.SkillDamageBaseEffectiveness / 60 * 100 * 0.22 * 2, duration:5,
    repeatPolicy:'strongest', sourceActionId:'SandstormChaosElementalSummoned', skipDirectHit:true,
  });
  assert.equal(empowered.kind, 'native-dot');
  assert.equal(empowered.duration, 8);
  assert.equal(empowered.sourceActionId, 'SandstormChaosElementalSummonedEmpowered');
});

test('Flame Golem Meteor exposes a typed fire ground DoT', () => {
  const action = actionFromSource('FireElementalMeteorSummoned', {leavesBurningGround:true});
  const payload = minionActionDotPayload(unit, action, stats);

  assert.equal(payload.kind, 'native-dot');
  assert.equal(payload.damageType, 'fire');
  assert.deepEqual(payload.damageParts, {fire:1});
  assert.ok(Math.abs(payload.rate - 100 * 0.22 * 2 * 21.666666356226 / MINION_SCALING_CONSTANTS.SkillDamageBaseEffectiveness / 60) < 1e-12);
  assert.equal(payload.duration, 5);
  assert.equal(payload.repeatPolicy, 'strongest');
  assert.equal(payload.skipDirectHit, false);
});

test('unsupported actions and malformed DoT rows do not create damage payloads', () => {
  assert.equal(minionActionDotPayload(unit, {id:'Melee', sourceStats:{}}, stats), null);
  assert.equal(minionActionDotPayload(unit, {id:'MissingRow', damageOverTime:true, sourceStats:{
    base_chaos_damage_to_deal_per_minute:20, base_skill_effect_duration:0,
  }}, stats), null);
});

test('native PoB fields retain each of the five damage types in the payload', () => {
  assert.deepEqual(new Set(MINION_ACTION_DOT_SOURCES.map(source => source.damageType)),
    new Set(['physical','fire','cold','lightning','chaos']));
  const action = {id:'MixedNativeGround', skipDirectHit:true, sourceStats:{
    base_skill_effect_duration:3000,
    base_physical_damage_to_deal_per_minute:10,
    base_fire_damage_to_deal_per_minute:20,
    base_cold_damage_to_deal_per_minute:30,
    base_lightning_damage_to_deal_per_minute:40,
    base_chaos_damage_to_deal_per_minute:50,
  }};
  const payloads = minionActionDotPayloads(unit, action, stats);
  assert.deepEqual(payloads.map(payload => payload.damageType), ['physical','fire','cold','lightning','chaos']);
  assert.ok(payloads.every(payload => payload.kind === 'native-dot' && payload.duration === 3 &&
    payload.repeatPolicy === 'strongest' && payload.skipDirectHit));
  assert.deepEqual(payloads.map(payload => Object.keys(payload.damageParts)),
    [['physical'],['fire'],['cold'],['lightning'],['chaos']]);
  assert.deepEqual(payloads.map(payload => payload.rate), [10,20,30,40,50].map(value =>
    value / MINION_SCALING_CONSTANTS.SkillDamageBaseEffectiveness / 60 * 44));
});

test('native source level rows scale both the type rate and imported duration', () => {
  const action = {id:'LevelledColdGround', sourceStatsActorLevelScaled:false, sourceBaseEffectiveness:1,
    sourceStats:{base_skill_effect_duration:4000,base_cold_damage_to_deal_per_minute:10},
    sourceLevelRows:[
      {level:1,levelRequirement:1,statValues:{base_skill_effect_duration:4000,base_cold_damage_to_deal_per_minute:10}},
      {level:2,levelRequirement:60,statValues:{base_skill_effect_duration:7000,base_cold_damage_to_deal_per_minute:25}},
    ]};
  const low = minionActionDotPayload({...unit,actorLevel:20},action,stats);
  const high = minionActionDotPayload({...unit,actorLevel:70},action,{...stats,minionActionSupport:{duration:.75}});
  assert.equal(low.damageType,'cold');
  assert.equal(low.duration,4);
  assert.equal(high.damageType,'cold');
  assert.equal(high.duration,5.25);
  assert.ok(Math.abs(high.rate / low.rate - 2.5) < .02);
});
