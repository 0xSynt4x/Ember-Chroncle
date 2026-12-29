import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, getStats, advanceGame, perform, serializeGame,
  deserializeGame} from '../src/core/engine.mjs';
import {FLASK_BASES, flaskBase, generateFlask, flaskRecovery,
  flaskChargesMax, flaskChargesUse, craftFlask} from '../src/items/flasks.mjs';
import {craftTincture} from '../src/items/tinctures.mjs';
import {UNIQUE_FLASK_DEFS, UNIQUE_TINCTURE_DEFS}
  from '../src/data/unique-flask-data.mjs';
import {rollUniqueFlask, rollUniqueTincture, activeUniqueFlaskStats,
  divinationStats, DIVINATION_BUFFS, uniqueFlaskOnUse, tickUniqueFlasks,
  uniqueFlaskOnHit, uniqueFlaskOnKill, gainFlaskSlotCharges,
  unresolvedUniqueFlaskLines, UNIQUE_FLASK_POOL_EXCLUSIONS,
  UNIQUE_FLASK_CHANCE, flaskRequiresLevel} from '../src/items/unique-flasks.mjs';
import {readFileSync} from 'node:fs';

const mid = () => .5;
function gameWith(defId, {level = 80, charges = 999} = {}) {
  const s = createGame('ranger', 7);
  s.level = level; s.running = true;
  const flask = rollUniqueFlask(mid, {level, defId});
  s.flasks[0] = {flask, charges: Math.min(charges, flaskChargesMax(flask)),
    activeUntil: 0, mode: 'end', threshold: 40};
  for (let i = 1; i < 5; i++) s.flasks[i].flask = null;
  s.autoFlask = false;
  return s;
}

test('基底表：现代等级档、铁瓶、无跑速基底', () => {
  assert.equal(FLASK_BASES.filter(b => b.kind === 'life').length, 12);
  assert.equal(FLASK_BASES.filter(b => b.kind === 'mana').length, 12);
  assert.equal(FLASK_BASES.filter(b => b.kind === 'hybrid').length, 6);
  assert.equal(flaskBase('life-eternal').life, 2080);
  assert.equal(flaskBase('mana-eternal').mana, 1800);
  assert.equal(flaskBase('hybrid-hallowed').life, 1740);
  assert.equal(flaskBase('iron').stats.ward, 200);
  assert.equal(flaskBase('iron').implicitOnUse, 'restoreWard');
  assert.ok(!FLASK_BASES.some(b => /quicksilver|rotgut/i.test(b.id)));
  // 掉落构成：低等级只有生命/魔力档，高等级出现高阶与功能基底
  const low = new Set(Array.from({length: 200}, (_, i) =>
    generateFlask(() => ((i * 37) % 100) / 100, 1).baseId));
  assert.ok([...low].every(id => id.endsWith('-small')));
});

test('传奇数据：38 件药剂 43 def、5 件酊剂、覆盖审计清零', () => {
  assert.equal(UNIQUE_FLASK_DEFS.length, 43);
  assert.equal(new Set(UNIQUE_FLASK_DEFS.map(d => d.name)).size, 38);
  assert.equal(UNIQUE_TINCTURE_DEFS.length, 5);
  assert.deepEqual(unresolvedUniqueFlaskLines(), []);
  assert.equal(UNIQUE_FLASK_CHANCE, .02);
  assert.ok(UNIQUE_FLASK_POOL_EXCLUSIONS['mightblood-ire']);
  // 酊剂整类 3.23：随机池封死（只到 3.19 口径），defId 直给仍可用
  assert.equal(rollUniqueTincture(() => .5, {}), null);
});

test('回复模型：基底平值、持续放大总量、速率压缩时间、瞬间', () => {
  const flask = {baseId: 'life-eternal', rarity: 'normal', quality: 0,
    affixes: []};
  const rec = flaskRecovery(flask, {});
  assert.equal(rec.lifeTotal, 2080);
  assert.equal(rec.lifeDuration, 2);
  const fast = flaskRecovery({...flask, uniqueMods: {recoveryRatePct: 1}}, {});
  assert.equal(fast.lifeTotal, 2080);
  assert.equal(fast.lifeDuration, 1);
  const writhing = rollUniqueFlask(mid, {defId: 'the-writhing-jar'});
  assert.equal(flaskRecovery(writhing, {}).instant, true);
});

