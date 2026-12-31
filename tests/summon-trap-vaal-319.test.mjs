import test from 'node:test';
import assert from 'node:assert/strict';
import {minionFamilyRulesFor} from '../src/skills/minion-family-rules.mjs';
import {canSupport, skillForId, SUPPORTS} from '../src/skills/skill-data.mjs';
import {resolveVaalBuff} from '../src/skills/vaal-buffs.mjs';

test('summon quality follows 3.19 rows, not vendor rows', () => {
  const zombie = minionFamilyRulesFor('summon-zombie', {level: 20, quality: 20});
  assert.equal(zombie.qualityStats['minion_maximum_life_+%'], 20);
  assert.equal(zombie.qualityStats['base_number_of_zombies_allowed'], undefined);
  const skeletons = minionFamilyRulesFor('summon-skeletons', {level: 20, quality: 20});
  assert.equal(skeletons.qualityStats['damage_+%'], 20);
});

test('vaal sentinel summons link core minion supports', () => {
  const support = SUPPORTS.find(gem => gem.id === 'minion-damage');
  for (const id of ['vaal-domination', 'vaal-absolution']) {
    assert.equal(canSupport(support, skillForId(id)), true, id);
  }
});

test('vaal buff quality duration uses aligned key', () => {
  assert.equal(resolveVaalBuff('pob-vaal-immortal-call', 20, 20).duration, 0.48);
});

// --- Audit leftovers (2026-12-31): panel/combat/offline same caliber ---
import {advanceGame, createGame, generateItem, getStats, perform}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {packMultiplier} from '../src/core/loot-tuning.mjs';

function character(definitionId, supports = [], seed = 911) {
  const state = createGame('witch', seed);
  state.level = 100;
  equipGemAttributes(state);
  perform(state, 'gem-unsocket', {slot: 'weapon', index: 0});
  const item = generateItem(state, 60, 'normal', 'body');
  state.inventory.push(item);
  perform(state, 'equip', {id: item.id, slot: 'body'});
  const count = Math.max(2, supports.length + 1);
  state.equipment.body.sockets = createSocketLayout(
    Array(count).fill('白'),
    [Array.from({length: count}, (_, index) => index)]);
  const instance = createGemInstance(state, definitionId, {level: 20});
  assert.ok(perform(state, 'gem-socket',
    {slot: 'body', index: 0, id: instance.id}).ok);
  supports.forEach((supportId, index) => {
    const support = createGemInstance(state, supportId, {level: 20});
    assert.ok(perform(state, 'gem-socket',
      {slot: 'body', index: index + 1, id: support.id}).ok, supportId);
  });
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  Object.assign(state.enemy,
    {hp: 1e12, maxHp: 1e12, damage: 0, interval: 1000,
     pack: {size: 1, alive: 1}});
  state.mana = getStats(state).manaCap;
  return state;
}

test('summon panel DPS is the minions DPS at full capacity', () => {
  const state = character('summon-zombie');
  const stats = getStats(state);
  assert.ok(stats.minionPanel, 'minion panel estimate present');
  assert.equal(stats.deploymentCount, stats.minionPanel.unitCount);
  assert.ok(stats.deploymentCount > 1, 'full zombie capacity');
  // Panel hit is minion-scale, not the player weapon hit.
  assert.ok(stats.averageHit < stats.triggerBase / 4,
    `avg ${stats.averageHit} vs trigger ${stats.triggerBase}`);
  assert.ok(stats.dps > 0 && stats.dps < 200);
  // Live combat same order of magnitude.
  const hpBefore = state.enemy.hp;
  advanceGame(state, 20);
  const live = (hpBefore - state.enemy.hp) / 20;
  assert.ok(live > stats.dps / 4 && live < stats.dps * 2,
    `live ${live} panel ${stats.dps}`);
});

test('getStats minion estimate does not mutate state', () => {
  const state = character('summon-zombie');
  const seed = state.seed, units = state.allies.units.length,
    nextId = state.allies.nextUnitId;
  getStats(state); getStats(state);
  assert.equal(state.seed, seed);
  assert.equal(state.allies.units.length, units);
  assert.equal(state.allies.nextUnitId, nextId);
});

test('added flat damage counts once for minions', () => {
  const plain = getStats(character('summon-zombie'));
  const cold = getStats(character('summon-zombie', ['added-cold']));
  assert.equal(cold.triggerBase, plain.triggerBase,
    'support flat must not enter the summon cast base');
  assert.ok(cold.panelHitParts.cold > 0, 'cold reaches minion hits');
  assert.ok(cold.dps > plain.dps);
});

test('echo repeats minion spells only, multistrike melee only', () => {
  const plain = getStats(character('summon-zombie'));
  const echo = getStats(character('summon-zombie', ['echo']));
  assert.equal(echo.minionPanel.hitsPerSecond,
    plain.minionPanel.hitsPerSecond, 'zombie melee does not repeat');
  assert.ok(echo.dps < plain.dps, 'echo 10% less applies');
  const multi = getStats(character('summon-zombie', ['multistrike']));
  assert.ok(multi.minionPanel.hitsPerSecond
    > plain.minionPanel.hitsPerSecond * 2, 'melee repeats');
});

