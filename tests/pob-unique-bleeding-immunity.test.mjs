import test from 'node:test';
import assert from 'node:assert/strict';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {advanceGame, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {incoming} from '../src/combat/defense.mjs';
import {applyPobUnique, POB_UNIQUES, pobUniqueLines} from '../src/items/pob-uniques.mjs';
import {inflictPlayerBleeding, newPlayerAilments, playerAilmentText, tickPlayerAilments} from '../src/combat/player-ailments.mjs';
import {itemDetail} from '../src/items/wardrobe.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual-expected) < 1e-9, `${actual} != ${expected}`);
const reload = game => deserializeGame(serializeGame(game));
const immuneItems = ["Death's Door", "Craiceann's Carapace"];
const sourceItems = ['The Infinite Pursuit', 'The Red Trail'];

function equipUnique(game, name) {
  const def = POB_UNIQUES.find(item => item.english === name);
  assert.ok(def, name);
  const slot = def.slot === 'ring' ? 'ring1' : def.slot;
  const item = generateItem(game, 100, 'unique', slot, def.weaponType, def.id);
  applyPobUnique(item, def.id, () => 1);
  item.drop = false;
  game.inventory.push(item);
  const result = perform(game, 'equip', {id:item.id});
  assert.ok(result.ok, result.message);
  return item;
}

function readyGame(seed=813) {
  const game = createGame('warrior', seed);
  game.level = 100;
  equipUnique(game, 'Astramentis');
  const belt = generateItem(game, 100, 'normal', 'belt');
  applyBase(belt, ITEM_BASES.find(base => base.english === 'Heavy Belt'), () => .999999);
  game.inventory.push(belt);
  assert.ok(perform(game, 'equip', {id:belt.id}).ok);
  game.autoFlask = false;
  game.autoAdvance = false;
  game.playerHp = getStats(game).maxHp;
  return game;
}

function combatReady(game) {
  game.running = true;
  advanceGame(game, .25);
  game.enemy.interval = .25;
  game.enemy.damage = 1;
  game.enemy.hp = game.enemy.maxHp = 1e8;
  game.enemyTimer = 0;
}

test('PoB bleeding immunity and self-bleed lines have exact fields and Chinese descriptions', () => {
  assert.equal(playerAilmentText(), '');
  assert.equal(playerAilmentText({}), '');
  for (const name of immuneItems) {
    const game = readyGame();
    const item = equipUnique(game, name);
    const line = pobUniqueLines(item).find(line => line.original === 'Bleeding cannot be inflicted on you');
    assert.equal(line.mapped, true, name);
    assert.equal(line.text, '无法被施加流血', name);
    assert.equal(getStats(game).bleedImmune, 1, name);
    assert.match(itemDetail(game, item, item.slot, String).html, /无法被施加流血/);
    assert.equal(reload(game).equipment[item.slot].uniqueId, item.uniqueId);
  }
  for (const name of sourceItems) {
    const game = readyGame();
    const item = equipUnique(game, name);
    const line = pobUniqueLines(item).find(line => line.original === '50% chance to be inflicted with Bleeding when Hit by an Attack');
    assert.equal(line.mapped, true, name);
    assert.equal(line.text, '受到攻击击中时被施加流血几率 +50%', name);
    assert.equal(getStats(game).bleedOnAttackHitChance, .5, name);
  }
});

test('Death’s Door prevents bleeding from physical attacks while the physical hit still deals damage', () => {
  const game = readyGame();
  equipUnique(game, "Death's Door");
  const stats = {...getStats(game), bleedOnAttackHitChance:1};
  const hit = incoming(game, stats, 100, false, false);
  assert.ok(hit > 0);
  assert.equal(hit, incoming(game, {...stats, bleedImmune:0}, 100, false, false));
  inflictPlayerBleeding(game, stats, 65, () => 0);
  assert.deepEqual(game.playerAilments, newPlayerAilments());
  inflictPlayerBleeding(game, {...stats, bleedImmune:0}, 65, () => 0);
  near(game.playerAilments.bleeds[0].rate, 45.5);
  assert.equal(game.playerAilments.bleeds[0].remaining, 5, 'elemental duration must not increase physical bleeding');
});

test('self-bleed chance follows its 50% boundary and requires positive physical attack damage', () => {
  const game = readyGame();
  equipUnique(game, 'The Red Trail');
  const stats = getStats(game);
  inflictPlayerBleeding(game, stats, 100, () => .5);
  inflictPlayerBleeding(game, stats, 0, () => 0);
  assert.deepEqual(game.playerAilments.bleeds, []);
  inflictPlayerBleeding(game, {...stats, elementalAilmentAvoidance:1, fireResistance:1}, 100, () => .499);
  assert.deepEqual(game.playerAilments.bleeds, [{rate:70, remaining:5}]);
});

test('bleeding DoT ignores armour and elemental resistance and applies physical and global damage reduction', () => {
  const game = readyGame();
  const stats = {...getStats(game), bleedOnAttackHitChance:1, armor:1e9, reduction:.65,
    fireResistance:.9, physicalReduction:.2, lessDamageTaken:.1};
  inflictPlayerBleeding(game, stats, 100, () => 0);
  const hp = game.playerHp;
  tickPlayerAilments(game, stats, .25);
  near(hp-game.playerHp, 70*.25*.8*.9);
  near(game.lastWound.raw, 17.5);
  near(game.lastWound.mitigated, 12.6);
  assert.equal(game.lastWound.kind, 'bleed');
  assert.equal(playerAilmentText(game.playerAilments), '流血 4.75 秒');
});

test('strongest bleeding applies alone and a weaker application resumes after its expiry within the tick', () => {
  const game = readyGame();
  game.playerAilments.bleeds = [{rate:100, remaining:.1}, {rate:30, remaining:2}];
  const hp = game.playerHp;
  tickPlayerAilments(game, getStats(game), .25);
  near(hp-game.playerHp, 100*.1+30*.15);
  assert.deepEqual(game.playerAilments.bleeds, [{rate:30, remaining:1.75}]);
});

test('equipping Death’s Door stops an existing bleed while elemental DoT remains active', () => {
  const game = readyGame();
  equipUnique(game, 'The Red Trail');
  inflictPlayerBleeding(game, getStats(game), 100, () => 0);
  assert.ok(game.playerAilments.bleeds.length);
  equipUnique(game, "Death's Door");
  game.playerAilments.ignite = 1;
  game.playerAilments.rate = 20;
  const stats = getStats(game);
  const hp = game.playerHp;
  const barrier = game.barrier;
  tickPlayerAilments(game, stats, .25);
  assert.deepEqual(game.playerAilments.bleeds, []);
  near(hp+barrier-game.playerHp-game.barrier, 20*.25*(1-stats.fireResistance));
  assert.equal(game.lastWound.kind, 'ignite');
  assert.equal(game.playerAilments.ignite, .75);
});

test('actual idle enemy attacks inflict bleeding through the unique source and immunity blocks the same source', () => {
  const exposed = readyGame(814);
  equipUnique(exposed, 'The Red Trail');
  combatReady(exposed);
  for (let tick=0; tick<80 && !exposed.playerAilments.bleeds.length; tick++) advanceGame(exposed, .25);
  assert.ok(exposed.playerAilments.bleeds.length, 'ordinary idle combat must reach the physical attack hook');
  near(exposed.playerAilments.bleeds.at(-1).rate, exposed.lastWound.raw*.65*.7);
  const protectedGame = readyGame(814);
  equipUnique(protectedGame, 'The Red Trail');
  equipUnique(protectedGame, "Craiceann's Carapace");
  combatReady(protectedGame);
  let hits = 0;
  for (let tick=0; tick<80; tick++) {
    advanceGame(protectedGame, .25);
    if (protectedGame.recent.hitTaken === protectedGame.elapsed) hits++;
    assert.deepEqual(protectedGame.playerAilments.bleeds, []);
  }
  assert.ok(hits > 0);
});

test('bleeding saves reload and online quarter steps match offline batch simulation', () => {
  const game = readyGame(815);
  equipUnique(game, 'The Red Trail');
  combatReady(game);
  inflictPlayerBleeding(game, getStats(game), 10, () => 0);
  game.enemy.damage = 0;
  const online = reload(game);
  const offline = reload(game);
  assert.deepEqual(online.playerAilments, game.playerAilments);
  for (let tick=0; tick<20; tick++) advanceGame(online, .25);
  advanceGame(offline, 5);
  for (const key of ['playerAilments', 'enemy', 'seed', 'playerHp', 'mana', 'attackTimer', 'enemyTimer']) {
    assert.deepEqual(offline[key], online[key], key);
  }
  assert.deepEqual(offline.playerAilments.bleeds, []);
  assert.deepEqual(reload(offline).playerAilments.bleeds, []);
});

test('invalid bleeding save entries are rejected', () => {
  const game = readyGame();
  for (const bleeds of [null, [{rate:-1, remaining:1}], [{rate:1, remaining:Infinity}],
    [{rate:1, remaining:0}], [{rate:1, remaining:1, stacks:2}]]) {
    const invalid = structuredClone(game);
    invalid.playerAilments.bleeds = bleeds;
    assert.throws(() => reload(invalid), /角色流血记录无效/);
  }
});
