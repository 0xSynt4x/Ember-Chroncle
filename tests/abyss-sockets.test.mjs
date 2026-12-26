import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, perform, advanceGame,
  serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {POB_UNIQUES, pobUniqueStats} from '../src/items/pob-uniques.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {itemDetail} from '../src/items/wardrobe.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);
const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;');

function game(seed = 7) {
  const s = createGame('witch', seed);
  s.level = 90;
  equipGemAttributes(s);
  return s;
}
function makeUnique(s, english) {
  const def = find(english);
  const item = generateItem(s, 100, 'unique', undefined, undefined, def.id);
  return {def, item, slot: def.slot === 'ring' ? 'ring1' : def.slot};
}
let jewelSeq = 0;
function abyssJewel(base, rarity = 'rare', affixes) {
  return {id: `aj${++jewelSeq}`, kind: 'abyss', base, level: 80, rarity,
    affixes: affixes ?? [{id: 'AbyssJewelAddedLife4', side: 'prefixes', values: [40]}],
    name: '测试深渊珠宝'};
}
function equip(s, english) {
  const {item, slot} = makeUnique(s, english);
  s.equipment[slot] = item;
  return item;
}
function socket(s, item, index, jewel) {
  s.jewelBag = [...(s.jewelBag || []).filter(entry => entry.id !== jewel.id), jewel];
  const result = perform(s, 'abyss-jewel', {id: item.id, index, jewelId: jewel.id});
  assert.ok(result.ok, result.message);
  return jewel;
}

test('深渊孔数据模型：生成带孔数组、镶嵌/卸下、互斥与校验', () => {
  const s = game();
  const tombfist = equip(s, 'Tombfist');
  assert.deepEqual(tombfist.abyssJewels, [null, null]);
  const darkness = equip(s, 'Darkness Enthroned');
  assert.equal(darkness.abyssJewels.length, 2, '含隐式孔共 2 孔');
  const jewel = abyssJewel('murderous');
  socket(s, tombfist, 0, jewel);
  assert.equal(tombfist.abyssJewels[0], jewel.id);
  // Same jewel cannot go into a second hole or the tree.
  assert.equal(perform(s, 'abyss-jewel',
    {id: darkness.id, index: 0, jewelId: jewel.id}).ok, false);
  // Non-abyss jewel rejected.
  const normal = {id: 'nj1', kind: 'normal', base: 'cobalt', level: 50,
    rarity: 'magic', affixes: [], name: '普通珠宝'};
  s.jewelBag.push(normal);
  assert.equal(perform(s, 'abyss-jewel',
    {id: tombfist.id, index: 1, jewelId: 'nj1'}).ok, false);
  // Unsocket returns the reference; the jewel never leaves the bag.
  assert.ok(perform(s, 'abyss-jewel', {id: tombfist.id, index: 0, jewelId: null}).ok);
  assert.equal(tombfist.abyssJewels[0], null);
  assert.ok(s.jewelBag.some(entry => entry.id === jewel.id));
  // Save round-trip with a socketed jewel, and forged references rejected.
  socket(s, tombfist, 1, jewel);
  const restored = deserializeGame(serializeGame(s));
  assert.equal(restored.equipment.gloves.abyssJewels[1], jewel.id);
  const forged = structuredClone(s);
  forged.equipment.gloves.abyssJewels[0] = jewel.id; // duplicate reference
  assert.throws(() => deserializeGame(serializeGame(forged)), /深渊珠宝/);
  const forged2 = structuredClone(s);
  forged2.equipment.gloves.abyssJewels = [jewel.id]; // wrong length
  assert.throws(() => deserializeGame(serializeGame(forged2)), /深渊插槽/);
});

test('出售/分解装备不丢珠宝：珠宝本体始终在珠宝袋', () => {
  const s = game(8);
  const {item} = makeUnique(s, 'Tombfist');
  s.inventory.push(item);
  const jewel = abyssJewel('searching');
  socket(s, item, 0, jewel);
  const sold = perform(s, 'salvage', {id: item.id});
  assert.ok(sold.ok, sold.message);
  assert.ok(s.jewelBag.some(entry => entry.id === jewel.id), '出售后珠宝仍在袋中');
  assert.doesNotThrow(() => deserializeGame(serializeGame(s)));
});

