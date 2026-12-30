// 过滤器集成 B：动过清 drop 标记（赛季打造/镶宝石/深渊/锁定解锁/
// 涂油/分裂副本）、补卖逐件不凑套、关 T2 保护补卖、补卖 MapTier
// 按物等推导、赛季直掉被卖时日志不误报拾取。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, perform, storeLeagueItemDrop}
  from '../src/core/engine.mjs';
import {generateMap} from '../src/core/systems.mjs';
import {baseDefinition} from '../src/items/item-bases.mjs';
import {createLeagueState, essenceCraft, anoint, applyCatalyst,
  harvestCraft, beastCraft} from '../src/game/league-panels.mjs';
import {rollPobMod} from '../src/items/pob-mods.mjs';

const seq = values => { let i = 0; return () => values[Math.min(i++, values.length - 1)]; };
const ring = (patch = {}) => ({
  id:'ring-1', baseId:'Metadata/Items/Rings/Ring1', baseName:'锻铁戒指',
  slot:'ring1', level:80, rarity:'rare', prefixes:[], suffixes:[],
  drop:true, ...patch,
});
function rareRing(patch = {}) {
  const item = ring(patch);
  const groups = new Set();
  for (const side of ['prefixes','suffixes'])
    while (item[side].length < 2) {
      const mod = rollPobMod(item, side, seq([.13, .47, .71, .29, .83, .59]), groups);
      assert.ok(mod, side);
      item[side].push(mod);
      groups.add(mod.group);
    }
  return item;
}

test('赛季打造清 drop：精华/庄园/催化/涂油，失败不清', () => {
  const essenceItem = ring({rarity:'normal', level:86});
  const s1 = createLeagueState({essences:{'hatred-7':1}, inventory:[essenceItem]});
  assert.ok(essenceCraft(s1, {item:essenceItem, essenceId:'hatred-7',
    rng:seq([.5, .2, .7, .1, .9, .3, .6])}).ok);
  assert.equal(essenceItem.drop, false);

  const harvestItem = rareRing();
  const s2 = createLeagueState({lifeforce:{wild:1000, vivid:5000, primal:0},
    inventory:[harvestItem]});
  assert.ok(harvestCraft(s2, {item:harvestItem, craftId:'augment', tag:'life',
    rng:seq([.4, .6, .2])}).ok);
  assert.equal(harvestItem.drop, false);

  const catalystItem = ring();
  const s3 = createLeagueState({catalysts:{fertile:1}, inventory:[catalystItem]});
  assert.ok(applyCatalyst(s3, {item:catalystItem, catalystId:'fertile'}).ok);
  assert.equal(catalystItem.drop, false);

  const amulet = ring({id:'amu-1', slot:'amulet'});
  const s4 = createLeagueState({oils:{teal:1, violet:1, golden:1}, inventory:[amulet]});
  assert.ok(anoint(s4, {item:amulet, recipeId:'anoint-55485'}).ok);
  assert.equal(amulet.drop, false);

  // 失败（圣油不足）不算动过，标记保留。
  const untouched = ring({id:'amu-2', slot:'amulet'});
  const s5 = createLeagueState({oils:{}, inventory:[untouched]});
  assert.equal(anoint(s5, {item:untouched, recipeId:'anoint-55485'}).ok, false);
  assert.equal(untouched.drop, true);
});

test('分裂原物与副本都清 drop，印记清 drop', () => {
  const item = rareRing();
  const state = createLeagueState({
    beasts:[{id:'b1', kind:'fenumal-plagued-arachnid', level:90}],
    inventory:[item]});
  const split = beastCraft(state, {item, craftId:'split'});
  assert.ok(split.ok, split.message);
  assert.equal(item.drop, false);
  assert.equal(split.copy.drop, false);

  const magic = ring({rarity:'magic'});
  magic.prefixes.push(rollPobMod(magic, 'prefixes', seq([.3, .6])));
  const s2 = createLeagueState({
    beasts:[{id:'b2', kind:'craicic-chimeral', level:83}], inventory:[magic]});
  assert.ok(beastCraft(s2, {item:magic, craftId:'imprint'}).ok);
  assert.equal(magic.drop, false);
});

test('镶/卸宝石、深渊镶/卸、锁定/解锁清 drop', () => {
  const s = createGame('ranger', 21);
  s.level = 90;
  // 镶宝石：先从武器卸一颗，再镶进行囊掉落件。
  const weapon = s.equipment.weapon;
  const index = weapon.sockets.gemIds.findIndex(id => id);
  assert.ok(index >= 0);
  const gemId = weapon.sockets.gemIds[index];
  assert.ok(perform(s, 'gem-unsocket', {slot:'weapon', index}).ok);
  let body = generateItem(s, 68, 'rare', 'body');
  while (!body.sockets?.colors?.length) body = generateItem(s, 68, 'rare', 'body');
  body.drop = true;
  s.inventory.push(body);
  assert.ok(perform(s, 'gem-socket',
    {itemId:body.id, index:0, id:gemId}).ok);
  assert.equal(body.drop, false);
  body.drop = true;
  assert.ok(perform(s, 'gem-unsocket', {itemId:body.id, index:0}).ok);
  assert.equal(body.drop, false);

  // 深渊珠宝镶/卸。
  const tombfist = generateItem(s, 100, 'unique', undefined, undefined,
    'pob/unique/gloves/Tombfist');
  tombfist.drop = true;
  s.inventory.push(tombfist);
  const jewel = {id:'aj-b', kind:'abyss', base:'murderous', level:80,
    rarity:'rare', affixes:[{id:'AbyssJewelAddedLife4', side:'prefixes', values:[40]}],
    name:'测试深渊珠宝'};
  s.jewelBag = [...(s.jewelBag || []), jewel];
  assert.ok(perform(s, 'abyss-jewel',
    {id:tombfist.id, index:0, jewelId:jewel.id}).ok);
  assert.equal(tombfist.drop, false);
  tombfist.drop = true;
  assert.ok(perform(s, 'abyss-jewel',
    {id:tombfist.id, index:0, jewelId:null}).ok);
  assert.equal(tombfist.drop, false);

  // 锁定与解锁都算动过。
  const item = generateItem(s, 68, 'rare', 'boots');
  item.drop = true;
  s.inventory.push(item);
  assert.ok(perform(s, 'protect', {id:item.id}).ok);
  assert.equal(item.protected, true);
  assert.equal(item.drop, false);
  item.drop = true;
  assert.ok(perform(s, 'protect', {id:item.id}).ok);
  assert.equal(item.protected, false);
  assert.equal(item.drop, false);
});

