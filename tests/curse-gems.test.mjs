import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,generateItem,getStats,perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {POB_UNIQUES,pobUniqueStats} from '../src/items/pob-uniques.mjs';
import {applyCurseGems,curseResistReduction,curseDamageTakenMultiplier,
  curseDamageTakenIncreased,curseEnemyDamageLess,curseEnemyAccuracyReduced,
  curseActionSpeedLess,curseExpirySlow,curseAilmentChance,curseAilmentFaster,
  curseFlatPhysicalTaken,curseFlatChaosTaken,sniperSplitCount,doomAt,
  activeCurse,curseCritBonus,equippedCurseGems,enemyMarked,enemyCursed} from '../src/skills/curse-gems.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function setup(gemIds, supportIds = []) {
  const s = createGame('witch', 99);
  s.level = 100; equipGemAttributes(s); s.zoneId = s.highestZone = 6;
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(
    Array(6).fill('白'), [[0,1,2,3,4,5]]);
  s.socketSlot = 'body';
  let index = 0;
  const place = id => {
    const instance = createGemInstance(s, id, {level:20});
    const result = perform(s, 'gem-socket', {slot:'body', index:index++, id:instance.id});
    assert.ok(result.ok, result.message);
  };
  place('fireball');
  gemIds.forEach(place);
  supportIds.forEach(place);
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e7, maxHp:1e7, interval:10, monsterMods:[]});
  s.mana = getStats(s).manaCap;
  return s;
}

test('socketed hex auto-casts and lowers elemental resistance by the level row', () => {
  const s = setup(['mechanic-curse-frailty']);
  delete s.enemy.curseGems;
  const applied = applyCurseGems(s, getStats(s), 'tick');
  assert.deepEqual(applied, ['mechanic-curse-frailty']);
  // Level 20 Elemental Weakness (3.19): -39% all elemental resistances.
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'fire') - .39) < 1e-9);
  assert.equal(curseResistReduction(s, s.enemy, 'chaos'), 0);
});

test('hex limit is one without additional curse; mark coexists', () => {
  const s = setup(['mechanic-curse-frailty', 'pob-vulnerability', 'pob-assassins-mark']);
  applyCurseGems(s, getStats(s), 'tick');
  assert.ok(s.enemy.curseGems['mechanic-curse-frailty']);
  assert.equal(s.enemy.curseGems['pob-vulnerability'], undefined);
  assert.ok(s.enemy.curseGems['pob-assassins-mark']);
  const crit = curseCritBonus(s, s.enemy);
  assert.ok(Math.abs(crit.chance - .015) < 1e-9);
  assert.ok(Math.abs(crit.multi - .49) < 1e-9);
});

test('additionalCurse raises the hex limit', () => {
  const s = setup(['mechanic-curse-frailty', 'pob-vulnerability']);
  const stats = {...getStats(s), additionalCurse:1};
  applyCurseGems(s, stats, 'tick');
  assert.ok(s.enemy.curseGems['pob-vulnerability']);
  const mult = curseDamageTakenMultiplier(s, s.enemy, {parts:{physical:100}});
  assert.ok(Math.abs(mult - 1.39) < 1e-9);
});

test('3.19 hex rarity tiers: 33% less vs rare, 66% less vs unique/boss', () => {
  const s = setup(['pob-enfeeble']);
  s.enemy.isBoss = true; delete s.enemy.curseGems;
  applyCurseGems(s, getStats(s), 'tick');
  // Level 20 vs rare/unique row -15% (3.19), times 0.34 on a boss.
  assert.ok(Math.abs(curseEnemyDamageLess(s, s.enemy) - .15 * .34) < 1e-9);
  assert.ok(Math.abs(curseEnemyAccuracyReduced(s, s.enemy) - .19 * .34) < 1e-9);
  const rare = setup(['pob-enfeeble']);
  rare.enemy.rarity = 'rare'; delete rare.enemy.curseGems;
  applyCurseGems(rare, getStats(rare), 'tick');
  assert.ok(Math.abs(curseEnemyDamageLess(rare, rare.enemy) - .15 * .67) < 1e-9);
  const s2 = setup(['mechanic-curse-chains']);
  applyCurseGems(s2, getStats(s2), 'tick');
  assert.ok(Math.abs(curseActionSpeedLess(s2, s2.enemy) - .29) < 1e-9);
  // Temporal Chains expiry slow: 40% in 3.19.
  assert.ok(Math.abs(curseExpirySlow(s2, s2.enemy) - .4) < 1e-9);
});

