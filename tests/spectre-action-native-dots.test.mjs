import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {SPECTRE_CATALOG} from '../src/data/spectre-catalog.mjs';
import {enemyDefense,outgoing} from '../src/combat/defense.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {linkSupports} from './support-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';

const COLD_SPECTRE = 'Metadata/Monsters/Bandit/DockworkerChampion_';
const PHYSICAL_SPECTRE = 'Metadata/Monsters/LeagueSynthesis/SynthesisSoulstealer4Spectre';

function profileAction(spectreId, actionId) {
  const profile = SPECTRE_CATALOG.find(entry => entry.id === spectreId);
  assert.ok(profile, `missing PoB spectre profile ${spectreId}`);
  const action = profile.actions.find(entry => entry.id === actionId);
  assert.ok(action, `missing PoB action ${actionId}`);
  return action;
}

function character(spectreId, seed, supports = []) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  createGemInstance(state,'raise-spectre',{level:20});
  if (supports.length) {
    for (const id of supports) createGemInstance(state,id,{level:20});
  }
  assert.ok(perform(state, 'skill', {skillId:'raise-spectre'}).ok);
  if (supports.length) linkSupports(state, supports);
  assert.ok(perform(state, 'ally', {id:'spectre', spectreId}).ok);
  state.running = true;
  state.autoFlask = false;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e9,maxHp:1e9,damage:0,interval:10});
  state.enemyTimer = 0;
  return state;
}

function useOnlyAction(state, spectreId, actionId) {
  let unit = state.allies.units.find(candidate => candidate.actor === spectreId);
  for (let step = 0; !unit && step < 16; step++) {
    advanceGame(state, .25);
    unit = state.allies.units.find(candidate => candidate.actor === spectreId);
  }
  assert.ok(unit, `missing active spectre ${spectreId}`);
  const action = unit.actionRules.find(candidate => candidate.id === actionId);
  assert.ok(action, `missing active action ${actionId}`);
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
  return unit;
}

function waitForDot(state, actionId, damageType) {
  for (let step = 0; step < 80 && !state.enemy.ailments.some(effect =>
    effect.kind === 'native-dot' && effect.damageType === damageType && effect.sourceActionId === actionId); step++) {
    advanceGame(state, .25);
  }
  const dot = state.enemy.ailments.find(effect => effect.kind === 'native-dot' &&
    effect.damageType === damageType && effect.sourceActionId === actionId);
  assert.ok(dot?.rate > 0, `missing ${damageType} DoT from ${actionId}`);
  return dot;
}

test('Dockworker Slam applies its native cold DoT and direct hit in the same action', () => {
  const action = profileAction(COLD_SPECTRE, 'GroundEffectsSlamDockworkerChampion');
  const state = character(COLD_SPECTRE, 91001);
  useOnlyAction(state, COLD_SPECTRE, action.id);
  const dot = waitForDot(state, action.id, 'cold');
  advanceGame(state, .25);

  assert.equal(dot.kind, 'native-dot');
  assert.equal(dot.remaining, 3.5);
  assert.ok(state.allies.hits > 0, 'the melee portion remains active');
  assert.ok(state.allies.damage > 0, 'the same action still resolves its direct hit');
  assert.ok(state.enemy.dotDamage > 0, 'the cold per-minute field ticks as cold damage');
  assert.equal(state.enemy.ailments.some(effect => ['ignite','bleed','poison'].includes(effect.kind)), false);

  const restored = deserializeGame(serializeGame(state));
  const damageBefore = restored.enemy.dotDamage;
  advanceGame(restored, .25);
  assert.ok(restored.enemy.dotDamage > damageBefore, 'cold DoT ticking continues after load');
});

test('Quicksand applies typed physical DoT without inventing a direct hit and resumes after loading', () => {
  const action = profileAction(PHYSICAL_SPECTRE, 'SynthesisSoulstealerQuicksand');
  const state = character(PHYSICAL_SPECTRE, 91002);
  useOnlyAction(state, PHYSICAL_SPECTRE, action.id);
  const dot = waitForDot(state, action.id, 'physical');
  assert.equal(dot.kind, 'native-dot');
  assert.ok(dot.remaining > 5.5 && dot.remaining <= 6);
  assert.equal(state.allies.hits, 0);
  assert.equal(state.allies.damage, 0);

  const restored = deserializeGame(serializeGame(state));
  const savedDot = restored.enemy.ailments.find(effect => effect.kind === 'native-dot' &&
    effect.damageType === 'physical' && effect.sourceActionId === action.id);
  assert.ok(savedDot);
  assert.equal(savedDot.remaining, dot.remaining);
  const damageBefore = restored.enemy.dotDamage;
  advanceGame(restored, .25);
  assert.ok(restored.enemy.dotDamage > damageBefore, 'physical mitigation and ticking continue after load');
});