test('补卖逐件出售不凑整套稀有配方', () => {
  const s = createGame('ranger', 22);
  const slots = ['weapon','offhand','helmet','body','gloves','boots',
    'belt','amulet','ring1','ring2'];
  let items = slots.map(slot => {
    const item = generateItem(s, 68, 'rare', slot);
    item.drop = true;
    return item;
  });
  // 双手武器单独凑套，整套口径下要去掉副手；逐件卖则全卖。
  if (baseDefinition(items[0])?.twoHanded)
    items = items.filter(i => i.slot !== 'offhand');
  s.inventory.push(...items);
  const chaosBefore = s.currency.chaos || 0;
  const result = perform(s, 'lootFilter',
    {action:'import', text:'Hide\n    Rarity Rare'});
  assert.equal(result.ok, true);
  assert.match(result.message, new RegExp(`补卖行囊中 ${items.length} 件`));
  assert.equal(s.inventory.length, 0);
  // 整批卖会凑出混沌石 ×1（最低物等 68），逐件卖不给。
  assert.equal(s.currency.chaos || 0, chaosBefore);
});

test('关 T2 保护补卖存量，开保护与未启用过滤器不补卖', () => {
  const T2 = "pob/unique/helmet/Asenath's Mark";
  const s = createGame('ranger', 23);
  const item = generateItem(s, 20, 'unique', undefined, undefined, T2);
  item.drop = true;
  s.inventory.push(item);
  perform(s, 'lootFilter', {action:'import', text:'Hide\n    Rarity Unique'});
  assert.ok(s.inventory.includes(item), 'T2 保护开启时留下');
  const result = perform(s, 'lootFilter', {action:'protect', enabled:false});
  assert.equal(result.ok, true);
  assert.match(result.message, /补卖行囊中 1 件/);
  assert.ok(!s.inventory.includes(item));

  // 未启用过滤器时关保护不卖任何东西。
  const s2 = createGame('ranger', 24);
  const kept = generateItem(s2, 20, 'unique', undefined, undefined, T2);
  kept.drop = true;
  s2.inventory.push(kept);
  perform(s2, 'lootFilter', {action:'protect', enabled:false});
  assert.ok(s2.inventory.includes(kept));
});

test('补卖 MapTier 按物等推导，不用当前地图阶级', () => {
  const text = 'Hide\n    Rarity Rare\n    MapTier >= 16';
  // 物等 83（≈T16 掉落）不在地图里启用也补卖。
  const s = createGame('ranger', 25);
  const high = generateItem(s, 83, 'rare', 'body');
  high.drop = true;
  s.inventory.push(high);
  perform(s, 'lootFilter', {action:'import', text});
  assert.ok(!s.inventory.includes(high));

  // 物等 68（≈T1 掉落）站在 T16 图里启用也不误卖。
  const s2 = createGame('ranger', 26);
  const low = generateItem(s2, 68, 'rare', 'body');
  low.drop = true;
  s2.inventory.push(low);
  s2.activeMap = {item:generateMap(s2, 16), kills:0, portals:6};
  perform(s2, 'lootFilter', {action:'import', text});
  assert.ok(s2.inventory.includes(low));
});

test('赛季直掉被过滤器卖掉时日志不误报拾取', () => {
  const s = createGame('ranger', 27);
  perform(s, 'lootFilter', {action:'import', text:'Hide\n    Rarity Rare'});
  const before = s.inventory.length;
  assert.equal(storeLeagueItemDrop(s, {kind:'veiled-item'}, {level:83}), true);
  assert.equal(s.inventory.length, before, '隐匿装备已被自动出售');
  const log = s.log.at(-1).text;
  assert.match(log, /隐匿装备掉落：.*已自动出售/);
  assert.doesNotMatch(log, /在铸造页揭露/);

  // 无过滤器时正常拾取，日志照报揭露。
  const s2 = createGame('ranger', 28);
  assert.equal(storeLeagueItemDrop(s2, {kind:'veiled-item'}, {level:83}), true);
  assert.equal(s2.inventory.length, 1);
  assert.match(s2.log.at(-1).text, /在铸造页揭露/);

  // 裂隙传奇被卖（关 T2 保护）同样标注已自动出售。
  const s3 = createGame('ranger', 29);
  perform(s3, 'lootFilter', {action:'protect', enabled:false});
  perform(s3, 'lootFilter', {action:'import', text:'Hide\n    Rarity Unique'});
  assert.equal(storeLeagueItemDrop(s3,
    {kind:'breach-unique', tier:'normal'}, {level:83}), true);
  assert.equal(s3.inventory.length, 0);
  assert.match(s3.log.at(-1).text, /裂隙传奇掉落：.*已自动出售/);
});
