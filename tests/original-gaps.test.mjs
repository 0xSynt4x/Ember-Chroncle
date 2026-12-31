import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {spellslingerLessDamagePct, spellslingerCooldownRecoveryPct} from '../src/skills/reservation-links.mjs';
import {convertHit} from '../src/combat/conversion.mjs';
import {castActiveEffect, guardOnCooldown} from '../src/skills/active-effects.mjs';

function setup(ids, cls = 'witch') {
  const s = createGame(cls, 99);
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
  if (s.enemy) Object.assign(s.enemy, {hp: 1e7, maxHp: 1e7, interval: 10});
  return s;
}

test('Spellslinger 3.19: less damage and cooldown recovery, no wand gain', () => {
  assert.equal(spellslingerLessDamagePct(1), 30);
  assert.equal(spellslingerLessDamagePct(20), 20.5);
  assert.equal(spellslingerCooldownRecoveryPct(20), 38);
  // Added physical/fire from the wand enter the spell hit typed.
  const {parts} = convertHit({physicalBase: 0, skill: {tags: ['法术']},
    support: {addedPhysical: {min: 100, max: 100}, addedFire: {min: 50, max: 50}}});
  assert.ok(parts.physical > 0 && parts.fire > 0);
});

test('Spellslinger triggered spell deals damage in combat', () => {
  const s = createGame('scion', 4242);
  s.level = 100; equipGemAttributes(s);
  s.equipment.weapon = generateItem(s, 80, 'rare', 'weapon', 'wand');
  s.equipment.weapon.sockets = createSocketLayout(['白'], [[0]]);
  const kb = createGemInstance(s, 'pob-kinetic-bolt', {level: 20});
  assert.ok(perform(s, 'gem-socket', {slot: 'weapon', index: 0, id: kb.id}).ok);
  const body = generateItem(s, 1, 'normal', 'body');
  s.inventory.push(body);
  assert.ok(perform(s, 'equip', {id: body.id, slot: 'body'}).ok);
  s.equipment.body.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  const slinger = createGemInstance(s, 'pob-spellslinger', {level: 20});
  const arc = createGemInstance(s, 'lightning', {level: 20});
  assert.ok(perform(s, 'gem-socket', {slot: 'body', index: 0, id: slinger.id}).ok);
  assert.ok(perform(s, 'gem-socket', {slot: 'body', index: 1, id: arc.id}).ok);
  s.running = true;
  s.mana = getStats(s).manaCap;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e9, maxHp: 1e9, damage: 0, interval: 10});
  advanceGame(s, 3);
  assert.ok(s.spellslingerReadyAt?.[arc.id] > 0, 'triggered on wand attack');
  assert.ok(s.enemy.hp < 1e9, 'damage dealt with wand gain injected');
});

test('Guard skills share one cooldown', () => {
  const s = createGame('warrior', 5);
  s.elapsed = 100;
  const steel = castActiveEffect(s, {id: 'a', definitionId: 'pob-quick-guard'}, 20, 0, {});
  assert.ok(steel, 'steelskin cast');
  assert.ok(guardOnCooldown(s, 'pob-immortal-call'));
  assert.equal(castActiveEffect(s, {id: 'b', definitionId: 'pob-immortal-call'}, 20, 0, {}), null,
    'immortal call blocked by shared guard cooldown');
  s.elapsed += 3.1; // buff 1.5s + cooldown does not recover during it
  assert.ok(guardOnCooldown(s, 'pob-immortal-call'), 'still cooling down after buff ends');
  s.elapsed += 1.5; // 1.5s buff + 3s cooldown
  assert.ok(castActiveEffect(s, {id: 'b', definitionId: 'pob-immortal-call'}, 20, 0, {}),
    'guard available after shared cooldown');
});

test('Divine Blessing recast takes 0.5s cast time before aura starts', () => {
  const s = setup(['pob-hatred', 'pob-support-divine-blessing']);
  s.mana = getStats(s).manaCap;
  advanceGame(s, .3);
  assert.ok(!(s.blessingUntil > s.elapsed), 'aura not up during cast');
  advanceGame(s, 1);
  assert.ok(s.blessingUntil > s.elapsed, 'aura up after cast finishes');
});
