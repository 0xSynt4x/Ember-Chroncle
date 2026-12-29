import test from 'node:test';
import assert from 'node:assert/strict';
import {pantheonRuntimeStats} from '../src/game/campaign-rewards.mjs';
import {createGame,getStats,perform,generateItem} from '../src/core/engine.mjs';
import {SLOTS} from '../src/core/data.mjs';
import {ACT_FINAL_ZONES,ZONES} from '../src/core/data.mjs';

test('pantheon runtime: conditional effects settle per context', () => {
  const lunaris = pantheonRuntimeStats('lunaris', 'gruthkul',
    ['lunaris-1', 'lunaris-2', 'gruthkul-1'],
    {nearbyEnemies: 20, hitRecently: true, hitsTakenRecently: 9, inCombat: true});
  assert.equal(lunaris.physicalReduction, .08 + .05);
  assert.equal(lunaris.movementSpeed, .08);
  assert.equal(lunaris.avoidProjectilesChance, .10);
  assert.equal(lunaris.elementalDamageTakenLessPct, .06);
  assert.equal(lunaris.enemyAttackSpeedReducedPct, .08);

  const solaris = pantheonRuntimeStats('solaris', null, ['solaris-1', 'solaris-2'],
    {nearbyEnemies: 1, hitRecently: false, takenCritRecently: true});
  assert.equal(solaris.physicalReduction, .06);
  assert.equal(solaris.elementalDamageTakenLessPct, .08);
  assert.equal(solaris.noExtraCritDamageTaken, 1);
  const solarisHit = pantheonRuntimeStats('solaris', null, ['solaris-1'],
    {nearbyEnemies: 3, hitRecently: true});
  assert.equal(solarisHit.physicalReduction, undefined);
  assert.equal(solarisHit.elementalDamageTakenLessPct, undefined);

  const arakaali = pantheonRuntimeStats('arakaali', 'tukohama',
    ['arakaali-1', 'arakaali-2', 'arakaali-3', 'tukohama-1'],
    {stoppedTakingDotRecently: true, stationarySeconds: 5, inCombat: true});
  assert.equal(arakaali.damageTakenFromDotPct, -.10);
  assert.equal(arakaali.lifeRecoveryRatePct, .20);
  assert.equal(arakaali.energyShieldRecoveryRatePct, .20);
  assert.equal(arakaali.debuffExpireFasterPct, .20);
  assert.equal(arakaali.chaosResistanceAgainstDotPct, .40);
  assert.equal(arakaali.physicalReduction, .09);
  assert.equal(arakaali.lifeRegenPct, .02);

  const brine = pantheonRuntimeStats('brineKing', 'garukhan',
    ['brineKing-1', 'brineKing-2', 'brineKing-3', 'garukhan-1'],
    {stunnedOrBlockedStunRecently: true});
  assert.equal(brine.pantheonStunImmune, 1);
  assert.equal(brine.stunRecovery, .30);
  assert.equal(brine.freezeImmune, 1);
  assert.equal(brine.chillEffectTakenPct, -.50);
  assert.equal(brine.shockEffectTakenPct, -.60);
  assert.equal(brine.blindImmune, 1);
  assert.equal(brine.maimImmune, 1);

  const minor = pantheonRuntimeStats(null, 'shakari', ['shakari-1'],
    {onCausticGround: true});
  assert.equal(minor.poisonDurationTakenLessPct, .50);
  assert.equal(minor.poisonImmuneAtStacks, 3);
  assert.equal(minor.chaosDamageTakenLessPct, .05);
  assert.equal(minor.chaosDotTakenReducedPct, .30); // 5% chaos + 25% caustic-ground DoT

  const ryslatha = pantheonRuntimeStats(null, 'ryslatha', ['ryslatha-1'],
    {lifeFlaskUsedRecently: false, lowLife: true});
  assert.equal(ryslatha.lifeFlaskChargesPer3s, 3);
  assert.equal(ryslatha.flaskLifeRecoveryPct, .60);
  const ryslathaUsed = pantheonRuntimeStats(null, 'ryslatha', [],
    {lifeFlaskUsedRecently: true});
  assert.equal(ryslathaUsed.lifeFlaskChargesPer3s, undefined);

  const yugul = pantheonRuntimeStats(null, 'yugul', ['yugul-1'], {});
  assert.equal(yugul.reducedReflectedDamageTakenPct, .50);
  assert.equal(yugul.reflectHexChance, .50);
  assert.equal(yugul.reducedCurseEffectOnPlayerPct, .30);

  const abberath = pantheonRuntimeStats(null, 'abberath', ['abberath-1'],
    {onBurningGround: true});
  assert.equal(abberath.igniteDurationTakenPct, -.60);
  assert.equal(abberath.unaffectedByBurningGround, 1);
  assert.equal(abberath.movementSpeed, .10);

  const ralakesh = pantheonRuntimeStats(null, 'ralakesh', ['ralakesh-1'],
    {inCombat: true});
  assert.equal(ralakesh.physicalDotDamageTakenLessPct, .25);
  assert.equal(ralakesh.corruptedBloodImmuneAtStacks, 5);
});

