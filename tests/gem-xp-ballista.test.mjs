import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, getStats, perform} from '../src/core/engine.mjs';
import {createGemInstance, gemXpForLevel} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {deploy, newDeployments, setDeploymentTarget, advanceDeployments, validateDeployments} from '../src/combat/deployment-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

test('gem xp curve front-loaded, total same magnitude', () => {
  assert.equal(gemXpForLevel(1), 250);
  assert.equal(gemXpForLevel(2), 500);
  let total = 0;
  for (let l = 1; l < 20; l++) total += gemXpForLevel(l);
  assert.ok(total > 1e8 && total < 1.6e8, `total ${total}`);
});

test('totems persist across packs, brands clear', () => {
  const state = newDeployments({targetAt: 10, elapsed: 10});
  deploy(state, {kind: 'totem', sourceId: 'gem:a', duration: 8, interval: 1, hp: 100, maxHp: 100});
  deploy(state, {kind: 'brand', sourceId: 'gem:b', duration: 8, interval: 1});
  advanceDeployments(state, 2);
  const removed = setDeploymentTarget(state, 12);
  assert.equal(removed.length, 1);
  assert.equal(state.instances.length, 1);
  assert.equal(state.instances[0].kind, 'totem');
  assert.equal(validateDeployments(state), true);
  setDeploymentTarget(state, null);
  assert.deepEqual(state.instances, []);
});

test('ice shot with stored xp levels up; ballista totems fire', () => {
  const s = createGame('ranger', 7);
  s.level = 22;
  equipGemAttributes(s);
  s.equipment.weapon.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  const ice = createGemInstance(s, 'ice-shot', {level: 1, xp: 1218, quality: 9});
  const ballista = createGemInstance(s, 'pob-support-ballista-totem', {level: 1, xp: 430, quality: 3});
  assert.ok(perform(s, 'gem-socket', {slot: 'weapon', index: 0, id: ice.id}).ok);
  assert.ok(perform(s, 'gem-socket', {slot: 'weapon', index: 1, id: ballista.id}).ok);
  s.zoneId = 10;
  s.highestZone = 10;
  s.running = true;
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  const kills = s.kills;
  advanceGame(s, 60);
  assert.ok(s.kills > kills, 'ballista totems should kill');
  assert.ok(ice.level >= 3, `ice shot level ${ice.level}`);
  assert.ok(ballista.level >= 2, `ballista level ${ballista.level}`);
});
