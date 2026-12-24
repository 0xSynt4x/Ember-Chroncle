import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';

const cases = [
  ['summon-chaos-golem', 'chaos'],
  ['summon-chaos-golem-maelstrom', 'chaos'],
  ['summon-flame-golem-meteor', 'fire'],
];

for (const [skillId, expectedKind] of cases) {
test(`${skillId} applies native ${expectedKind} damage during idle combat and resumes after saving`, () => {
    const state = createGame('scion', 88120);
    state.level = 100;
    equipGemAttributes(state);
    const instance = createGemInstance(state, skillId, {level:20});
    assert.ok(perform(state, 'skill', {skillId}).ok);
    assert.equal(state.gemInstances[instance.id].definitionId, skillId);
    state.playerHp = getStats(state).maxHp;
    state.mana = getStats(state).manaCap;
    state.running = true;
    state.autoFlask = false;
    advanceGame(state, 0.25);
    Object.assign(state.enemy, {hp:900_000_000, maxHp:900_000_000, damage:0, interval:10});

    const deadline = state.elapsed + 30;
    while (!state.enemy.ailments.some(effect => effect.kind === 'native-dot' && effect.damageType === expectedKind) && state.elapsed < deadline) {
      advanceGame(state, 0.25);
    }
    assert.ok(state.enemy.ailments.some(effect => effect.kind === 'native-dot' && effect.damageType === expectedKind));
    const saved = deserializeGame(serializeGame(state));
    const overlapping = deserializeGame(serializeGame(state));
    const activeDot = overlapping.enemy.ailments.find(effect => effect.kind === 'native-dot' && effect.damageType === expectedKind);
    overlapping.enemy.ailments.push({...activeDot, rate:activeDot.rate / 2});
    const damage = saved.enemy.dotDamage || 0;
    advanceGame(saved, 0.5);
    advanceGame(overlapping, 0.5);
    assert.ok(saved.enemy.dotDamage > damage);
    assert.equal(overlapping.enemy.dotDamage, saved.enemy.dotDamage, 'overlapping areas apply only the strongest damage rate');
  });
}

