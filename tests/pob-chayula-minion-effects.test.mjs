import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {AILMENT_RULES} from '../src/combat/ailment-rules.mjs';
import {applyMinionWither, ageImpaleWither, witherPower} from '../src/skills/marks.mjs';
import {applyPobUnique} from '../src/items/pob-uniques.mjs';
import {POB_UNIQUES} from '../src/data/pob-unique-data.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {tickAllies} from '../src/combat/allies.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

const SWORD_NAMES = ['Severed in Sleep', 'United in Dream'];
const near = (actual, expected, message = '') => assert.ok(Math.abs(actual - expected) < 1e-8, `${message ? message + ': ' : ''}${actual} != ${expected}`);
const byName = name => {
  const definition = POB_UNIQUES.find(item => item.english === name);
  assert.ok(definition, `missing ${name}`);
  return definition;
};

function equipUnique(state, name) {
  const definition = byName(name);
  const item = generateItem(state, definition.dropLevel, 'unique', definition.slot, definition.weaponType, definition.id);
  applyPobUnique(item, definition.id, () => .5);
  state.inventory.push(item);
  const result = perform(state, 'equip', {id:item.id, slot:'weapon'});
  assert.ok(result.ok, result.message);
  return item;
}

function socketActiveGem(state, skillId, supportIds = []) {
  const weapon = state.equipment.weapon;
  weapon.sockets = socketLayoutWithMainLink(Array(supportIds.length + 1).fill('白'));
  const instance = createGemInstance(state, skillId, {level:20});
  const socketed = perform(state, 'gem-socket', {slot:'weapon', index:0, id:instance.id});
  assert.ok(socketed.ok, socketed.message);
  for (const [offset, supportId] of supportIds.entries()) {
    const support = createGemInstance(state, supportId, {level:20});
    const linked = perform(state, 'gem-socket', {slot:'weapon', index:offset + 1, id:support.id});
    assert.ok(linked.ok, linked.message);
  }
  const runtime = gemRuntimeFor(state, instance.id);
  runtime.actionTimer = 100;
  runtime.cooldownRemaining = 0;
  return instance;
}

function build(name = 'United in Dream', skillId = 'summon-zombie', seed = 76129, supportIds = []) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  equipUnique(state, name);
  const skill = SKILLS.find(item => item.id === skillId);
  assert.ok(skill);
  if (!skill.weapons.includes(state.equipment.weapon?.weaponType)) {
    const weapon = generateItem(state, 1, 'normal', 'weapon', skill.weapons[0]);
    state.inventory.push(weapon);
    const equipped = perform(state, 'equip', {id:weapon.id, slot:'weapon'});
    assert.ok(equipped.ok, equipped.message);
  }
  socketActiveGem(state, skillId, supportIds);
  state.autoFlask = false;
  return state;
}

