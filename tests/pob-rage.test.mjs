import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, runDummy, serializeGame,
} from '../src/core/engine.mjs';
import {fillRage, newRage, rageEvent, tickRage} from '../src/combat/rage.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {ASCENDANCY_TREES} from '../src/data/ascendancy-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {LABYRINTH_TIERS} from '../src/game/campaign-rewards.mjs';

// 3.19 rage sources: Berserker Crave the Slaughter (1 Rage on attack hit,
// +10 maximum), Axe Mastery 233 (axe/sword hits grant 1 Rage), and the
// tree's Berserking/Slaughter maximum and slower-loss small nodes. The
// 3.25 tree rage cluster (1354, 53840, 50842, ...) does not exist in 3.19.
const reload = s => deserializeGame(serializeGame(s));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);

function act(s, action, payload) {
  const result = perform(s, action, payload);
  assert.ok(result.ok, `${action} ${result.message}`);
}
function socketSkill(s, skillId) {
  if(!s.equipment.weapon?.sockets){
    s.equipment.weapon.sockets=createSocketLayout(['白','白'],[[0],[1]]);
  }
  const instance=createGemInstance(s,skillId);
  const result=perform(s,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.ok(result.ok,`${skillId}: ${result.message}`);
  return instance;
}
function mainRuntime(s) {
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  assert.ok(active,'combat fixture needs an equipped active gem');
  return gemRuntimeFor(s,active.instance.id);
}

function ascendTo(s, ascendancy, notableName) {
  act(s, 'ascend', {id:ascendancy});
  const tree = ASCENDANCY_TREES[ascendancy[0].toUpperCase() + ascendancy.slice(1)];
  const start = tree.find(node => node.start);
  const target = tree.find(node => node.pobName === notableName);
  assert.ok(start && target, `${ascendancy} ${notableName}`);
  const parent = new Map([[start.id, null]]);
  const queue = [start.id];
  for (const current of queue) {
    if (current === target.id) break;
    for (const next of tree.find(node => node.id === current).connections) {
      if (!parent.has(next)) { parent.set(next, current); queue.push(next); }
    }
  }
  const path = [];
  for (let id = target.id; id !== start.id; id = parent.get(id)) path.push(id);
  for (const id of path.reverse()) act(s, 'asc-allocate', {id});
  return target.id;
}
const berserker = s => ascendTo(s, 'berserker', 'Crave the Slaughter');

function build(classId, ...targets) {
  const s = createGame(classId, 61);
  s.level = 100;
  // Ascendancy points come from completed Labyrinths, not levels.
  s.labyrinths = LABYRINTH_TIERS.map(tier => tier.id);
  s.currency.regret = 10;
  for (const id of targets) {
    if (typeof id === 'function') { id(s); continue; }
    const nodeId = `pob-${id}`;
    if (!s.allocated.includes(nodeId)) act(s, 'allocate-path', {nodeId});
  }
  const stats = getStats(s);
  s.playerHp = stats.maxHp;
  s.mana = stats.manaCap;
  s.autoFlask = false;
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e7, maxHp:1e7, interval:10, damage:1});
  return s;
}

function equip(s, name) {
  const base = ITEM_BASES.find(item => item.english === name);
  const item = applyBase(generateItem(s, 1, 'normal', base.slot, base.weaponType), base);
  s.inventory.push(item);
  act(s, 'equip', {id:item.id});
}
function installWeaponSockets(s) {
  s.equipment.weapon.sockets=createSocketLayout(['白','白'],[[0],[1]]);
}

function hit(s) {
  s.seed = 10000;
  mainRuntime(s).actionTimer = getStats(s).interval;
  advanceGame(s, .25);
  assert.equal(s.lastHit.at, s.elapsed);
}

function takeHit(s) {
  s.seed = 11928;
  mainRuntime(s).actionTimer = 0;
  s.enemyTimer = s.enemy.interval;
  advanceGame(s, .25);
  assert.equal(s.recent.hitTaken, s.elapsed);
}

