import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform,
  serializeGame,
} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {rollChargeEvent, createCharges, fillCharges} from '../src/combat/charges.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {readTree} from '../tools/import-pob-tree.mjs';
import {existsSync} from 'node:fs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const POB_ID = 54629;
const MOD = 'enduranceChargeOnHit';
const noDraw = () => assert.fail('此事件不应消耗随机数');
const reload = state => deserializeGame(serializeGame(state));

function actionTimer(state,value){
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'an active gem instance is required');
  gemRuntimeFor(state,active.instance.id).actionTimer=value;
}

function act(state, action, payload) {
  const result = perform(state, action, payload);
  assert.ok(result.ok, result.message);
}

function build({allocate = true, shield = true} = {}) {
  const state = createGame('warrior', 8421);
  state.level = 100;
  if (allocate) act(state, 'allocate-path', {nodeId:`pob-${POB_ID}`});
  if (shield) {
    const base = ITEM_BASES.find(item => item.english === 'Splintered Tower Shield');
    assert.ok(base);
    const item = generateItem(state, 100, 'normal', base.slot, base.weaponType);
    applyBase(item, base, () => 0.5);
    state.inventory.push(item);
    act(state, 'equip', {id:item.id});
  }
  // The talent source enables charges by itself; there is no orb action.
  state.running = true;
  state.autoFlask = false;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, 0.25);
  Object.assign(state.enemy, {hp:1e9, maxHp:1e9, interval:0.25, damage:0});
  state.enemyTimer = 0;
  actionTimer(state,0);
  return state;
}

function incoming(source, seed) {
  const state = structuredClone(source);
  state.seed = seed;
  state.enemyTimer = 0;
  actionTimer(state,0);
  state.recent = {};
  delete state.lastWound;
  advanceGame(state, 0.25);
  return state;
}

function findIncoming(source, predicate, limit = 10000) {
  for (let seed = 1; seed <= limit; seed++) {
    const result = incoming(source, seed);
    if (predicate(result)) return result;
  }
  assert.fail(`在 ${limit} 个确定性种子中未找到指定受击结果`);
}

test('PoB 3.29 #54629 将受击获耐力球几率导入为可结算属性', () => {
  if (existsSync(new URL('../PathOfBuilding-dev/src/TreeData/3_29/tree.lua', import.meta.url))) {
    assert.deepEqual(readTree().nodes[POB_ID].stats, [
      '25% chance to gain an Endurance Charge when you are Hit',
      '50% increased Armour while stationary',
    ]);
  }
  const source = POB_NODES.find(node => node.pobId === POB_ID);
  assert.deepEqual(source.stats, {enduranceChargeOnHit:0.25, armorPct:0.5});
  assert.equal(source.unsupported, undefined);

  const allocated = build({shield:false});
  assert.equal(getStats(allocated)[MOD], 0.25);
  assert.equal(allocated.charges.enabled, true);
  assert.equal(allocated.charges.sources[MOD], 0.25);
  assert.equal(getStats(allocated).mechanicAccess.orbs[MOD], 0.25);
  assert.equal(allocated.charges.duration.endurance, 10);
  assert.equal(allocated.charges.cap.endurance, 3);

  const plain = build({allocate:false, shield:false});
  assert.equal(getStats(plain)[MOD], 0);
  assert.equal(plain.charges.enabled, false);
  assert.equal(perform(plain, 'orb', {id:'retain'}).ok, false);
});

test('0.25 几率边界、必定触发、无来源和满层跳过掷骰', () => {
  const stats = {[MOD]:0.25};
  const state = chance => createCharges({enabled:true, sources:{[MOD]:chance}, cap:1});

  const success = state(0.25);
  rollChargeEvent(success, 'hitTaken', stats, () => 0.249999);
  assert.deepEqual(success.stacks.endurance, [10]);

  const boundary = state(0.25);
  rollChargeEvent(boundary, 'hitTaken', stats, () => 0.25);
  assert.deepEqual(boundary.stacks.endurance, []);

  const guaranteed = state(1);
  rollChargeEvent(guaranteed, 'hitTaken', {[MOD]:1}, noDraw);
  assert.deepEqual(guaranteed.stacks.endurance, [10]);

  const capped = state(0.25);
  fillCharges(capped);
  rollChargeEvent(capped, 'hitTaken', stats, noDraw);
  assert.deepEqual(capped.stacks.endurance, [10]);

  rollChargeEvent(createCharges(), 'hitTaken', stats, noDraw);
});

test('真实敌人命中在格挡与未格挡时均触发，闪避攻击不触发', () => {
  const base = build();
  const stats = getStats(base);
  assert.ok(stats.block > 0);
  assert.equal(stats.enduranceChargeOnHit, 0.25);

  const blocked = findIncoming(base, state => state.recent.hitTaken === state.elapsed &&
    state.recent.block === state.elapsed && state.charges.stacks.endurance.length === 1);
  assert.equal(blocked.charges.stats.generated, 1);

  const unblocked = findIncoming(base, state => state.recent.hitTaken === state.elapsed &&
    state.recent.block !== state.elapsed && state.charges.stacks.endurance.length === 1);
  assert.equal(unblocked.charges.stats.generated, 1);

  const evaded = findIncoming(base, state => state.recent.hitTaken === undefined);
  assert.equal(evaded.charges.stats.generated, 0);
  assert.deepEqual(evaded.charges.stacks.endurance, []);
});

test('失去天赋来源后自动停用，来源校验、读档与在线离线一致', () => {
  const active = findIncoming(build(), state => state.recent.hitTaken === state.elapsed &&
    state.charges.stacks.endurance.length === 1);
  assert.equal(active.charges.sources[MOD], 0.25);
  assert.equal(active.charges.stacks.endurance.length, 1);
  assert.ok(active.charges.stacks.endurance[0] > 9 && active.charges.stacks.endurance[0] <= 10);

  const restored = reload(active);
  assert.equal(restored.charges.sources[MOD], 0.25);
  assert.deepEqual(restored.charges, active.charges);

  const tampered = structuredClone(active);
  tampered.charges.sources[MOD] = 0.4;
  assert.throws(() => reload(tampered), /三色球来源/);

  const disabled = build({allocate:false,shield:false});
  assert.equal(disabled.charges.enabled, false);
  assert.equal(getStats(disabled).mechanicAccess.orb,false);
  assert.equal(incoming(disabled, 1).charges.stats.generated, 0);

  const offline = reload(active), online = reload(active);
  claimOffline(offline, 5);
  for (let i = 0; i < 20; i++) advanceGame(online, 0.25);
  assert.deepEqual(offline.charges, online.charges);
  assert.equal(offline.seed, online.seed);
});
