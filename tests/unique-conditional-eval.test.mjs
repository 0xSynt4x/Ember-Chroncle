import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats} from '../src/core/engine.mjs';
import {
  POB_UNIQUES, pobUniqueStats, applyUniqueLifeConditions,
  uniqueConditionSignature,
} from '../src/items/pob-uniques.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);

function makeUnique(game, english) {
  const def = find(english);
  const item = generateItem(game, 100, 'unique', undefined, undefined, def.id);
  // Deterministic mid rolls so expected values are exact.
  item.uniqueValues = def.lines.map(line =>
    line.ranges.map(range => (range.min + range.max) / 2));
  return {def, item, slot: def.slot === 'ring' ? 'ring1' : def.slot};
}

function bareGame() {
  const game = createGame('witch', 7);
  game.level = 90;
  equipGemAttributes(game);
  for (const slot of Object.keys(game.equipment)) game.equipment[slot] = null;
  game.enemy = null;
  game.elapsed = 100;
  game.recent = {};
  return game;
}

const enemy = (overrides = {}) => ({
  hp: 100, maxHp: 100, ailments: [], chillTime: 0, shockTime: 0, frozen: 0,
  blindUntil: 0, tauntUntil: 0, hinderedUntil: 0, maimUntil: 0, curseGems: {},
  ...overrides,
});

test('条件·敌人状态：冰缓/流血/满血敌人时才给数值，关时真为零', () => {
  const game = bareGame();
  const frostbreath = makeUnique(game, 'Frostbreath');
  game.equipment.weapon = frostbreath.item;
  game.enemy = enemy();
  assert.equal(pobUniqueStats(frostbreath.item, game, true).global.doubleDamageChance,
    undefined);
  game.enemy = enemy({chillTime: 2});
  assert.equal(pobUniqueStats(frostbreath.item, game, true).global.doubleDamageChance, 1);

  const fleshEater = makeUnique(game, 'Flesh-Eater');
  game.equipment.weapon = fleshEater.item;
  game.enemy = enemy();
  assert.equal(pobUniqueStats(fleshEater.item, game, true).global.lifeLeech, undefined);
  game.enemy = enemy({ailments: [{kind: 'bleed', remaining: 3, rate: 10}]});
  assert.equal(pobUniqueStats(fleshEater.item, game, true).global.lifeLeech, .03);

  const widowmaker = makeUnique(game, 'Widowmaker');
  game.equipment.weapon = widowmaker.item;
  game.enemy = enemy({hp: 50});
  const hurt = pobUniqueStats(widowmaker.item, game, true).global.critChancePct || 0;
  game.enemy = enemy({hp: 100});
  const full = pobUniqueStats(widowmaker.item, game, true).global.critChancePct || 0;
  assert.equal(full - hurt, 1);
});

test('条件·装备构成：主副手/戒指位/无生命词缀才生效', () => {
  const game = bareGame();
  const wings = makeUnique(game, 'Wings of Entropy');
  game.equipment.weapon = wings.item;
  const mainDamage = pobUniqueStats(wings.item, game, true).global.damage;
  game.equipment.weapon = null;
  game.equipment.offhand = wings.item;
  const offDamage = pobUniqueStats(wings.item, game, true).global.damage;
  // Main hand fire line (175+365)/2=270, off hand chaos (175+366)/2=270.5:
  // each hand only grants its own line, never both.
  assert.equal(mainDamage, 270);
  assert.equal(offDamage, 270.5);

  const snakepit = makeUnique(game, 'Snakepit');
  game.equipment.ring1 = snakepit.item;
  assert.equal(pobUniqueStats(snakepit.item, game, true).global.extraChain, undefined);
  game.equipment.ring1 = null;
  game.equipment.ring2 = snakepit.item;
  assert.equal(pobUniqueStats(snakepit.item, game, true).global.extraChain, 1);

  const utula = makeUnique(game, "Utula's Hunger");
  game.equipment.body = utula.item;
  const alone = pobUniqueStats(utula.item, game, true).global.maxHp;
  const kaom = makeUnique(game, "Kaom's Heart");
  game.equipment.body = utula.item;
  game.equipment.helmet = kaom.item; // has a maximum Life line
  const withLife = pobUniqueStats(utula.item, game, true).global.maxHp;
  assert.ok(alone >= 700, `no life modifiers elsewhere grants life, got ${alone}`);
  assert.ok(!withLife || withLife < alone, 'life modifier elsewhere removes the grant');
});

test('条件·最近：重创/击杀/药剂类型 recent 窗口内才生效', () => {
  const game = bareGame();
  const hezmana = makeUnique(game, "Hezmana's Bloodlust");
  game.equipment.weapon = hezmana.item;
  const idle = pobUniqueStats(hezmana.item, game, true).global.attackSpeed || 0;
  game.recent.savageHit = game.elapsed - 1;
  const recent = pobUniqueStats(hezmana.item, game, true).global.attackSpeed || 0;
  assert.equal(recent - idle, .4);
  game.recent.savageHit = game.elapsed - 10;
  assert.equal(pobUniqueStats(hezmana.item, game, true).global.attackSpeed || 0, idle);

  const chalice = makeUnique(game, 'The Sacred Chalice');
  game.equipment.weapon = chalice.item;
  assert.equal(pobUniqueStats(chalice.item, game, true).global.extraPhysCold, undefined);
  game.recent.flask_sapphire = game.elapsed - 1;
  assert.equal(pobUniqueStats(chalice.item, game, true).global.extraPhysCold, .3);
});

