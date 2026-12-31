import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, getStats, perform,
  serializeGame} from '../src/core/engine.mjs';
import {createGemInstance, isGemAvailable} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {RESIDENT_CORPSES, MAX_CORPSES, addCorpses,
  consumeResidentCorpses, ensureResidentCorpses} from '../src/combat/corpses.mjs';
import {generalsWarriorCount, generalsDamageMultiplier}
  from '../src/skills/warcries.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';

// Resident normal corpses (2026-12-31): corpse skills always have
// corpses, consumption/detonation/devouring settle at the original
// cadence, and General's Cry / Infernal Cry / Devouring Totem are
// wired on that pool.

function setup(definitionIds, {seed = 11} = {}) {
  const state = createGame('duelist', seed);
  state.level = 100;
  equipGemAttributes(state);
  const weapon = state.equipment.weapon;
  weapon.sockets = createSocketLayout(
    Array(definitionIds.length).fill('白'),
    [definitionIds.map((_, index) => index)],
  );
  const instances = definitionIds.map((id, index) => {
    const instance = createGemInstance(state, id);
    instance.level = 20;
    const result = perform(state, 'gem-socket',
      {slot: 'weapon', index, id: instance.id});
    assert.ok(result.ok, result.message);
    return instance;
  });
  for (const instance of instances) {
    const runtime = gemRuntimeFor(state, instance.id);
    runtime.actionTimer = 0;
    runtime.cooldownRemaining = 100;
  }
  state.running = true;
  state.autoFlask = false;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  Object.assign(state.enemy,
    {hp: 1e12, maxHp: 1e12, damage: 0, interval: 10, monsterMods: []});
  for (const instance of instances) {
    const runtime = gemRuntimeFor(state, instance.id);
    runtime.actionTimer = 0;
    runtime.cooldownRemaining = 100;
  }
  state.mana = getStats(state).manaCap;
  state.allies.corpses = RESIDENT_CORPSES;
  state.allies.corpsesConsumed = 0;
  return {state, instances};
}
function forceCast(state, instance, seconds = .25) {
  const runtime = gemRuntimeFor(state, instance.id);
  runtime.actionTimer = 100;
  runtime.cooldownRemaining = 0;
  state.mana = getStats(state).manaCap;
  advanceGame(state, seconds);
}

test('常驻尸体池：下限5、上限10、消耗全额结算且补回下限', () => {
  const army = {corpses: 0, corpsesProduced: 0, corpsesConsumed: 0};
  assert.equal(ensureResidentCorpses(army), RESIDENT_CORPSES);
  assert.equal(consumeResidentCorpses(army, 3), 3);
  assert.equal(army.corpses, RESIDENT_CORPSES, 'floor replenishes');
  assert.equal(army.corpsesConsumed, 3);
  // Vaal Detonate Dead cadence: 22 consumed even past the pool size.
  assert.equal(consumeResidentCorpses(army, 22), 22);
  assert.equal(army.corpses, RESIDENT_CORPSES);
  assert.equal(army.corpsesConsumed, 25);
  addCorpses(army, 100);
  assert.equal(army.corpses, MAX_CORPSES, 'kill-fed growth caps at 10');
  addCorpses(army, 5, 2);
  assert.equal(army.corpses, MAX_CORPSES + 2, 'additionalCorpses raises cap');
  assert.equal(consumeResidentCorpses(army, 4, 2), 4);
  assert.equal(army.corpses, MAX_CORPSES - 2);
});

test('将军战吼公式：每5威力2具、上限5、less 45%→36%', () => {
  assert.equal(generalsWarriorCount(15, 5), 5, 'power 10 + 5 corpses');
  assert.equal(generalsWarriorCount(25, 5), 5, 'boss power caps at 5');
  assert.equal(generalsWarriorCount(10, 5), 4);
  assert.equal(generalsWarriorCount(3, 5), 1, 'minimum 1');
  assert.equal(generalsWarriorCount(30, 2), 2, 'one warrior per corpse');
  assert.ok(Math.abs(generalsDamageMultiplier(1) - .55) < 1e-9);
  assert.ok(Math.abs(generalsDamageMultiplier(20) - .64) < 1e-9);
});

test('将军战吼实装：召唤5战士打连接近战、不消耗尸体、中文名可用', () => {
  assert.equal(isGemAvailable('pob-generals-cry'), true);
  assert.equal(isGemAvailable('pob-devouring-totem'), true);
  assert.equal(SKILLS.find(gem => gem.id === 'pob-generals-cry')?.name, '将军战吼');
  assert.equal(SKILLS.find(gem => gem.id === 'pob-devouring-totem')?.name, '吞噬图腾');
  const {state, instances} = setup(['pob-generals-cry', 'heavy']);
  const hp = state.enemy.hp;
  forceCast(state, instances[0]);
  const effect = state.activeEffects
    .find(entry => entry.definitionId === 'pob-generals-cry');
  assert.ok(effect, 'warcry buff live');
  assert.equal(effect.warriors, 5);
  assert.ok(state.enemy.hp < hp, 'warriors hit with the linked melee skill');
  assert.equal(state.allies.corpsesConsumed, 0, 'corpses not consumed');
  assert.ok(state.allies.corpses >= RESIDENT_CORPSES);
});

