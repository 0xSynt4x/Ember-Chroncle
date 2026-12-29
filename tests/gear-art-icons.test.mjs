import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gearArt, gearIcon, slotIconName, isQuiver} from '../src/ui/gear-art.mjs';
import {ITEM_BASES_ALL, UNIQUE_BASES} from '../src/items/item-bases.mjs';
import {WEAPON_TYPES} from '../src/core/class-rules.mjs';

const itemOf = def => ({slot: def.slot, weaponType: def.weaponType, baseId: def.id, baseName: def.name});
const bases = [...ITEM_BASES_ALL, ...UNIQUE_BASES];

test('箭袋与盾牌同占副手位但图标不同（大图与小图标）', () => {
  const quivers = bases.filter(b => b.type === 'Quiver');
  const shields = bases.filter(b => b.type === 'Shield');
  assert.ok(quivers.length > 0 && shields.length > 0);
  // 真实 PoE 图标定版：每个基底各有自己的图，不再同类共用一张。
  const shieldArts = new Set(shields.map(def => gearArt(itemOf(def))));
  const quiverArts = new Set(quivers.map(def => gearArt(itemOf(def))));
  for (const def of quivers) {
    assert.equal(isQuiver(itemOf(def)), true, def.name);
    assert.ok(!shieldArts.has(gearArt(itemOf(def))), `${def.name} 不能画成盾牌`);
    assert.equal(gearIcon(itemOf(def)), 'quiver', def.name);
  }
  for (const def of shields) {
    assert.equal(isQuiver(itemOf(def)), false, def.name);
    assert.ok(!quiverArts.has(gearArt(itemOf(def))), `${def.name} 不能画成箭袋`);
    assert.equal(gearIcon(itemOf(def)), 'shield', def.name);
  }
});

test('全部基底按类别大图互不相同，小图标对位', () => {
  const expectedIcon = {Shield:'shield',Quiver:'quiver',Helmet:'helmet','Body Armour':'body',
    Gloves:'gloves',Boots:'boots',Belt:'belt',Amulet:'amulet',Ring:'ring'};
  const artByKind = new Map();
  for (const def of bases) {
    const kind = def.slot === 'weapon' ? def.weaponType : def.type;
    if (!artByKind.has(kind)) artByKind.set(kind, gearArt(itemOf(def)));
    const icon = gearIcon(itemOf(def));
    if (def.slot === 'weapon') assert.equal(icon, WEAPON_TYPES[def.weaponType].icon, def.name);
    else assert.equal(icon, expectedIcon[def.type], `${def.name} (${def.type})`);
  }
  // 9 类武器 + 盾/箭袋 + 头胸手鞋腰链戒 = 18 类，图不能撞。
  assert.equal(artByKind.size, 18);
  assert.equal(new Set(artByKind.values()).size, 18, '不同类别不能共用同一张大图');
});

test('武器小图标各有专属图形，不借星星/太阳/王冠/手套', () => {
  const icons = Object.values(WEAPON_TYPES).map(t => t.icon);
  assert.equal(new Set(icons).size, icons.length, '武器小图标不能重名');
  for (const borrowed of ['spark','sun','crown','gloves'])
    assert.ok(!icons.includes(borrowed), `武器图标不应借用 ${borrowed}`);
  assert.equal(gearIcon({slot:'weapon',weaponType:'claw'}), 'claw');
  assert.notEqual(gearIcon({slot:'weapon',weaponType:'claw'}), gearIcon({slot:'gloves'}));
});

test('行囊戒指（slot=ring）小图标是戒指不是宝石，空位主手不是弓', () => {
  assert.equal(gearIcon({slot:'ring'}), 'ring');
  assert.equal(gearIcon({slot:'ring1'}), 'ring');
  assert.equal(gearIcon({slot:'ring2'}), 'ring');
  assert.equal(slotIconName('weapon'), 'sword');
  assert.equal(slotIconName('offhand'), 'shield');
});

test('gearIcon/slotIconName 返回的每个名字在 app 小图标集里都有图形', () => {
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  const names = new Set();
  for (const def of bases) names.add(gearIcon(itemOf(def)));
  for (const slot of ['weapon','offhand','helmet','body','gloves','boots','belt','amulet','ring','ring1','ring2'])
    names.add(slotIconName(slot));
  names.add('map'); // 地图卡/加工台
  for (const name of names)
    assert.match(app, new RegExp(`\\n  ${name}:'<`), `小图标集缺 ${name}，会回退成星星`);
});
