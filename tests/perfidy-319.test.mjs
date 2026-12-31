// Perfidy 3.19：双旗帜、近战命中阶段、两条随机旗帜增益真结算。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, advanceGame, perform,
  serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {POB_UNIQUES, pobUniqueLines} from '../src/items/pob-uniques.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const def = POB_UNIQUES.find(item => item.english === 'Perfidy');

function game(seed = 11) {
  const s = createGame('warrior', seed);
  s.level = 100; s.running = true;
  equipGemAttributes(s);
  const item = generateItem(s, 100, 'unique', undefined, undefined, def.id);
  s.equipment.body = item;
  item.sockets = createSocketLayout(['白', '白', '白', '白'], [[0, 1, 2, 3]]);
  for (const [slot, gear] of Object.entries(s.equipment))
    if (gear?.sockets && slot !== 'body')
      gear.sockets.gemIds = gear.sockets.gemIds.map(() => null);
  return {s, item};
}
function socket(s, id, index) {
  const inst = createGemInstance(s, id, {level: 20});
  const r = perform(s, 'gem-socket', {slot: 'body', index, id: inst.id});
  assert.ok(r.ok, `${id}: ${r.message}`);
}
function fight(s) {
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e12, maxHp: 1e12, damage: 0, interval: 10});
  s.mana = getStats(s).manaCap;
}

test('随机增益：两条不重复、数值在区间、显示实际词条', () => {
  const {item} = game();
  assert.equal(item.perfidyBannerMods.length, 2);
  assert.equal(new Set(item.perfidyBannerMods.map(mod => mod.id)).size, 2);
  for (const mod of item.perfidyBannerMods) {
    if (mod.id === 'dread') assert.ok(mod.value >= 2 && mod.value <= 4);
    else assert.ok(mod.value >= 100 && mod.value <= 200);
  }
  const line = pobUniqueLines(item).at(-1);
  assert.equal(line.code, '.');
  assert.match(line.text, /旗帜/);
  assert.ok(!line.text.includes('Two random'));
});

test('双旗帜常驻且阶段不消耗、光环叠加', () => {
  const {s} = game(12);
  socket(s, 'pob-war-banner', 0);
  socket(s, 'pob-dread-banner', 1);
  s.bannerStages = {'pob-war-banner': 30, 'pob-dread-banner': 30};
  s.valour = 30;
  fight(s);
  advanceGame(s, 1);
  assert.equal(s.placedBanners.length, 2);
  assert.deepEqual(s.placedBanners.map(banner => banner.valour), [30, 30]);
  assert.deepEqual([s.bannerStages['pob-war-banner'], s.bannerStages['pob-dread-banner']], [30, 30], '常驻不消耗阶段');
  const stats = getStats(s);
  assert.equal(stats.bannerLimit, 2);
  assert.equal(stats.placedBanners.length, 2);
  assert.equal(stats.placedBanner.valour, 60);
  assert.ok(stats.placedBanner.accuracyPct > 0);
  Object.assign(s.enemy, {hp: 1e8, maxHp: 1e8});
  const restored = deserializeGame(serializeGame(s));
  assert.equal(restored.placedBanners.length, 2);
});

test('近战命中给携带旗帜阶段，每秒至多 5', () => {
  const {s} = game(13);
  s.equipment.weapon = generateItem(s, 60, 'normal', 'weapon', 'axe');
  socket(s, 'cleave', 0);
  socket(s, 'pob-war-banner', 1);
  fight(s);
  s.bannerStages = {'pob-war-banner': 0};
  s.valour = 0;
  s.placedBanners = [{
    id: 'pob-dread-banner', level: 20, quality: 0, valour: 50,
    until: s.elapsed + 30,
  }];
  s.placedBanner = s.placedBanners[0];
  assert.equal(getStats(s).meleeHitBannerStage, 1);
  let gained = 0;
  for (let i = 0; i < 12 && !gained; i++) {
    advanceGame(s, .5);
    gained = (s.bannerStages['pob-war-banner'] || 0)
      + (s.placedBanners.find(banner => banner.id === 'pob-war-banner')
        ?.valour || 0);
    // 零阶段自动插旗会占满双槽；过期它让携带旗继续吃近战阶段。
    s.placedBanners = s.placedBanners.filter(banner =>
      banner.id !== 'pob-war-banner' || banner.valour > 0);
  }
  assert.ok(gained > 0, `gained=${gained}`);
  assert.ok(s.bannerStageGainLog.length <= 5);
});

test('随机增益结算：战争肾上腺素/抗争嘲讽/恐惧护体上限', () => {
  const {s, item} = game(14);
  item.perfidyBannerMods = [{id: 'war', value: 200}, {id: 'dread', value: 4}];
  socket(s, 'pob-war-banner', 0);
  socket(s, 'pob-dread-banner', 1);
  s.bannerStages = {'pob-war-banner': 20, 'pob-dread-banner': 20};
  s.valour = 20;
  const before = s.elapsed;
  fight(s);
  advanceGame(s, 1);
  assert.ok(s.uniqueStates.adrenalineUntil >= before + .05 * 20 * 3 - 2,
    `adrenalineUntil=${s.uniqueStates.adrenalineUntil}`);
  assert.ok(getStats(s).fortifyMaxBonus >= 14);

  const second = game(15);
  second.item.perfidyBannerMods =
    [{id: 'defiance', value: 200}, {id: 'war', value: 100}];
  socket(second.s, 'pob-defiance-banner', 0);
  second.s.bannerStages = {'pob-defiance-banner': 20};
  second.s.valour = 20;
  fight(second.s);
  advanceGame(second.s, 1);
  assert.ok(second.s.enemy.tauntUntil > second.s.elapsed + 1,
    `tauntUntil=${second.s.enemy.tauntUntil} elapsed=${second.s.elapsed}`);
});
