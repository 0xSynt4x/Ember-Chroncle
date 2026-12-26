import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {
  advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {exportBuild, importBuild} from '../src/core/builds.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {generateTincture} from '../src/items/tinctures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';

const reload = s => deserializeGame(serializeGame(s));

function socketMain(s, skillId) {
  s.equipment.weapon.sockets = createSocketLayout(['白', '白'], [[0], [1]]);
  const instance = createGemInstance(s, skillId, {level:20});
  const result = perform(s, 'gem-socket', {slot:'weapon', index:0, id:instance.id});
  assert.ok(result.ok, result.message);
  return instance;
}

function fight(s, seconds) {
  const stats = getStats(s);
  s.running = true;
  s.autoFlask = false;
  s.playerHp = stats.maxHp;
  s.mana = stats.manaCap;
  advanceGame(s, .25);
  assert.ok(s.enemy);
  Object.assign(s.enemy, {hp:1e7, maxHp:1e7, damage:1, interval:10});
  const before = s.enemy.hp;
  advanceGame(s, seconds);
  return before - s.enemy.hp;
}

test('custom stacking conversions and the old tincture/retaliation choice system are gone', () => {
  for (const file of ['src/combat/stacking.mjs', 'src/combat/combat-utility.mjs', 'src/ui/stack-view.mjs'])
    assert.equal(existsSync(new URL('../' + file, import.meta.url)), false, file);
  const s = createGame('warrior', 991);
  assert.equal(s.stacking, undefined);
  assert.equal(s.utility, undefined);
  const stats = getStats(s);
  assert.equal(stats.stackRows, undefined);
  assert.equal(stats.mechanicAccess.stacking, undefined);
  assert.equal(stats.mechanicAccess.stackingSources, undefined);
  // The old selection actions no longer exist.
  assert.equal(perform(s, 'stack', {id:'strength'}).ok, false);
  assert.equal(perform(s, 'tincture', {id:'rosethorn'}).ok, false);
  assert.equal(perform(s, 'retaliation', {id:'crushingFist'}).ok, false);
  // Keystones that used to unlock conversions keep only their original
  // mechanics: allocating one grants no conversion state or bonus rows.
  grantMechanicTalent(s, 'ironReflexes');
  assert.ok(getStats(s).ironReflexes);
  assert.equal(s.stacking, undefined);
  assert.equal(getStats(s).stackRows, undefined);
  const restored = reload(s);
  assert.equal(restored.stacking, undefined);
  assert.equal(restored.utility, undefined);
});

test('combat simulation, save/load and offline progress work without the removed systems', () => {
  const s = equipGemAttributes(createGame('duelist', 992));
  s.level = 75;
  assert.ok(fight(s, 10) > 0, 'main skill still deals damage');
  const restored = reload(s);
  assert.equal(restored.skillId, s.skillId);
  assert.ok(fight(restored, 5) > 0, 'restored character still fights');
  const offline = reload(s);
  claimOffline(offline, 60);
  assert.ok(Number.isFinite(offline.playerHp) && offline.playerHp > 0);
  const box = importBuild(exportBuild(s));
  assert.equal(box.utility, undefined);
  assert.equal(box.stacking, undefined);
});

test('Crushing Fist and Eviscerate remain original retaliation gems usable as the main skill', () => {
  for (const [skillId, cooldown] of [['pob-crushing-fist', 4], ['pob-eviscerate', 3]]) {
    const s = equipGemAttributes(createGame('duelist', 993));
    s.level = 75;
    socketMain(s, skillId);
    const stats = getStats(s);
    assert.ok(stats.skillTags.includes('反击'), skillId);
    assert.equal(stats.cooldown, cooldown, skillId);
    assert.ok(stats.dps > 0, skillId);
    assert.ok(fight(s, 10) > 0, skillId + ' deals damage as main skill');
    if (skillId === 'pob-eviscerate')
      assert.ok(s.enemy.ailments.some(a => a.kind === 'bleed'), 'Eviscerate always bleeds');
    const restored = reload(s);
    assert.equal(restored.skillId, skillId);
    assert.ok(getStats(restored).skillTags.includes('反击'));
  }
});

test('item tinctures still activate and burn mana after the old choice system removal', () => {
  const s = equipGemAttributes(createGame('duelist', 994));
  s.level = 75;
  s.running = true;
  s.autoFlask = false;
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e7, maxHp:1e7, damage:1, interval:10});
  const item = generateTincture(() => .1, 50, 'tincture-removal-test');
  item.baseId = 'prismatic';
  item.implicit = [{stat:'elementalDamagePct', value:.85}];
  item.affixes = [];
  item.rarity = 'normal';
  item.name = '棱彩酊剂';
  s.flaskBag.push(item);
  const slotIndex = s.flasks.findIndex(x => !x.flask);
  const result = perform(s, 'flask-equip', {id:item.id, slot:slotIndex});
  assert.ok(result.ok, result.message);
  const slot = s.flasks[slotIndex];
  slot.tinctureThreshold = 2;
  s.mana = getStats(s).manaCap;
  advanceGame(s, 1);
  assert.equal(slot.tinctureActive, true);
  assert.ok(slot.manaBurn > 0);
  const restored = reload(s);
  assert.ok(restored.flasks.some(x => x.flask?.kind === 'tincture'));
});
