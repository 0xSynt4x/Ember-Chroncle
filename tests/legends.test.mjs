import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, perform, getStats, serializeGame, deserializeGame, advanceGame, claimOffline, previewSwap} from '../src/core/engine.mjs';
import {SLOTS} from '../src/core/data.mjs';
import {legendFor, legendChoices, legendOffer, claimLegend} from '../src/items/legends.mjs';
import {legendView} from '../src/ui/legend-view.mjs';
import {POB_UNIQUES, uniqueInDropPool} from '../src/items/pob-uniques.mjs';
import {bountyOptions} from '../src/game/bounty.mjs';

function fixture(classId = 'witch', count = 1) {
  const s = createGame(classId, 7291);
  s.level = 84;
  s.highestZone = 11;
  s.bosses[s.bosses.length-1] = 48 * count;
  s.bossKills = s.bosses[s.bosses.length-1];
  s.kills = s.bossKills * 10;
  s.zoneKills[11] = s.kills;
  s.currency.ancient = count;
  return s;
}

function redeem(s, slot, def) {
  const result = perform(s, 'legend', {slot, uniqueId:def.id, weaponType:def.weaponType});
  assert.ok(result.ok, result.message);
  assert.equal(result.item, s.inventory.at(-1));
  return result.item;
}

test('各部位王座兑换锁定具体传奇和基底，预览、穿戴和读档一致', () => {
  const wearable = {
    weapon:'Lifesprig', offhand:'Springleaf', helmet:'Goldrim', body:'Thousand Ribbons',
    gloves:'Lochtonial Caress', boots:'Wanderlust', belt:'Bated Breath', amulet:'The Anvil',
    ring1:'Astral Projector', ring2:"Berek's Grip",
  };
  for (const {id:slot} of SLOTS) {
    const s = fixture();
    const choices = legendChoices(slot, 80, slot === 'weapon' ? 'wand' : undefined);
    assert.ok(choices.length > 2);
    const def = choices.find(choice => choice.english === wearable[slot]);
    const item = redeem(s, slot, def);
    assert.equal(item.baseId, def.baseId);
    assert.equal(item.uniqueId, def.id);
    assert.equal(legendFor(item), def);
    assert.equal(legendFor({...item, rarity:'rare'}), null);
    const target = slot === 'ring1' ? 'ring2' : slot === 'ring2' ? 'ring1' : slot;
    const preview = previewSwap(s, item, target);
    assert.ok(perform(s, 'equip', {id:item.id, slot:target}).ok, preview.reason);
    const saved = deserializeGame(serializeGame(s));
    assert.equal(legendFor(saved.equipment[target]), def);
    assert.deepEqual(getStats(saved), preview.after);
  }
});

test('定向兑换扣除共享王座印记和远古石，推进随机流，不占首通或首掉', () => {
  const s = fixture('ranger', 2), copy = structuredClone(s);
  s.autoSalvage = 'rare';
  const offer = legendOffer(s);
  assert.equal(offer.marks, 96);
  assert.equal(offer.itemLevel, 80);
  const bow = legendChoices('weapon', 80, 'bow').find(def => def.english === 'Quill Rain');
  const first = redeem(s, 'weapon', bow);
  assert.equal(first.weaponType, 'bow');
  assert.equal(first.drop, false);
  assert.notEqual(s.seed, copy.seed);
  assert.deepEqual(first, redeem(copy, 'weapon', bow));
  assert.equal(copy.seed, s.seed);
  assert.equal(legendOffer(s).marks, 48);
  assert.equal(s.currency.ancient, 1);
  assert.equal(s.lootStats.drops, 0);
  assert.equal(bountyOptions(s)[11].canFirst, true);
  const seed = s.seed;
  const second = redeem(s, 'weapon', bow);
  assert.notEqual(second.id, first.id);
  assert.notEqual(s.seed, seed);
  assert.equal(legendOffer(s).marks, 0);
  assert.equal(s.currency.ancient, 0);
  assert.equal(s.inventory.length, 2);
  assert.equal(bountyOptions(deserializeGame(serializeGame(s)))[11].marks, 0);
});