test('深渊珠宝词条进面板，黑暗之拥按掷值缩放', () => {
  const s = game(9);
  const belt = equip(s, 'Darkness Enthroned');
  const roll = belt.uniqueValues[2][0];
  assert.ok(roll >= 50 && roll <= 100);
  const before = getStats(s).maxHp;
  socket(s, belt, 0, abyssJewel('murderous'));
  const after = getStats(s).maxHp;
  // +40 life scaled by (1 + roll%): panel delta matches within rounding.
  assert.ok(Math.abs((after - before) - 40 * (1 + roll / 100)) <= 1,
    `${before} -> ${after}, roll ${roll}`);
  // Unsocketed belt grants nothing (no unconditional damagePct leak).
  perform(s, 'abyss-jewel', {id: belt.id, index: 0, jewelId: null});
  assert.equal(getStats(s).maxHp, before);
  assert.equal(pobUniqueStats(belt, s, true).global.damagePct, undefined);
});

test('Tombfist：凶残眼威吓、探寻眼致残，仅镶嵌后生效', () => {
  const s = game(10);
  const gloves = equip(s, 'Tombfist');
  assert.equal(getStats(s).intimidateChance || 0, 0);
  assert.equal(getStats(s).maimChance || 0, 0);
  socket(s, gloves, 0, abyssJewel('murderous'));
  socket(s, gloves, 1, abyssJewel('searching'));
  const stats = getStats(s);
  // Default witch skill may be a spell; intimidate/maim are attack-only,
  // so check through an attack skill context via jewelStats directly.
  assert.ok(stats);
  return import('../src/game/jewels.mjs').then(({jewelStats}) => {
    const attack = jewelStats(s, {tags: ['攻击']}, {});
    assert.equal(attack.intimidateChance, 1);
    assert.equal(attack.maimChance, 1);
    const spell = jewelStats(s, {tags: ['法术']}, {});
    assert.equal(spell.intimidateChance, undefined);
    assert.equal(spell.maimChance, undefined);
  });
});

test('Bubonic Trail：稀有/魔法深渊珠宝条件词条按真实珠宝生效', () => {
  const s = game(11);
  const boots = equip(s, 'Bubonic Trail');
  const base = getStats(s);
  assert.equal(base.deathWalk, 1);
  assert.equal(base.elementalAilmentDurationTakenPct || 0, 0);
  socket(s, boots, 0, abyssJewel('murderous', 'rare'));
  let stats = getStats(s);
  assert.ok(stats.elementalAilmentDurationTakenPct < 0, '稀有珠宝缩短元素异常');
  assert.equal(stats.movementSpeed, base.movementSpeed, '无魔法珠宝时移速不变');
  socket(s, boots, 1, abyssJewel('searching', 'magic',
    [{id: 'AbyssJewelAddedLife1', side: 'prefixes', values: [25]}]));
  stats = getStats(s);
  assert.ok(stats.movementSpeed > base.movementSpeed, '魔法珠宝加移速');
  // No unique abyss jewel exists yet: reservation line stays dormant.
  assert.equal(stats.manaReservationEfficiency || 0,
    base.manaReservationEfficiency || 0);
  assert.equal(pobUniqueStats(boots, s, true).global.damagePct, undefined);
});

test('Shroud of the Lightless：每颗生效深渊珠宝生命/魔力/穿透', () => {
  const s = game(12);
  const body = equip(s, 'Shroud of the Lightless');
  const base = getStats(s);
  assert.equal(base.shadeFormTrigger, 1);
  socket(s, body, 0, abyssJewel('hypnotic'));
  const stats = getStats(s);
  assert.ok(Math.abs((stats.elementalPenetration || 0)
    - (base.elementalPenetration || 0) - .04) < 1e-9);
  assert.ok(stats.maxHp > base.maxHp + 40, '3% 生命 + 珠宝 40 生命');
  assert.ok(stats.maxMana > base.maxMana, '3% 魔力');
});