test('站立常驻、移动不生效', () => {
  const game = bareGame();
  const grelwood = makeUnique(game, 'Grelwood Shank');
  game.equipment.weapon = grelwood.item;
  assert.equal(pobUniqueStats(grelwood.item, game, true).global.armorPct, .8);
  const beltimber = makeUnique(game, 'Beltimber Blade');
  game.equipment.weapon = beltimber.item;
  assert.equal(pobUniqueStats(beltimber.item, game, true).global.evasionRatingPct,
    undefined);
});

test('附近盟友含召唤物：无召唤物不给召唤物数值', () => {
  const game = bareGame();
  const kingmaker = makeUnique(game, 'Kingmaker');
  game.equipment.weapon = kingmaker.item;
  game.allies.units = [];
  assert.equal(pobUniqueStats(kingmaker.item, game, true).global.minionCritMulti,
    undefined);
  game.allies.units = [{kind: 'zombie', family: 'raise-zombie', hp: 10}];
  assert.equal(pobUniqueStats(kingmaker.item, game, true).global.minionCritMulti, .5);
  assert.equal(pobUniqueStats(kingmaker.item, game, true).global.minionCullingStrike, .1);
});

test('每X缩放：召唤物数/腐化件数真计数', () => {
  const game = bareGame();
  const femurs = makeUnique(game, 'Femurs of the Saints');
  game.equipment.weapon = femurs.item;
  game.allies.units = [];
  assert.equal(pobUniqueStats(femurs.item, game, true).global.lifeRegenPct, undefined);
  game.allies.units = [1, 2, 3].map(() =>
    ({kind: 'zombie', family: 'raise-zombie', hp: 10}));
  assert.equal(pobUniqueStats(femurs.item, game, true).global.lifeRegenPct, .018);

  const shadowstitch = makeUnique(game, 'Shadowstitch');
  game.equipment.body = shadowstitch.item;
  shadowstitch.item.corrupted = false;
  const clean = pobUniqueStats(shadowstitch.item, game, true).global.resistance || 0;
  shadowstitch.item.corrupted = true;
  const one = pobUniqueStats(shadowstitch.item, game, true).global.resistance || 0;
  assert.equal(one - clean, -.05);
});

test('最终面板阶段：低血暴击幸运、Nebulis 抗性超上限、属性缩放', () => {
  const game = bareGame();
  const relic = makeUnique(game, 'Relic of the Pact');
  game.equipment.weapon = relic.item;
  const baseResult = () => ({
    strength: 100, dexterity: 200, intelligence: 100, fullLife: 1000, maxHp: 1000,
    manaCap: 500, maxMana: 500, lifeReservedPct: 0, resistance: 0,
    fireResistance: 0, coldResistance: 0, lightningResistance: 0,
    chaosResistance: 0, resistCap: .75,
  });
  game.playerHp = 1000;
  let result = baseResult();
  applyUniqueLifeConditions(result, game);
  assert.equal(result.critLucky, undefined);
  game.playerHp = 400;
  result = baseResult();
  applyUniqueLifeConditions(result, game);
  assert.equal(result.critLucky, 1);

  const nebulis = makeUnique(game, 'Nebulis');
  game.equipment.weapon = nebulis.item;
  game.playerHp = 1000;
  result = {...baseResult(), resistance: .9};
  applyUniqueLifeConditions(result, game);
  // (90-75)*3 elements = 45 steps * 7% = 315% increased elemental damage.
  assert.ok(Math.abs(result.elementalDamagePct - 3.15) < 1e-9);
  result = {...baseResult(), resistance: .75};
  applyUniqueLifeConditions(result, game);
  assert.equal(result.elementalDamagePct, undefined);

  const tribunal = makeUnique(game, 'Mask of the Tribunal');
  game.equipment.weapon = null;
  game.equipment.helmet = tribunal.item;
  game.allies.units = [{kind: 'zombie', family: 'raise-zombie', hp: 10}];
  result = baseResult();
  applyUniqueLifeConditions(result, game);
  // 200 dexterity -> 2 steps * 7% crit multiplier for nearby allies.
  assert.equal(result.minionCritMulti, .14);
});

test('getStats 集成与缓存签名：敌人冰缓翻转使签名变化', () => {
  const game = createGame('witch', 11);
  game.level = 90;
  equipGemAttributes(game);
  game.elapsed = 100;
  const frostbreath = makeUnique(game, 'Frostbreath');
  game.equipment.weapon = frostbreath.item;
  game.enemy = enemy();
  const stats = getStats(game);
  assert.equal(stats.doubleDamageChance || 0, 0);
  const before = uniqueConditionSignature(game, stats);
  game.enemy = enemy({chillTime: 2});
  assert.notEqual(uniqueConditionSignature(game, stats), before);
  const chilled = getStats(game);
  assert.equal(chilled.doubleDamageChance, 1);
});
