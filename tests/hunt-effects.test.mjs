import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, perform, generateItem, serializeGame, deserializeGame, getStats} from '../src/core/engine.mjs';
import {HUNTS, huntReward} from '../src/game/hunts.mjs';
import {huntView} from '../src/ui/hunt-view.mjs';
import {legendChoices, legendFor} from '../src/items/legends.mjs';
import {pobUniqueDefinition, pobUniqueStats} from '../src/items/pob-uniques.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {random} from '../src/core/systems.mjs';

function claim(hunt) {
  const s = createGame('witch', 937);
  s.level = 90;
  s.highestZone = 11;
  // Meet the replica helmet and Breathstealer requirements using real suffixes on another slot.
  const ring = generateItem(s, 85, 'rare', 'ring1');
  ring.suffixes = ['Strength9', 'Dexterity9'].map(id => makePobMod(ring, id, () => 0));
  s.inventory.push(ring);
  assert.ok(perform(s, 'equip', {id:ring.id}).ok);
  s.hunt.seals[hunt.id] = 40;
  const result = perform(s, 'hunt-claim', {id:hunt.id});
  assert.ok(result.ok, result.message);
  const item = s.inventory.at(-1);
  assert.equal(legendFor(item), pobUniqueDefinition(hunt.uniqueId));
  const equipped = perform(s, 'equip', {id:item.id, slot:hunt.slot});
  assert.ok(equipped.ok, equipped.message);
  return s;
}

test('三条追猎发放三件传奇，追猎件保留进常规池（王座兑换亦可换）', () => {
  assert.equal(new Set(HUNTS.map(hunt => hunt.uniqueId)).size, 3);
  for (const hunt of HUNTS) {
    const s = claim(hunt);
    const def = legendFor(s.equipment[hunt.slot]);
    assert.ok(def.source && def.restricted);
    // 全进池口径：追猎只是定向获取的另一条路，不再独占。
    assert.ok(legendChoices(hunt.slot).includes(def));
    assert.match(huntView(s), /原作来源/);
    assert.ok(huntView(s).includes(def.english));
    assert.ok(huntView(s).includes(def.lines[0].text));
  }
});

test('项链属性、头盔魔力再生和手套施法速度均按限定传奇词条生效', () => {
  const fields = ['dexterity', 'manaRegenPct', 'castSpeed'];
  for (const [index, hunt] of HUNTS.entries()) {
    const s = claim(hunt);
    const item = s.equipment[hunt.slot], field = fields[index];
    const expected = pobUniqueStats(item).global[field];
    const after = getStats(s)[field];
    s.equipment[hunt.slot] = null;
    const before = getStats(s)[field];
    assert.ok(expected > 0 && Math.abs(after - before - expected) < 1e-8, field);
  }
});

test('固定种子下追猎额外掉落的概率边界和满包补偿独立计数', () => {
  const s = createGame('witch', 12345);
  s.level = 80;
  s.highestZone = 11;
  const h = HUNTS[0];
  let drops = 0;
  for (let i = 0; i < 100000; i++) huntReward(s, h, random(s), generateItem, 10, () => drops++);
  assert.ok(drops > 1800 && drops < 2200);
  assert.equal(s.hunt.seals[h.id], 100000);
  s.inventoryLimit = 0;
  huntReward(s, h, .01999, generateItem, 10, () => assert.fail());
  assert.equal(s.hunt.seals[h.id], 100041);
  huntReward(s, h, .02, generateItem, 10, () => assert.fail());
  assert.equal(s.hunt.seals[h.id], 100042);
});

test('限定传奇身份由真实基底和掷值校验', () => {
  const s = claim(HUNTS[2]);
  assert.doesNotThrow(() => deserializeGame(serializeGame(s)));
  s.equipment.gloves.uniqueId = HUNTS[0].uniqueId;
  assert.throws(() => deserializeGame(serializeGame(s)), /传奇/);
});