function startEncounter(state, unitCount = 1) {
  state.running = true;
  for (let frame = 0; frame < 2400; frame++) {
    advanceGame(state, .25);
    if (!state.enemy) continue;
    Object.assign(state.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
    if (state.allies.units.length >= unitCount) return state;
  }
  assert.fail(`encounter did not produce ${unitCount} minion unit(s)`);
}

function hitProcSample(state, kind, target = 80) {
  let hits = 0, procs = 0, zeroPoisonHits = 0, doublePoisonHits = 0;
  for (let frame = 0; frame < 12000 && hits < target; frame++) {
    state.enemy.hp = state.enemy.maxHp = 1e9;
    state.enemy.ailments = state.enemy.ailments.filter(ailment => ailment.kind !== 'poison');
    delete state.enemy.minionWither;
    const previous = state.allies.hits;
    advanceGame(state, .25);
    const dealtHits = state.allies.hits - previous;
    if (dealtHits <= 0) continue;
    hits += dealtHits;
    const applied = kind === 'poison'
      ? state.enemy.ailments.filter(ailment => ailment.kind === 'poison').length
      : state.enemy.minionWither?.stacks || 0;
    procs += applied;
    if(kind==='poison'&&dealtHits===1){
      if(applied===0)zeroPoisonHits++;
      if(applied>=2)doublePoisonHits++;
    }
  }
  assert.ok(hits >= target, `collected ${hits} minion hits`);
  return {hits, procs, rate:procs / hits,zeroPoisonHits,doublePoisonHits};
}

function prepareMinionDotKill({unitCount = 1, healthFraction = .5} = {}) {
  const state = build();
  startEncounter(state, unitCount);
  const units = state.allies.units.slice(0, unitCount);
  assert.equal(units.length, unitCount);
  for (const unit of units) {
    unit.regenPerSecond = 0;
    unit.travel = 100;
    unit.timer = 0;
    unit.actionReadyAt = {};
  }
  const killer = units[0];
  killer.hp = killer.maxHp * healthFraction;
  const before = units.map(unit => unit.hp);
  state.enemy.hp = 10;
  state.enemy.ailments = units.map(unit => ({
    kind:'poison', rate:1000, remaining:2, sourceActionId:'Melee', sourceUnitId:unit.id,
  }));
  return {state, units, before, killer};
}

function prepareMinionSwing() {
  const state = build();
  startEncounter(state);
  const unit = state.allies.units[0];
  assert.ok(unit);
  for (const ally of state.allies.units) {
    ally.travel = ally === unit ? 0 : 100;
    ally.timer = ally === unit ? ally.interval : 0;
    ally.regenPerSecond = 0;
    ally.actionReadyAt = {};
    ally.targetAt = state.enemy.startedAt;
  }
  state.attackTimer = 0;
  state.mana = 0;
  state.manaFlask.charges = 0;
  return state;
}

function nextMinionHitDamage(state) {
  const probe = structuredClone(state);
  probe.enemy.hp = probe.enemy.maxHp = 1e9;
  probe.enemy.ailments = [];
  const before = probe.enemy.directDamage || 0;
  advanceGame(probe, .25);
  return probe.enemy.directDamage - before;
}

test('current Chayula variants map to minion stats and weapon swaps replace their effects', () => {
  const severedDef = byName(SWORD_NAMES[0]), unitedDef = byName(SWORD_NAMES[1]);
  assert.deepEqual(severedDef.variants, [4]);
  assert.deepEqual(unitedDef.variants, [5]);
  const line = (definition, text) => {
    const result = definition.lines.find(entry => entry.text === text);
    assert.ok(result, text);
    assert.equal(result.mapped, true, text);
    return result;
  };
  assert.deepEqual(line(severedDef, 'Minions have 60% chance to inflict Withered on Hit').keys, ['minionWitherChance']);
  assert.deepEqual(line(unitedDef, 'Minions have 60% chance to Poison Enemies on Hit').keys, ['minionPoisonChance']);
  assert.deepEqual(line(unitedDef, 'Minions Recover 10% of Life on Killing a Poisoned Enemy').keys, ['minionLifeOnPoisonedKillPct']);

  const state = build('United in Dream');
  assert.equal(getStats(state).minionPoisonChance, .6);
  assert.equal(getStats(state).minionLifeOnPoisonedKillPct, .1);
  equipUnique(state, 'Severed in Sleep');
  const swapped = getStats(state);
  assert.equal(swapped.minionWitherChance, .6);
  assert.equal(swapped.minionPoisonChance, 0);
  assert.equal(swapped.minionLifeOnPoisonedKillPct, 0);
});

test('actual minion hits use the 60% poison and Withered chances', () => {
  const poisonBuild = build('United in Dream');
  startEncounter(poisonBuild);
  assert.equal(getStats(poisonBuild).minionPoisonChance, .6);
  const poison = hitProcSample(poisonBuild, 'poison');
  assert.ok(poison.rate > .4 && poison.rate < .8, `poison procced on ${poison.procs}/${poison.hits} hits`);

  const witherBuild = build('Severed in Sleep');
  startEncounter(witherBuild);
  assert.equal(getStats(witherBuild).minionWitherChance, .6);
  const wither = hitProcSample(witherBuild, 'wither');
  assert.ok(wither.rate > .4 && wither.rate < .8, `Withered procced on ${wither.procs}/${wither.hits} hits`);
});

test('equipped summon gem minion hits use the shared ailment hook and keep unit attribution', () => {
  const state = build('United in Dream', 'summon', 76132);
  startEncounter(state);
  assert.equal(state.allies.mode, 'minion');
  assert.equal(state.allies.sourceSkillId, 'summon');
  const [sourceUnit] = state.allies.units;
  assert.ok(sourceUnit);
  for (const unit of state.allies.units) {
    unit.travel = unit === sourceUnit ? 0 : 100;
    unit.targetAt = state.enemy.startedAt;
    unit.timer = unit === sourceUnit ? unit.interval - .25 : 0;
  }
  Object.assign(state.enemy, {hp:1e9,maxHp:1e9,ailments:[]});
  const stats = {...getStats(state),triggerBase:100,damageParts:{physical:.5,chaos:.5},
    minionPoisonChance:1,minionWitherChance:1,minionPct:0};
  const sources = [];
  tickAllies(state, stats, (_enemy, kind, _amount, sourceUnitId) => {
    if (kind === 'direct') sources.push(sourceUnitId);
  });
  assert.deepEqual(sources, [sourceUnit.id]);
  assert.equal(state.enemy.ailments.some(ailment => ailment.kind === 'poison' && ailment.sourceUnitId === sourceUnit.id), true);
  assert.equal(state.enemy.minionWither.stacks, 1);
});

test('United in Dream rolls its poison chance independently from native minion poison', () => {
  const state = build('United in Dream', 'raise-spectre', 76131);
  state.allies.selectedSpectreId = 'Metadata/Monsters/LeagueAzmeri/SpecialCorpses/BasaliskLow';
  startEncounter(state);
  assert.equal(getStats(state).minionPoisonChance, .6);
  for (const unit of state.allies.units) {
    unit.actionRules = unit.actionRules.filter(action => action.id === 'AzmeriBasiliskShoulderMortar');
    unit.primaryAction = 'AzmeriBasiliskShoulderMortar';
    unit.actionCycleIndex = 0;
    unit.actionReadyAt = {};
  }
  assert.ok(state.allies.units.some(unit => (unit.actionRules || []).some(action => action.id === 'AzmeriBasiliskShoulderMortar')));
  const sample = hitProcSample(state, 'poison', 200);
  assert.ok(sample.zeroPoisonHits > 15,
    `independent 60% rolls should sometimes both fail; observed ${sample.zeroPoisonHits} empty poison hits`);
  assert.ok(sample.doublePoisonHits > 15,
    `independent 60% rolls should sometimes both succeed; observed ${sample.doublePoisonHits} double poison hits`);
});

test('Withered refreshes its duration, stacks to five, and uses the lower boss cap', () => {
  const normal = {isBoss:false}, boss = {isBoss:true};
  for (let i = 0; i < 9; i++) applyMinionWither(normal, 1, () => 0);
  for (let i = 0; i < 9; i++) applyMinionWither(boss, 1, () => 0);
  assert.equal(normal.minionWither.stacks, AILMENT_RULES.wither.maxStacks);
  assert.equal(boss.minionWither.stacks, AILMENT_RULES.wither.bossStacks);
  assert.equal(normal.minionWither.remaining, AILMENT_RULES.wither.duration);
  assert.equal(witherPower(normal), .25);
  near(witherPower(boss), .15);
  ageImpaleWither(normal, 2);
  assert.equal(normal.minionWither.remaining, 3);
  ageImpaleWither(normal, 3);
  assert.equal(normal.minionWither, undefined);
});

test('a single minion poison kill heals that unit by 10%, capped at maximum life', () => {
  const first = prepareMinionDotKill();
  const initialHp = first.killer.hp;
  const control = structuredClone(first.state);
  const controlKiller = control.allies.units.find(unit => unit.id === first.killer.id);
  control.enemy.hp = control.enemy.maxHp = 1e9;
  control.enemy.ailments = [];
  advanceGame(control, .25);
  const naturalRecovery = controlKiller.hp - initialHp;
  advanceGame(first.state, .25);
  assert.equal(first.state.kills, 1);
  near(first.killer.hp, initialHp + naturalRecovery + first.killer.maxHp * .1);

  const capped = prepareMinionDotKill({healthFraction:.999});
  advanceGame(capped.state, .25);
  assert.equal(capped.state.kills, 1);
  assert.equal(capped.killer.hp, capped.killer.maxHp);
});

test('a direct minion hit on a poisoned enemy heals its own unit, while same-frame hit plus DoT is ambiguous', () => {
  const direct = prepareMinionSwing();
  const unit = direct.allies.units[0];
  unit.hp = unit.maxHp * .5;
  const baseline = structuredClone(direct);
  baseline.enemy.hp = baseline.enemy.maxHp = 1e9;
  advanceGame(baseline, .25);
  const naturalHp = baseline.allies.units.find(ally => ally.id === unit.id).hp;
  const hitDamage = nextMinionHitDamage(direct);
  assert.ok(hitDamage > 0);
  direct.enemy.hp = hitDamage - .01;
  direct.enemy.ailments = [{kind:'poison',rate:0,remaining:2,sourceActionId:'Melee'}];
  advanceGame(direct, .25);
  assert.equal(direct.kills, 1);
  const healed = direct.allies.units.find(ally => ally.id === unit.id);
  near(healed.hp, Math.min(healed.maxHp, naturalHp + healed.maxHp * .1));

  const mixed = prepareMinionSwing();
  const mixedUnit = mixed.allies.units[0];
  mixedUnit.hp = mixedUnit.maxHp * .5;
  const mixedBaseline = structuredClone(mixed);
  mixedBaseline.enemy.hp = mixedBaseline.enemy.maxHp = 1e9;
  advanceGame(mixedBaseline, .25);
  const mixedNaturalHp = mixedBaseline.allies.units.find(ally => ally.id === mixedUnit.id).hp;
  const mixedHitDamage = nextMinionHitDamage(mixed);
  mixed.enemy.hp = mixedHitDamage + .01;
  mixed.enemy.ailments = [{kind:'poison',rate:1000,remaining:2,sourceActionId:'Melee',sourceUnitId:mixedUnit.id}];
  advanceGame(mixed, .25);
  assert.equal(mixed.kills, 1);
  near(mixed.allies.units.find(ally => ally.id === mixedUnit.id).hp, mixedNaturalHp,
    'a direct minion hit followed by its poison DoT in the same lethal frame has mixed attribution');
});

test('player and mixed minion DoT kills do not heal a summon', () => {
  const mixed = prepareMinionDotKill({unitCount:2});
  const mixedControl = structuredClone(mixed.state);
  mixedControl.enemy.hp = mixedControl.enemy.maxHp = 1e9;
  mixedControl.enemy.ailments = [];
  advanceGame(mixedControl, .25);
  const naturalHp = mixedControl.allies.units.map(unit => unit.hp);
  advanceGame(mixed.state, .25);
  assert.equal(mixed.state.kills, 1);
  mixed.units.forEach((unit, index) => {
    near(unit.hp, naturalHp[index], 'mixed-source poison DoT must not heal either summon');
  });

  const player = build('United in Dream', 'heavy', 76130, ['culling']);
  startEncounter(player, 0);
  player.kills = 0;
  const stats = getStats(player);
  assert.equal(stats.minionLifeOnPoisonedKillPct, .1);
  player.playerHp = stats.maxHp * .5;
  const control = structuredClone(player);
  player.enemy.hp = control.enemy.hp = 10000;
  player.enemy.maxHp = control.enemy.maxHp = 1e9;
  player.enemy.ailments = [{kind:'poison', rate:0, remaining:2, sourceActionId:'Melee', sourceUnitId:99}];
  control.enemy.ailments = [];
  const playerActive = Object.values(player.gemInstances).find(instance => instance.definitionId === 'heavy');
  const controlActive = Object.values(control.gemInstances).find(instance => instance.definitionId === 'heavy');
  gemRuntimeFor(player, playerActive.id).actionTimer = stats.interval;
  gemRuntimeFor(control, controlActive.id).actionTimer = stats.interval;
  for (let frame = 0; frame < 20 && player.kills < 1; frame++) {
    advanceGame(player, .25);
    advanceGame(control, .25);
  }
  assert.equal(player.kills, 1);
  assert.equal(player.allies.units.length, 0);
  assert.ok(player.combatTelemetry.at(-1).cull > 0, 'the lethal event should be attributed to Culling Strike');
  near(player.playerHp, control.playerHp, 'player kill must not receive summon-only recovery');

  const expiring = prepareMinionDotKill({healthFraction:.5});
  expiring.state.enemy.hp = 150;
  expiring.state.enemy.ailments = [
    {kind:'poison',rate:1,remaining:.1,sourceActionId:'Melee',sourceUnitId:expiring.killer.id},
    {kind:'ignite',rate:1000,remaining:2,sourceActionId:'Flame',sourceUnitId:expiring.killer.id},
  ];
  const expiringControl = structuredClone(expiring.state);
  expiringControl.enemy.hp = expiringControl.enemy.maxHp = 1e9;
  expiringControl.enemy.ailments = [];
  advanceGame(expiringControl, .25);
  advanceGame(expiring.state, .25);
  assert.equal(expiring.state.kills, 1);
  const expiringUnit = expiring.state.allies.units.find(unit => unit.id === expiring.killer.id);
  const expiringBaselineUnit = expiringControl.allies.units.find(unit => unit.id === expiring.killer.id);
  near(expiringUnit.hp, expiringBaselineUnit.hp, 'poison expired before the lethal instant');
});

test('poison and Withered state survive save reload and offline continuation', () => {
  const state = build();
  startEncounter(state);
  for (let frame = 0; frame < 1200 && !state.enemy.ailments.some(ailment => ailment.kind === 'poison'); frame++) {
    advanceGame(state, .25);
    if (state.enemy) Object.assign(state.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
  }
  const poison = state.enemy.ailments.find(ailment => ailment.kind === 'poison');
  assert.ok(poison, 'United in Dream should poison on an actual minion hit');
  assert.ok(Number.isSafeInteger(poison.sourceUnitId));
  const unit = state.allies.units.find(candidate => candidate.id === poison.sourceUnitId);
  assert.ok(unit);
  applyMinionWither(state.enemy, 1, () => 0);

  const restored = deserializeGame(serializeGame(state));
  assert.equal(restored.enemy.minionWither.stacks, 1);
  assert.equal(restored.enemy.ailments.some(ailment => ailment.kind === 'poison' && ailment.sourceUnitId === unit.id), true);
  const online = deserializeGame(serializeGame(restored));
  const offline = deserializeGame(serializeGame(restored));
  advanceGame(online, 1);
  claimOffline(offline, 1);
  assert.ok(online.enemy.minionWither.remaining < restored.enemy.minionWither.remaining);
  offline.lastSaved = online.lastSaved;
  assert.deepEqual(offline, online);
});