test('native DoTs use their own resistance and physical-reduction channels', () => {
  const run = (spectreId, actionId, damageType, foeKind, zoneId=0) => {
    const state = character(spectreId, damageType === 'cold' ? 91003 : 91004);
    state.zoneId = zoneId;
    useOnlyAction(state, spectreId, actionId);
    const dot = waitForDot(state, actionId, damageType);
    state.enemy.dotDamage = 0;
    if (foeKind) state.enemy.foe = {index:1,ticks:0,hits:0,phase:0,kind:foeKind,shield:0,heal:0};
    const defenses = enemyDefense(state,state.enemy,getStats(state));
    const expected = outgoing(state,state.enemy,dot.rate*.25,null,dot.kind,getStats(state),undefined,false,0,dot.damageType);
    advanceGame(state, .25);
    return {rate:dot.rate,dealt:state.enemy.dotDamage,defenses,expected};
  };
  const cold = run(COLD_SPECTRE, 'GroundEffectsSlamDockworkerChampion', 'cold', undefined, 1);
  const resistantCold = run(COLD_SPECTRE, 'GroundEffectsSlamDockworkerChampion', 'cold', 'resist', 1);
  const physical = run(PHYSICAL_SPECTRE, 'SynthesisSoulstealerQuicksand', 'physical', undefined, 5);
  const armoredPhysical = run(PHYSICAL_SPECTRE, 'SynthesisSoulstealerQuicksand', 'physical', 'armor', 5);
  for (const result of [cold,resistantCold,physical,armoredPhysical]) {
    assert.ok(Math.abs(result.dealt-result.expected) < 1e-9,
      `${result.expected} expected typed DoT damage, received ${result.dealt}`);
  }
  assert.ok(cold.defenses.resistance.cold !== cold.defenses.resistance.chaos,
    'cold resistance differs from chaos resistance in the test encounter');
  assert.ok(resistantCold.defenses.resistance.cold > cold.defenses.resistance.cold);
  assert.ok(physical.defenses.physicalReduction > 0);
  assert.ok(armoredPhysical.defenses.physicalReduction > physical.defenses.physicalReduction);
});

test('Swift Affliction modifies cold and physical native DoT rates and durations', () => {
  const cases = [
    [COLD_SPECTRE,'GroundEffectsSlamDockworkerChampion','cold',91005],
    [PHYSICAL_SPECTRE,'SynthesisSoulstealerQuicksand','physical',91006],
  ];
  for (const [spectreId,actionId,damageType,seed] of cases) {
    const base = character(spectreId, seed);
    const supported = character(spectreId, seed, ['swift-affliction']);
    useOnlyAction(base, spectreId, actionId);
    useOnlyAction(supported, spectreId, actionId);
    const plainDot = waitForDot(base, actionId, damageType);
    const swiftDot = waitForDot(supported, actionId, damageType);
    assert.ok(Math.abs((swiftDot.remaining + .25) / (plainDot.remaining + .25) - .75) < 1e-9,
      `${damageType} duration receives Swift Affliction's 25% reduction`);
    assert.ok(Math.abs(swiftDot.rate / plainDot.rate - 1.39) < 1e-9,
      `${damageType} rate receives Swift Affliction's More modifier once`);
    assert.equal(supported.enemy.ailments.some(effect => ['ignite','bleed','poison'].includes(effect.kind)), false);
  }
});

test('Elemental Army scales a cold native DoT exactly once', () => {
  const actionId = 'GroundEffectsSlamDockworkerChampion';
  const plain = character(COLD_SPECTRE, 91007);
  const supported = character(COLD_SPECTRE, 91007, ['elemental-army']);
  useOnlyAction(plain, COLD_SPECTRE, actionId);
  useOnlyAction(supported, COLD_SPECTRE, actionId);
  const baseDot = waitForDot(plain, actionId, 'cold');
  const armyDot = waitForDot(supported, actionId, 'cold');
  const armyMore = getStats(supported).minionSupport.elementalDamageMore;
  assert.ok(armyMore > 1);
  assert.ok(Math.abs(armyDot.rate / baseDot.rate - armyMore) < 1e-9,
    'Elemental Army is applied in minion support scaling once, after raw PoB normalization');
});