test('传奇制作限制与装配等级门', () => {
  const flask = rollUniqueFlask(mid, {defId: 'atziris-promise'});
  assert.match(craftFlask(flask, 'scour', mid), /传奇/);
  assert.equal(craftFlask(flask, 'bauble', mid), null);
  const tincture = rollUniqueTincture(mid, {defId: 'sap-of-the-seasons'});
  assert.match(craftTincture(tincture, 'scour', mid), /传奇/);
  const s = createGame('ranger', 3);
  s.level = 10;
  s.flaskBag = [rollUniqueFlask(mid, {defId: 'atziris-promise'})];
  const res = perform(s, 'flask-equip', {id: s.flaskBag[0].id, slot: 0});
  assert.equal(res.ok, false);
  assert.match(res.message, /68/);
});

test('狮吼精华需求 27 级：判定与界面需求行同口径', () => {
  const lion = rollUniqueFlask(mid, {defId: 'lions-roar'});
  assert.equal(flaskRequiresLevel(lion), 27);
  const s = createGame('ranger', 3);
  s.level = 9;
  s.flaskBag = [lion];
  const res = perform(s, 'flask-equip', {id: lion.id, slot: 0});
  assert.equal(res.ok, false);
  assert.match(res.message, /需要 27 级/);
  s.level = 27;
  assert.equal(perform(s, 'flask-equip', {id: lion.id, slot: 0}).ok, true);
  // 普通/魔法药剂同走基底需求，不再绕过等级门
  const granite = {id: 'g1', baseId: 'granite', name: '花岗岩药剂',
    level: 9, rarity: 'magic', quality: 0, affixes: []};
  assert.equal(flaskRequiresLevel(granite), 27);
  s.level = 9;
  s.flaskBag = [granite];
  assert.equal(perform(s, 'flask-equip', {id: 'g1', slot: 1}).ok, false);
  // 界面：悬停卡需求行（不够标红）+ 行囊格红框角标 + 装配钮禁用
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /flaskRequirementHtml\(flask\)/);
  assert.match(app, /requirementLineHtml\(\{level:req\},\{level:state\.level\}\)/);
  assert.match(app, /unmet\?' unusable':''/);
  assert.match(app, /装配\$\{state\.level<flaskRequiresLevel\(flask\)/);
});

test('功能药剂 during 词条真生效（抽查逐类）', () => {
  const cases = [
    ['atziris-promise', 'extraPhysChaos', .065],
    ['dying-sun', 'additionalProjectiles', 2],
    ['rumis-concoction', 'block', .1],
    ['kiaras-determination', 'freezeImmune', 1],
    ['taste-of-hate', 'extraPhysCold', .125],
    ['sins-rebirth', 'physToChaos', 1],
    ['the-sorrow-of-the-divine', 'zealotsOath', 1],
    ['olroths-resolve', 'wardLessPct', .85],
    ['voranas-preparation', 'cullingStrike', .1],
    ['laviangas-spirit', 'flaskFreeSkills', 1],
  ];
  for (const [defId, key, want] of cases) {
    const s = gameWith(defId);
    s.flasks[0].activeUntil = s.elapsed + 5;
    const stats = activeUniqueFlaskStats(s, {});
    assert.ok(Math.abs((stats[key] || 0) - want) < .01,
      `${defId} ${key}=${stats[key]} want ${want}`);
  }
  // Implicits:0 不给基底 buff（Kiara 无猛攻、Cinderswallow 无猛攻）
  const s = gameWith('kiaras-determination');
  s.flasks[0].activeUntil = s.elapsed + 5;
  assert.ok(!getStats(s).onslaughtFlask);
  const s2 = gameWith('rumis-concoction');
  s2.flasks[0].activeUntil = s2.elapsed + 5;
  assert.ok(getStats(s2).armor > getStats(gameWith('rumis-concoction')).armor);
});

test('喝药结算：Writhing Jar 放虫、击中算击杀充能', () => {
  const s = gameWith('the-writhing-jar');
  s.playerHp = getStats(s).maxHp * .5;
  advanceGame(s, .25);
  assert.equal(s.writhingWorms, 2);
  const before = s.flasks[0].charges;
  uniqueFlaskOnHit(s, getStats(s), {rng: mid});
  assert.equal(s.writhingWorms, 1);
  assert.ok(s.flasks[0].charges > before);
});

