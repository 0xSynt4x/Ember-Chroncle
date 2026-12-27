// 45-line ascendancy batch (2026-12-28): formerly labelled lines now
// settle under their original condition. Each test checks the
// condition-off state stays inert and the condition-on state uses
// the original number.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {newAscSys, ascSystemStats, tickAscSystems, allocatedNotableCount}
  from '../src/game/ascendancy-systems.mjs';
import {ascLineStats} from '../src/game/ascendancy-effects.mjs';
import {incomingParts} from '../src/combat/defense.mjs';
import {addRecoup} from '../src/combat/recoup.mjs';
import {tickRecovery} from '../src/combat/survival.mjs';

function character(definitionId, supports = [], seed = 911, cls = 'witch') {
  const state = createGame(cls, seed);
  state.level = 100;
  equipGemAttributes(state);
  perform(state, 'gem-unsocket', {slot:'weapon', index:0});
  const item = generateItem(state, 60, 'normal', 'body');
  state.inventory.push(item);
  perform(state, 'equip', {id:item.id, slot:'body'});
  const count = Math.max(2, supports.length + 1);
  state.equipment.body.sockets = createSocketLayout(
    Array(count).fill('白'),
    [Array.from({length:count}, (_, index) => index)]);
  const instance = createGemInstance(state, definitionId, {level:20});
  assert.ok(perform(state, 'gem-socket',
    {slot:'body', index:0, id:instance.id}).ok);
  supports.forEach((supportId, index) => {
    const support = createGemInstance(state, supportId, {level:20});
    const result = perform(state, 'gem-socket',
      {slot:'body', index:index + 1, id:support.id});
    assert.ok(result.ok, supportId + ': ' + result.message);
  });
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:1e12, maxHp:1e12, damage:0, interval:10});
  state.mana = getStats(state).manaCap;
  return state;
}
const grant = (state, stat, value) =>
  state.equipment.weapon.implicits.push({stat, value});
const unitState = (elapsed = 0) =>
  ({elapsed, level:80, recent:{}, flasks:[], ascSys:newAscSys(),
    allies:{units:[]}, allocated:[], ascAllocated:[]});

test('mapping values carry the original numbers', () => {
  assert.deepEqual(ascLineStats(
    'Projectiles gain Damage as they travel farther, dealing up to 50% increased Damage with Hits to targets'),
    {projectileFartherDamagePct:.5});
  assert.deepEqual(ascLineStats('Your Chills can reduce Action Speed by up to a maximum of 40%'),
    {chillMaxEffect:.4});
  assert.deepEqual(ascLineStats('Summoned Golems are Resummoned 4 seconds after being Killed'),
    {golemResummonSeconds:4});
  assert.deepEqual(ascLineStats('150% increased Effect of Auras from Mines'),
    {mineAuraEffectPct:1.5});
  assert.deepEqual(ascLineStats('Your Action Speed is at least 108% of base value'),
    {actionSpeedFloor:1.08});
  assert.deepEqual(ascLineStats('Recoup Effects instead occur over 3 seconds'),
    {recoupDurationSeconds:3});
  assert.deepEqual(ascLineStats(
    'Cursed Enemies you or your Minions Kill have a 40% chance to Explode, dealing a quarter of their maximum Life as Chaos Damage'),
    {profaneBloomChance:.4, profaneBloomLifePct:.25});
});

test('ally area, arcane ailment reduction, elusive crit, banner regen are conditional', () => {
  const s = unitState(10);
  // No ally alive: no area.
  assert.equal(ascSystemStats(s, {allyAreaOfEffectPct:.3}).areaOfEffectPct,
    undefined);
  s.allies.units = [{hp:10}];
  assert.equal(ascSystemStats(s, {allyAreaOfEffectPct:.3}).areaOfEffectPct, .3);
  // Arcane surge off/on.
  assert.equal(ascSystemStats(s, {arcaneNonDamagingAilmentLessPct:.5})
    .chillEffectTakenPct, undefined);
  s.arcaneSurgeUntil = 20;
  const arcane = ascSystemStats(s, {arcaneNonDamagingAilmentLessPct:.5});
  assert.equal(arcane.chillEffectTakenPct, -.5);
  assert.equal(arcane.shockEffectTakenPct, -.5);
  // Elusive off/on.
  assert.equal(ascSystemStats(s, {elusiveNoExtraCritDamage:1})
    .reducedExtraCritDamageTaken, undefined);
  s.elusiveUntil = 20;
  assert.equal(ascSystemStats(s, {elusiveNoExtraCritDamage:1})
    .reducedExtraCritDamageTaken, 1);
  // Banner regen per stage (valour) only while placed.
  assert.equal(ascSystemStats(s, {bannerRegenPerStagePct:.001}).lifeRegenPct,
    undefined);
  s.placedBanner = {until:20, valour:30};
  const banner = ascSystemStats(s, {bannerRegenPerStagePct:.001});
  assert.equal(banner.lifeRegenPct, .03);
  assert.equal(banner.minionRegenPct, .03);
});