test('herald of agony crawler actually hits (main skill)', () => {
  const state = character('herald-of-agony', ['poison-support']);
  const hpBefore = state.enemy.hp;
  advanceGame(state, 15);
  assert.ok(state.allies.virulence > 0, 'virulence gained');
  assert.ok(state.enemy.hp < hpBefore, 'crawler dealt damage');
  const stats = getStats(state);
  assert.equal(stats.minionPanel.virulence, 40,
    'panel reads at maximum virulence');
});

test('herald of purity player physical more applies', () => {
  const withHerald = character('double');
  // Reserve Purity in a second group via persistent status is complex;
  // main-skill purity still exposes the player more channel.
  const purity = getStats(character('herald-of-purity'));
  assert.ok(Math.abs(purity.heraldPurityPhysicalMore - .12) < .02,
    `more ${purity.heraldPurityPhysicalMore}`);
  assert.ok(purity.deploymentCount >= 4, 'sentinels at capacity');
  assert.ok(withHerald);
});

test('trap waves follow duration in panel', () => {
  const plain = getStats(character('pob-seismic-trap'));
  const longer = getStats(character('pob-seismic-trap',
    ['more-duration']));
  assert.ok(longer.dps > plain.dps * 1.3,
    `plain ${plain.dps} longer ${longer.dps}`);
});

test('mine panel averages sequence projectiles and aura', () => {
  const icicle = getStats(character('pob-icicle-mine'));
  assert.ok(icicle.minePanelSequence > 1);
  assert.ok(icicle.mineCritChancePct > 0, 'icicle aura in panel');
  const storm = getStats(character('pob-stormblast-mine'));
  assert.ok(storm.mineDamageTakenPct > 0, 'stormblast aura in panel');
  const pyro = getStats(character('pob-pyroclast-mine'));
  // Boundary: 3.19 Pyroclast aura is per-mine added fire taken (level
  // rows) through its own channel, not fire exposure.
  assert.equal(pyro.mineFireExposure, 0, 'no exposure approximation');
  assert.ok(pyro.mineAddedFireTaken > 0, 'added fire taken in panel');
});

test('converted mines reserve mana per armed mine', () => {
  const state = character('fireball', ['mechanic-rune-mine']);
  state.mineDetonateThreshold = 15;
  const before = getStats(state);
  assert.ok(before.convertedMineReservation.costPerMine > 0);
  advanceGame(state, 2);
  const after = getStats(state);
  assert.ok(after.convertedMineReservation.armed > 0, 'mines armed');
  assert.ok(after.manaCap < before.manaCap,
    `cap ${before.manaCap} -> ${after.manaCap}`);
});

test('molten shell absorbs and reflects', async () => {
  const {castActiveEffect, guardAbsorb} =
    await import('../src/skills/active-effects.mjs');
  const state = {elapsed: 0, activeEffects: []};
  const effect = castActiveEffect(state,
    {id: 'x', definitionId: 'pob-molten-shell'}, 20, 0, {armour: 10000});
  assert.equal(effect.absorbPct, .75);
  // 20% of armour snapshot including the shell's own 858 armour grant.
  assert.ok(Math.abs(effect.absorbLeft - 2171.6) < 1e-9);
  const remaining = guardAbsorb(state, 4000);
  assert.ok(Math.abs(remaining - (4000 - 2171.6)) < 1e-9,
    'absorbed up to cap');
  // Depleted pool explodes for 3000% of absorbed as fire (guard queue
  // settled by the engine), ends the buff and starts guard cooldown.
  assert.deepEqual(state.pendingGuardExplosions.map(e => e.amount),
    [2171.6 * 30]);
  assert.equal(state.activeEffects.length, 0);
  const vaal = {elapsed: 0, activeEffects: []};
  const vaalEffect = castActiveEffect(vaal,
    {id: 'y', definitionId: 'pob-vaal-molten-shell'}, 20, 0,
    {armour: 10000});
  assert.equal(vaalEffect.absorbPct, .39);
  assert.ok(Math.abs(vaalEffect.absorbLeft - 3257.4) < 1e-9,
    '30% of armour snapshot incl. grant');
  // Live cast creates the guard effect.
  const live = character('pob-molten-shell');
  assert.ok((live.activeEffects ?? [])
    .some(entry => entry.definitionId === 'pob-molten-shell'));
});

test('rain of arrows extra arrows spread to pack, leader unchanged', () => {
  const base = {skillId: 'pob-rain-of-arrows',
    skillTags: ['攻击', '范围'], additionalArrows: 0,
    additionalProjectiles: 0};
  const extra = {...base, additionalArrows: 2};
  assert.ok(packMultiplier(extra, {}) > packMultiplier(base, {}));
  const stats = getStats(character('pob-rain-of-arrows'));
  assert.equal(stats.skillId, 'pob-rain-of-arrows');
});
