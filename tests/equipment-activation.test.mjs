import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {makePobMod, pobMod} from '../src/items/pob-mods.mjs';
import {POB_UNIQUES, applyPobUnique} from '../src/items/pob-uniques.mjs';
import {effectiveSupports, socketInfo} from '../src/items/sockets.mjs';
import {gemLevelInfo} from '../src/core/systems.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

function base(name) {
  const entry = ITEM_BASES.find(item => item.english === name);
  assert.ok(entry, name);
  return entry;
}

function equip(s, item, slot = item.slot) {
  s.inventory.push(item);
  const result = perform(s, 'equip', {id:item.id, slot});
  assert.ok(result.ok, result.message);
  return item;
}

function mod(item, id) {
  const affix = makePobMod(item, id, () => .99999);
  assert.ok(affix, id);
  item[pobMod(id).side].push(affix);
  return affix;
}

function elderBase(s, name, slot, weaponType) {
  const item = generateItem(s, 100, 'rare', slot, weaponType);
  applyBase(item, base(name));
  item.rarity = 'rare';
  item.prefixes = [];
  item.suffixes = [];
  item.influences = ['elder'];
  return item;
}

test('最终属性变化会级联停用装备，插槽效果暂停并在需求恢复后重新生效', () => {
  const s = createGame('witch', 993);
  s.level = 100;
  equipGemAttributes(s);

  const wand = elderBase(s, 'Coiled Wand', 'weapon', 'wand');
  wand.sockets = socketLayoutWithMainLink(['白','白']);
  mod(wand, 'CriticalMultiplierSupportedUber1');
  equip(s, wand);
  assert.ok(perform(s, 'skill', {skillId:'fireball'}).ok);
  s.socketSlot = 'weapon';
  const wandLayout = socketInfo(s, getStats(s));
  assert.ok(wandLayout.grants.some(grant => grant.id === 'crit-damage' && !grant.reason));
  assert.ok(effectiveSupports(s, wandLayout).includes('crit-damage'));

  const body = elderBase(s, 'Sacred Chainmail', 'body');
  body.sockets = socketLayoutWithMainLink(['白','白']);
  mod(body, 'LocalIncreaseSocketedSupportGemLevelUber1');
  mod(body, 'Strength9');
  equip(s, body);
  const fireballGem = Object.values(s.gemInstances).find(gem => gem.definitionId === 'fireball');
  assert.ok(perform(s, 'gem-socket', {slot:'body', index:0, id:fireballGem.id}).ok);
  assert.equal(socketInfo(s, getStats(s)).mainEquipmentSlot, 'body');
  assert.ok(perform(s, 'support', {id:'faster-casting'}).ok);
  const bodyStats = getStats(s);
  const bodyLayout = socketInfo(s, bodyStats);
  assert.equal(bodyLayout.mainActive, true);
  assert.equal(gemLevelInfo(s, 'faster-casting', bodyStats, bodyLayout).bonus, 1);
  assert.equal('builtin' in bodyLayout, false);
  assert.equal('source' in bodyLayout, false);

  const shield = generateItem(s, 100, 'normal', 'offhand');
  applyBase(shield, base('Pinnacle Tower Shield'));
  equip(s, shield);
  assert.equal(getStats(s).inactiveEquipment.body, undefined);
  assert.equal(getStats(s).inactiveEquipment.offhand, undefined);

  const lostRing = s.equipment.ring1;
  assert.ok(perform(s, 'unequip', {id:lostRing.id}).ok);
  const suspended = getStats(s);
  assert.equal(suspended.activeEquipment.weapon, null);
  assert.equal(suspended.activeEquipment.body, null);
  assert.equal(suspended.activeEquipment.offhand, null);
  assert.match(suspended.inactiveEquipment.weapon.reason, /智慧/);
  assert.match(suspended.inactiveEquipment.body.reason, /智慧/);
  assert.match(suspended.inactiveEquipment.offhand.reason, /力量/);
  assert.equal(suspended.energyShield, 0);
  assert.equal(suspended.gemLayout.mainActive, false);
  assert.match(suspended.gemLayout.mainReason, /装备暂停/);
  assert.deepEqual(s.supports, ['faster-casting']);
  assert.ok(socketInfo(s).grants.some(grant =>
    grant.id === 'crit-damage' && /装备暂停|非主连组/.test(grant.reason)));
  assert.equal('builtin' in socketInfo(s), false);
  assert.deepEqual(effectiveSupports(s), []);
  assert.equal(gemLevelInfo(s, 'faster-casting').bonus, 0);

  const loaded = deserializeGame(serializeGame(s));
  assert.equal(loaded.equipment.weapon.id, wand.id);
  assert.equal(loaded.equipment.body.id, body.id);
  assert.equal(loaded.equipment.offhand.id, shield.id);
  assert.equal(getStats(loaded).energyShield, 0);
  assert.deepEqual(Object.keys(getStats(loaded).inactiveEquipment).sort(), ['body','offhand','weapon']);
  assert.deepEqual(loaded.supports, ['faster-casting']);

  const online = deserializeGame(serializeGame(loaded));
  const offline = deserializeGame(serializeGame(loaded));
  online.running = true;
  offline.running = true;
  advanceGame(online, 12);
  claimOffline(offline, 12);
  for (const key of ['elapsed','timeRemainder','kills','deaths','seed','playerHp','mana','barrier']) {
    assert.equal(offline[key], online[key], key);
  }
  assert.deepEqual(getStats(offline).inactiveEquipment, getStats(online).inactiveEquipment);

  assert.ok(perform(loaded, 'equip', {id:lostRing.id, slot:'ring1'}).ok);
  const restored = getStats(loaded);
  assert.equal(restored.inactiveEquipment.weapon, undefined);
  assert.equal(restored.inactiveEquipment.body, undefined);
  assert.equal(restored.inactiveEquipment.offhand, undefined);
  assert.equal(restored.gemLayout.mainActive, true);
  assert.equal(gemLevelInfo(loaded, 'faster-casting', restored).bonus, 1);
  const restoredFireball = Object.values(loaded.gemInstances)
    .find(gem => gem.definitionId === 'fireball');
  assert.ok(perform(loaded, 'gem-socket', {slot:'weapon', index:0, id:restoredFireball.id}).ok);
  const restoredWandLayout = socketInfo(loaded, getStats(loaded));
  assert.equal(restoredWandLayout.mainEquipmentSlot, 'weapon');
  assert.ok(restoredWandLayout.grants.some(grant => grant.id === 'crit-damage' && !grant.reason));
});

