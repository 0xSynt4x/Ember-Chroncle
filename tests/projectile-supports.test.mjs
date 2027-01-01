// Additional-projectile support audit (user feedback 2026-12-28):
// counts, damage penalty and mana multiplier per gem at level 20, and
// pack settlement: one hit on the leader, extra projectiles spread to
// the pack share (they must not shotgun the leader as repeat hits).
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, getStats, perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {gemSupportManaMultiplier} from '../src/skills/gem-levels.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

// [id, additionalProjectiles, damageMore, manaMultiplier]
const TABLE = [
  ['pob-support-lesser-multiple-projectiles', 2, .94, 1.3],
  ['pob-support-greater-multiple-projectiles', 4, .74, 1.5],
  ['pob-support-volley', 2, .97, 1.3],
  ['pob-support-greater-volley', 4, .79, 1.5],
  ['pob-support-arrow-nova', 4, .84, 1.5],
  ['pob-support-barrage', 3, .38, 1.5], // PoB v2.21.1: 62% less, 150% mana
  ['pob-support-fork', 0, 1.09, 1.3],
  ['pob-support-chain', 0, .89, 1.5], // 3.19 mana multiplier 150%
];

function encounter(supportId) {
  const state = createGame('ranger', 777);
  state.level = 100;
  equipGemAttributes(state);
  perform(state, 'gem-unsocket', {slot: 'weapon', index: 0});
  const skill = createGemInstance(state, 'pob-burning-arrow', {level: 20});
  perform(state, 'gem-socket', {slot: 'weapon', index: 0, id: skill.id});
  if (supportId) {
    const support = createGemInstance(state, supportId, {level: 20});
    const result = perform(state, 'gem-socket',
      {slot: 'weapon', index: 1, id: support.id});
    assert.ok(result.ok, result.message);
  }
  const stats = getStats(state);
  state.running = true;
  state.autoFlask = false;
  state.mana = 9999;
  state.playerHp = stats.maxHp;
  advanceGame(state, .25);
  Object.assign(state.enemy,
    {hp: 1e9, maxHp: 1e9, damage: 1, interval: 10, rarity: 'rare', isBoss: false});
  state.enemy.pack = {size: 7, alive: 7, memberHp: 1e6, minionHp: 6e6,
    minionMaxHp: 6e6, leaderAlive: true, phase: 'leader', lastHp: 1e9,
    looted: 0, minionsLooted: 0, summary: {equip: 0, currency: 0}};
  state.enemy.packSize = 7;
  const actions = state.actionCount;
  for (let i = 0; i < 20; i++) advanceGame(state, .25);
  const per = Math.max(1, state.actionCount - actions);
  return {state, stats, bonuses: supportBonuses(state, stats),
    leaderPerAction: (1e9 - state.enemy.hp) / per,
    minionPerAction: (6e6 - state.enemy.pack.minionHp) / per};
}

test('projectile supports: count, damage penalty and mana multiplier per gem', () => {
  for (const [id, additional, damageMore, manaMultiplier] of TABLE) {
    const {stats, bonuses} = encounter(id);
    assert.equal(stats.additionalProjectiles, additional, id + ' additional');
    const more = id === 'pob-support-barrage' ? bonuses.damage
      : id === 'pob-support-chain' ? bonuses.hitMore : bonuses.projectileMore;
    assert.ok(Math.abs(more - damageMore) < 1e-9, `${id} damage ${more}`);
    assert.equal(gemSupportManaMultiplier(id, 20), manaMultiplier, id + ' mana');
  }
});

test('extra projectiles spread to the pack, they do not shotgun the leader', () => {
  const base = encounter(null);
  for (const [id, additional, damageMore] of TABLE) {
    const run = encounter(id);
    // Leader takes one hit at the penalised damage (ignite variance
    // aside), never (1 + additional) full hits.
    assert.ok(run.leaderPerAction < base.leaderPerAction * 1.3,
      `${id} leader ${run.leaderPerAction} vs base ${base.leaderPerAction}`);
    if (additional > 0) {
      // Spread share: .25 of dealt damage per additional projectile.
      const share = run.minionPerAction / run.leaderPerAction;
      assert.ok(Math.abs(share - .25 * additional) < .15,
        `${id} spread share ${share}`);
    }
  }
});

test('Barrage Support attack time grows 5% per projectile fired in 3.19', () => {
  const base = encounter(null);
  const barrage = encounter('pob-support-barrage');
  assert.ok(Math.abs(barrage.stats.interval / base.stats.interval - 1.2) < 1e-9,
    '4 projectiles -> +20% attack time');
});