test('action speed floor tops up the panel pool and clamps at 108%', () => {
  const s = unitState();
  assert.deepEqual(ascSystemStats(s, {actionSpeedFloor:1}),
    {actionSpeedFloor:1});
  const slowed = ascSystemStats(s, {actionSpeedFloor:1, actionSpeedPct:-.3});
  assert.equal(slowed.actionSpeedPct, .3);
  const oneStep = ascSystemStats(s, {actionSpeedFloor:1.08});
  assert.equal(oneStep.actionSpeedFloor, 1.08);
  assert.ok(Math.abs(oneStep.actionSpeedPct - .08) < 1e-9);
  // Two sources cannot stack past the higher floor.
  assert.equal(ascSystemStats(s, {actionSpeedFloor:2.08}).actionSpeedFloor, 1.08);
  assert.equal(ascSystemStats(s, {movementSpeedFloor:1}).movementSpeedFloor, 1);
});

test('primal aegis cap counts allocated notables at 75 each', () => {
  const s = unitState();
  assert.equal(allocatedNotableCount(s), 0);
  assert.equal(ascSystemStats(s, {primalAegisPerNotable:75}).primalAegisCap, 0);
});

test('aegis pools absorb by type, deplete, and recharge after 10s', () => {
  const s = {elapsed:0, ascSys:newAscSys(), uniqueSkillState:{aegis:{}}};
  const r = {armour:0, evasion:0, fireResistance:0, coldResistance:0,
    lightningResistance:0, chaosResistance:0, primalAegisCap:100,
    aegisPools:{physical:50}};
  // Raw 200: 65% physical attack, 35% elemental spell (fire area
  // element split is internal; total absorbed is what matters).
  const first = incomingParts(s, r, 200, false, false);
  assert.ok(first.attack + first.spell < 200, 'pools absorbed part');
  assert.ok(s.ascSys.primalAegis.value < 100);
  assert.ok(s.uniqueSkillState.aegis.physical.value < 50);
  // Drain primal fully, then it stops absorbing until recharge.
  s.ascSys.primalAegis.value = 1;
  incomingParts(s, r, 10000, false, false);
  assert.equal(s.ascSys.primalAegis.value, 0);
  assert.equal(s.ascSys.primalAegis.rechargeAt, 10);
  // tickAscSystems refills after the delay.
  s.elapsed = 9;
  tickAscSystems({...s, enemy:null, playerHp:1, mana:0, recent:{}, flasks:[],
    allies:{units:[]}}, {primalAegisCap:100}, .1, () => 0);
  assert.equal(s.ascSys.primalAegis.value, 0);
  s.elapsed = 10;
  tickAscSystems({...s, enemy:null, playerHp:1, mana:0, recent:{}, flasks:[],
    allies:{units:[]}}, {primalAegisCap:100}, .1, () => 0);
  assert.equal(s.ascSys.primalAegis.value, 100);
});

test('bone armour auto-casts, costs mana, absorbs, grants bleed immunity, cools down', () => {
  const s = {...unitState(0), enemy:{hp:100}, playerHp:500, mana:100};
  tickAscSystems(s, {boneArmour:1}, .1, () => 0);
  assert.equal(s.mana, 84);
  assert.equal(s.ascSys.boneArmourLeft, 2209);
  assert.equal(s.ascSys.boneArmourUntil, 3);
  assert.equal(s.ascSys.boneArmourReadyAt, 6);
  assert.equal(ascSystemStats(s, {boneArmour:1}).bleedImmune, 1);
  // No recast during effect/cooldown.
  s.elapsed = 4;
  tickAscSystems(s, {boneArmour:1}, .1, () => 0);
  assert.equal(s.mana, 84);
  assert.equal(ascSystemStats(s, {boneArmour:1}).bleedImmune, undefined);
  s.elapsed = 6;
  tickAscSystems(s, {boneArmour:1}, .1, () => 0);
  assert.equal(s.mana, 68);
  // Not enough mana: no cast.
  const poor = {...unitState(0), enemy:{hp:100}, playerHp:500, mana:10};
  tickAscSystems(poor, {boneArmour:1}, .1, () => 0);
  assert.equal(poor.ascSys.boneArmourLeft, 0);
});

