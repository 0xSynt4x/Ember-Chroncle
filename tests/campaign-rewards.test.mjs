import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BANDIT_REWARDS, banditReward,
  PANTHEON_MAJOR, PANTHEON_MINOR, PANTHEON_GODS, pantheonGod, pantheonEffects,
  LABYRINTH_TIERS, labyrinthTier, ascendancyPointsFor,
  RESISTANCE_PENALTIES, resistancePenalty, resistancePenaltyStats,
  campaignRewardStats,
} from '../src/game/campaign-rewards.mjs';

test('bandits: Alira/Kraityn/Oak 3.19 stats, kill-all grants 1 passive point', () => {
  assert.deepEqual(BANDIT_REWARDS.map(entry => entry.id), ['alira', 'kraityn', 'oak', 'killAll']);
  assert.deepEqual(banditReward('alira').stats,
    { elementalResistance: .15, manaRegenFlat: 5, critMulti: .20 });
  assert.deepEqual(banditReward('kraityn').stats, {
    movementSpeed: .06, attackSpeed: .06, castSpeed: .06,
    attackDodgeChance: .03, spellDodgeChance: .03,
  });
  assert.deepEqual(banditReward('oak').stats,
    { lifeRegenPct: .01, physicalDamageReduction: .02, physicalPct: .20 });
  assert.equal(banditReward('killAll').passivePoints, 1);
  assert.deepEqual(banditReward('killAll').stats, {});
  for (const entry of BANDIT_REWARDS) {
    assert.equal(entry.act, 2);
    assert.ok(entry.lines.length && entry.lines.every(line => /[\u4e00-\u9fff]/.test(line)), entry.id);
  }
  assert.equal(banditReward('nobody'), null);
});

test('pantheon: 4 major with 3 upgrades, 8 minor with 1, all named and unlockable', () => {
  assert.equal(PANTHEON_MAJOR.length, 4);
  assert.equal(PANTHEON_MINOR.length, 8);
  assert.equal(PANTHEON_GODS.length, 12);
  assert.equal(new Set(PANTHEON_GODS.map(god => god.id)).size, 12);
  const upgradeIds = [];
  for (const god of PANTHEON_GODS) {
    assert.match(god.name, /之魂$/, god.id);
    assert.ok(god.en.startsWith('Soul of '), god.id);
    assert.ok(god.unlock.act >= 6 && god.unlock.act <= 10 && god.unlock.area && god.unlock.boss, god.id);
    assert.ok(god.base.length >= 1, god.id);
    assert.equal(god.upgrades.length, god.tier === 'major' ? 3 : 1, god.id);
    for (const effect of [...god.base, ...god.upgrades.flatMap(upgrade => upgrade.effects)]) {
      assert.ok(/[\u4e00-\u9fff]/.test(effect.text), `${god.id}: ${effect.text}`);
      assert.ok(effect.stats && Object.keys(effect.stats).length, `${god.id}: ${effect.text}`);
    }
    for (const upgrade of god.upgrades) {
      assert.ok(/[\u4e00-\u9fff]/.test(upgrade.boss) && /[\u4e00-\u9fff]/.test(upgrade.map) && upgrade.bossEn && upgrade.mapEn, upgrade.id);
      upgradeIds.push(upgrade.id);
    }
  }
  assert.equal(upgradeIds.length, 20);
  assert.equal(new Set(upgradeIds).size, 20);
  assert.equal(pantheonGod('lunaris').tier, 'major');
  assert.equal(pantheonGod('shakari').tier, 'minor');
  assert.equal(pantheonGod('zeus'), null);
});

test('pantheon 3.19 spot values: Ryslatha low-life flask recovery is the upgrade, not base', () => {
  const ryslatha = pantheonGod('ryslatha');
  assert.deepEqual(ryslatha.base.map(effect => effect.stats), [{ lifeFlaskChargesPer3Seconds: 3 }]);
  assert.deepEqual(ryslatha.upgrades[0].effects[0].stats, { lifeRecoveryFromFlasksPct: .60 });
  assert.equal(pantheonGod('arakaali').base[0].stats.dotDamageTakenPct, -.10);
  assert.equal(pantheonGod('tukohama').base[0].stats.physicalDamageReductionCap, .09);
  assert.equal(pantheonGod('garukhan').base[0].stats.shockEffectTakenPct, -.60);
});

