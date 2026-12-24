import test from 'node:test';
import assert from 'node:assert/strict';
import {addRecoup, newRecoup, recoupRates, tickRecoup, validateRecoup} from '../src/combat/recoup.mjs';

const caps = {maxHp:1000, manaCap:600, barrierMax:300};
const snapshot = () => ({playerHp:100, mana:30, barrier:0, recoup:newRecoup()});

test('承伤补偿以同一笔伤害分别计算三种资源，在随后十六帧均匀回复', () => {
  const state = snapshot();
  addRecoup(state, {lifeRecoup:.4, manaRecoup:.1, esRecoup:.2}, 160);
  assert.deepEqual(recoupRates(state), {life:16, mana:4, es:8});
  for (let frame = 0; frame <= 16; frame++) {
    assert.equal(state.playerHp, 100 + 4 * frame);
    assert.equal(state.mana, 30 + frame);
    assert.equal(state.barrier, 2 * frame);
    tickRecoup(state, caps, .25);
  }
  assert.equal(state.playerHp, 164);
  assert.deepEqual(state.recoup, []);
});

test('同帧合并多次受击，跨帧独立过期，换装后仍按受击时的比例回复', () => {
  const state = snapshot();
  const stats = {...caps, lifeRecoup:.25};
  addRecoup(state, stats, 160);
  stats.lifeRecoup = .1;
  addRecoup(state, stats, 80);
  assert.equal(state.recoup.length, 1);
  tickRecoup(state, stats, 1);
  assert.equal(state.playerHp, 112);
  addRecoup(state, stats, 320);
  assert.equal(recoupRates(state).life, 20);
  stats.lifeRecoup = 0;
  tickRecoup(state, stats, 3);
  assert.equal(state.playerHp, 172);
  assert.equal(recoupRates(state).life, 8);
  tickRecoup(state, stats, 2);
  assert.equal(state.playerHp, 180);
  assert.deepEqual(state.recoup, []);
});

test('生命、魔力和护盾各自遵守可用上限，满额期间丢弃溢出，剩余补偿按时生效', () => {
  const state = {...snapshot(), playerHp:999, mana:600, barrier:300};
  addRecoup(state, {lifeRecoup:1, manaRecoup:.5, esRecoup:.25}, 160);
  tickRecoup(state, caps, 3);
  assert.deepEqual([state.playerHp, state.mana, state.barrier], [1000, 600, 300]);
  state.playerHp -= 100;
  state.mana -= 100;
  state.barrier -= 100;
  tickRecoup(state, caps, 1);
  assert.deepEqual([state.playerHp, state.mana, state.barrier], [940, 520, 210]);
  assert.deepEqual(state.recoup, []);
});

test('无补偿、零伤害及致死伤害不新增回复，持续连击最多保留十六组', () => {
  const state = snapshot();
  addRecoup(state, {}, 100);
  addRecoup(state, {lifeRecoup:1}, 0);
  assert.deepEqual(state.recoup, []);
  for (let frame = 0; frame < 100; frame++) {
    tickRecoup(state, caps);
    addRecoup(state, {lifeRecoup:.25}, 4);
    addRecoup(state, {manaRecoup:.25}, 4);
    validateRecoup(state);
  }
  assert.equal(state.recoup.length, 16);
  assert.deepEqual(recoupRates(state), {life:4, mana:4, es:0});
  state.playerHp = 0;
  tickRecoup(state, caps);
  assert.equal(state.playerHp, 0);
  state.recoup = newRecoup();
  addRecoup(state, {lifeRecoup:.5}, 4);
  assert.deepEqual(state.recoup, []);
});

test('承伤补偿拒绝超时、重复时刻、倒序、非法回复值和死亡期间的伪造记录', () => {
  const state = snapshot();
  const row = {ticks:12, life:1, mana:0, es:0};
  const invalid = [
    null, {}, [null], [row, row], [row, {...row, ticks:10}], Array(17).fill(row),
    ...[0, -1, .1, 17, '1', Infinity].map(ticks => [{...row, ticks}]),
    ...[0, -1, null, '1', NaN, Infinity, 1e15].map(life => [{...row, life}]),
    [{...row, es:-1}], [{...row, mana:NaN}], [{...row, extra:3}],
  ];
  for (const recoup of invalid) assert.throws(() => validateRecoup({...state, recoup}), /补偿/);
  assert.throws(() => validateRecoup({...state, recoup:[row], recovery:.25}), /补偿/);
  assert.throws(() => validateRecoup({...state, recoup:[row], playerHp:0}), /补偿/);
  assert.throws(() => tickRecoup({...state, recoup:[row]}, caps, .1), /时钟/);
});
