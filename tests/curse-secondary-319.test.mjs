import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,generateItem,getStats,perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {applyCurseGems,curseOnHitGains,curseOnKillGains,
  curseEnemyAccuracyReduced} from '../src/skills/curse-gems.mjs';
import {newRage,scheduleRageRegen,tickRage} from '../src/combat/rage.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function setup(gemIds = [], mainId = 'fireball') {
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
  place(mainId);
  gemIds.forEach(place);
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e9, maxHp:1e9, interval:10, monsterMods:[]});
  s.mana = getStats(s).manaCap;
  return s;
}
// Stamp a curse entry directly (itemCurse persists without a socketed
// gem, scale 1 = no rarity/doom drift during the measurement).
function stamp(s, id, scale = 1) {
  s.enemy.curseGems = {[id]: {until:s.elapsed + 100, appliedAt:s.elapsed,
    duration:100, level:20, quality:0, scale, curseInc:0, itemCurse:true}};
}

test('vulnerability: damaging ailments tick and expire faster, total unchanged', () => {
  const s = setup();
  stamp(s, 'pob-vulnerability');
  s.enemy.ailments = [
    {kind:'poison', rate:100, remaining:10},
    {kind:'native-dot', rate:100, remaining:10, damageType:'chaos'},
  ];
  advanceGame(s, 1);
  const poison = s.enemy.ailments.find(a => a.kind === 'poison');
  const native = s.enemy.ailments.find(a => a.kind === 'native-dot');
  // 20% faster: 1s of ticking consumes 1.2s of poison duration;
  // native DoT is not a damaging ailment and ages normally.
  assert.ok(Math.abs(poison.remaining - 8.8) < 1e-6, poison.remaining);
  assert.ok(Math.abs(native.remaining - 9) < 1e-6, native.remaining);
  // Panel: curse faster stamped for rate/duration panel math.
  assert.ok(Math.abs(getStats(s).curseAilmentFaster - .2) < 1e-9);
});

test('temporal chains: other effects on the enemy expire slower', () => {
  const s = setup();
  stamp(s, 'mechanic-curse-chains');
  s.enemy.curseGems['pob-vulnerability'] = {until:s.elapsed + 5,
    appliedAt:s.elapsed, duration:5, level:20, quality:0, scale:1,
    curseInc:0, itemCurse:true};
  s.enemy.blindUntil = s.elapsed + 5;
  s.enemy.onslaughtUntil = s.elapsed + 5;
  s.enemy.frozen = 5;
  s.enemy.impales = [{damage:10, hits:5, remaining:5}];
  s.enemy.playerWither = {stacks:1, remaining:5};
  s.enemy.ruptures = [5];
  s.enemy.ailments = [{kind:'poison', rate:100, remaining:10}];
  advanceGame(s, 1);
  // 40% slower expiry: 1s consumes 0.6s of every other effect.
  const near = (value, expected, label) =>
    assert.ok(Math.abs(value - expected) < 1e-6, `${label}: ${value}`);
  near(s.enemy.blindUntil - s.elapsed, 4.4, 'blind');
  near(s.enemy.onslaughtUntil - s.elapsed, 4.4, 'onslaught buff');
  near(s.enemy.curseGems['pob-vulnerability'].until - s.elapsed, 4.4, 'other curse');
  near(s.enemy.frozen, 4.4, 'frozen');
  near(s.enemy.impales[0].remaining, 4.4, 'impale');
  near(s.enemy.playerWither.remaining, 4.4, 'wither');
  near(s.enemy.ruptures[0], 4.4, 'rupture');
  // Poison also eats Vulnerability's 20% faster: 0.6 * 1.2 = 0.72/s.
  near(s.enemy.ailments[0].remaining, 9.28, 'poison');
  // Temporal Chains does not extend itself.
  near(s.enemy.curseGems['mechanic-curse-chains'].until - s.elapsed, 99, 'self');
});

test('warlord/assassin secondary values scale with mark effect', () => {
  const s = setup();
  stamp(s, 'pob-warlords-mark', .79); // Mark On Hit reduced effect
  const hit = curseOnHitGains(s, s.enemy);
  assert.ok(Math.abs(hit.lifeLeech - .0295 * .79) < 1e-9);
  assert.ok(Math.abs(hit.manaLeech - .0295 * .79) < 1e-9);
  assert.ok(Math.abs(hit.doubleStunChance - .59 * .79) < 1e-9);
  // 20 Rage regenerated over 1s, scaled.
  assert.ok(Math.abs(hit.rageRegenOnStun - 20 * .79) < 1e-9);
  assert.ok(Math.abs(curseOnKillGains(s, s.enemy).enduranceChargeChance - .79) < 1e-9);
  stamp(s, 'pob-assassins-mark', .79);
  const kill = curseOnKillGains(s, s.enemy);
  assert.ok(Math.abs(kill.powerChargeChance - .79) < 1e-9);
  assert.ok(Math.abs(kill.life - 600 * .79) < 1e-9);
  assert.ok(Math.abs(kill.mana - 80 * .79) < 1e-9);
  // Increased mark effect caps the charge chance at 100%.
  stamp(s, 'pob-assassins-mark', 1.5);
  assert.equal(curseOnKillGains(s, s.enemy).powerChargeChance, 1);
});

test('rage regeneration over 1 second grants the full amount', () => {
  const s = {elapsed:0, rage:newRage(), recent:{}, gemRuntime:{}};
  scheduleRageRegen(s, 20);
  const stats = {rageEnabled:true, rageCap:50};
  for (let i = 0; i < 4; i++) { s.elapsed += .25; tickRage(s, stats); }
  assert.equal(s.rage.value, 20);
  assert.equal(s.rage.regenRate, undefined);
});

test('socketing warlord mark alone enables rage; enfeeble lowers enemy accuracy', () => {
  const s = setup(['pob-warlords-mark']);
  const stats = getStats(s);
  assert.equal(stats.warlordMarkEquipped, true);
  assert.equal(stats.rageEnabled, true);
  const e = setup(['pob-enfeeble']);
  applyCurseGems(e, getStats(e), 'tick');
  // Level 20: 19% reduced accuracy on a normal enemy.
  assert.ok(Math.abs(curseEnemyAccuracyReduced(e, e.enemy) - .19) < 1e-9);
  assert.ok(getStats(e).evasion > 0);
});

test('warlord mark in combat: attack hits feed leech instances, no crash', () => {
  const s = setup(['pob-warlords-mark'], 'heavy');
  const stats = getStats(s);
  s.playerHp = stats.maxHp / 2;
  s.mana = stats.manaCap / 2;
  advanceGame(s, 10);
  // Leech went through the instance channel (or already recovered
  // life/mana from it); the mark stayed applied on the enemy.
  assert.ok(s.enemy.curseGems['pob-warlords-mark']);
  assert.ok(s.leech.life.length + s.leech.mana.length > 0
    || s.playerHp > stats.maxHp / 2 || s.mana > stats.manaCap / 2);
});