test('3.19 tree rage lines are only the maximum and slower-loss nodes', () => {
  const rageNodes = POB_NODES.filter(node => /怒火/.test(node.description || ''));
  assert.deepEqual(rageNodes.map(node => node.pobId).sort((a, b) => a - b),
    [12809, 23038, 27718, 29292]);
  for (const node of rageNodes) assert.equal(node.unsupported, undefined, `#${node.pobId}`);
  const byId = id => POB_NODES.find(node => node.pobId === id);
  assert.equal(byId(12809).stats.maxRage, 10);
  assert.equal(byId(23038).stats.maxRage, 5);
  assert.equal(byId(27718).stats.slowerRageLoss, .2);
  assert.equal(byId(29292).stats.slowerRageLoss, .2);
});

test('Berserker and Axe Mastery hit sources are independent (3.19, no shared gate)', () => {
  const s = build('warrior', berserker, 23038);
  socketSkill(s, 'heavy');
  equip(s, 'Rusted Hatchet');
  installWeaponSockets(s);
  socketSkill(s, 'heavy');
  assert.equal(getStats(s).rageOnHit, 1);
  assert.equal(getStats(s).rageCap, 65);
  // Axe Mastery (group 38 via Slaughter): axe/sword hits grant 1 more Rage.
  act(s, 'mastery', {group:38, effect:233});
  const base = getStats(s);
  assert.equal(base.rageOnHit, 2);
  hit(s);
  assert.equal(s.rage.value, 2);
  const resumed = reload(s);
  hit(resumed); // +0.25s: Crave (0.3s) and Mastery (1s) both cooling down
  assert.equal(resumed.rage.value, 2);
  hit(resumed); // +0.5s: Crave ready again, Mastery still cooling down
  assert.equal(resumed.rage.value, 3);
  const active = getStats(resumed);
  // 3.19 inherent: 1% increased attack damage, 0.5% attack speed,
  // 0.2% movement speed per Rage (not 3.25 more damage).
  near(active.attackPct - base.attackPct, .03);
  near(active.attackSpeed - base.attackSpeed, .015);
  near(active.movementSpeed - base.movementSpeed, .006);
  assert.equal(active.rageAttackMore, 0);
  assert.deepEqual(active.ailmentRates, base.ailmentRates);
  equip(resumed, 'Driftwood Club');
  installWeaponSockets(resumed);
  socketSkill(resumed, 'heavy');
  assert.equal(getStats(resumed).rageOnHit, 1);
  // Removing both sources disables Rage and clears the pool on reload.
  const crave = ASCENDANCY_TREES.Berserker.find(node => node.pobName === 'Crave the Slaughter');
  act(resumed, 'asc-allocate', {id:crave.id});
  resumed.currency.regret = 1;
  act(resumed, 'mastery', {group:38, effect:11049});
  assert.equal(getStats(resumed).rageEnabled, false);
  assert.deepEqual(reload(resumed).rage, newRage());
});

test('no 3.19 source grants Rage when hit or armour per Rage', () => {
  for (const node of POB_NODES) {
    assert.equal(node.stats?.rageWhenHit, undefined);
    assert.equal(node.stats?.armorPerRage, undefined);
  }
  for (const tree of Object.values(ASCENDANCY_TREES)) {
    for (const node of tree) {
      assert.equal(node.stats?.rageWhenHit, undefined);
      assert.equal(node.stats?.armorPerRage, undefined);
    }
  }
  const s = build('warrior', berserker);
  socketSkill(s, 'heavy');
  takeHit(s);
  assert.equal(s.rage.value, 0, 'being hit alone grants no Rage in 3.19');
});

test('maximum sources cap Rage at 75, then a refund immediately clamps the pool', () => {
  const s = build('warrior', berserker, 12809, 23038);
  assert.equal(getStats(s).rageCap, 75);
  fillRage(s, getStats(s));
  assert.equal(s.rage.value, 75);
  act(s, 'refund-node', {nodeId:'pob-12809'});
  assert.equal(s.rage.value, 65);
  assert.equal(getStats(reload(s)).rageCap, 65);
});