test('限定来源、职业、部位、等级、货币及生成身份校验失败均不扣费', () => {
  const wand = legendChoices('weapon', 80, 'wand').find(def => def.english === 'Lifesprig');
  const request = {slot:'weapon', uniqueId:wand.id, weaponType:'wand'};
  // 传奇全部接入后池外无件，forbidden 用不存在的传奇编号。
  const forbidden = {id:'pob/unique/wand/NoSuchUnique'};
  const axe = legendChoices('weapon', 80, 'axe')[0];
  for (const patch of [
    {slot:'unknown'}, {slot:'__proto__'}, {uniqueId:0}, {uniqueId:'0'}, {uniqueId:forbidden.id},
    {uniqueId:axe.id}, {slot:'belt'}, {weaponType:'axe'}, {slot:'ring', uniqueId:legendChoices('ring1')[0].id},
  ]) {
    const s = fixture(), before = structuredClone(s);
    assert.equal(perform(s, 'legend', {...request, ...patch}).ok, false);
    assert.deepEqual(s, before);
  }
  for (const mutate of [s => s.bosses[s.bosses.length-1]--, s => s.bounties[11].redeemed++, s => s.currency.ancient = 0, s => s.inventoryLimit = 0]) {
    const s = fixture();
    mutate(s);
    const before = structuredClone(s);
    assert.ok(legendOffer(s).reason);
    assert.equal(perform(s, 'legend', request).ok, false);
    assert.deepEqual(s, before);
  }
  const s = fixture(), before = structuredClone(s);
  assert.equal(claimLegend(s, request, r => generateItem(r, 80, 'normal', 'weapon', 'wand')).ok, false);
  assert.deepEqual(s, before);
  s.level = 1;
  const high = legendChoices('weapon', 80, 'wand').find(def => def.dropLevel > 20);
  assert.equal(perform(s, 'legend', {...request, uniqueId:high.id}).ok, false);
  assert.equal(s.currency.ancient, 1);
});

test('图鉴以字符串 ID 选中，分类列出来源、中文名、中文词条和标注', () => {
  const s = fixture(), before = structuredClone(s);
  const wand = legendChoices('weapon', 80, 'wand').find(def => def.english === 'Lifesprig');
  const view = legendView(s, 'weapon', 'wand', wand.id);
  assert.ok(view.body.includes(`data-id="${wand.id}" aria-pressed="true"`));
  assert.ok(view.body.includes('生机之记'));
  assert.ok(!/[A-Za-z]{2,}/.test(view.body.replace(/<[^>]+>/g, ' ').replace(/data-[a-z-]+="[^"]*"/g, '')), '图鉴仍有英文');
  // 注册表刷新后 Lifesprig 词条全生效（含条件求值的 Regenerate），
  // 图鉴不再误标未生效。
  assert.doesNotMatch(view.body, /未生效　Regenerate/);
  assert.match(view.body, /来源/);
  assert.ok(view.actions.includes(`data-id="${wand.id}"`));
  assert.doesNotMatch(view.actions, /disabled/);
  assert.match(legendView(s, 'weapon', 'dagger', wand.id).actions, /disabled/);
  assert.deepEqual(s, before);
});

test('同时穿戴多件传奇后在线和离线战斗一致', () => {
  const s = fixture('warrior', 5);
  const gear = {belt:'Bated Breath', boots:'Wanderlust', ring2:'Astral Projector', helmet:'Goldrim', amulet:'The Anvil'};
  for (const [slot, name] of Object.entries(gear)) {
    const item = redeem(s, slot, legendChoices(slot, 80).find(choice => choice.english === name));
    assert.ok(perform(s, 'equip', {id:item.id, slot}).ok);
  }
  const stats = getStats(s);
  assert.ok(stats.interval > 0 && stats.maxHp > 0 && Number.isFinite(stats.dps));
  s.running = true;
  s.playerHp = stats.maxHp;
  const offline = structuredClone(s);
  claimOffline(offline, 120);
  advanceGame(s, 120);
  for (const key of ['seed','playerHp','kills','inventory','lootStats']) assert.deepEqual(offline[key], s[key]);
});

test('图鉴网格：池内全量、档位标识、已获得区分、搜索筛选控件', () => {
  const s = fixture();
  const all = legendView(s, 'all', undefined, undefined);
  const cards = (all.body.match(/class="legend-card/g) || []).length;
  assert.ok(cards >= 900, `池内传奇应全量渲染，实际 ${cards}`);
  assert.match(all.body, /legend-tier[^>]*>T0</);
  assert.match(all.body, /id="legend-search"/);
  assert.match(all.body, /id="legend-tier"/);
  assert.match(all.body, /legend-tip/);
  const owned = legendView(s, 'all', undefined, undefined, {ownedOnly: true});
  assert.ok((owned.body.match(/class="legend-card/g) || []).length <= cards);
});
