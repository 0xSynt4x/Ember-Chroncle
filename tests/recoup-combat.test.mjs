import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {recoupRates, tickRecoup} from '../src/combat/recoup.mjs';
import {takeHit} from '../src/combat/survival.mjs';

const near = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-8, `${value} != ${expected}`);

function equippedWitch() {
  const s = createGame('witch', 42);
  s.level = 100;
  for (const nodeId of ['pob-37403', 'pob-5289']) {
    const result = perform(s, 'allocate-path', {nodeId});
    assert.ok(result.ok, result.message);
  }
  const ring = generateItem(s, 100, 'normal', 'ring1');
  applyBase(ring, ITEM_BASES.find(base => base.english === 'Iron Ring'));
  ring.rarity = 'magic';
  ring.suffixes.push(makePobMod(ring, 'DamageTakenGainedAsLife4_', () => .999999));
  s.inventory.push(ring);
  const result = perform(s, 'equip', {id:ring.id});
  assert.ok(result.ok, result.message);
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  s.autoFlask = false;
  return s;
}

test('天赋、戒指和护身符工艺按三种资源总损失补偿，结界与免疫部分排除', () => {
  const s = equippedWitch();
  const amulet = generateItem(s, 100, 'normal', 'amulet');
  applyBase(amulet, ITEM_BASES.find(base => base.english === 'Paua Amulet'));
  amulet.rarity = 'magic';
  amulet.prefixes.push(makePobMod(amulet, 'bench:480', () => .999999));
  s.inventory.push(amulet);
  const result = perform(s, 'equip', {id:amulet.id});
  assert.ok(result.ok, result.message);
  const stats = getStats(s);
  near(stats.lifeRecoup, .45);
  near(stats.manaRecoup, .14);
  Object.assign(stats, {esRecoup:.2, ward:40, manaBeforeLife:.5, barrierMax:100, chaosImmune:true});
  s.barrier = 80;
  const hp = s.playerHp, mana = s.mana;
  takeHit(s, stats, 200, 100);
  assert.equal(s.lastWound.warded, 40);
  assert.equal(s.lastWound.absorbed, 80);
  assert.equal(s.lastWound.diverted, 40);
  assert.equal(s.playerHp, hp - 40);
  const rates = recoupRates(s);
  near(rates.life, 18);
  near(rates.mana, 5.6);
  near(rates.es, 8);
  for (let frame = 0; frame < 16; frame++) tickRecoup(s, stats, .25);
  assert.equal(s.playerHp, hp);
  near(s.mana, mana - 40 + 22.4);
  assert.equal(s.barrier, 32);
  assert.deepEqual(s.recoup, []);
});

test('结界完全吸收时无补偿，仅护盾受损时生命与魔力依然获得补偿', () => {
  const s = equippedWitch();
  const stats = {...getStats(s), ward:100, barrierMax:200};
  s.barrier = 200;
  takeHit(s, stats, 50);
  assert.deepEqual(s.recoup, []);
  takeHit(s, stats, 80);
  assert.equal(s.barrier, 120);
  assert.deepEqual(recoupRates(s), {life:9, mana:2, es:0});
});

test('实战受击从下一帧开始补偿，中途存档保留两笔倒计时，离线与逐帧在线状态一致', () => {
  const s = equippedWitch();
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:100000, maxHp:100000, interval:1, damage:120});
  for (let i = 0; i < 12 && !s.recoup.length; i++) advanceGame(s, .25);
  assert.equal(s.recoup[0]?.ticks, 16);
  const damage = s.lastWound.amount + s.lastWound.diverted + s.lastWound.absorbed;
  near(recoupRates(s).life, damage * .45 / 4);
  near(recoupRates(s).mana, damage * .1 / 4);
  const reference = structuredClone(s);
  reference.recoup = [];
  advanceGame(s, .25);
  advanceGame(reference, .25);
  near(s.playerHp - reference.playerHp, damage * .45 / 16);
  for (let i = 0; i < 12 && s.recoup.length < 2; i++) advanceGame(s, .25);
  assert.equal(s.recoup.length, 2);
  const save = serializeGame(s);
  const online = deserializeGame(save), offline = deserializeGame(save);
  assert.deepEqual(online.recoup, s.recoup);
  for (let i = 0; i < 3600; i++) advanceGame(online, .25);
  claimOffline(offline, 900);
  assert.ok(online.kills > 0);
  assert.deepEqual(online, offline);
});

test('致死受击清空全部待补偿资源，复苏中的存档保持空队列', () => {
  const s = equippedWitch();
  s.running = true;
  advanceGame(s, .25);
  takeHit(s, getStats(s), 100);
  assert.equal(s.recoup.length, 1);
  Object.assign(s.enemy, {hp:100000, maxHp:100000, interval:.25, damage:1e6});
  for (let i = 0; i < 4 && !s.deaths; i++) advanceGame(s, .25);
  assert.equal(s.deaths, 1);
  assert.ok(s.recovery > 0);
  assert.deepEqual(s.recoup, []);
  assert.deepEqual(deserializeGame(serializeGame(s)).recoup, []);
});

test('读档拒绝篡改的承伤补偿数据', () => {
  const s = equippedWitch();
  takeHit(s, getStats(s), 100);
  s.recoup[0].ticks++;
  assert.throws(() => deserializeGame(serializeGame(s)), /补偿/);
});
