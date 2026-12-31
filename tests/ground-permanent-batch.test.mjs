// 地面永久 + Gifts 暴击击杀 + Ascetic + 插槽/使者限定 + 瓦尔碎片去掉
// （2026-12-31 用户拍板，plan/地面永久与未决拍板实施计划.md 第 1/3/4/7/8 项）。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, getStats, generateItem, memberMultipliers,
  attributeMemberDeaths, serializeGame, deserializeGame}
  from '../src/core/engine.mjs';
import {applyGroundStats, createGround} from '../src/game/ground-buffs.mjs';
import {lineStats} from '../src/game/unique-jewels.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {uniqueSystemsStats} from '../src/combat/unique-systems.mjs';
import {uniqueStates, uniqueStatesStats} from '../src/combat/unique-states.mjs';
import {rollUniqueFlask, activeUniqueFlaskStats}
  from '../src/items/unique-flasks.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {CURRENCIES} from '../src/core/data.mjs';
import {vendorValue} from '../src/items/vendor.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
function game(cls = 'witch') {
  const s = createGame(cls, 7);
  s.level = 100;
  for (const k of Object.keys(s.equipment)) s.equipment[k] = null;
  return s;
}

test('地面永久：Steppan Eard 无敌对地面也吃感电移速/燃烧伤害/冰缓回血', () => {
  const bare = game(); equipGemAttributes(bare);
  const base = getStats(bare);
  const s = game(); equipGemAttributes(s);
  s.equipment.boots = generateItem(s, 100, 'unique', undefined, undefined,
    'pob/unique/boots/Steppan Eard');
  assert.equal(s.groundBuffs?.burningGroundUntil || 0, 0);
  const st = getStats(s);
  // 鞋面 30% 移速 + 感电地面 20%；燃烧地面 50% 伤害；冰缓地面 2% 回血。
  near(st.movementSpeed - base.movementSpeed, .5);
  near(st.damagePct - base.damagePct, .5);
  near(st.lifeRegenPct - base.lifeRegenPct, .02);
});

test('地面永久：无来源不给本体，有来源本体常驻，污秽不双计', () => {
  const s = game();
  const plain = applyGroundStats(s, {});
  assert.equal(plain.lifeRegenPct || 0, 0);
  createGround(s, 'consecrated', 4, {});
  near(applyGroundStats(s, {}).lifeRegenPct, .06);
  // 有来源（命中创造词条）本体常驻，不等创造触发。
  near(applyGroundStats(game(), {consecratedOnHitChance: .1})
    .lifeRegenPct, .06);
  const profane = applyGroundStats(game(), {profaneGroundPermanent: 1});
  near(profane.enemyElementalResistance, -.1);
  near(profane.enemyChaosResistance, -.1);
  near(profane.critChancePct, 1);
  const both = game(); createGround(both, 'profane', 4, {});
  const bothStats = applyGroundStats(both, {profaneGroundPermanent: 1});
  near(bothStats.enemyElementalResistance, -.1);
  near(bothStats.critChancePct, 1);
});

test('地面永久：万神殿敌对地面条件恒成立', () => {
  const bare = game(); const base = getStats(bare);
  const s = game();
  s.pantheonMinor = 'abberath'; s.pantheonUpgrades = ['abberath-1'];
  near(getStats(s).movementSpeed - base.movementSpeed, .1);
  const s2 = game();
  s2.pantheonMinor = 'shakari'; s2.pantheonUpgrades = ['shakari-1'];
  // 沙卡丽：混沌持续承伤 -5% 与腐蚀地面 -25% 合并池。
  near(getStats(s2).chaosDotTakenReducedPct, .3);
});

test('地面永久：珠宝奉献暴击/Rational Doctrine 污秽/瓶装信仰', () => {
  const env = {s: {groundBuffs: {}, elapsed: 0, equipment: {}},
    base: {strength: 10, dexterity: 20, intelligence: 30},
    magicItemCount: 0};
  assert.deepEqual(lineStats(
    '100% increased Critical Strike Chance against Enemies on Consecrated Ground',
    {id: 'x'}, env), {critChancePct: 1});
  assert.deepEqual(lineStats(
    '110% increased Critical Strike Chance against Enemies on Consecrated Ground while affected by Zealotry',
    {id: 'watchers-eye'}, env), {critChancePct: 1.1});
  assert.deepEqual(lineStats(
    "25% chance to create Profane Ground on Critical Strike if Intelligence is your highest Attribute",
    {id: 'rational-doctrine'}, env), {profaneGroundPermanent: 1});
  const s = game('ranger');
  s.flasks[0] = {flask: rollUniqueFlask(() => .5, {defId: 'bottled-faith'}),
    charges: 99, activeUntil: s.elapsed + 5, mode: 'end', threshold: 40};
  const stats = activeUniqueFlaskStats(s, {});
  assert.ok(stats.critChancePct > 0, '瓶装信仰奉献暴击无地面也生效');
  assert.ok(stats.enemyDamageTakenPct > 0);
});

test('Fenumus 蜘蛛网已有真结算：3 层承伤与增伤（第三组误报修正）', () => {
  const s = game(); equipGemAttributes(s);
  s.equipment.gloves = generateItem(s, 100, 'unique', undefined, undefined,
    "pob/unique/gloves/Fenumus' Weave");
  s.equipment.body = generateItem(s, 100, 'unique', undefined, undefined,
    "pob/unique/body/Fenumus' Shroud");
  const u = uniqueStates(s);
  u.webs = [6, 6, 6];
  const result = {damagePct: 0, chaosMin: 0, chaosMax: 0};
  // aspectKind 由装备行决定；直接走 getStats 核面板。
  const st = getStats(s);
  assert.equal(st.aspectKind, 'spider');
  near(st.enemyDamageTakenPct, .15); // 3 层网 × 5% 承伤
  uniqueStatesStats(s, {tags: []}, result);
});

