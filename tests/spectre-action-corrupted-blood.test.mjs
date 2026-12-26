import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame,claimOffline,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {minionActionCorruptedBloodPayload,applyMinionCorruptedBlood} from '../src/data/minion-action-corrupted-blood.mjs';
import {SPECTRE_CATALOG} from '../src/data/spectre-catalog.mjs';
import {enemyDefense,outgoing} from '../src/combat/defense.mjs';
import {mitigateDamage} from '../src/combat/mitigation.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {linkSupports} from './support-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';

const ACTIONS = [
  {
    id:'AzmeriCycloneDemonCleave', actor:'Metadata/Monsters/LeagueAzmeri/SpecialCorpses/CycloneDemonLow',
    damagePct:100, stacks:2,
  },
  {
    id:'AzmeriDemonTeethShot', actor:'Metadata/Monsters/LeagueAzmeri/SpecialCorpses/DemonBossLow',
    damagePct:80, stacks:1,
  },
  {
    id:'GAAzmeriDemonLeapSlamDamage', actor:'Metadata/Monsters/LeagueAzmeri/SpecialCorpses/DemonBossLow',
    damagePct:80, stacks:3,
  },
  {
    id:'GAAzmeriDemonMeleeMiniSlam1', actor:'Metadata/Monsters/LeagueAzmeri/SpecialCorpses/DemonBossLow',
    damagePct:100, stacks:1,
  },
];

function actionFor(actionId) {
  const profile = SPECTRE_CATALOG.find(entry => entry.id === ACTIONS.find(item => item.id === actionId)?.actor);
  assert.ok(profile, 'missing PoB spectre profile for ' + actionId);
  const action = profile.actions.find(entry => entry.id === actionId);
  assert.ok(action, 'missing PoB spectre action ' + actionId);
  return action;
}

function character(actor, seed, supports = []) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  createGemInstance(state,'raise-spectre',{level:20});
  if (supports.length) {
    for (const id of supports) createGemInstance(state,id,{level:20});
  }
  assert.ok(perform(state, 'skill', {skillId:'raise-spectre'}).ok);
  if (supports.length) linkSupports(state, supports);
  assert.ok(perform(state, 'ally', {id:'spectre',spectreId:actor}).ok);
  state.running = true;
  state.autoFlask = false;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e9,maxHp:1e9,damage:0,interval:10});
  state.enemyTimer = 0;
  return state;
}

function useOnlyAction(state, actor, actionId) {
  let unit = state.allies.units.find(candidate => candidate.actor === actor);
  for (let step = 0; !unit && step < 16; step++) {
    advanceGame(state, .25);
    unit = state.allies.units.find(candidate => candidate.actor === actor);
  }
  assert.ok(unit, 'missing active spectre ' + actor);
  const action = unit.actionRules.find(candidate => candidate.id === actionId);
  assert.ok(action, 'missing active action ' + actionId);
  unit.actionRules = [action];
  unit.actionCycleIndex = 0;
  unit.actionReadyAt = {};
  unit.accuracy = 100;
  unit.timer = 0;
  unit.travel = 0;
  state.enemy.ailments = [];
  state.enemy.dotDamage = 0;
  state.allies.damage = 0;
  state.allies.hits = 0;
  return {unit,action};
}

function hitOnce(state) {
  const hitsBefore = state.allies.hits;
  for (let step = 0; step < 80 && state.allies.hits === hitsBefore; step++) advanceGame(state, .25);
  assert.ok(state.allies.hits > hitsBefore, 'the selected spectre action should hit');
  return state.enemy.ailments.filter(effect => effect.kind === 'corrupted-blood');
}

