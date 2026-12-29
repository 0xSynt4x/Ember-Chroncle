import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import test from 'node:test';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {triggerMinionGrantedEffect, woundAlly} from '../src/combat/allies.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {minionGrantProfile, signalPrey} from '../src/skills/minion-granted-effects.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const hiveborn = 'pob-support-hiveborn';
const lightning = 'pob-support-living-lightning';
const step = .25;

function linked(activeId, supportId, quality = 20) {
  const state = createGame('scion', 6401);
  state.level = 100;
  equipGemAttributes(state);
  state.equipment.weapon.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  for (const [index, id] of [activeId, supportId].entries()) {
    const gem = createGemInstance(state, id, {level:GEM_LEVEL_DATA[id].naturalMaxLevel, quality});
    const result = perform(state, 'gem-socket', {slot:'weapon', index, id:gem.id});
    assert.ok(result.ok, result.message);
  }
  state.running = true;
  state.autoFlask = false;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, step);
  Object.assign(state.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
  return state;
}

function firstSummon(state) {
  while (!state.allies.units.length && state.elapsed < 6) advanceGame(state, step);
  assert.ok(state.allies.units.length);
  const active = state.equipment.weapon.sockets.gemIds[0];
  gemRuntimeFor(state, active).cooldownRemaining = 20;
  return active;
}