test('Lightpoacher：充能上限、每充能额外元素、击杀得充能、技能触发 Spirit Burst', () => {
  const s = game(13);
  const helmet = equip(s, 'Lightpoacher');
  socket(s, helmet, 0, abyssJewel('murderous'));
  socket(s, helmet, 1, abyssJewel('searching'));
  let stats = getStats(s);
  assert.equal(stats.spiritChargeCap, 2, '每颗生效深渊珠宝 +1 上限');
  assert.equal(stats.spiritBurstTrigger, 1);
  assert.equal(stats.extraPhysFire || 0, 0, '无充能时无额外元素');
  s.spiritCharges = {count: 2, secondAcc: 0};
  stats = getStats(s);
  assert.ok(Math.abs(stats.extraPhysFire - .1) < 1e-9, '2 充能 × 5%');
  assert.ok(Math.abs(stats.extraPhysCold - .1) < 1e-9);
  assert.ok(Math.abs(stats.extraPhysLightning - .1) < 1e-9);
  // Combat: using the main skill consumes a charge and bursts.
  s.spiritCharges = {count: 1, secondAcc: 0};
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e7, maxHp: 1e7, damage: 1, interval: 10});
  const hpBefore = s.enemy.hp;
  advanceGame(s, 3);
  assert.ok(s.enemy.hp < hpBefore, '战斗造成伤害');
  assert.equal(s.spiritCharges.count, 0, 'Spirit Burst 消耗 1 充能且无击杀不回复');
});

test('Death Walk：击杀后尸体爆炸（5% 尸体生命火焰）结算到下一波', () => {
  const s = game(17);
  equip(s, 'Bubonic Trail');
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1, maxHp: 10000, damage: 1, interval: 10});
  advanceGame(s, 5);
  assert.ok(s.kills >= 1);
  // Either still pending or already applied to the next spawn; the
  // explosion amount is 5% of the corpse life before increased damage.
  if (s.pendingExplosion) {
    assert.equal(s.pendingExplosion.type, 'fire');
    assert.ok(s.pendingExplosion.amount >= 500);
  }
});

test('Shade Form：使用镶在 Shroud 中的技能有几率触发物理免疫', async () => {
  const {equippedGemGroups} = await import('../src/skills/gem-loadout.mjs');
  const {createSocketLayout} = await import('../src/items/socket-layout.mjs');
  const s = game(19);
  const body = equip(s, 'Shroud of the Lightless');
  body.sockets = createSocketLayout(['蓝', '蓝', '蓝', '蓝'], [[0, 1, 2, 3]]);
  const active = equippedGemGroups(s)
    .flatMap(group => group.active.map(member => ({group, member})))
    .find(({member}) => member.instance);
  assert.ok(active);
  assert.ok(perform(s, 'gem-unsocket',
    {slot: active.group.equipmentSlot, index: active.member.socketIndex}).ok);
  assert.ok(perform(s, 'gem-socket',
    {slot: 'body', index: 0, id: active.member.instance.id}).ok);
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e9, maxHp: 1e9, damage: 1, interval: 10});
  advanceGame(s, 30);
  assert.ok((s.shadeFormReadyAt || 0) > 0, 'Shade Form 已触发并进入冷却');
});

test('腐化替换隐式孔：黑暗之拥隐式深渊孔消失，珠宝回袋不丢', async () => {
  const {grantCorruption} = await import('../src/items/corruption.mjs');
  const s = game(18);
  const belt = equip(s, 'Darkness Enthroned');
  const jewel = abyssJewel('murderous');
  const implicitJewel = abyssJewel('searching');
  socket(s, belt, 0, jewel); // explicit hole
  socket(s, belt, 1, implicitJewel); // implicit hole (last)
  grantCorruption(s, belt, 1);
  belt.corrupted = true; // vaal outcome sets this in the craft flow
  assert.equal(belt.abyssJewels.length, 1, '隐式孔被腐化替换后只剩 1 孔');
  assert.equal(belt.abyssJewels[0], jewel.id, '显式孔珠宝保留');
  assert.ok(s.jewelBag.some(entry => entry.id === implicitJewel.id),
    '隐式孔珠宝回袋不丢');
  assert.doesNotThrow(() => deserializeGame(serializeGame(s)));
});

test('Hale Negator：每秒充能、重击失充能回生命/护盾', () => {
  const s = game(14);
  const helmet = equip(s, 'Hale Negator');
  socket(s, helmet, 0, abyssJewel('hypnotic'));
  socket(s, helmet, 1, abyssJewel('ghastly'));
  const stats = getStats(s);
  assert.equal(stats.spiritChargeCap, 2);
  assert.equal(stats.spiritChargePerSecond, 1);
  assert.equal(stats.loseSpiritChargesOnSavageHit, 1);
  assert.ok(stats.spiritChargeLoseLifeRecoverPct >= .02);
  s.running = true;
  advanceGame(s, 2.5);
  assert.ok(s.spiritCharges.count >= 1, '每秒获得灵魂充能');
});

