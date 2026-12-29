import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,generateItem,getStats,perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {alchemistGround,applyCurseGems} from '../src/skills/curse-gems.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function setup(classId, gemIds) {
  const s = createGame(classId, 7);
  s.level = 100; equipGemAttributes(s); s.zoneId = s.highestZone = 6;
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(Array(6).fill('白'), [[0,1,2,3,4,5]]);
  let index = 0;
  for (const id of gemIds) {
    const instance = createGemInstance(s, id, {level:20});
    const result = perform(s, 'gem-socket', {slot:'body', index:index++, id:instance.id});
    assert.ok(result.ok, result.message);
  }
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e12, maxHp:1e12, interval:10, monsterMods:[]});
  s.mana = getStats(s).manaCap;
  return s;
}

test('alchemist ground values come from the level row and constants', () => {
  const s = setup('shadow', ['viper', 'pob-alchemists-mark']);
  applyCurseGems(s, getStats(s), 'tick');
  const ground = alchemistGround(s, s.enemy);
  // Level 20: burning ground 26% of ignite, caustic ground 79% of poison,
  // 4s ground duration, 1 flask charge on hit once per 3s.
  assert.deepEqual(ground, {burningPct:26, causticPct:79, duration:4, flaskCharges:1});
});

test('poisoning the marked enemy creates caustic ground on it', () => {
  const s = setup('shadow', ['viper', 'pob-alchemists-mark', 'poison-support']);
  advanceGame(s, 20);
  const caustic = s.enemy.ailments.filter(a => a.kind === 'caustic');
  const poison = s.enemy.ailments.filter(a => a.kind === 'poison');
  assert.ok(poison.length > 0, 'poison applied');
  assert.ok(caustic.length > 0, 'caustic ground applied');
  // Each caustic ground rate is 79% of its source poison rate.
  for (const c of caustic) {
    assert.ok(poison.some(p => Math.abs(c.rate - p.rate * .79) < 1e-9),
      `caustic rate ${c.rate} is 79% of a poison rate`);
  }
});

test('igniting the marked enemy creates burning ground on it', () => {
  const s = setup('witch', ['fireball', 'pob-alchemists-mark', 'combustion']);
  let sawIgnite = false, sawBurn = false;
  for (let t = 0; t < 120 && !(sawIgnite && sawBurn); t++) {
    advanceGame(s, .5);
    if (!s.enemy) continue;
    const burn = s.enemy.ailments.filter(a => a.kind === 'burn');
    const ignite = s.enemy.ailments.filter(a => a.kind === 'ignite');
    if (ignite.length) sawIgnite = true;
    if (burn.length) {
      sawBurn = true;
      for (const b of burn) {
        assert.ok(ignite.some(i => Math.abs(b.rate - i.rate * .26) < 1e-9),
          `burn rate ${b.rate} is 26% of an ignite rate`);
      }
    }
  }
  assert.ok(sawIgnite, 'ignite applied');
  assert.ok(sawBurn, 'burning ground applied');
});

test('hits on the marked enemy grant flask charges once per 3 seconds', () => {
  const s = setup('shadow', ['viper', 'pob-alchemists-mark']);
  s.flaskCharges = 0;
  advanceGame(s, 10);
  // ~10s of hits: at most one charge per 3s window (plus kill gains: none,
  // enemy cannot die), so between 1 and 5 charges.
  assert.ok(s.flaskCharges >= 1 && s.flaskCharges <= 5,
    `flaskCharges ${s.flaskCharges}`);
});