function readSource(path) {
  return readFileSync(new URL('../PathOfBuilding-dev/src/Data/' + path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
}

function entry(lua, table, id) {
  const header = table + '["' + id + '"] = {';
  assert.ok(lua.includes(header), header);
  return lua.split(header)[1].split('\n}')[0];
}

function stat(lua, key) {
  const value = lua.split('"' + key + '", ')[1];
  assert.ok(value, key);
  return Number.parseFloat(value);
}

const pobSourcePresent = ['Skills/sup_int.lua','Minions.lua','Skills/minion.lua']
  .every(path => existsSync(new URL('../PathOfBuilding-dev/src/Data/' + path, import.meta.url)));

test('Hiveborn, Living Lightning and Signal Prey match their PoB secondary rows and actor actions',
  {skip: !pobSourcePresent && 'local PathOfBuilding-dev source snapshot not present'}, () => {
  const supports = readSource('Skills/sup_int.lua');
  const minions = readSource('Minions.lua');
  const actions = readSource('Skills/minion.lua');
  const prey = entry(supports, 'skills', GEM_LEVEL_DATA.predator.secondaryEffectId);
  assert.equal(signalPrey.duration, stat(prey, 'base_skill_effect_duration') / 1000);
  assert.equal(signalPrey.cooldown, Number(prey.match(/cooldown = ([\d.]+)/)[1]));
  for (const id of [hiveborn, lightning]) {
    const gem = GEM_LEVEL_DATA[id];
    const lua = entry(supports, 'skills', gem.secondaryEffectId);
    const rows = [...lua.matchAll(/\[(\d+)\] = \{ (\d+), (?:([0-9]+), )?cooldown = ([\d.]+), levelRequirement = (\d+), storedUses = (\d+)/g)];
    assert.equal(rows.length, id === hiveborn ? 15 : 40);
    for (const [, level, count, actor, cooldown, required, charges] of rows) {
      const profile = minionGrantProfile({effectId:gem.secondaryEffectId, supportEffectId:gem.effect, level:Number(level), quality:20});
      assert.equal(profile.actorLevel, Number(actor ?? required));
      assert.equal(profile.cooldown, Number(cooldown));
      assert.equal(profile.duration, stat(lua, 'base_skill_effect_duration') / 1000);
      assert.equal(profile.storedUses, Number(charges));
      const qualityStat = id === hiveborn ? 'base_graft_skill_tul_summon_maximum_allowed_demons' : 'living_lightning_number_of_attacks';
      const qualityValue = stat(lua.split('constantStats = {')[1], qualityStat) + 20 * stat(lua, qualityStat);
      if (id === hiveborn) {
        assert.equal(profile.count, Number(count));
        assert.equal(profile.limit, qualityValue);
      } else {
        assert.equal(profile.limit, Number(count));
        assert.equal(profile.count, stat(lua, 'living_lightning_number_of_minions_to_spawn'));
        assert.equal(profile.attacks, qualityValue);
        assert.equal(profile.chains, stat(lua, 'number_of_chains'));
      }
      const data = profile.actorData;
      const actorLua = entry(minions, 'minions', data.id);
      assert.ok(lua.includes('"' + data.id + '"'));
      for (const key of ['life','damage','attackRange','accuracy','fireResist','coldResist','lightningResist','chaosResist']) {
        assert.equal(data[key], Number.parseFloat(actorLua.split('\n\t' + key + ' = ')[1]), data.id + ' ' + key);
      }
      const [action] = data.actionRules;
      assert.ok(actorLua.includes('"' + action.id + '"'));
      const actionLua = entry(actions, 'skills', action.id);
      for (const [key, value] of Object.entries(action.sourceStats)) assert.equal(value, stat(actionLua, key));
      if (id === lightning) {
        assert.equal(data.attackTime, stat(lua, 'living_lightning_beam_attack_time_ms') / 1000);
        assert.equal(action.cooldown, Number(actionLua.match(/cooldown = ([\d.]+)/)[1]));
        assert.equal(stat(lua, 'minion_base_physical_damage_%_to_convert_to_lightning'), 100);
      } else assert.equal(data.attackTime, Number.parseFloat(actorLua.split('attackTime = ')[1]));
    }
  }
});

test('Hiveborn triggers on a paid Offering, attacks with cold and expires after ten seconds', () => {
  const state = linked('flesh-offering', hiveborn);
  state.mana = 0;
  advanceGame(state, .75);
  assert.equal(state.allies.units.length, 0);
  assert.equal(state.allies.corpsesConsumed, 0);
  state.mana = getStats(state).manaCap;
  const active = firstSummon(state);
  const army = state.allies;
  assert.ok(army.lastAutoAction.manaCost > 0);
  assert.equal(army.lastAutoAction.corpsesConsumed, 1);
  assert.equal(army.units.length, 5);
  assert.deepEqual(army.grantRecovery[active][hiveborn], [state.elapsed + 5]);
  for (const unit of army.units) {
    assert.equal(unit.grantSourceId, active);
    assert.equal(unit.actor, 'Hiveborn');
    assert.equal(unit.actorLevel, 76);
    assert.equal(unit.ttl, 10);
    assert.deepEqual(unit.damageParts, {cold:1});
  }
  const restored = deserializeGame(serializeGame(state));
  const stats = getStats(restored);
  assert.equal(triggerMinionGrantedEffect(restored, stats, stats.minionActionSupport.grantedEffects[0], active), 0);
  advanceGame(restored, 2);
  assert.equal(restored.allies.lastAllyHit.actionId, 'MeleeComboCold');
  assert.ok(restored.enemy.chillTime > 0 && restored.allies.damage > 0);
  for (let i = 0; i < 8; i++) advanceGame(state, step);
  assert.deepEqual(JSON.parse(serializeGame(state)).allies, JSON.parse(serializeGame(restored)).allies);
  advanceGame(restored, 8);
  assert.equal(restored.allies.units.length, 0);
  assert.equal(restored.allies.grantRecovery, undefined);
});

test('Living Lightning consumes its quality-scaled Zap attacks once and survives an interrupted save', () => {
  for (const quality of [0, 20]) {
    const state = linked('lightning', lightning, quality);
    firstSummon(state);
    const [unit] = state.allies.units;
    const count = quality === 20 ? 5 : 3;
    assert.equal(unit.actor, 'LivingLightningMinion');
    assert.equal(unit.attacksRemaining, count);
    assert.deepEqual(unit.damageParts, {lightning:1});
    woundAlly(state, getStats(state), 1e8, unit);
    assert.equal(unit.hp, 1);
    advanceGame(state, .75);
    assert.equal(state.allies.hits, 1);
    assert.equal(unit.attacksRemaining, count - 1);
    const loaded = deserializeGame(serializeGame(state));
    advanceGame(loaded, 2);
    for (let i = 0; i < 8; i++) advanceGame(state, step);
    assert.equal(loaded.allies.lastAllyHit.actionId, 'SummonedLivingLightningZap');
    assert.equal(loaded.allies.hits, count);
    assert.equal(loaded.allies.units.length, 0);
    assert.ok(loaded.allies.damage > 0);
    assert.deepEqual(loaded.allies, state.allies);
  }
});

test('Living Lightning stores five sequential charges per active gem and validates its saved queue', () => {
  const state = linked('lightning', lightning);
  const active = firstSummon(state);
  const stats = getStats(state);
  const grant = stats.minionActionSupport.grantedEffects[0];
  assert.equal(triggerMinionGrantedEffect(state, stats, grant), 0, 'no explicit source fails closed');
  for (let i = 1; i < 5; i++) assert.equal(triggerMinionGrantedEffect(state, stats, grant, active), 1);
  assert.equal(triggerMinionGrantedEffect(state, stats, grant, active), 0);
  const saved = serializeGame(state);
  const damaged = JSON.parse(saved);
  damaged.allies.grantRecovery[active][lightning].reverse();
  assert.throws(() => deserializeGame(JSON.stringify(damaged)), /充能/);
  const loaded = deserializeGame(saved);
  advanceGame(loaded, step);
  assert.equal(triggerMinionGrantedEffect(loaded, getStats(loaded), grant, active), 1);
  assert.equal(triggerMinionGrantedEffect(loaded, getStats(loaded), grant, active), 0);
  assert.equal(loaded.allies.units.length, 6);
});

test('Predator applies Signal Prey to the encounter and gates the focused damage multiplier', () => {
  const state = linked('summon-zombie', 'predator');
  const active = firstSummon(state);
  const until = state.enemy.minionPreyUntil;
  assert.equal(until - state.allies.preyReadyAt, signalPrey.duration - signalPrey.cooldown);
  const unfocused = deserializeGame(serializeGame(state));
  assert.equal(unfocused.enemy.minionPreyUntil, until);
  unfocused.enemy.minionPreyUntil = 0;
  unfocused.allies.preyReadyAt = until;
  advanceGame(state, 3);
  advanceGame(unfocused, 3);
  const multiplier = getStats(state).minionSupport.predator.focusedTargetDamageMore;
  assert.ok(unfocused.allies.damage > 0 && multiplier > 1);
  assert.ok(Math.abs(state.allies.damage / unfocused.allies.damage - multiplier) < 1e-9);
  advanceGame(state, until - state.elapsed);
  assert.equal(state.enemy.minionPreyUntil, until + signalPrey.duration);
  assert.equal(gemRuntimeFor(state, active).castCount, 1);
});