test('bandit dodge/physical reduction/mana regen reach the panel', () => {
  const s = createGame('ranger', 42);
  const base = getStats(s);
  s.bandit = 'kraityn';
  const kraityn = getStats(s);
  assert.equal(kraityn.attackDodgeChance, .03);
  assert.equal(kraityn.spellDodge, .03);
  s.bandit = 'oak';
  const oak = getStats(s);
  assert.equal(oak.physicalReduction, (base.physicalReduction || 0) + .02);
  assert.ok(oak.regen > base.regen, 'oak life regen settles');
  s.bandit = 'alira';
  const alira = getStats(s);
  assert.ok(alira.manaRegen > base.manaRegen, 'alira mana regen settles');
  assert.ok(Math.abs((alira.manaRegen - base.manaRegen)
    - 5 * (1 + alira.manaRegenPct) * alira.manaRecoveryMod) < 1e-9);
});

test('pantheon selection requires the god unlock boss', () => {
  const s = createGame('ranger', 7);
  assert.equal(perform(s, 'pantheon', {tier: 'major', id: 'lunaris'}).ok, false);
  const zone = ZONES.findIndex(z => z.act === 8 && z.name === '港湾大桥');
  s.bosses[zone] = 1;
  assert.equal(perform(s, 'pantheon', {tier: 'major', id: 'lunaris'}).ok, true);
  assert.equal(s.pantheonMajor, 'lunaris');
});

test('labyrinth order enforced, eternal needs no offering', () => {
  const s = createGame('ranger', 9);
  s.level = 100;
  for (const {id} of SLOTS) if (id !== 'weapon' && id !== 'offhand' && id !== 'body') s.equipment[id] = generateItem(s, 80, 'rare', id);
  s.equipment.weapon = generateItem(s, 80, 'rare', 'weapon', 'bow');
  s.playerHp = getStats(s).maxHp;
  for (const zone of ACT_FINAL_ZONES) s.bosses[zone] = 1;
  assert.equal(perform(s, 'labyrinth', {id: 'eternal'}).ok, false);
  assert.equal(perform(s, 'labyrinth', {id: 'normal'}).ok, true);
  assert.equal(perform(s, 'labyrinth', {id: 'cruel'}).ok, true);
  assert.equal(perform(s, 'labyrinth', {id: 'merciless'}).ok, true);
  assert.equal(perform(s, 'labyrinth', {id: 'eternal'}).ok, true); // 无祭品直接进
  assert.deepEqual(s.labyrinths, ['normal', 'cruel', 'merciless', 'eternal']);
});

test('resistance penalty applies in full to chaos resistance', () => {
  const s = createGame('ranger', 11);
  const before = getStats(s).uncappedResistances.chaos;
  s.bosses[ACT_FINAL_ZONES[9]] = 1;
  const after = getStats(s);
  assert.ok(Math.abs((before - after.uncappedResistances.chaos) - .6) < 1e-9,
    `${before} -> ${after.uncappedResistances.chaos}`);
});

test('pantheon upgrades lock to the 3.19 season allocation, all in the map pool', async () => {
  const {PANTHEON_GODS} = await import('../src/game/campaign-rewards.mjs');
  const {MAP_CATALOG} = await import('../src/data/map-data.mjs');
  const upgrades = PANTHEON_GODS.flatMap(g => g.upgrades);
  assert.equal(upgrades.length, 20);
  for (const u of upgrades) {
    const map = MAP_CATALOG.find(m => m.en === u.mapEn);
    assert.ok(map, `${u.id} ${u.mapEn} in 3.19 map pool`);
    assert.equal(map.name, u.map, u.id);
  }
  const byId = Object.fromEntries(upgrades.map(u => [u.id, u]));
  assert.equal(byId['lunaris-2'].mapEn, 'Necropolis');
  assert.equal(byId['solaris-3'].bossEn, 'Kitava, The Destroyer');
  assert.equal(byId['brineKing-3'].boss, '复生者莫薇儿');
  assert.equal(byId['shakari-1'].mapEn, 'Grave Trough');
});