test('PoB Corrupted Blood values produce the expected per-stack physical DoT for all four actions', () => {
  for (const expected of ACTIONS) {
    const action = actionFor(expected.id);
    assert.equal(action.sourceStats['corrupted_blood_on_hit_%_average_damage_to_deal_per_minute_per_stack'], expected.damagePct);
    assert.equal(action.sourceStats.corrupted_blood_on_hit_duration, 4000);
    assert.equal(action.sourceStats.corrupted_blood_on_hit_num_stacks, expected.stacks);
    assert.ok(!action.runtimeLimitations?.some(item => item.id === 'corrupted-blood'));

    const payload = minionActionCorruptedBloodPayload(
      {actorLevel:70}, action, {minionActionSupport:{}}, 120,
    );
    assert.equal(payload.kind, 'corrupted-blood');
    assert.equal(payload.damageType, 'physical');
    assert.equal(payload.rate, 120 * expected.damagePct / 100 / 60);
    assert.equal(payload.duration, 4);
    assert.equal(payload.stacks, expected.stacks);

    const state = character(expected.actor, 83001 + ACTIONS.indexOf(expected));
    const {unit} = useOnlyAction(state, expected.actor, expected.id);
    const applied = hitOnce(state);
    assert.equal(applied.length, expected.stacks, expected.id);
    assert.ok(applied.every(effect => effect.sourceActionId === expected.id &&
      effect.damageType === 'physical' && effect.rate > 0 && effect.remaining > 3.5 && effect.remaining <= 4));
    assert.ok(unit.id > 0);
  }
});

test('PoB area flags retain single-target runtime limitations for Azmeri slam actions', () => {
  for (const actionId of ['GAAzmeriDemonLeapSlamDamage','GAAzmeriDemonMeleeMiniSlam1']) {
    const action = actionFor(actionId);
    assert.ok(action.sourceFlags.includes('area'), actionId + ' should import its PoB area flag');
    assert.ok(action.runtimeLimitations.some(item => item.id === 'area-targeting'),
      actionId + ' only applies its area hit to the current enemy');
  }
});

test('a missed attack adds no Corrupted Blood stacks', () => {
  const expected = ACTIONS[2];
  const state = character(expected.actor, 83010);
  const {unit} = useOnlyAction(state, expected.actor, expected.id);
  unit.accuracy = .01;
  let seed = 1;
  for (; seed < 100000; seed++) {
    let next = seed | 0;
    next ^= next << 13;
    next ^= next >>> 17;
    next ^= next << 5;
    if ((next >>> 0) / 4294967296 > .5) break;
  }
  state.seed = seed;
  assert.equal(hitOnce(state).length, 0);
});

test('each new Corrupted Blood application refreshes existing stacks and damage uses at most ten stacks', () => {
  const target = {ailments:[]};
  const application = (rate, stacks, sourceActionId, sourceUnitId, duration=4) =>
    applyMinionCorruptedBlood(target, {
      kind:'corrupted-blood',damageType:'physical',rate,duration,stacks,sourceActionId,
    }, sourceUnitId);

  application(2, 2, 'AzmeriCycloneDemonCleave', 1);
  assert.equal(target.ailments.length, 2);
  target.ailments.forEach(effect => { effect.remaining = .5; });
  application(1, 3, 'GAAzmeriDemonMeleeMiniSlam1', 2);
  assert.equal(target.ailments.length, 5);
  assert.ok(target.ailments.every(effect => effect.remaining === 4), 'all active stacks refresh together');

  target.ailments.forEach(effect => { effect.remaining = .25; });
  application(3, 6, 'GAAzmeriDemonLeapSlamDamage', 3);
  assert.equal(target.ailments.length, 10);
  assert.deepEqual(target.ailments.map(effect => effect.rate).sort((a,b) => a-b),
    [1,1,2,2,3,3,3,3,3,3]);
  assert.ok(target.ailments.every(effect => effect.remaining === 4));

  target.ailments.forEach(effect => { effect.remaining = .1; });
  application(.5, 2, 'AzmeriDemonTeethShot', 4);
  assert.equal(target.ailments.length, 10);
  assert.ok(target.ailments.every(effect => effect.remaining === 4));
  assert.equal(target.ailments.some(effect => effect.rate === .5), false,
    'only the ten highest-damage stacks contribute');
});