test('吞噬图腾：缺血缺魔每秒吃尸偷取，满血满魔不吃，池不空', () => {
  const {state, instances} = setup(['pob-devouring-totem']);
  forceCast(state, instances[0]);
  const totem = state.deployments.instances
    .find(d => d.kind === 'totem' && d.status === 'active');
  assert.ok(totem, 'devouring totem deployed');
  assert.equal(totem.interval, null, 'tool totem: no damage pulses');
  const hp = state.enemy.hp;
  // Stop recasts so only the devour tick moves life/mana/corpses.
  gemRuntimeFor(state, instances[0].id).cooldownRemaining = 100;
  const stats = getStats(state);
  state.playerHp = stats.maxHp - 1000;
  state.mana = 0;
  const consumedBefore = state.allies.corpsesConsumed;
  advanceGame(state, 3);
  assert.ok(state.allies.corpsesConsumed >= consumedBefore + 2,
    'consumes about one corpse per second');
  assert.ok(state.playerHp > stats.maxHp - 1000, 'life leeched');
  assert.ok(state.mana > 0, 'mana leeched');
  assert.equal(state.enemy.hp, hp, 'totem deals no damage');
  assert.ok(state.allies.corpses >= RESIDENT_CORPSES, 'pool never empties');
  // Full life and mana: no consumption.
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  const consumedFull = state.allies.corpsesConsumed;
  advanceGame(state, 2);
  assert.equal(state.allies.corpsesConsumed, consumedFull);
});

test('地狱战吼：灰烬覆盖、死亡爆炸结算到下一群、新群在增益内带灰烬', () => {
  const {state, instances} = setup(['pob-infernal-cry', 'heavy']);
  forceCast(state, instances[0]);
  assert.ok(state.enemy.infernalAshUntil > state.elapsed, 'ash applied');
  const kills = state.kills;
  state.enemy.hp = 1;
  // Let the kill settle; the ash explosion (8% of member life as
  // fire) lands on the next pack.
  forceCast(state, instances[1], 1);
  assert.ok(state.kills > kills, 'pack died');
  assert.ok(state.enemy.hp < state.enemy.maxHp
    || state.pendingExplosion || state.pendingExplosions?.length,
    'death explosion settled on the next pack');
  assert.ok(state.enemy.infernalAshUntil > state.elapsed,
    'fresh pack inside the buff window is ash-covered');
});

test('尸爆技能：面板含尸爆DPS，消耗按原版节奏且不空转', () => {
  const dd = setup(['pob-detonate-dead']);
  const ddStats = getStats(dd.state);
  assert.ok(ddStats.corpseExplosionDps > 0, 'panel corpse DPS present');
  assert.ok(ddStats.dps >= ddStats.corpseExplosionDps);
  const hp = dd.state.enemy.hp;
  forceCast(dd.state, dd.instances[0]);
  assert.ok(dd.state.enemy.hp < hp, 'detonation hits');
  assert.ok(dd.state.allies.corpsesConsumed >= 1, 'consumes 1 corpse');
  assert.ok(dd.state.allies.corpses >= RESIDENT_CORPSES);

  const vd = setup(['pob-volatile-dead']);
  forceCast(vd.state, vd.instances[0]);
  assert.ok(vd.state.allies.corpsesConsumed >= 3,
    'volatile dead consumes 3 corpses');
  assert.ok(vd.state.allies.corpses >= RESIDENT_CORPSES);
});

test('存档：尸体池钳制到常驻区间，将军战士记录可往返', () => {
  const {state, instances} = setup(['pob-generals-cry', 'heavy']);
  forceCast(state, instances[0]);
  state.enemy.hp = state.enemy.maxHp = 1000;
  const saved = JSON.parse(serializeGame(state));
  saved.allies.corpses = 999;
  const loaded = deserializeGame(JSON.stringify(saved));
  assert.ok(loaded.allies.corpses <= MAX_CORPSES);
  assert.ok(loaded.allies.corpses >= RESIDENT_CORPSES);
  const savedEmpty = JSON.parse(serializeGame(state));
  savedEmpty.allies.corpses = 0;
  assert.equal(deserializeGame(JSON.stringify(savedEmpty)).allies.corpses,
    RESIDENT_CORPSES);
});
