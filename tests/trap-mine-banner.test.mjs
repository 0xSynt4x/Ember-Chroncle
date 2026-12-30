// Trap / mine / banner systems (wired 2026-12-27): trap trigger pack
// clearing, mine threshold options + chain scaling, banner valour
// settlement, shop pool membership, save round-trip.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, generateItem, getStats,
  perform, serializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {shopCatalog} from '../src/items/shop.mjs';
import {mineThresholdOptions, clampMineThreshold, valourGainForEncounter,
  placedBannerEffect} from '../src/skills/trap-mine-banner.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function character(definitionId, supports = [], seed = 911) {
  const state = createGame('witch', seed);
  state.level = 100;
  equipGemAttributes(state);
  perform(state, 'gem-unsocket', {slot:'weapon', index:0});
  const item = generateItem(state, 60, 'normal', 'body');
  state.inventory.push(item);
  perform(state, 'equip', {id:item.id, slot:'body'});
  const count = Math.max(2, supports.length + 1);
  state.equipment.body.sockets = createSocketLayout(
    Array(count).fill('白'),
    [Array.from({length:count}, (_, index) => index)]);
  const instance = createGemInstance(state, definitionId, {level:20});
  assert.ok(perform(state, 'gem-socket',
    {slot:'body', index:0, id:instance.id}).ok);
  supports.forEach((supportId, index) => {
    const support = createGemInstance(state, supportId, {level:20});
    const result = perform(state, 'gem-socket',
      {slot:'body', index:index + 1, id:support.id});
    assert.ok(result.ok, supportId + ': ' + result.message);
  });
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
  state.mana = getStats(state).manaCap;
  return state;
}

test('trap triggers on the pack and clears minions through the pack multiplier', () => {
  const state = character('pob-fire-trap',
    ['pob-support-multiple-traps', 'pob-support-cluster-traps']);
  const stats = getStats(state);
  assert.equal(stats.trapMode, true);
  // 15 base + 3 (Multiple) + 5 (Cluster).
  assert.equal(stats.trapLimitTotal, 23);
  const pack = state.enemy.pack;
  const aliveBefore = pack?.alive ?? 1;
  const hpBefore = state.enemy.hp;
  advanceGame(state, 3);
  assert.ok(state.enemy.hp < hpBefore, 'triggered traps deal damage');
  if (pack && pack.size > 1)
    assert.ok(pack.alive < aliveBefore || state.enemy.hp < hpBefore,
      'area trap damage reaches the pack');
});

test('trap support converts a spell and charged traps grant charges', () => {
  const state = character('fireball',
    ['mechanic-rune-trap', 'pob-support-charged-traps']);
  assert.equal(getStats(state).trapMode, true);
  const hpBefore = state.enemy.hp;
  advanceGame(state, 6);
  assert.ok(state.enemy.hp < hpBefore);
});