test('loss waits four seconds (recently) from a hit taken, then 1 per 0.5s', () => {
  const s = build('warrior', berserker);
  socketSkill(s, 'heavy');
  const stats = getStats(s);
  fillRage(s, stats);
  assert.equal(s.rage.value, 60);
  s.recent.hitTaken = s.elapsed;
  const tick = state => { state.elapsed += .25; tickRage(state, stats); };
  for (let i = 0; i < 16; i++) tick(s);
  assert.equal(s.rage.value, 60);
  tick(s); tick(s);
  assert.equal(s.rage.value, 59);
  const resumed = structuredClone(s);
  tick(resumed); tick(resumed);
  assert.equal(resumed.rage.value, 58);
  for (let i = 0; i < 116; i++) tick(resumed);
  assert.deepEqual(resumed.rage, newRage());
});

test('tree slower-loss passives combine additively', () => {
  const s = build('warrior', berserker, 27718, 29292);
  const r = getStats(s);
  near(r.slowerRageLoss, .4);
  assert.equal(r.rageLossDelay || 0, 0);
  fillRage(s, r);
  assert.equal(s.rage.value, 60);
  for (let i = 1; i <= 48; i++) {
    s.elapsed += .25;
    tickRage(s, r);
    const lost = Math.floor(Math.max(0, i - 16) * .3);
    assert.equal(s.rage.value, 60 - lost, `quarter tick ${i}`);
  }
  rageEvent(s, r, 'hit');
  assert.equal(s.rage.value, 52);
  assert.equal(s.rage.lossProgress, 0);
});

test('retaliation gems discarded 2026-12-26 cannot enable retaliation Rage', () => {
  const s = equipGemAttributes(build('duelist'));
  assert.throws(() => socketSkill(s, 'pob-eviscerate'), /暂不开放/);
});

test('the dummy starts cold or at the cap independently of live Rage and never changes the player', () => {
  const s = build('warrior', berserker);
  socketSkill(s, 'heavy');
  hit(s);
  const before = structuredClone(s);
  const options = {seconds:10, boss:true, full:false};
  const cold = runDummy(s, options);
  const full = runDummy(s, {...options, full:true});
  assert.ok(full.direct > cold.direct);
  assert.deepEqual(s, before);
  fillRage(before, getStats(before));
  assert.deepEqual(runDummy(before, options), cold);
  assert.deepEqual(runDummy(before, {...options, full:true}), full);
});

test('Rage pauses and stays deterministic across offline, fast-forward and quarter-second combat', () => {
  const initial = build('warrior', berserker, 12809, 23038);
  socketSkill(initial, 'heavy');
  hit(initial);
  initial.running = false;
  const paused = structuredClone(initial);
  advanceGame(initial, 20);
  assert.deepEqual(initial, paused);
  initial.running = true;
  const fast = reload(initial), offline = structuredClone(fast), stepped = structuredClone(fast);
  advanceGame(fast, 60);
  claimOffline(offline, 60);
  for (let i = 0; i < 240; i++) advanceGame(stepped, .25);
  assert.equal(fast.rage.value, getStats(fast).rageCap);
  assert.deepEqual(fast, stepped);
  assert.deepEqual(offline, stepped);
});

test('loading rejects impossible Rage counts, timers, progress and missing sources', () => {
  const s = build('warrior', berserker);
  socketSkill(s, 'heavy');
  hit(s);
  for (const overrides of [
    {value:-1}, {value:1.5}, {value:61}, {lastGain:null}, {lastGain:-.25},
    {lastGain:s.elapsed + .25}, {lossProgress:-1}, {lossProgress:400}, {lossProgress:.5},
  ]) assert.throws(() => reload({...s, rage:{...s.rage, ...overrides}}), /怒火/);
  const inactive = build('duelist');
  inactive.rage = {value:1, lastGain:inactive.elapsed, lossProgress:0};
  assert.throws(() => reload(inactive), /怒火/);
});