test('blasphemy has no less penalty in 3.19; hextouch applies on hit only', () => {
  const s = setup(['mechanic-curse-abyss'], ['pob-support-blasphemy']);
  assert.equal(equippedCurseGems(s, getStats(s))[0].mode, 'blasphemy');
  applyCurseGems(s, getStats(s), 'tick');
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'chaos') - .29) < 1e-9);
  const s2 = setup(['pob-flammability'], ['pob-support-hextouch']);
  applyCurseGems(s2, getStats(s2), 'tick');
  assert.equal(s2.enemy.curseGems?.['pob-flammability'], undefined);
  applyCurseGems(s2, getStats(s2), 'hit');
  assert.ok(Math.abs(curseResistReduction(s2, s2.enemy, 'fire') - .44) < 1e-9);
});

test('curse gem is not the main skill and combat runs with it socketed', () => {
  const s = setup(['pob-vulnerability', 'pob-poachers-mark']);
  advanceGame(s, 30);
  assert.ok(s.kills > 0 || s.enemy.hp < 1e7);
});

test('specific curse effect and mark effect scale only their own curse', () => {
  const s = setup(['mechanic-curse-frailty', 'pob-assassins-mark']);
  delete s.enemy.curseGems;
  const stats = {...getStats(s), frailtyCurseEffectPct:.5, markEffectPct:.2,
    chainsCurseEffectPct:.9, abyssCurseEffectPct:.9};
  applyCurseGems(s, stats, 'tick');
  // Elemental Weakness -39% at level 20 (3.19), scaled by its own +50% only.
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'fire') - .585) < 1e-9);
  // Assassin's Mark crit bonus scaled by mark effect +20%.
  const crit = curseCritBonus(s, s.enemy);
  assert.ok(Math.abs(crit.chance - .015 * 1.2) < 1e-9);
  assert.ok(Math.abs(crit.multi - .49 * 1.2) < 1e-9);
  assert.equal(enemyMarked(s, s.enemy), true);
  assert.equal(enemyCursed(s, s.enemy), true);
});

test('Doom: self-cast hex gains 10/s up to 30, effect joins increased pool', () => {
  const s = setup(['mechanic-curse-frailty']);
  delete s.enemy.curseGems;
  applyCurseGems(s, getStats(s), 'tick');
  const entry = s.enemy.curseGems['mechanic-curse-frailty'];
  assert.equal(doomAt(entry, s.elapsed), 0);
  assert.equal(doomAt(entry, s.elapsed + 1), 10);
  assert.equal(doomAt(entry, s.elapsed + 10), 30);
  s.elapsed += 3;
  // 30 Doom = +30% increased curse effect in the pool.
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'fire') - .39 * 1.3) < 1e-9);
});

test('Doomsday: no Doom during the 1s area, then maximum Doom', () => {
  const s = setup(['mechanic-curse-frailty']);
  delete s.enemy.curseGems;
  const stats = {...getStats(s), doomsday:true};
  applyCurseGems(s, stats, 'tick');
  const entry = s.enemy.curseGems['mechanic-curse-frailty'];
  assert.equal(doomAt(entry, s.elapsed + .5), 0);
  assert.equal(doomAt(entry, s.elapsed + 1), 30);
  s.elapsed += 1;
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'fire') - .39 * 1.3) < 1e-9);
});

test('Fated End (3.19): Doom counts twice, hex expires 0.5s after max Doom', () => {
  const s = setup(['mechanic-curse-frailty']);
  delete s.enemy.curseGems;
  const stats = {...getStats(s), fatedEnd:1, fatedEndDoomGainRatePct:0};
  applyCurseGems(s, stats, 'tick');
  const entry = s.enemy.curseGems['mechanic-curse-frailty'];
  assert.ok(Math.abs(entry.until - s.elapsed - 3.5) < 1e-9);
  s.elapsed += 3;
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'fire') - .39 * 1.6) < 1e-9);
});

test('Fated End (3.19): reduced Doom gain rolls change live gain and expiry with the original sign', () => {
  const def = POB_UNIQUES.find(item => item.english === 'Fated End');
  const line = def.lines.find(line => line.text === 'Hexes have (-20-20)% reduced Doom gain rate');
  assert.deepEqual(line.ranges, [{min:-20,max:20,step:1}]);
  for (const [edge, pct, perSecond] of [['min',.2,12], ['max',-.2,8]]) {
    const s = setup(['mechanic-curse-frailty']);
    const item = {uniqueId:def.id,
      uniqueValues:def.lines.map(line => line.ranges.map(range => range[edge]))};
    const uniqueStats = pobUniqueStats(item, s).global;
    assert.equal(uniqueStats.fatedEndDoomGainRatePct, pct, edge);
    delete s.enemy.curseGems;
    applyCurseGems(s, {...getStats(s), ...uniqueStats}, 'tick');
    const entry = s.enemy.curseGems['mechanic-curse-frailty'];
    assert.equal(doomAt(entry, s.elapsed + 1), perSecond, edge);
    assert.ok(Math.abs(entry.until - s.elapsed - (30 / perSecond + .5)) < 1e-9, edge);
  }
});

