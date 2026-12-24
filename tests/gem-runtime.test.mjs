import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, deserializeGame, serializeGame} from '../src/core/engine.mjs';
import {gemRuntimeFor, validateGemRuntime} from '../src/skills/gem-runtime.mjs';

test('per-instance runtime is created lazily and survives a save round trip', () => {
  const state = createGame('ranger', 1901);
  const instanceId = state.equipment.weapon.sockets.gemIds[0];
  const runtime = gemRuntimeFor(state, instanceId);
  runtime.actionTimer = 0.75;
  runtime.cooldownRemaining = 0.4;
  runtime.castCount = 3;
  runtime.vaalSouls = 12;
  runtime.storedUses = 1;
  runtime.reservationPool = 'life';

  assert.equal(validateGemRuntime(state), true);
  const restored = deserializeGame(serializeGame(state));
  assert.deepEqual(restored.gemRuntime, state.gemRuntime);
});

test('runtime validation rejects dangling instances, extra fields and invalid progress', () => {
  const state = createGame('ranger', 1902);
  const instanceId = state.equipment.weapon.sockets.gemIds[0];
  gemRuntimeFor(state, instanceId);

  const dangling = structuredClone(state);
  dangling.gemRuntime['gem-missing'] = {...dangling.gemRuntime[instanceId]};
  assert.throws(() => validateGemRuntime(dangling), /引用无效/);

  const extra = structuredClone(state);
  extra.gemRuntime[instanceId].status = 'casting';
  assert.throws(() => validateGemRuntime(extra), /字段无效/);

  const invalidProgress = structuredClone(state);
  invalidProgress.gemRuntime[instanceId].actionTimer = -0.25;
  assert.throws(() => validateGemRuntime(invalidProgress), /数值无效/);
});
