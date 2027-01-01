// Global entity identity (2026-12-30 user report): every item/gem/flask/
// jewel/map/league entity must carry an id unique across characters.
// Legacy per-character sequence ids collided in the shared stash; stock
// repair rewrites them and re-points references without losing anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, getStats, perform, serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {CharacterStore, CHARACTER_KEY} from '../src/core/character-store.mjs';
import {entityIdsInState, isGlobalEntityId, repairEntityIds} from '../src/core/entity-ids.mjs';
import {createGemInstance, gemInventory} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {beastCraft, grantLeagueMaterial} from '../src/game/league-panels.mjs';
import {rollJewel} from '../src/game/jewels.mjs';
import {generateMap} from '../src/core/systems.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const storage = () => {
  const values = new Map();
  return {values, getItem: k => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v)};
};
const unique = ids => new Set(ids).size === ids.length;

test('new characters mint globally unique ids for every entity kind', () => {
  const a = createGame('ranger', 101);
  const b = createGame('ranger', 101);
  assert.notEqual(a.entityNamespace, b.entityNamespace);
  const idsA = entityIdsInState(a), idsB = entityIdsInState(b);
  assert.ok(idsA.length > 5);
  assert.ok(idsA.every(isGlobalEntityId), idsA.join(','));
  assert.ok(unique([...idsA, ...idsB]), 'same seed, different characters: no shared id');
});

test('legacy duplicate ids across kinds are repaired with references', () => {
  const s = createGame('shadow', 7);
  // Force the old per-character numbering onto every collection.
  const weapon = s.equipment.weapon;
  const gemId = weapon.sockets.gemIds[0];
  const gem = s.gemInstances[gemId];
  delete s.gemInstances[gemId];
  gem.id = 'gem-2'; s.gemInstances['gem-2'] = gem;
  weapon.sockets.gemIds[0] = 'gem-2';
  weapon.id = 'item-1';
  s.flasks[0].flask.id = 'item-1'; // flask collides with weapon
  s.inventory.push({...structuredClone(weapon), id: 'item-1',
    sockets: {colors: ['白'], gemIds: [null], linkGroups: [[0]]}});
  s.jewelBag.push(rollJewel(() => 0.5, {kind: 'abyss', level: 80, id: 'jewel-1'}));
  const map = generateMap(s, 1); map.id = 'map-1'; s.maps.push(map);
  s.league.beasts.push({id: 'beast-1', kind: 'craicic-chimeral', level: 80});
  s.league.metamorphParts.push({id: 'organ-1', part: 'brain', level: 80, mods: []});
  s.league.metamorph = {level: 80, mods: [], reward: {}, partIds: ['organ-1']};
  s.league.imprints.push({id: 'imprint-1', itemId: 'item-1',
    item: structuredClone(weapon)});
  const renames = repairEntityIds(s);
  assert.ok(renames > 0);
  const ids = entityIdsInState(s);
  assert.ok(unique(ids), ids.join(','));
  // References followed their entity.
  assert.equal(s.equipment.weapon.sockets.gemIds[0],
    gem.id);
  assert.equal(s.league.metamorph.partIds[0], s.league.metamorphParts[0].id);
  assert.equal(s.league.imprints[0].itemId, s.equipment.weapon.id);
  assert.equal(s.league.imprints[0].item.id, s.equipment.weapon.id);
  // Save/load round-trip keeps the repaired identity stable.
  const reloaded = deserializeGame(serializeGame(s));
  const reloadedIds = entityIdsInState(reloaded);
  assert.ok(ids.every(id => reloadedIds.includes(id)),
    'repaired identity stable across save/load');
  assert.ok(unique(reloadedIds));
});

test('shared stash identity wins; own legacy ids are rewritten on inject', () => {
  const mem = storage();
  const store = new CharacterStore(mem);
  const a = createGame('ranger', 201);
  const idA = store.create(a, '甲');
  const robe = {...structuredClone(a.equipment.weapon), id: 'item-robe',
    name: '简易之袍', pos: {page: 0, x: 0, y: 0},
    sockets: {colors: ['白'], gemIds: [null], linkGroups: [[0]]}};
  a.stash.push(robe);
  store.save(idA, a);
  const b = createGame('witch', 202);
  b.inventory.push({...structuredClone(b.equipment.weapon), id: 'item-robe',
    sockets: {colors: ['白'], gemIds: [null], linkGroups: [[0]]}});
  const idB = store.create(b, '乙');
  const stashRobe = b.stash.find(item => item.name === '简易之袍');
  assert.equal(stashRobe.id, 'item-robe', 'shared identity is canonical');
  assert.notEqual(b.inventory[0].id, 'item-robe', 'own duplicate rewritten');
  assert.ok(unique(entityIdsInState(b)));
  store.save(idB, b);
  const reloaded = new CharacterStore(mem).load(idB);
  assert.ok(unique(entityIdsInState(reloaded)));
});

test('imported copy of a character gets a fresh namespace', () => {
  const mem = storage();
  const store = new CharacterStore(mem);
  const a = createGame('duelist', 301);
  store.create(a, '甲');
  const copy = deserializeGame(serializeGame(a));
  assert.equal(copy.entityNamespace, a.entityNamespace);
  store.create(copy, '乙');
  assert.notEqual(copy.entityNamespace, a.entityNamespace);
  const overlap = entityIdsInState(a).filter(id =>
    entityIdsInState(copy).includes(id) && !a.stash.some(i => i.id === id));
  assert.deepEqual(overlap, [], 'own entities of the copy never collide');
});

