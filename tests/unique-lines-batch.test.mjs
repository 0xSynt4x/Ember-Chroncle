// 池内传奇词条全生效批次（2026-12-27）：混沌绕盾、耐力共享、
// 瓦尔猛攻、内在信念、异常资格动态键。
import test from 'node:test';
import assert from 'node:assert/strict';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {incomingParts} from '../src/combat/defense.mjs';
import {loseResources} from '../src/combat/survival.mjs';
import {createGame} from '../src/core/engine.mjs';
import {createCharges, syncCharges, chargeSources} from '../src/combat/charges.mjs';

const baseStats = extra => ({
  fireResistance: 0, coldResistance: 0, lightningResistance: 0,
  chaosResistance: 0, reduction: 0, physicalReduction: 0,
  manaBeforeLife: 0, barrierMax: 1000, fullLife: 1000, ...extra,
});
function chaosHit(extra) {
  const s = createGame('witch', 7);
  s.zoneId = 8; s.highestZone = 8; s.enemy = {maxHp: 100, hp: 100};
  s.barrier = 1000; s.playerHp = 1000; s.mana = 0;
  const r = baseStats(extra);
  const parts = incomingParts(s, r, 1000, false, false);
  const total = parts.attack + parts.spell;
  loseResources(s, r, total, 0, true);
  return {total, barrier: s.barrier, hp: s.playerHp};
}

test('混沌伤害绕过能量护盾，Shavronne 类词条阻止绕盾', () => {
  const plain = chaosHit({});
  const protectedHit = chaosHit({chaosEsProtect: 1});
  const partial = chaosHit({chaosNoBypassPct: .33});
  // 总承伤相同；无保护时混沌部分直达生命、护盾少吸收
  assert.equal(plain.total, protectedHit.total);
  assert.ok(plain.hp < protectedHit.hp, `${plain.hp} < ${protectedHit.hp}`);
  assert.ok(plain.barrier > protectedHit.barrier);
  assert.ok(partial.hp > plain.hp && partial.hp < protectedHit.hp);
  assert.deepEqual(
    uniqueLineStats('Chaos Damage taken does not bypass Energy Shield'),
    {chaosEsProtect: 1});
  assert.deepEqual(uniqueLineStats(
    '33% of Chaos Damage taken does not bypass Energy Shield'),
    {chaosNoBypassPct: .33});
});

test('异常资格与 Deal no 词条产出引擎真消费的动态键', () => {
  assert.deepEqual(uniqueLineStats('Your Physical Damage can Chill'),
    {physicalDamageCanChill: 1});
  assert.deepEqual(uniqueLineStats('Your Cold Damage can Ignite'),
    {coldDamageCanIgnite: 1});
  assert.deepEqual(uniqueLineStats('Deal no Non-Physical Damage'),
    {dealNoNonPhysical: 1});
  assert.deepEqual(uniqueLineStats('Cannot inflict Freeze'),
    {cannotFreeze: 1});
});

test('耐力共享/瓦尔猛攻/内在信念词条映射', () => {
  assert.deepEqual(uniqueLineStats(
    'Share Endurance Charges with nearby party members'),
    {chargeShareEndurance: 1});
  assert.deepEqual(uniqueLineStats(
    'You gain Onslaught for 20 seconds on using a Vaal Skill'),
    {onslaughtOnVaalSeconds: 20});
  assert.deepEqual(uniqueLineStats('Inner Conviction'),
    {innerConviction: 1});
});

test('内在信念：狂怒球上限为零（不能获得狂怒球）', () => {
  const s = createGame('witch', 11);
  const stats = {innerConviction: 1, chargeSource: 1};
  const sources = chargeSources(s, stats, () => false);
  const charges = syncCharges(createCharges({enabled: true}), sources, stats);
  assert.equal(charges.cap.frenzy, 0);
  assert.equal(charges.cap.power, 3);
});

test('批2映射：Bisco/Southbound/Esh 条件混沌保护', async () => {
  assert.deepEqual(uniqueLineStats(
    '125% increased Rarity of Items Dropped by Slain Magic Enemies'),
    {biscoMagicRarity: 1.25});
  assert.deepEqual(uniqueLineStats(
    '42% increased Quantity of Items Dropped by Slain Normal Enemies'),
    {biscoNormalQuantity: .42});
  assert.deepEqual(uniqueLineStats('Your Hits can only Kill Frozen Enemies'),
    {hitsOnlyKillFrozen: 1});
  const {conditionalUniqueLineStats} =
    await import('../src/items/unique-effects.mjs');
  const line = 'Chaos Damage taken does not bypass Energy Shield while not on Low Life';
  const ctx = lowLife => ({phase: 'final', enemy: {}, player: {ailments: {}},
    gear: {}, allies: {}, recent: () => false,
    final: {lowLife, fullLife: !lowLife}});
  assert.deepEqual(conditionalUniqueLineStats(line, ctx(false)),
    {chaosEsProtect: 1});
  assert.deepEqual(conditionalUniqueLineStats(line, ctx(true)), {});
});