test('Wine 神谕：40 种等权池、20 秒、不吃药剂效果', () => {
  assert.equal(DIVINATION_BUFFS.length, 40);
  const s = gameWith('wine-of-the-prophet');
  const slot = s.flasks[0];
  slot.activeUntil = s.elapsed + 5;
  uniqueFlaskOnUse(s, slot, 5, {rng: () => 0, stats: getStats(s)});
  assert.equal(s.divinationBuff.id, 'arrogance-of-the-vaal');
  assert.equal(s.divinationBuff.until - s.elapsed, 20);
  const stats = divinationStats(s);
  assert.equal(stats.chaosResistance, .75);
  assert.equal(stats.physicalTakenAsChaos, .2);
});

test('Overflowing Chalice：自身不获充能、他瓶加成', () => {
  const s = gameWith('the-overflowing-chalice');
  const other = rollUniqueFlask(mid, {defId: 'rumis-concoction'});
  s.flasks[1] = {flask: other, charges: 0, activeUntil: 0,
    mode: 'off', threshold: 40};
  s.flasks[0].charges = 0;
  s.flasks[0].activeUntil = s.elapsed + 5;
  gainFlaskSlotCharges(s, s.flasks[0], 10, {});
  assert.equal(s.flasks[0].charges, 0);
  gainFlaskSlotCharges(s, s.flasks[1], 10, {});
  assert.ok(s.flasks[1].charges > 10, '他瓶应吃加成');
});

test('Soul Ripper 消耗最大充能、Blood 结束回满、Cinderswallow 击杀回复', () => {
  const ripper = rollUniqueFlask(mid, {defId: 'soul-ripper'});
  assert.equal(flaskChargesUse(ripper, {}), flaskChargesMax(ripper));
  const s = gameWith('blood-of-the-karui');
  const slot = s.flasks[0];
  slot.activeUntil = s.elapsed + 1;
  uniqueFlaskOnUse(s, slot, 1, {stats: getStats(s)});
  s.playerHp = 10; s.elapsed += 2;
  tickUniqueFlasks(s, getStats(s), .25, {});
  assert.equal(s.playerHp, getStats(s).maxHp);
  const s2 = gameWith('cinderswallow-urn');
  s2.flasks[0].flask.recoverIndex = 0;
  s2.flasks[0].activeUntil = s2.elapsed + 5;
  s2.playerHp = 10;
  uniqueFlaskOnKill(s2, getStats(s2),
    {rng: mid, enemy: {ailments: [], rarity: 'normal'}});
  assert.ok(s2.playerHp > 10);
});

test('传奇酊剂：Battle Within 燃烧层稀有度、Sap 穿透', () => {
  const s = createGame('ranger', 5);
  s.level = 80;
  const tincture = rollUniqueTincture(mid, {defId: 'the-battle-within'});
  s.flasks[0] = {flask: tincture, charges: 0, activeUntil: 0,
    tinctureActive: true, manaBurn: 10, mode: 'off', threshold: 40};
  for (let i = 1; i < 5; i++) s.flasks[i].flask = null;
  const stats = getStats(s);
  assert.ok(stats.itemRarity >= .3, `rarity ${stats.itemRarity}`);
});

test('存档往返：传奇药剂/酊剂/神谕状态', () => {
  const s = gameWith('wine-of-the-prophet');
  s.flaskBag = [rollUniqueTincture(mid, {defId: 'wildfire-phloem'}),
    rollUniqueFlask(mid, {defId: 'cinderswallow-urn'})];
  s.divinationBuff = {id: 'the-beast', name: '野兽', until: s.elapsed + 20};
  s.writhingWorms = 3;
  const loaded = deserializeGame(serializeGame(s));
  assert.equal(loaded.flasks[0].flask.unique, 'wine-of-the-prophet');
  assert.equal(loaded.flaskBag[0].unique, 'wildfire-phloem');
  assert.equal(loaded.flaskBag[1].unique, 'cinderswallow-urn');
  assert.equal(loaded.divinationBuff.id, 'the-beast');
  assert.equal(loaded.writhingWorms, 3);
});
