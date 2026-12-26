import test from 'node:test';
import assert from 'node:assert/strict';
import { AILMENT_RULES, createAilmentModel, applyAilment, advanceAilments, propagateAilments, validateAilments } from '../src/combat/ailment-rules.mjs';

test('impale and wither rules are opt-in and independent', () => {
  const model = createAilmentModel({ puncture: { enabled: true, chance: 1, strength: .2 } });
  const target = {};
  assert.equal(applyAilment(target, 'puncture', model, { random: () => .5 }), true);
  assert.equal(target.ailments[0].strength, .2);
  for (const kind of Object.keys(AILMENT_RULES).filter(k => k !== 'puncture')) assert.equal(applyAilment(target, kind, model, { random: () => 0 }), false);
  assert.equal(createAilmentModel().puncture.enabled, false);
});

test('chance, duration and layer limits apply consistently, with lower boss caps', () => {
  const model = createAilmentModel({ wither: { enabled: true, chance: .5, duration: 7, maxStacks: 5, bossStacks: 2 } });
  const normal = {}, boss = {};
  assert.equal(applyAilment(normal, 'wither', model, { random: () => .5 }), false);
  for (let i = 0; i < 8; i++) applyAilment(normal, 'wither', model, { random: () => 0 });
  for (let i = 0; i < 8; i++) applyAilment(boss, 'wither', model, { random: () => 0, boss: true });
  assert.equal(normal.ailments[0].stacks, 5);
  assert.equal(boss.ailments[0].stacks, 2);
  assert.equal(normal.ailments[0].remaining, 7);
});

test('duration expires and explicit propagation is bounded to one hop', () => {
  const model = createAilmentModel({ wither: { enabled: true, chance: 1 } });
  const source = {}, a = {}, b = {};
  applyAilment(source, 'wither', model, { random: () => 0 });
  assert.equal(propagateAilments(source, [source, a, b], model, { random: () => 0 }), 2);
  assert.equal(b.ailments.length, 1); // propagation never recursively fans out
  assert.equal(advanceAilments(a, 5).length, 0);
});

test('save validation accepts omitted legacy state and rejects malformed state', () => {
  assert.equal(validateAilments(undefined), true);
  assert.equal(validateAilments([{ kind: 'wither', stacks: 2, strength: .1, remaining: 3 }]), true);
  assert.equal(validateAilments([{ kind: 'unknown', stacks: 1, strength: .1, remaining: 3 }]), false);
  assert.equal(validateAilments([{ kind: 'wither', stacks: 0, strength: .1, remaining: 3 }]), false);
  assert.equal(validateAilments([{ kind: 'wither', stacks: 1, strength: .1, remaining: 3 }, { kind: 'wither', stacks: 1, strength: .1, remaining: 2 }]), false);
});