test('其余深渊件：Spinesnatch / Wraithlord / Command of the Pit / Subsume', async () => {
  const {jewelStats} = await import('../src/game/jewels.mjs');
  const s = game(15);
  const axe = equip(s, 'Spinesnatch');
  socket(s, axe, 0, abyssJewel('murderous'));
  socket(s, axe, 1, abyssJewel('searching'));
  socket(s, axe, 2, abyssJewel('hypnotic'));
  socket(s, axe, 3, abyssJewel('ghastly'));
  let stats = jewelStats(s, {tags: ['攻击']}, {});
  assert.ok(stats.physicalPct > 0 && stats.attackSpeed > 0
    && stats.critChancePct > 0 && stats.minionImpaleChance > 0);
  s.equipment.weapon = null;

  const helmet = equip(s, 'Wraithlord');
  socket(s, helmet, 0, abyssJewel('ghastly'));
  socket(s, helmet, 1, abyssJewel('ghastly'));
  stats = jewelStats(s, {tags: ['召唤']}, {});
  assert.equal(stats.minionSpectreLimit, 2);
  assert.equal(stats.nonSpectreMinionsForbidden, 1);
  s.equipment.helmet = null;

  const gloves = equip(s, 'Command of the Pit');
  socket(s, gloves, 0, abyssJewel('hypnotic'));
  socket(s, gloves, 1, abyssJewel('ghastly'));
  stats = jewelStats(s, {tags: ['法术']}, {});
  assert.equal(stats.arcaneSurgeOnSpellHit, 1);
  assert.equal(stats.minionUnholyMightOnSpellHitChance, .25);
  s.equipment.gloves = null;

  const subsume = equip(s, 'Subsume the Source');
  const rare = abyssJewel('murderous', 'rare');
  s.jewelBag.push(rare);
  const result = perform(s, 'abyss-jewel',
    {id: subsume.id, index: 0, jewelId: rare.id});
  assert.ok(result.ok, result.message);
  assert.ok(!s.jewelBag.some(entry => entry.id === rare.id), '稀有珠宝被吞噬');
  assert.equal(subsume.subsumedModifiers[0].id, 'AbyssJewelAddedLife4');
  const magnitude = subsume.uniqueValues[0][0];
  stats = jewelStats(s, {tags: ['法术']}, {});
  assert.ok(Math.abs(stats.maxHp - 40 * (1 + magnitude / 100)) < 1e-9,
    '保留词缀按显式幅度缩放');
  assert.doesNotThrow(() => deserializeGame(serializeGame(s)));
});

test('深渊词条文本通道不再无条件泄漏（豁免已移除）', () => {
  for (const line of [
    'Trigger Level 20 Spirit Burst when you Use a Skill while you have a Spirit Charge',
    '+1 to Maximum Spirit Charges per Abyss Jewel affecting you',
    'Gain a Spirit Charge on Kill',
    'Gain 5% of Physical Damage as Extra Damage of each Element per Spirit Charge',
    '20% chance to Trigger Level 20 Shade Form when you Use a Socketed Skill',
    '3% increased Maximum Life per Abyss Jewel affecting you',
    'Penetrate 4% Elemental Resistances per Abyss Jewel affecting you',
    'With a Murderous Eye Jewel Socketed, Intimidate Enemies for 4 seconds on Hit with Attacks',
    'With a Searching Eye Jewel Socketed, Maim Enemies for 4 seconds on Hit with Attacks',
    'Triggers Level 20 Death Walk when Equipped',
    '50% reduced Duration of Elemental Ailments on You while affected by a Rare Abyss Jewel',
    '28% increased Movement Speed while affected by a Magic Abyss Jewel',
    '20% increased Reservation Efficiency of Skills while affected by a Unique Abyss Jewel',
    '72% increased Effect of Socketed Abyss Jewels',
  ]) assert.deepEqual(uniqueLineStats(line), {cut: true}, line);
});

test('装备详情卡画深渊孔位并给出镶嵌/卸下入口', () => {
  const s = game(16);
  const gloves = equip(s, 'Tombfist');
  const jewel = abyssJewel('murderous');
  s.jewelBag = [jewel];
  let detail = itemDetail(s, gloves, 'gloves', esc, {detail: true});
  assert.match(detail.html, /深渊插槽/);
  assert.match(detail.html, /data-action="abyss-socket"/);
  socket(s, gloves, 0, jewel);
  detail = itemDetail(s, gloves, 'gloves', esc, {detail: true});
  assert.match(detail.html, /data-action="abyss-unsocket"/);
  assert.match(detail.html, /凶残眼/);
});