test('Corrupted Blood uses physical DoT mitigation, survives save restore, and continues offline', () => {
  const expected = ACTIONS[2];
  const state = character(expected.actor, 83011);
  const {unit} = useOnlyAction(state, expected.actor, expected.id);
  const stacks = hitOnce(state);
  assert.equal(stacks.length, expected.stacks);
  state.enemy.ailments = state.enemy.ailments.filter(effect => effect.kind === 'corrupted-blood');
  unit.actionReadyAt[expected.id] = state.elapsed + 10;

  state.zoneId = 5;
  state.highestZone = 5;
  state.enemy.monsterMods = ['steel-infused'];
  const defenses = enemyDefense(state,state.enemy,getStats(state));
  assert.equal(defenses.physicalReduction, .25);
  const rate = stacks.reduce((sum,effect) => sum + effect.rate, 0);
  const expectedTick = outgoing(state,state.enemy,rate*.25,null,'corrupted-blood',getStats(state),undefined,false,0,'physical');
  state.enemy.dotDamage = 0;
  advanceGame(state,.25);
  assert.ok(Math.abs(state.enemy.dotDamage-expectedTick)<1e-9,
    'Corrupted Blood is mitigated through the physical damage-over-time channel');
  const restored = deserializeGame(serializeGame(state));
  const savedStacks = restored.enemy.ailments.filter(effect => effect.kind === 'corrupted-blood');
  assert.equal(savedStacks.length, expected.stacks);
  assert.ok(savedStacks.every(effect => effect.sourceActionId === expected.id && effect.sourceUnitId === unit.id));
  const savedRemaining = savedStacks[0].remaining;
  const dotBeforeOffline = restored.enemy.dotDamage;
  const result = claimOffline(restored,.5);
  assert.equal(result.seconds,.5);
  assert.ok(restored.enemy.dotDamage > dotBeforeOffline);
  assert.ok(restored.enemy.ailments.filter(effect => effect.kind === 'corrupted-blood')
    .every(effect => effect.remaining < savedRemaining));
});

test('physical damage reduction mitigates Corrupted Blood DoT while armour only mitigates hits', () => {
  const damageParts = {physical:100};
  const armourOnly = mitigateDamage({
    damageParts,
    defenses:{armor:100000,armorLevel:70},
    mode:'dot',
  });
  const armourAndReduction = mitigateDamage({
    damageParts,
    defenses:{armor:100000,armorLevel:70,physicalReduction:.25},
    mode:'dot',
  });
  const armouredHit = mitigateDamage({
    damageParts,
    defenses:{armor:100000,armorLevel:70},
    mode:'direct',
  });

  assert.equal(armourOnly.total,100,'armour does not reduce physical damage over time');
  assert.equal(armourAndReduction.total,75,'additional physical damage reduction affects Corrupted Blood');
  assert.ok(armouredHit.total < 100,'armour still reduces direct physical hits');
});

test('Swift Affliction support modifies Corrupted Blood damage and duration once', () => {
  const expected = ACTIONS[2];
  assert.ok(actionFor(expected.id).skillTypes.includes('Attack'),
    'PoB lists Attack as a required skill type for Swift Affliction');
  const run = (supports,seed) => {
    const state = character(expected.actor,seed,supports);
    const {unit} = useOnlyAction(state,expected.actor,expected.id);
    const stacks = hitOnce(state);
    unit.travel = 100;
    return stacks[0];
  };
  const plain = run([],83012);
  const swift = run(['swift-affliction'],83012);
  assert.ok(Math.abs(swift.rate/plain.rate-1.39)<1e-9);
  assert.ok(Math.abs((swift.remaining+.25)/(plain.remaining+.25)-.75)<1e-9);
});

test('a lethal Corrupted Blood stack keeps its spectre source as the kill credit', () => {
  const expected = ACTIONS[0];
  const state = character(expected.actor,83013);
  const {unit} = useOnlyAction(state,expected.actor,expected.id);
  const stacks = hitOnce(state);
  const sourceUnitId = unit.id;
  unit.travel = 100;
  state.stunTimer = 100;
  state.enemy.hp = stacks.reduce((sum,effect) => sum + effect.rate,0) * .25 * .5;

  const lethalTarget = state.enemy;
  advanceGame(state,.25);
  assert.equal(state.kills,1);
  assert.equal(lethalTarget.killCredit,sourceUnitId);
  assert.ok(lethalTarget.dotDamage > 0);
});
