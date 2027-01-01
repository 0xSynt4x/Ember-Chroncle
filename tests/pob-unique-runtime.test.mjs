import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {createGame, advanceGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {incoming} from '../src/combat/defense.mjs';
import {makePobMod, pobMod} from '../src/items/pob-mods.mjs';
import {applyPobUnique, pobUniquesFor} from '../src/items/pob-uniques.mjs';
import {POB_UNIQUES} from '../src/data/pob-unique-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, String(actual) + ' != ' + String(expected));

function moveActiveGemToBody(game) {
  const active = equippedGemGroups(game).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, 'expected an equipped active gem instance');
  const definitionId = active.definition.id;
  const removed = perform(game, 'gem-unsocket', {slot:active.equipmentSlot, index:active.socketIndex});
  assert.ok(removed.ok, removed.message);
  const body = generateItem(game, 100, 'normal', 'body');
  applyBase(body, ITEM_BASES.find(base => base.english === 'Plate Vest'));
  body.sockets = createSocketLayout(['白'], [[0]]);
  game.equipment.body = body;
  const instance = createGemInstance(game, definitionId);
  const placed = perform(game, 'gem-socket', {slot:'body', index:0, id:instance.id});
  assert.ok(placed.ok, placed.message);
}

function bowBuild(withWidowhail) {
  const game = createGame('ranger', 481);
  game.level = 100;
  equipGemAttributes(game);
  for (const slot of ['ring1', 'ring2']) game.equipment[slot].implicits = [];
  moveActiveGemToBody(game);

  const quiverBase = ITEM_BASES.find(base => base.english === 'Serrated Arrow Quiver');
  const quiver = generateItem(game, 100, 'normal', 'offhand');
  applyBase(quiver, quiverBase, () => 0);
  const physicalAffix = makePobMod(quiver, 'AddedPhysicalDamageQuiver1', () => 0);
  assert.ok(physicalAffix);
  quiver.rarity = 'rare';
  quiver[pobMod(physicalAffix.id).side].push(physicalAffix);
  game.equipment.offhand = quiver;

  if (withWidowhail) {
    // Widowhail is 3.21: acquisition is sealed (not in the drop pool),
    // but existing copies keep working, so build it from the data table.
    assert.equal(pobUniquesFor(ITEM_BASES.find(base => base.english === 'Crude Bow').id)
      .some(item => item.english === 'Widowhail'), false);
    const def = POB_UNIQUES.find(item => item.english === 'Widowhail');
    const bow = generateItem(game, 100, 'unique', 'weapon', 'bow', def.id);
    game.equipment.weapon = applyPobUnique(bow, def.id, () => 1);
  }

  game.autoFlask = false;
  return game;
}

function firstAttack(game) {
  game.running = true;
  advanceGame(game, .25);
  Object.assign(game.enemy, {hp:1e7, maxHp:1e7, damage:1, interval:10});
  const active = equippedGemGroups(game).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, 'expected an equipped active gem instance');
  gemRuntimeFor(game, active.instance.id).actionTimer = getStats(game).interval;
  game.seed = 1;
  advanceGame(game, .25);
  return game.lastHit;
}

test('Widowhail multiplies quiver implicits and explicit attack damage in combat', () => {
  const control = bowBuild(false);
  const boosted = bowBuild(true);
  const controlStats = getStats(control);
  const boostedStats = getStats(boosted);

  // The quiver contributes 1–4 implicit damage and 1–3 explicit damage.
  // The 250% Widowhail roll makes the total multiplier 3.5.
  near(controlStats.attackMin, 2);
  near(controlStats.attackMax, 7);
  near(boostedStats.attackMin, 7);
  near(boostedStats.attackMax, 24.5);
  assert.equal(boosted.equipment.offhand.type, undefined);

  const controlHit = firstAttack(control);
  const boostedHit = firstAttack(boosted);
  assert.ok(controlHit.amount > 0);
  assert.ok(boostedHit.amount > controlHit.amount);
});

test('Darkscorn and Lightning Coil convert physical hit damage through the live defense path', () => {
  function build(uniqueName) {
    const game=createGame('ranger', 881);
    game.level=100;
    equipGemAttributes(game);
    game.allocated.push('pob-28574','pob-16167','pob-51786','pob-10829','pob-24496');
    const def=POB_UNIQUES.find(item=>item.english===uniqueName);
    assert.ok(def);
    const item=generateItem(game, 100, 'unique', def.slot, def.weaponType, def.id);
    game.equipment[def.slot]=applyPobUnique(item, def.id, ()=>1);
    return game;
  }
  function received(game) {
    const itemStats=getStats(game);
    const stats={armor:0,additionalPhysicalReduction:.5,
      fireResistance:0,coldResistance:0,chaosResistance:.75,lightningResistance:.25,
      physicalTakenAsChaos:itemStats.physicalTakenAsChaos,
      physicalTakenAsLightning:itemStats.physicalTakenAsLightning};
    // A monster's base hit is entirely physical. Keep defenses fixed so
    // only the actual equipped item's taken-as modifier changes the hit.
    // Spell block cannot block physical attack damage shifted to another type.
    return incoming({...game,zoneId:0,enemy:{}}, stats, 100, false, true);
  }

  const control=createGame('ranger', 881);
  control.level=100;
  equipGemAttributes(control);
  const darkscorn=build('Darkscorn');
  const lightningCoil=build('Lightning Coil');
  assert.equal(getStats(darkscorn).physicalTakenAsChaos, .25);
  assert.equal(getStats(lightningCoil).physicalTakenAsLightning, .5);
  near(received(control),50);
  near(received(darkscorn),75*.5+25*.25);
  near(received(lightningCoil),50*.5+50*.75);
});

