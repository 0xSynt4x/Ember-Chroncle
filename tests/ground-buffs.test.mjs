import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, getStats} from '../src/core/engine.mjs';
import {createGround, groundActive, CONSECRATED_DURATION} from '../src/game/ground-buffs.mjs';
import {ascLineStats} from '../src/game/ascendancy-effects.mjs';

test('奉献地面：玩家每秒回复6%生命、诅咒效果减半，4秒过期', () => {
  const s = createGame('templar', 1);
  assert.equal(getStats(s).lifeRegenPct, 0);
  createGround(s, 'consecrated', CONSECRATED_DURATION, {});
  const during = getStats(s);
  assert.equal(during.lifeRegenPct, .06);
  assert.equal(during.reducedCurseEffectOnPlayerPct, .5);
  s.elapsed += 4.1;
  assert.equal(groundActive(s, 'consecrated'), false);
  assert.equal(getStats(s).lifeRegenPct, 0);
});

test('刷新只延长时间不叠加', () => {
  const s = createGame('templar', 1);
  createGround(s, 'consecrated', 4, {});
  s.elapsed += 2;
  createGround(s, 'consecrated', 4, {});
  assert.equal(s.groundBuffs.consecratedUntil, 6);
  assert.equal(getStats(s).lifeRegenPct, .06);
});

test('污秽地面替代：敌人全抗-10%、暴击率提高100%，玩家不回血', () => {
  const s = createGame('templar', 1);
  const base = getStats(s);
  createGround(s, 'consecrated', 4, {profaneInstead: 1});
  assert.equal(groundActive(s, 'profane'), true);
  assert.equal(groundActive(s, 'consecrated'), false);
  const stats = getStats(s);
  assert.equal(stats.enemyElementalResistance, -.1);
  assert.equal(stats.enemyChaosResistance, -.1);
  assert.equal(stats.critChancePct - base.critChancePct, 1);
  assert.equal(stats.lifeRegenPct, 0);
});

test('判官升华词条映射为地面标记而非常驻平板', () => {
  assert.deepEqual(ascLineStats('You have Consecrated Ground around you while stationary'),
    {stationaryConsecrated: 1});
  assert.deepEqual(ascLineStats('Consecrated Ground you create applies 15% increased Damage taken to Enemies'),
    {consecratedDamageTakenPct: .15});
  assert.deepEqual(ascLineStats('Effects of Consecrated Ground you create Linger for 4 seconds'),
    {consecratedLingerSeconds: 4});
  assert.deepEqual(ascLineStats('10% chance to create Consecrated Ground when you Hit a Rare or Unique Enemy, lasting 8 seconds'),
    {consecratedOnHitChance: .1, consecratedOnHitDuration: 8});
});