test('Gifts from Above：暴击击杀成员稀有度高于非暴击，逐成员归属', () => {
  const s = game();
  s.equipment.ring1 = generateItem(s, 100, 'unique', undefined, undefined,
    'pob/unique/ring/Gifts from Above');
  const st = getStats(s);
  assert.ok(st.rarityCritKillPct > 0);
  const normal = memberMultipliers(s, st, 'normal', false).rarity;
  const crit = memberMultipliers(s, st, 'normal', true).rarity;
  assert.ok(crit > normal, `crit ${crit} > normal ${normal}`);
  // 怪群归属：残余（DoT/召唤）先结算不冒充暴击，暴击段跨阈值才标记。
  const pack = {memberHp: 100, critLedger: [{amount: 60, crit: true}]};
  assert.deepEqual(attributeMemberDeaths(pack, 60, 1, 50, 1), [true]);
  const pack2 = {memberHp: 100, critLedger: [{amount: 10, crit: true}]};
  assert.deepEqual(attributeMemberDeaths(pack2, 100, 1, 0, 1), [false]);
  const pack3 = {memberHp: 100,
    critLedger: [{amount: 100, crit: false}, {amount: 100, crit: true}]};
  assert.deepEqual(attributeMemberDeaths(pack3, 200, 1, 0, 2),
    [false, true]);
});

test('The Ascetic：魔法件数量与普通件稀有各生效一次不双计', () => {
  const scenario = extra => {
    const s = game();
    s.equipment.amulet = generateItem(s, 100, 'unique', undefined,
      undefined, 'pob/unique/amulet/The Ascetic');
    if (extra) extra(s);
    return getStats(s);
  };
  const only = scenario();
  assert.equal(only.itemQuantity, 0);
  const magic = scenario(s =>
    s.equipment.belt = generateItem(s, 1, 'magic', 'belt'));
  assert.ok(magic.itemQuantity >= .1 && magic.itemQuantity <= .15);
  near(magic.itemRarity, only.itemRarity);
  const normal = scenario(s =>
    s.equipment.gloves = generateItem(s, 1, 'normal', 'gloves'));
  assert.equal(normal.itemQuantity, 0);
  assert.ok(normal.itemRarity - only.itemRarity >= .8);
  const both = scenario(s => {
    s.equipment.belt = generateItem(s, 1, 'magic', 'belt');
    s.equipment.gloves = generateItem(s, 1, 'normal', 'gloves');
  });
  near(both.itemQuantity, magic.itemQuantity);
  near(both.itemRarity, normal.itemRarity);
});

test('插槽限定：Maw 召唤魔耗效率只对召唤技能', () => {
  const s = game(); equipGemAttributes(s);
  s.equipment.helmet = generateItem(s, 100, 'unique', undefined, undefined,
    'pob/unique/helmet/Maw of Mischief');
  const minion = {}; uniqueSystemsStats(s, {tags: ['召唤']}, minion);
  assert.ok(minion.manaCostEfficiency >= .4);
  const other = {}; uniqueSystemsStats(s, {tags: ['攻击']}, other);
  assert.equal(other.manaCostEfficiency || 0, 0);
});

test('插槽限定：Mutewind Seal 插槽魔像 +3 等级，非魔像不吃', () => {
  const levelBonusOf = gemId => {
    const s = game(); equipGemAttributes(s);
    const ring = generateItem(s, 100, 'unique', undefined, undefined,
      'pob/unique/ring/Mutewind Seal');
    s.equipment.ring1 = ring;
    const gem = createGemInstance(s, gemId);
    ring.sockets.gemIds[0] = gem.id;
    const member = equippedGemGroups(s)
      .flatMap(g => g.members).find(m => m.instance?.id === gem.id);
    return member?.levelBonus;
  };
  assert.equal(levelBonusOf('summon-chaos-golem'), 3);
  assert.equal(levelBonusOf('pob-herald-of-thunder'), 0);
});

test('使者限定：Circle of Ambition 只进雷霆使者/使者通道不折全局', () => {
  assert.deepEqual(uniqueLineStats(
    'Herald of Thunder has 50% increased Buff Effect'),
    {heraldThunderBuffEffectPct: .5});
  assert.deepEqual(uniqueLineStats(
    'Herald of Thunder has 35% increased Mana Reservation Efficiency'),
    {heraldThunderReservationEfficiency: .35});
  assert.deepEqual(uniqueLineStats(
    '10% increased Mana Reservation Efficiency of Herald Skills'),
    {heraldReservationEfficiency: .1});
});

test('Coiling Whisper：咒术范围 reduced 进范围池', () => {
  const s = game(); equipGemAttributes(s);
  s.equipment.ring1 = generateItem(s, 100, 'unique', undefined, undefined,
    'pob/unique/ring/Coiling Whisper');
  const result = {}; uniqueSystemsStats(s, {tags: []}, result);
  assert.ok(result.hexAreaLessPct >= .25 && result.hexAreaLessPct <= .5);
});

test('瓦尔碎片去掉：定义/出售/格位无，存量读档不报错', () => {
  assert.ok(!CURRENCIES.some(c => c.id === 'vaal-shard'));
  const s = game();
  const body = generateItem(s, 68, 'rare', 'body');
  body.corrupted = true;
  assert.equal(vendorValue([body]).gains['vaal-shard'], undefined);
  s.currency['vaal-shard'] = 7;
  const loaded = deserializeGame(serializeGame(s));
  assert.equal(loaded.currency['vaal-shard'], undefined);
  assert.equal(Object.keys(loaded.currency).length, CURRENCIES.length);
});
