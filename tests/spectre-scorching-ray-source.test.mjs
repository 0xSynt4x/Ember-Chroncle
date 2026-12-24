import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {enemyDefense, outgoing} from '../src/combat/defense.mjs';
import {SPECTRE_CATALOG} from '../src/data/spectre-catalog.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';

const SPECTRE_ID = 'Metadata/Monsters/KaomWarrior/KaomWarrior7';
const ACTION_ID = 'KaomFireBeamTotemSpectre';

function profileAction() {
  const profile = SPECTRE_CATALOG.find(entry => entry.id === SPECTRE_ID);
  assert.ok(profile, 'missing Tukohama\'s Vanguard PoB profile');
  const action = profile.actions.find(entry => entry.id === ACTION_ID);
  assert.ok(action, 'missing Scorching Ray Totem action');
  return {profile, action};
}

function character(seed) {
  const state = createGame('scion', seed);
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

function useOnlyRay(state, action) {
  let unit = state.allies.units.find(candidate => candidate.actor === SPECTRE_ID);
  for (let step = 0; !unit && step < 24; step++) {
    advanceGame(state, .25);
    unit = state.allies.units.find(candidate => candidate.actor === SPECTRE_ID);
  }
  assert.ok(unit, 'missing active Tukohama\'s Vanguard');
  assert.ok(unit.actionRules.some(candidate => candidate.id === ACTION_ID));
  unit.actionRules = [action];
  unit.actionCycleIndex = 0;
  unit.actionReadyAt = {};
  unit.accuracy = 100;
  unit.timer = 0;
  unit.travel = 0;
  state.enemy.ailments = [];
  state.enemy.dotDamage = 0;
  return unit;
}

function waitForRayDot(state) {
  for (let step = 0; step < 80 && !state.enemy.ailments.some(effect =>
    effect.kind === 'native-dot' && effect.damageType === 'fire' && effect.sourceActionId === ACTION_ID); step++) {
    advanceGame(state, .25);
  }
  const dot = state.enemy.ailments.find(effect => effect.kind === 'native-dot' &&
    effect.damageType === 'fire' && effect.sourceActionId === ACTION_ID);
  assert.ok(dot?.rate > 0, 'missing Scorching Ray fire DoT');
  return dot;
}

test('Tukohama Scorching Ray imports its known stage formula and unresolved timing/Exposure limits', () => {
  const {profile, action} = profileAction();
  assert.equal(profile.name, "Tukohama's Vanguard");
  assert.equal(action.cooldown, 3);
  assert.equal(action.sourceStats.base_skill_effect_duration, 1500);
  assert.equal(action.sourceStats.base_totem_duration, 5000);
  assert.equal(action.sourceStats.base_fire_damage_to_deal_per_minute, 16.666667039196);
  assert.deepEqual(action.sourceChannelData, {
    castTimeSeconds:.5,
    maxStages:8,
    stageDamageMorePct:60,
    stageDamageMoreBasePct:-60,
    fireBeamAdditionalStackDamagePct:-40,
    fireExposure:{
      stat:'fire_beam_enemy_fire_resistance_%_per_stack',
      stackLimit:24,
      perStackPct:null,
    },
  });

  const stages = Array.from({length:action.sourceChannelData.maxStages}, (_, index) =>
    action.sourceChannelData.stageDamageMorePct * (index + 1) + action.sourceChannelData.stageDamageMoreBasePct);
  assert.equal(stages[0], 0);
  assert.equal(stages.at(-1), 420);
  assert.equal(action.runtimeLimitations.find(item => item.id === 'channel-timing') !== undefined, true);
  assert.match(action.runtimeLimitations.find(item => item.id === 'channel-timing').reason, /does not define a stage-growth interval/);
  assert.match(action.runtimeLimitations.find(item => item.id === 'channel-timing').reason, /without inferring stage accumulation or reset timing/);
  assert.match(action.runtimeLimitations.find(item => item.id === 'fire-exposure-value').reason, /no numeric per-stack value/);
});

test('Scorching Ray applies the source 1.5 second fire DoT and uses ordinary enemy fire resistance', () => {
  const {action} = profileAction();
  const state = character(52101);
  useOnlyRay(state, action);
  state.enemy.foe = {index:1,ticks:0,hits:0,phase:0,kind:'resist',shield:0,heal:0};
  const dot = waitForRayDot(state);
  assert.ok(dot.remaining > 0 && dot.remaining <= 1.5);
  assert.equal(dot.repeatPolicy, 'strongest');
  assert.equal(state.enemy.minionExposedUntil, undefined,
    'the unknown per-stage Fire Exposure value must not be replaced by generic minion Exposure');

  const stats = getStats(state);
  const defenses = enemyDefense(state, state.enemy, stats);
  assert.equal(defenses.resistance.fire, .2);
  const expected = outgoing(state, state.enemy, dot.rate * .25, null, dot.kind,
    stats, undefined, false, 0, dot.damageType);
  state.enemy.dotDamage = 0;
  advanceGame(state, .25);
  assert.ok(Math.abs(state.enemy.dotDamage - expected) < 1e-9,
    'the source fire DoT is mitigated by the target\'s known fire resistance');
});

test('the finite DoT stays on its target after the spectre leaves and clears when that target is replaced', () => {
  const {action} = profileAction();
  const state = character(52102);
  const unit = useOnlyRay(state, action);
  const dot = waitForRayDot(state);
  assert.equal(unit.scorchingRayStage, undefined,
    'the runtime does not fabricate a stage clock from castTime');
  advanceGame(state, .5);
  const currentRayDots = state.enemy.ailments.filter(effect => effect.sourceActionId === ACTION_ID);
  assert.ok(currentRayDots.length > 0);
  assert.ok(currentRayDots.every(effect => effect.rate === dot.rate),
    'without source-backed stage timing, the action keeps its imported base DoT rate');

  const oldTarget = state.enemy.startedAt;
  assert.ok(perform(state, 'skill', {skillId:'fireball'}).ok,
    'switching away from the spectre gem removes its automatically deployed source');
  assert.equal(state.allies.units.length, 0);
  const damageBefore = state.enemy.dotDamage;
  advanceGame(state, .25);
  assert.ok(state.enemy.dotDamage > damageBefore,
    'the enemy continues burning for the imported duration after the summon leaves');
  assert.ok(state.enemy.ailments.some(effect => effect.sourceActionId === ACTION_ID && effect.remaining > 0));

  state.enemy.hp = 0;
  advanceGame(state, .5);
  assert.ok(state.enemy);
  assert.notEqual(state.enemy.startedAt, oldTarget);
  assert.equal(state.enemy.ailments.some(effect => effect.sourceActionId === ACTION_ID), false,
    'target-local DoT state is discarded with the defeated enemy');
  assert.equal(dot.sourceActionId, ACTION_ID);
});

test('Scorching Ray DoT and action state resume through save restore and offline continuation', () => {
  const {action} = profileAction();
  const state = character(52103);
  useOnlyRay(state, action);
  waitForRayDot(state);

  const snapshot = serializeGame(state);
  const online = deserializeGame(snapshot);
  const offline = deserializeGame(snapshot);
  const before = offline.enemy.dotDamage;
  const report = claimOffline(offline, 2);
  advanceGame(online, 2);

  assert.equal(report.seconds, 2);
  assert.ok(offline.enemy.dotDamage > before);
  assert.equal(offline.elapsed, online.elapsed);
  assert.equal(offline.enemy.dotDamage, online.enemy.dotDamage);
  assert.deepEqual(offline.enemy.ailments, online.enemy.ailments);
  assert.deepEqual(offline.allies.units[0].actionReadyAt, online.allies.units[0].actionReadyAt);
});