test('装备不能用自身属性满足自己的需求，失去外部属性后仍穿着但效果暂停', () => {
  const s = createGame('warrior', 994);
  s.level = 100;
  equipGemAttributes(s);
  assert.ok(perform(s, 'allocate-path', {nodeId:'pob-23881'}).ok);

  const definition = POB_UNIQUES.find(item => item.english === 'Starcaller');
  const starcaller = generateItem(s, 100, 'unique', 'weapon', definition.weaponType, definition.id);
  applyPobUnique(starcaller, definition.id, () => 1);
  equip(s, starcaller);
  const lostRings = [s.equipment.ring1, s.equipment.ring2];
  for (const item of lostRings) assert.ok(perform(s, 'unequip', {id:item.id}).ok);

  const withoutStarcaller = getStats({...s, equipment:{...s.equipment, weapon:null}});
  const stats = getStats(s);
  assert.ok(withoutStarcaller.strength < 128);
  assert.ok(stats.strength < 128);
  assert.equal(stats.activeEquipment.weapon, null);
  assert.equal(stats.inactiveEquipment.weapon.itemId, starcaller.id);
  assert.match(stats.inactiveEquipment.weapon.reason, /力量/);
  const loaded = deserializeGame(serializeGame(s));
  assert.equal(loaded.equipment.weapon.id, starcaller.id);
  assert.equal(getStats(loaded).activeEquipment.weapon, null);
  assert.equal(getStats(loaded).inactiveEquipment.weapon.itemId, starcaller.id);
  for (const item of lostRings) {
    assert.ok(perform(loaded, 'equip', {id:item.id, slot:item.slot}).ok);
  }
  assert.equal(getStats(loaded).activeEquipment.weapon.id, starcaller.id);
  assert.equal(getStats(loaded).inactiveEquipment.weapon, undefined);
});

test('Tabula Rasa 的 PoB 属性需求覆写也决定实际生效状态', () => {
  const s = createGame('warrior', 995);
  s.level = 100;
  const definition = POB_UNIQUES.find(item => item.english === 'Tabula Rasa');
  const item = generateItem(s, 100, 'unique', 'body', undefined, definition.id);
  applyPobUnique(item, definition.id, () => .5);
  assert.equal(equip(s, item).uniqueId, definition.id);
  const stats = getStats(s);
  assert.equal(stats.inactiveEquipment.body, undefined);
  assert.equal(stats.activeEquipment.body.id, item.id);
  assert.equal(stats.energyShield, 0);
  assert.equal(deserializeGame(serializeGame(s)).equipment.body.id, item.id);
});
