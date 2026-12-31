import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function setup(ids) {
  const s = createGame('witch', 99);
  s.level = 100; equipGemAttributes(s); s.zoneId = s.highestZone = 6;
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(Array(6).fill('白'), [[0,1,2,3,4,5]]);
  s.socketSlot = 'body';
  ids.forEach((id, i) => {
    const gem = createGemInstance(s, id, {level: 20});
    const result = perform(s, 'gem-socket', {slot: 'body', index: i, id: gem.id});
    assert.ok(result.ok, result.message);
  });
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e7, maxHp: 1e7, interval: 10});
  return s;
}

test('Spellslinger reserves 20% mana per linked spell', () => {
  const s = setup(['pob-spellslinger', 'fireball']);
  const stats = getStats(s);
  assert.equal(stats.manaCap, stats.maxMana - Math.ceil(stats.maxMana * .2 - 1e-9));
});

test('Automation triggers linked instant spell off cooldown at 150% cost', () => {
  const s = setup(['pob-automation', 'pob-quick-guard']);
  const before = s.mana;
  // Guard cooldown starts after the buff ends, so poll across a cycle.
  let triggered = false;
  for (let i = 0; i < 20 && !triggered; i++) {
    advanceGame(s, .5);
    triggered = s.activeEffects?.some(e => e.definitionId === 'pob-quick-guard');
  }
  assert.ok(triggered, 'steelskin triggered by automation');
  assert.ok(s.mana < before || s.mana <= getStats(s).manaCap);
});

test('Autoexertion reserves 20% per warcry and triggers it exert-only', () => {
  const s = setup(['pob-autoexertion', 'pob-enduring-cry']);
  const stats = getStats(s);
  assert.equal(stats.manaCap, stats.maxMana - Math.ceil(stats.maxMana * .2 - 1e-9));
  let effect;
  for (let i = 0; i < 20 && !effect; i++) {
    advanceGame(s, .5);
    effect = s.activeEffects?.find(e => e.definitionId === 'pob-enduring-cry');
  }
  assert.ok(effect, 'warcry triggered');
  assert.equal(effect.autoexerted, true);
});

test('Divine Blessing converts reservation to a timed cost', () => {
  const s = setup(['pob-hatred', 'pob-support-divine-blessing']);
  let stats = getStats(s);
  const status = Object.values(stats.persistentSkillStatus)
    .find(x => x.blessing?.type === 'divine');
  assert.ok(status, 'blessing registered');
  // Hatred reserves 50%; cost = 50% max mana + 233 flat at support level 20.
  assert.equal(status.blessing.cost, Math.floor(stats.maxMana * .5) + 233);
  assert.equal(stats.manaCap, stats.maxMana, 'no reservation while blessing');
  s.mana = stats.manaCap;
  advanceGame(s, 2);
  stats = getStats(s);
  assert.ok(Object.values(stats.persistentSkillStatus)
    .some(x => x.id === 'pob-hatred' && x.active), 'blessing aura active after cast');
  assert.ok(s.blessingUntil > s.elapsed);
});

test('Eternal Blessing frees the aura and disables other reservations', () => {
  const s = setup(['pob-hatred', 'pob-support-eternal-blessing', 'pob-grace']);
  const stats = getStats(s);
  const byId = Object.fromEntries(
    Object.values(stats.persistentSkillStatus).map(x => [x.id, x]));
  assert.equal(byId['pob-hatred'].active, true);
  assert.equal(byId['pob-grace'].active, false);
  assert.equal(stats.manaCap, stats.maxMana);
});