test('pantheonEffects merges one major + one minor and only unlocked upgrades', () => {
  const base = pantheonEffects('lunaris', 'tukohama');
  assert.equal(base.stats.physicalDamageReductionPerNearbyEnemy, .01);
  assert.equal(base.stats.physicalDamageReductionPerSecondStationary, .03);
  assert.equal(base.conditions.physicalDamageReductionPerSecondStationary, 'stationary');
  assert.equal(base.stats.avoidProjectilesChance, undefined);

  const upgraded = pantheonEffects('lunaris', 'tukohama', ['lunaris-1', 'tukohama-1', 'solaris-1']);
  assert.equal(upgraded.stats.avoidProjectilesChance, .10);
  assert.equal(upgraded.stats.lifeRegenPct, .02);
  // solaris-1 belongs to a god that is not active and must not leak in.
  assert.equal(upgraded.stats.elementalDamageTakenPct, undefined);
  assert.ok(upgraded.lines.length > base.lines.length);

  assert.deepEqual(pantheonEffects(), { lines: [], stats: {}, conditions: {} });
  assert.throws(() => pantheonEffects('tukohama'), /大神无效/);
  assert.throws(() => pantheonEffects(null, 'lunaris'), /小神无效/);
  assert.throws(() => pantheonEffects('zeus'), /大神无效/);
});

test('labyrinth: normal/cruel/merciless/eternal, 2 ascendancy points each, trial areas', () => {
  assert.deepEqual(LABYRINTH_TIERS.map(tier => tier.id), ['normal', 'cruel', 'merciless', 'eternal']);
  assert.deepEqual(LABYRINTH_TIERS.map(tier => tier.name), ['普通迷宫', '残酷迷宫', '无情迷宫', '永恒迷宫']);
  assert.deepEqual(LABYRINTH_TIERS.map(tier => tier.areaLevel), [33, 55, 68, 75]);
  assert.deepEqual(LABYRINTH_TIERS.map(tier => tier.trials.length), [6, 3, 3, 6]);
  assert.ok(LABYRINTH_TIERS.every(tier => tier.ascendancyPoints === 2));
  assert.equal(labyrinthTier('eternal').requiresOffering, false); // 女神祭品已去掉
  assert.ok(LABYRINTH_TIERS.slice(0, 3).every(tier => !tier.requiresOffering));
  for (const tier of LABYRINTH_TIERS)
    for (const trial of tier.trials) assert.ok(trial.area, tier.id);
  assert.equal(ascendancyPointsFor(), 0);
  assert.equal(ascendancyPointsFor(['normal']), 2);
  assert.equal(ascendancyPointsFor(['normal', 'cruel', 'merciless', 'eternal']), 8);
  assert.throws(() => ascendancyPointsFor(['uber']), /迷宫层级无效/);
  assert.equal(labyrinthTier('uber'), null);
});

test('resistance penalty: -30 after act 5, -60 total after act 10, chaos included', () => {
  assert.deepEqual(RESISTANCE_PENALTIES, [{ afterAct: 5, total: -30 }, { afterAct: 10, total: -60 }]);
  assert.equal(resistancePenalty(0), 0);
  assert.equal(resistancePenalty(4), 0);
  assert.equal(resistancePenalty(5), -30);
  assert.equal(resistancePenalty(9), -30);
  assert.equal(resistancePenalty(10), -60);
  assert.deepEqual(resistancePenaltyStats(10), {
    fireResistance: -.6, coldResistance: -.6, lightningResistance: -.6, chaosResistance: -.6,
  });
  assert.deepEqual(resistancePenaltyStats(0), {
    fireResistance: 0, coldResistance: 0, lightningResistance: 0, chaosResistance: 0,
  });
});

test('campaignRewardStats aggregates bandit + pantheon + penalty + points', () => {
  const result = campaignRewardStats({
    bandit: 'alira', majorGod: 'brineKing', minorGod: 'shakari',
    pantheonUpgrades: ['brineKing-2'], completedLabyrinths: ['normal', 'cruel'],
    completedAct: 10,
  });
  assert.equal(result.stats.elementalResistance, .15);
  assert.equal(result.stats.manaRegenFlat, 5);
  assert.equal(result.stats.cannotBeFrozen, true);
  assert.equal(result.stats.chaosResistance, -.6);
  assert.equal(result.passivePoints, 0);
  assert.equal(result.ascendancyPoints, 4);
  assert.equal(result.resistancePenalty, -60);
  assert.ok(result.lines.some(line => line.includes('-60% 全部抗性')));

  const killAll = campaignRewardStats({ bandit: 'killAll', completedAct: 2 });
  assert.equal(killAll.passivePoints, 1);
  assert.equal(killAll.resistancePenalty, 0);
  assert.deepEqual(killAll.stats, {
    fireResistance: 0, coldResistance: 0, lightningResistance: 0, chaosResistance: 0,
  });

  assert.throws(() => campaignRewardStats({ bandit: 'nobody' }), /盗贼选择无效/);
});

test('exported data is frozen against accidental mutation', () => {
  assert.ok(Object.isFrozen(BANDIT_REWARDS));
  assert.ok(Object.isFrozen(banditReward('alira').stats));
  assert.ok(Object.isFrozen(pantheonGod('lunaris').upgrades[0].effects[0].stats));
  assert.ok(Object.isFrozen(LABYRINTH_TIERS[0].trials));
});