test('复制角色重发持续伤害来源，后续结算一致且非法来源不覆盖记录', () => {
  const mem = storage(), store = new CharacterStore(mem);
  const original = createGame('witch', 2088);
  original.level = 100;
  equipGemAttributes(original);
  assert.ok(perform(original, 'gem-unsocket', {slot:'weapon', index:0}).ok);
  original.equipment.weapon.sockets = createSocketLayout(['白'], [[0]]);
  const gem = createGemInstance(original, 'pob-blight');
  assert.ok(perform(original, 'gem-socket', {slot:'weapon', index:0, id:gem.id}).ok);
  original.running = true;
  original.playerHp = getStats(original).maxHp;
  original.mana = getStats(original).manaCap;
  advanceGame(original, .25);
  Object.assign(original.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
  original.enemy.pack.lastHp = 1e9;
  gemRuntimeFor(original, gem.id).actionTimer = 100;
  advanceGame(original, .25);
  assert.ok(original.enemy.ailments.some(effect => effect.instanceId === gem.id),
    '真实枯萎施放生成带实例来源的持续伤害');
  store.create(original, '持续原角');
  const expected = deserializeGame(serializeGame(original));
  const copy = deserializeGame(serializeGame(original));
  const copyId = store.create(copy, '持续副本');
  const copiedGemId = copy.equipment.weapon.sockets.gemIds[0];
  assert.notEqual(copiedGemId, gem.id);
  for (const effect of copy.enemy.ailments.filter(effect => effect.instanceId)) {
    assert.equal(effect.instanceId, copiedGemId);
    assert.equal(effect.key, `${copiedGemId}:${effect.levelStat}`);
  }
  const loaded = new CharacterStore(mem).load(copyId);
  const settlement = state => ({elapsed:state.elapsed, seed:state.seed,
    actionCount:state.actionCount, hp:state.playerHp, mana:state.mana,
    enemyHp:state.enemy.hp, dotDamage:state.enemy.dotDamage,
    ailments:state.enemy.ailments.map(({instanceId,key,...effect}) => effect)});
  const beforeHp = expected.enemy.hp;
  for (const state of [expected, copy, loaded]) advanceGame(state, 1);
  assert.ok(expected.enemy.hp < beforeHp, '复制后的持续伤害继续结算');
  assert.deepEqual(settlement(copy), settlement(expected));
  assert.deepEqual(settlement(loaded), settlement(expected));

  const before = mem.values.get(CHARACTER_KEY);
  const invalid = structuredClone(copy);
  invalid.enemy.ailments[0].instanceId = gem.id;
  assert.throws(() => store.create(invalid, '损坏副本'), /主动技能/);
  assert.throws(() => store.save(copyId, invalid), /主动技能/);
  assert.equal(mem.values.get(CHARACTER_KEY), before,
    '非法来源创建或保存失败均保留磁盘原记录');
});

test('mirror, split and vendor clone never duplicate ids or socket refs', () => {
  const s = createGame('ranger', 401);
  s.currency.mirror = 1;
  const weapon = s.equipment.weapon;
  weapon.rarity = 'rare';
  weapon.abyssJewels = ['jewel-x'];
  const before = s.inventory.length;
  assert.ok(perform(s, 'craft', {id: weapon.id, currency: 'mirror'}).ok);
  assert.equal(s.inventory.length, before + 1);
  const mirrored = s.inventory.at(-1);
  assert.notEqual(mirrored.id, weapon.id);
  assert.ok(mirrored.sockets.gemIds.every(id => id === null));
  assert.deepEqual(mirrored.abyssJewels, [null]);

  const state = {beasts: [{id: 'beast-1', kind: 'fenumal-plagued-arachnid', level: 90}],
    inventory: [], imprints: []};
  const item = {id: 'item-split', slot: 'helmet', level: 80, rarity: 'rare',
    prefixes: [{id: 'a'}, {id: 'b'}], suffixes: [{id: 'c'}],
    sockets: {colors: ['红'], gemIds: ['gem-keep'], linkGroups: [[0]]},
    abyssJewels: ['jewel-keep']};
  state.inventory.push(item);
  const split = beastCraft(state, {item, craftId: 'split'});
  assert.ok(split.ok, split.message);
  assert.notEqual(split.copy.id, item.id);
  assert.ok(isGlobalEntityId(split.copy.id));
  assert.deepEqual(split.copy.sockets.gemIds, [null]);
  assert.deepEqual(split.copy.abyssJewels, [null]);
  assert.equal(item.sockets.gemIds[0], 'gem-keep', 'original keeps its gem');
});

test('league grants mint global ids even without an engine factory', () => {
  const league = {};
  grantLeagueMaterial(league, 'beast', 2, () => 0, 80);
  grantLeagueMaterial(league, 'metamorph-organ', 2, () => 0, 80);
  const ids = [...league.beasts, ...league.metamorphParts].map(e => e.id);
  assert.ok(unique(ids));
  assert.ok(ids.every(isGlobalEntityId), ids.join(','));
});

test('orphan gem reference口径 unchanged by id repair', () => {
  const s = createGame('shadow', 501);
  const robe = {...structuredClone(s.equipment.weapon), id: 'item-orphan',
    sockets: {colors: ['白', '白'], gemIds: ['gem-3813', null],
      linkGroups: [[0, 1]]}};
  s.inventory.push(robe);
  repairEntityIds(s);
  assert.equal(robe.sockets.gemIds[0], 'gem-3813',
    'no fabricated gem, dead reference left for click-clear');
  const result = perform(s, 'gem-unsocket', {itemId: robe.id, index: 0});
  assert.ok(result.ok, result.message);
  assert.equal(robe.sockets.gemIds[0], null);
  assert.ok(gemInventory(s).length >= 4, 'real gems untouched');
});