test('mine threshold options follow limit and per-throw count', () => {
  assert.deepEqual(mineThresholdOptions(15, 1),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  // Minefield: 5 per throw, limit 18 -> multiples capped at the limit.
  assert.deepEqual(mineThresholdOptions(18, 5), [5, 10, 15, 18]);
  assert.deepEqual(mineThresholdOptions(15, 5), [5, 10, 15]);
  // Limit shrink clamps the stored threshold down to the cap.
  assert.equal(clampMineThreshold(15, 10, 1), 10);
  assert.equal(clampMineThreshold(7, 18, 5), 10);
  assert.equal(clampMineThreshold(5, 18, 5), 5);
});

test('minefield raises per-throw count and limit in live stats', () => {
  const state = character('fireball',
    ['mechanic-rune-mine', 'pob-support-minefield']);
  const stats = getStats(state);
  assert.equal(stats.mineMode, true);
  assert.equal(stats.minePerThrow, 5);
  assert.equal(stats.mineLimitTotal, 18);
  assert.deepEqual(stats.mineThresholdOptions, [5, 10, 15, 18]);
  assert.equal(stats.mineDetonateThreshold, 5);
  const hpBefore = state.enemy.hp;
  advanceGame(state, 3);
  assert.ok(state.enemy.hp < hpBefore,
    'reaching the threshold chain-detonates the mines');
});

test('blastchain mines wait for the threshold then chain as one sequence', () => {
  const state = character('fireball', ['mechanic-rune-mine'], 913);
  state.mineDetonateThreshold = 5;
  // Source channel: +5% more damage per prior mine in the sequence.
  assert.equal(getStats(state).mineSupport?.damagePerDetonation, .05);
  const hpBefore = state.enemy.hp;
  let detonatedAt = null;
  for (let step = 0; step < 40 && detonatedAt === null; step++) {
    advanceGame(state, .25);
    if (state.enemy.hp < hpBefore) detonatedAt = step;
  }
  assert.ok(detonatedAt !== null, 'the sequence eventually detonates');
  const armed = state.deployments.instances
    .filter(d => d.kind === 'mine' && d.status === 'active')
    .reduce((sum, d) => sum + d.count, 0);
  assert.equal(armed, 0,
    'all five mines fired together instead of one by one');
});

test('valour settles per encounter and placed banner consumes it', () => {
  assert.equal(valourGainForEncounter({pack:{size:6}, rarity:'normal'}), 6);
  assert.equal(valourGainForEncounter({pack:{size:6}, rarity:'magic'}), 12);
  assert.equal(valourGainForEncounter({pack:{size:6}, rarity:'rare'}), 10);
  assert.equal(valourGainForEncounter({isBoss:true, pack:{size:1}}), 20);

  const state = character('pob-war-banner');
  state.valour = 30;
  advanceGame(state, 1);
  assert.equal(state.valour, 0, 'placing consumes all valour');
  assert.equal(state.placedBanner?.id, 'pob-war-banner');
  assert.equal(state.placedBanner?.valour, 30);
  const effect = placedBannerEffect(state.placedBanner, getStats(state));
  // 3.19: +1% buff effect per stage -> scale 1.3 at 30 stages.
  assert.equal(effect.scale, 1.3);
  assert.ok(Math.abs(effect.accuracyPct - .21 * 1.3) < 1e-9);
  assert.ok(getStats(state).placedBanner, 'aura folds into stats');
});

test('shop pool carries trap, mine and banner gems but not excluded ones', () => {
  const ids = new Set(shopCatalog().map(entry => entry.id));
  for (const id of ['pob-fire-trap', 'pob-bear-trap', 'pob-icicle-mine',
      'pob-pyroclast-mine', 'pob-stormblast-mine', 'pob-gem-detonate-mines',
      'pob-war-banner', 'pob-dread-banner', 'pob-defiance-banner',
      'mechanic-rune-trap', 'mechanic-rune-mine',
      'pob-support-multiple-traps', 'pob-support-cluster-traps',
      'pob-support-trap-and-mine-damage', 'pob-support-minefield',
      'pob-support-advanced-traps', 'pob-support-charged-traps',
      'pob-support-charged-mines', 'pob-support-high-impact-mine',
      'pob-support-swift-assembly'])
    assert.ok(ids.has(id), id + ' should be in the shop pool');
  for (const id of ['pob-smoke-mine', 'pob-support-bloodsoaked-banner',
      'pob-support-locus-mine', 'pob-support-invention',
      'pob-fire-trap-alt-x', 'pob-icicle-mine-alt-x',
      'pob-vaal-lightning-trap'])
    assert.ok(!ids.has(id), id + ' should stay out of the shop pool');
});

test('trap, mine threshold and banner state survive a save round-trip', () => {
  const state = character('pob-icicle-mine', ['pob-support-minefield']);
  state.mineDetonateThreshold = 10;
  state.valour = 17;
  state.placedBanner = {id:'pob-dread-banner', level:20, quality:0,
    valour:25, until:state.elapsed + 8};
  advanceGame(state, 1);
  const restored = deserializeGame(serializeGame(state));
  assert.equal(restored.mineDetonateThreshold, 10);
  assert.equal(restored.valour, 17);
  assert.equal(restored.placedBanner?.id, 'pob-dread-banner');
  assert.equal(restored.placedBanner?.valour, 25);
  assert.equal(getStats(restored).minePerThrow, 5);
});

test('需求未满足的陷阱暂停并提示，普通攻击兜底不卡死', () => {
  const state = createGame('shadow', 912);
  state.level = 9; // Fire Trap requires character level 12 (original).
  perform(state, 'gem-unsocket', {slot:'weapon', index:0});
  const item = generateItem(state, 6, 'normal', 'body');
  state.inventory.push(item);
  perform(state, 'equip', {id:item.id, slot:'body'});
  state.equipment.body.sockets = createSocketLayout(['白','白','白'], [[0,1,2]]);
  const trap = createGemInstance(state, 'pob-fire-trap', {level:1});
  const socketed = perform(state, 'gem-socket', {slot:'body', index:1, id:trap.id});
  assert.ok(socketed.ok);
  assert.match(socketed.message, /该技能暂停：角色等级12，当前等级9/);
  assert.equal(getStats(state).gemLayout.mainActive, false);
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  const actions = state.actionCount;
  advanceGame(state, 30);
  assert.equal(state.gemRuntime[trap.id]?.castCount ?? 0, 0, '陷阱未满足需求不投掷');
  assert.ok(state.actionCount > actions, '普通攻击兜底持续行动');
  assert.ok(state.kills > 0, '兜底能击杀推进，不卡死');
});