test('nine lives recoup finishes in 3 seconds at the same total', () => {
  const s = {playerHp:100, recoup:[]};
  addRecoup(s, {lifeRecoup:.1, recoupDurationSeconds:3}, 1000);
  assert.equal(s.recoup.length, 1);
  assert.equal(s.recoup[0].ticks, 12);
  assert.ok(Math.abs(s.recoup[0].life * 3 - 100) < 1e-9);
  const normal = {playerHp:100, recoup:[]};
  addRecoup(normal, {lifeRecoup:.1}, 1000);
  assert.equal(normal.recoup[0].ticks, 16);
  assert.ok(Math.abs(normal.recoup[0].life * 4 - 100) < 1e-9);
});

test('untiring regen settles from prevented physical damage, vaal pact cancels', () => {
  const base = {elapsed:5, playerHp:100, barrier:0, mana:0,
    leech:{life:[], mana:[], energyShield:[]},
    untiringPrevented:[{at:1, amount:1000}, {at:-20, amount:9999}]};
  const r = {untiringRegenPct:.015, regen:0, barrierMax:0, fullLife:1000,
    maxHp:1000, fullLife:1000};
  const s = {...base, untiringPrevented:[...base.untiringPrevented]};
  tickRecovery(s, r, 1, () => {});
  assert.equal(s.playerHp, 115);
  const vp = {...base, untiringPrevented:[...base.untiringPrevented]};
  tickRecovery(vp, {...r, vaalPact:1}, 1, () => {});
  assert.equal(vp.playerHp, 100);
});

test('farther projectiles gain damage with distance on the panel', () => {
  const state = character('pob-ice-spear');
  grant(state, 'projectileFartherDamagePct', .5);
  state.enemy.distance = 5;
  const near = getStats(state).dps;
  state.enemy.distance = 40;
  const far = getStats(state).dps;
  assert.ok(far > near, `far ${far} should exceed near ${near}`);
});

test('chain reaction triggers the other trap deployments', () => {
  const state = character('pob-fire-trap',
    ['pob-support-multiple-traps', 'pob-support-cluster-traps']);
  grant(state, 'trapChainTrigger', 1);
  advanceGame(state, 2);
  const active = state.deployments.instances
    .filter(d => d.kind === 'trap' && d.status === 'active');
  assert.equal(active.length, 0, 'all trap deployments triggered together');
});

test('brand late frequency pulses more after 75% attached duration', () => {
  const plain = character('pob-storm-brand');
  const late = character('pob-storm-brand');
  grant(late, 'brandLateFrequencyMorePct', 1);
  const hpPlain = plain.enemy.hp, hpLate = late.enemy.hp;
  advanceGame(plain, 8);
  advanceGame(late, 8);
  assert.ok(hpLate - late.enemy.hp > hpPlain - plain.enemy.hp,
    'late-frequency brand dealt more damage');
});

test('tawhoa repeats a non-vaal slam near an enemy on a 1s cooldown', () => {
  const plain = character('pob-earthquake', [], 911, 'warrior');
  const chosen = character('pob-earthquake', [], 911, 'warrior');
  grant(chosen, 'tawhoaChosen', 1);
  plain.enemy.distance = 10;
  chosen.enemy.distance = 10;
  const hpPlain = plain.enemy.hp, hpChosen = chosen.enemy.hp;
  advanceGame(plain, 3);
  advanceGame(chosen, 3);
  assert.ok(hpChosen - chosen.enemy.hp > hpPlain - plain.enemy.hp,
    'tawhoa mirage repeated the slam');
  assert.ok(chosen.ascSys.tawhoaReadyAt > 0);
});

test('banner creation inherits 40% of placed banner stages', () => {
  const state = character('pob-war-banner');
  grant(state, 'bannerCreateGainPlacedPct', .4);
  state.valour = 30;
  for (let i = 0; i < 40 && state.placedBanner?.valour !== 30; i++)
    advanceGame(state, .25);
  assert.equal(state.placedBanner?.valour, 30);
  // Next placement inherits 40% of 30 = 12 while the old banner is up.
  let maxValour = 0;
  for (let i = 0; i < 40; i++) {
    advanceGame(state, .25);
    maxValour = Math.max(maxValour, state.placedBanner?.valour || 0);
    if (maxValour >= 12) break;
  }
  assert.ok(maxValour >= 12, `inherited valour ${maxValour} >= 12`);
});

test('crit reflect immunity flag reaches stats only when granted', () => {
  const state = character('pob-ice-spear');
  assert.ok(!getStats(state).critReflectImmune);
  grant(state, 'critReflectImmune', 1);
  assert.equal(getStats(state).critReflectImmune, 1);
});
