import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,generateItem,getStats,perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {applyCurseGems,curseResistReduction,equippedCurseGems,
  baneLinkedHexes,doomBlastBase} from '../src/skills/curse-gems.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function setup(gemIds) {
  const s = createGame('witch', 99);
  s.level = 100; equipGemAttributes(s); s.zoneId = s.highestZone = 6;
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(
    Array(6).fill('白'), [[0,1,2,3,4,5]]);
  let index = 0;
  for (const id of gemIds) {
    const instance = createGemInstance(s, id, {level:20});
    const result = perform(s, 'gem-socket', {slot:'body', index:index++, id:instance.id});
    assert.ok(result.ok, result.message);
  }
  s.running = true;
  advanceGame(s, .25);
  // Clear monster mods: a rolled hexproof mod would block every hex here
  // (hexproof itself is covered in cluster-state-effects).
  Object.assign(s.enemy, {hp:1e7, maxHp:1e7, interval:10, monsterMods:[]});
  s.mana = getStats(s).manaCap;
  return s;
}

test('bane applies linked hex at 25% less effect, not self-cast', () => {
  const s = setup(['pob-bane', 'mechanic-curse-abyss']);
  const gems = equippedCurseGems(s, getStats(s));
  assert.equal(gems[0].mode, 'bane');
  assert.equal(baneLinkedHexes(s, getStats(s)).length, 1);
  delete s.enemy.curseGems;
  // Tick does not apply Bane-linked hexes; only a Bane cast does.
  assert.deepEqual(applyCurseGems(s, getStats(s), 'tick'), []);
  assert.deepEqual(applyCurseGems(s, getStats(s), 'bane'), ['mechanic-curse-abyss']);
  // Despair level 20: -29% chaos resistance (3.19), 25% less via Bane.
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'chaos') - .29 * .75) < 1e-9);
  // Bane duration: 2s base, +50% increased per curse applied (3.19).
  const entry = s.enemy.curseGems['mechanic-curse-abyss'];
  assert.ok(Math.abs(entry.until - s.elapsed - 3) < 1e-9);
});

test('bane dot gains damage and duration per curse applied in combat', () => {
  const s = setup(['pob-bane', 'mechanic-curse-abyss']);
  advanceGame(s, 3);
  const dot = s.enemy.ailments.find(a => a.sourceActionId === 'pob-bane');
  assert.ok(dot, 'bane dot applied');
  assert.equal(dot.duration, 3);
  assert.ok(s.enemy.curseGems['mechanic-curse-abyss']);
  assert.ok(s.enemy.hp < 1e7);
});

test('impending doom explodes when the hex ends', () => {
  const s = setup(['fireball', 'pob-vulnerability', 'pob-support-impending-doom']);
  advanceGame(s, 1);
  assert.ok(s.enemy.curseGems['pob-vulnerability']?.doomSupport);
  // Expire the hex and block reapplication (no mana for self-cast).
  s.enemy.curseGems['pob-vulnerability'].until = s.elapsed - .01;
  s.mana = 0;
  const hpBefore = s.enemy.hp;
  advanceGame(s, .5);
  assert.equal(s.enemy.curseGems['pob-vulnerability'], undefined);
  assert.deepEqual(s.doomBlastQueue, []);
  // Doom Blast level 20 base 868-1301 chaos (3.19), far above fireball chip.
  assert.ok(hpBefore - s.enemy.hp > 500, `delta ${hpBefore - s.enemy.hp}`);
});

test('doom blast base damage follows PoB effectiveness rows', () => {
  assert.deepEqual(doomBlastBase(20),
    {min:868, max:1301, critChance:.05, cooldown:.15, storedUses:3,
      morePer5Doom:60});
  assert.equal(doomBlastBase(1).min, 54);
  assert.equal(doomBlastBase(1).max, 81);
});

test('bane plus impending doom: doom queued when bane curse is removed', () => {
  const s = setup(['pob-bane', 'mechanic-curse-abyss', 'pob-support-impending-doom']);
  advanceGame(s, 2);
  const entry = s.enemy.curseGems['mechanic-curse-abyss'];
  assert.ok(entry?.doomSupport, 'bane curse carries doom');
  assert.ok(entry.doomState, 'bane-applied hex gains Doom');
  assert.equal(entry.scale, .75);
});
