import test from 'node:test';
import assert from 'node:assert/strict';
import {MONSTER_MODS,rollMonsterRarity,applyMonsterRarity,monsterModEffects,monsterDisplayName,monsterRarityColor} from '../src/combat/monster-mods.mjs';
import {enemyDefense,strike} from '../src/combat/defense.mjs';
import {createGame,advanceGame,getStats} from '../src/core/engine.mjs';

const seeded = seed => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

test('magic monsters roll 1-2 mods, rare 3-4, boss stays unique', () => {
  const counts = {normal:0, magic:0, rare:0};
  for (let seed = 1; seed <= 4000; seed++) {
    const rolled = rollMonsterRarity(seeded(seed));
    counts[rolled.rarity]++;
    if (rolled.rarity === 'magic') assert.ok(rolled.mods.length >= 1 && rolled.mods.length <= 2);
    if (rolled.rarity === 'rare') assert.ok(rolled.mods.length >= 3 && rolled.mods.length <= 4);
    assert.equal(new Set(rolled.mods).size, rolled.mods.length);
  }
  // 用户定版 2026-12-27：金怪约 12%、魔法约 30%、普通约 58%
  assert.ok(counts.magic / 4000 > .24 && counts.magic / 4000 < .36, JSON.stringify(counts));
  assert.ok(counts.rare / 4000 > .08 && counts.rare / 4000 < .16, JSON.stringify(counts));
  assert.deepEqual(rollMonsterRarity(seeded(1), {isBoss:true}), {rarity:'unique', mods:[]});
});

test('rarity and mods scale life, damage and speed', () => {
  const stats = {maxHp:100, damage:10, interval:2};
  applyMonsterRarity(stats, {rarity:'rare', mods:['extra-life','hasted']}, 68);
  // 3.19: rare life 4.9 x level-life 2.0 x extra-life mod; hit 1.005
  assert.ok(stats.maxHp >= Math.round(100 * 4.9 * 2));
  assert.ok(stats.damage > 10);
  assert.ok(stats.interval < 2 / 1.33 + .001);
});

test('resistance and physical reduction mods reach enemy defense', () => {
  const s = createGame('shadow', 3);
  const e = {hp:100, maxHp:100, rarity:'rare', monsterMods:['empowered-elements','steel-infused'], ailments:[]};
  const plain = enemyDefense(s, {hp:100, maxHp:100, ailments:[]}, {});
  const modded = enemyDefense(s, e, {});
  assert.ok(Math.abs(modded.resistance.fire - plain.resistance.fire - .3) < 1e-9);
  assert.ok(modded.physicalReduction >= plain.physicalReduction + .24);
});

test('thorns reflect accumulates and sentinel can block hits', () => {
  const s = createGame('shadow', 7);
  const stats = getStats(s);
  const e = {hp:100000, maxHp:100000, rarity:'magic', monsterMods:['thorns'], ailments:[], startedAt:0};
  const dealt = strike(s, e, 1000, {physical:1}, undefined, stats);
  assert.ok(dealt > 0);
  assert.ok(Math.abs(s.pendingThorns - dealt * .08) < 1e-6);
  const blocker = {hp:100000, maxHp:100000, rarity:'rare', monsterMods:['sentinel'], ailments:[], startedAt:0};
  let blocked = 0;
  for (let i = 0; i < 200; i++) if (strike(s, blocker, 1000, {physical:1}, undefined, stats) === 0) blocked++;
  assert.ok(blocked > 20 && blocked < 90, `blocked ${blocked}`);
});

test('display name and color carry mods and rarity', () => {
  const e = {name:'腐尸', rarity:'rare', monsterMods:['hasted','vampiric']};
  assert.equal(monsterDisplayName(e), '迅捷 · 吸血的腐尸');
  assert.equal(monsterRarityColor(e), '#ffd21f'); // 稀有黄定版
  assert.equal(monsterRarityColor({rarity:'magic'}), '#8888ff');
  assert.ok(MONSTER_MODS.length >= 18);
});

test('combat spawns magic and rare monsters with mods', () => {
  const s = createGame('shadow', 11);
  s.running = true;
  const seen = new Set();
  for (let i = 0; i < 300 && s.kills < 80; i++) {
    advanceGame(s, 5);
    if (s.enemy?.rarity) {
      seen.add(s.enemy.rarity);
      if (s.enemy.rarity === 'magic') assert.ok(s.enemy.monsterMods.length >= 1);
      if (s.enemy.rarity === 'rare') {
        assert.ok(s.enemy.monsterMods.length >= 3);
        assert.equal(s.enemy.rareCount, 1);
      }
    }
  }
  assert.ok(seen.has('magic') && seen.has('rare'), [...seen].join(','));
});
