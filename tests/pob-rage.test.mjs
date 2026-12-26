import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, runDummy, serializeGame,
} from '../src/core/engine.mjs';
import {fillRage, newRage, rageEvent, tickRage} from '../src/combat/rage.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {mainPassives, readTree} from '../tools/import-pob-tree.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {existsSync} from 'node:fs';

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

function build(classId, ...targets) {
  const s = createGame(classId, 61);
  s.level = 100;
  s.currency.regret = 3;
  for (const id of targets) {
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

test('all 23 ordinary Rage lines match the 3.29 tree including the shared 0.5 s gate', t => {
  if (!existsSync(new URL('../PathOfBuilding-dev/src/TreeData/3_29/tree.lua', import.meta.url))) {
    t.skip('local PoB source snapshot not present'); return;
  }
  const source = mainPassives(readTree()).filter(node => node.stats.some(line => /\bRage\b/.test(line)));
  assert.equal(source.length, 21);
  assert.equal(source.flatMap(node => node.stats).filter(line => /\bRage\b/.test(line)).length, 23);
  for (const node of source) {
    const mapped = POB_NODES.find(n => n.pobId === node.skill);
    assert.equal(mapped.unsupported, undefined, `#${node.skill}`);
    assert.match(mapped.description, /怒火/);
    if (node.stats.some(line => /^Gain \d+ Rage/.test(line))) {
      assert.ok(node.reminderText.some(line => /one Hit every 0\.5 seconds/.test(line)));
    }
  }
});

test('melee and axe hit sources sum under the shared half-second gate', () => {
  const s = build('duelist', 1354, 23038);
  socketSkill(s,'heavy');
  assert.equal(getStats(s).rageOnHit, 1);
  equip(s, 'Rusted Hatchet');
  installWeaponSockets(s);
  socketSkill(s,'heavy');
  const base = getStats(s);
  assert.equal(base.rageOnHit, 2);
  assert.equal(base.rageCap, 30);
  hit(s);
  assert.equal(s.rage.value, 2);
  const resumed = reload(s);
  hit(resumed);
  assert.equal(resumed.rage.value, 2);
  hit(resumed);
  assert.equal(resumed.rage.value, 4);
  const active = getStats(resumed);
  near(active.skillMultiplier, base.skillMultiplier * 1.04);
  assert.equal(active.dps, Math.round(base.dps * 1.04 * 1000) / 1000);
  assert.deepEqual(active.ailmentRates, base.ailmentRates);
  equip(resumed, 'Rusted Sword');
  assert.equal(getStats(resumed).rageOnHit, 1);
  act(resumed, 'refund-node', {nodeId:'pob-1354'});
  assert.equal(getStats(resumed).rageEnabled, false);
  assert.deepEqual(reload(resumed).rage, newRage());
});

test('Vengeance grants three Rage when hit, shares the cooldown and scales base armour per point', () => {
  const s = build('duelist', 53840);
  equip(s, 'Plate Vest');
  const base = getStats(s);
  takeHit(s);
  assert.equal(s.rage.value, 3);
  const active = getStats(s);
  near(active.armorPct - base.armorPct, .03);
  near(active.armor - base.armor, 23 * .03);
  hit(s);
  assert.equal(s.rage.value, 3);
  hit(s);
  assert.equal(s.rage.value, 4);
  const spell = build('witch', 53840);
  const caster = getStats(spell);
  takeHit(spell);
  assert.equal(spell.rage.value, 3);
  near(getStats(spell).skillMultiplier, caster.skillMultiplier);
  assert.equal(getStats(spell).rageOnHit, 0);
  hit(spell);
  hit(spell);
  assert.equal(spell.rage.value, 3);
});

test('all five maximum passives cap Rage at 53, then a refund immediately clamps the pool', () => {
  const s = build('duelist', 50842, 24716, 12809, 40189, 9361, 15543);
  assert.equal(getStats(s).rageCap, 53);
  advanceGame(s, 20);
  assert.equal(s.rage.value, 53);
  act(s, 'refund-node', {nodeId:'pob-12809'});
  assert.equal(s.rage.value, 48);
  assert.equal(getStats(reload(s)).rageCap, 48);
});

test('loss waits two full seconds from a hit taken and carries half-points across reload', () => {
  const s = build('duelist', 1354);
  fillRage(s, getStats(s));
  takeHit(s);
  const since = s.elapsed;
  const wait = (state, ticks) => {
    for (let i = 0; i < ticks; i++) {
      mainRuntime(state).actionTimer = 0;
      advanceGame(state, .25);
    }
  };
  wait(s, 8);
  assert.equal(s.elapsed - since, 2);
  assert.equal(s.rage.value, 30);
  wait(s, 1);
  assert.equal(s.rage.value, 28);
  const resumed = reload(s);
  wait(resumed, 1);
  assert.equal(resumed.rage.value, 25);
  wait(resumed, 10);
  assert.deepEqual(resumed.rage, newRage());
});

test('Veteran’s Wrath delays loss by one second and all slower loss passives combine additively', () => {
  const s = build('duelist', 50842, 30170, 22706);
  const r = getStats(s);
  near(r.slowerRageLoss, .48);
  assert.equal(r.rageLossDelay, 1);
  fillRage(s, r);
  for (let i = 1; i <= 32; i++) {
    s.elapsed += .25;
    tickRage(s, r);
    const lost = Math.floor(Math.max(0, i - 12) * 1.3);
    assert.equal(s.rage.value, 30 - lost, `quarter tick ${i}`);
  }
  rageEvent(s, r, 'hit');
  assert.equal(s.rage.value, 10);
  assert.equal(s.rage.lossProgress, 0);
});

test('Flow of Battle grants five Rage for both waves together and scales only retaliation hits', () => {
  // Eviscerate is an ordinary retaliation active gem: socketing it as the
  // main skill is what turns the retaliation Rage source on.
  const s = equipGemAttributes(build('duelist', 56330));
  assert.equal(getStats(s).rageEnabled, false);
  equip(s, 'Goathide Buckler');
  socketSkill(s, 'pob-eviscerate');
  const active = getStats(s);
  assert.ok(active.skillTags.includes('反击'));
  assert.equal(active.rageOnHit, 5);
  assert.equal(active.rageEnabled, true);
  s.mana = active.manaCap;
  const hpBefore = s.enemy.hp;
  advanceGame(s, .75);
  assert.ok(s.enemy.hp < hpBefore);
  assert.equal(s.enemy.ailments.filter(a => a.kind === 'bleed').length, 2);
  assert.equal(s.rage.value, 5);
  const empty = structuredClone(s);
  empty.rage = newRage();
  const full = structuredClone(s);
  fillRage(full, getStats(full));
  near(getStats(full).skillMultiplier, getStats(empty).skillMultiplier * 1.3);
});

test('the dummy starts cold or at the cap independently of live Rage and never changes the player', () => {
  const s = build('duelist', 1354);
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
  const initial = build('duelist', 50842, 53840, 24716);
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
  const s = build('duelist', 1354);
  hit(s);
  for (const overrides of [
    {value:-1}, {value:1.5}, {value:31}, {lastGain:null}, {lastGain:-.25},
    {lastGain:.1}, {lastGain:s.elapsed + .25}, {lossProgress:-1}, {lossProgress:400}, {lossProgress:.5},
  ]) assert.throws(() => reload({...s, rage:{...s.rage, ...overrides}}), /怒火/);
  const inactive = build('duelist');
  inactive.rage = {value:1, lastGain:inactive.elapsed, lossProgress:0};
  assert.throws(() => reload(inactive), /怒火/);
});