test('curseEffectLessPct is a separate less multiplier', () => {
  const s = setup(['mechanic-curse-frailty']);
  delete s.enemy.curseGems;
  const stats = {...getStats(s), curseEffectLessPct:.2};
  applyCurseGems(s, stats, 'tick');
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'fire') - .39 * .8) < 1e-9);
});

test('Mark On Hit: attack hit on rare/unique only, reduced effect in pool, 4s cooldown', () => {
  const s = setup(['pob-assassins-mark'], ['pob-support-mark-on-hit']);
  delete s.enemy.curseGems;
  // Normal enemy: no trigger.
  applyCurseGems(s, getStats(s), 'hit', {attack:true});
  assert.equal(s.enemy.curseGems?.['pob-assassins-mark'], undefined);
  s.enemy.rarity = 'rare';
  // Spell hit: no trigger.
  applyCurseGems(s, getStats(s), 'hit', {attack:false});
  assert.equal(s.enemy.curseGems?.['pob-assassins-mark'], undefined);
  applyCurseGems(s, getStats(s), 'hit', {attack:true});
  const entry = s.enemy.curseGems['pob-assassins-mark'];
  assert.ok(entry);
  // Level 20 Mark On Hit: 21% reduced effect, in the increased pool.
  assert.ok(Math.abs(entry.scale - .79) < 1e-9);
  // Cooldown blocks reapplication for 4s.
  delete s.enemy.curseGems['pob-assassins-mark'];
  applyCurseGems(s, getStats(s), 'hit', {attack:true});
  assert.equal(s.enemy.curseGems['pob-assassins-mark'], undefined);
  s.elapsed += 4;
  applyCurseGems(s, getStats(s), 'hit', {attack:true});
  assert.ok(s.enemy.curseGems['pob-assassins-mark']);
});

test('per-curse secondary effects (3.19 rows)', () => {
  const s = setup(['pob-flammability']);
  applyCurseGems(s, getStats(s), 'tick');
  assert.ok(Math.abs(curseAilmentChance(s, s.enemy).ignite - .25) < 1e-9);
  const v = setup(['pob-vulnerability']);
  applyCurseGems(v, getStats(v), 'tick');
  assert.ok(Math.abs(curseAilmentChance(v, v.enemy).bleed - .2) < 1e-9);
  assert.ok(Math.abs(curseAilmentFaster(v, v.enemy) - .2) < 1e-9);
  assert.ok(Math.abs(curseDamageTakenIncreased(v, v.enemy, {type:'physical'}) - .39) < 1e-9);
  const d = setup(['mechanic-curse-abyss']);
  applyCurseGems(d, getStats(d), 'tick');
  // Despair flat chaos taken 46-57 at level 20, average 51.5.
  assert.ok(Math.abs(curseFlatChaosTaken(d, d.enemy) - 51.5) < 1e-9);
  assert.ok(Math.abs(curseDamageTakenIncreased(d, d.enemy,
    {type:'chaos', kind:'dot'}) - .25) < 1e-9);
  const p = setup(['pob-poachers-mark']);
  applyCurseGems(p, getStats(p), 'tick');
  // Poacher's Mark flat physical taken 30-45 at level 20, average 37.5.
  assert.ok(Math.abs(curseFlatPhysicalTaken(p, p.enemy) - 37.5) < 1e-9);
  const sn = setup(['pob-snipers-mark']);
  applyCurseGems(sn, getStats(sn), 'tick');
  // Sniper's Mark 3.19: 35% increased projectile damage taken, split 4.
  assert.ok(Math.abs(curseDamageTakenIncreased(sn, sn.enemy,
    {type:'physical', isProjectile:true}) - .35) < 1e-9);
  assert.equal(sniperSplitCount(sn, sn.enemy), 4);
  const pu = setup(['pob-punishment']);
  applyCurseGems(pu, getStats(pu), 'tick');
  pu.enemy.hp = pu.enemy.maxHp * .4;
  assert.ok(Math.abs(curseDamageTakenIncreased(pu, pu.enemy,
    {type:'fire'}) - .78) < 1e-9);
});
