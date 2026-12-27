import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {
  chargeManaFlask, drinkManaFlask, hasManaFlask, manaFlaskBase, newManaFlask,
  syncManaFlask, tickManaFlask, validateManaFlask,
} from '../src/combat/mana-flask.mjs';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
const reload = s => deserializeGame(serializeGame(s));

function act(s, type, payload) {
  const outcome = perform(s, type, payload);
  assert.ok(outcome.ok, `${type} ${outcome.message}`);
}

function socketManaFlaskBuildSkill(s){
  const item=s.equipment.weapon;
  item.sockets=createSocketLayout(['白','白','白'],[[0,1,2]]);
  const active=createGemInstance(s,'fireball');
  const socketed=perform(s,'gem-socket',{slot:'weapon',index:0,id:active.id});
  assert.ok(socketed.ok,socketed.message);
  for(const [index,id] of ['echo','faster-casting'].entries()){
    const support=createGemInstance(s,id);
    const linked=perform(s,'gem-socket',{slot:'weapon',index:index+1,id:support.id});
    assert.ok(linked.ok,linked.message);
  }
}

function armActiveSkills(s){
  const interval=getStats(s).interval;
  for(const active of equippedGemGroups(s).flatMap(group=>group.active)){
    gemRuntimeFor(s,active.instance.id).actionTimer=interval;
  }
}

function build(...nodes) {
  const s = createGame('witch', 71);
  // 隔离抽象魔力药剂系统：槽位里的实体药剂不自动喝。
  for (const slot of s.flasks) slot.mode = 'off';
  s.level = 100;
  s.currency.regret = 2;
  for (const id of nodes) act(s, 'allocate-path', {nodeId:`pob-${id}`});
  socketManaFlaskBuildSkill(s);
  const stats = getStats(s);
  s.playerHp = stats.maxHp;
  s.mana = stats.manaCap;
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e8, maxHp:1e8, interval:10, damage:1});
  return s;
}

function starve(s) {
  const stats = getStats(s);
  assert.ok(stats.manaRegen / 4 < stats.manaCost);
  s.mana = 0;
  armActiveSkills(s);
  const before = s.actionCount;
  advanceGame(s, .25);
  assert.equal(s.actionCount, before);
  near(s.mana, stats.manaRegen / 4);
}

test('levels 1–100 select the highest eligible ordinary mana flask from PoB 3.29', async t => {
  let lua;
  try {
    lua = await readFile(new URL('../PathOfBuilding-dev/src/Data/Bases/flask.lua', import.meta.url), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') { t.skip('local PoB source snapshot not present'); return; }
    throw error;
  }
  const bases = [];
  for (const [, block] of lua.matchAll(/itemBases\["[^"]+"\] = \{([\s\S]*?)\r?\n\}/g)) {
    if (!block.includes('subType = "Mana"')) continue;
    const values = Object.fromEntries([...block.matchAll(/(level|mana|duration|chargesUsed|chargesMax) = ([\d.]+)/g)]
      .map(([, key, amount]) => [key, Number(amount)]));
    bases.push({level:1, ...values});
  }
  assert.equal(bases.length, 12);
  for (let level = 1; level <= 100; level++) {
    const expected = bases.findLast(base => base.level <= level);
    assert.deepEqual(manaFlaskBase(level), expected);
    const s = {level, manaFlask:newManaFlask(level), mana:0, playerHp:1, recent:{}, elapsed:.25};
    const stats = {manaFlaskChargesPer3s:1, manaCap:5000, manaCost:6};
    assert.equal(drinkManaFlask(s, stats), true);
    assert.equal(s.manaFlask.charges, expected.chargesMax - expected.chargesUsed);
    near(s.manaFlask.remaining, expected.duration);
    near(s.manaFlask.rate * expected.duration, expected.mana);
  }
});

test('an unsupported or affordable main skill leaves the flask idle, a shortfall starts one use', () => {
  const basic = build();
  const before = structuredClone(basic.manaFlask);
  starve(basic);
  assert.deepEqual(basic.manaFlask, before);
  assert.equal(basic.recent.manaFlask, undefined);
  const s = build(21634);
  const stats = getStats(s);
  armActiveSkills(s);
  advanceGame(s, .25);
  assert.equal(s.actionCount, 1);
  assert.equal(s.manaFlask.uses, 0);
  const charges = s.manaFlask.charges;
  starve(s);
  assert.equal(s.recent.manaFlask, s.elapsed);
  assert.equal(s.manaFlask.uses, 1);
  near(s.manaFlask.charges, charges - 8);
  near(s.manaFlask.rate, 1800 * 1.3 / 7);
  assert.equal(s.manaFlask.remaining, 7);
  assert.equal(drinkManaFlask(s, stats), false);
  const resumed = reload(s);
  advanceGame(resumed, .25);
  assert.equal(resumed.actionCount, 2);
  near(resumed.manaFlask.remaining, 6.75);
  resumed.mana = stats.manaCap - 1;
  // Hold the next cast so this tick measures only the flask topping mana
  // off and stopping, not a cast spending mana again in the same tick.
  for (const active of equippedGemGroups(resumed).flatMap(group => group.active)) {
    gemRuntimeFor(resumed, active.instance.id).actionTimer = 0;
  }
  advanceGame(resumed, .25);
  near(resumed.mana, stats.manaCap);
  assert.equal(resumed.manaFlask.rate, 0);
  assert.equal(resumed.manaFlask.remaining, 0);
});

test('a real belt unlocks recovery and multiplies the independent general recovery speed on 19858', () => {
  const s = build(19858);
  assert.equal(hasManaFlask(getStats(s)), false);
  const belt = applyBase(generateItem(s, 100, 'normal', 'belt'), ITEM_BASES.find(b => b.english === 'Rustic Sash'));
  belt.rarity = 'magic';
  belt.prefixes.push(makePobMod(belt, 'BeltFlaskManaRecoveryRate6', () => .999999));
  s.inventory.push(belt);
  act(s, 'equip', {id:belt.id});
  const stats = getStats(s);
  near(stats.flaskManaRecoveryRatePct, .4);
  near(stats.flaskRecoveryRatePct, .3);
  starve(s);
  near(s.manaFlask.remaining, 7 / 1.3 / 1.4);
  near(s.manaFlask.rate * s.manaFlask.remaining, 1800);
  const resumed = reload(s);
  act(resumed, 'unequip', {id:belt.id});
  assert.equal(resumed.manaFlask.remaining, 0);
  assert.equal(resumed.manaFlask.rate, 0);
  assert.equal(reload(resumed).manaFlask.uses, 1);
});

test('PoB 50690 charges both flasks every third second and carries fractional gains through a save', () => {
  const s = build(50690);
  const stats = getStats(s);
  near(stats.flaskChargeGainPct, .25);
  assert.equal(stats.manaFlaskChargesPer3s, 3);
  assert.equal(stats.lifeFlaskChargesPer3s, 2);
  s.flaskCharges = s.manaFlask.charges = 0;
  advanceGame(s, 2.5);
  near(s.elapsed, 2.75);
  assert.equal(s.flaskCharges, 0);
  assert.equal(s.manaFlask.charges, 0);
  const resumed = reload(s);
  advanceGame(resumed, .25);
  near(resumed.flaskCharges, 2.5);
  near(resumed.manaFlask.charges, 3.75);
  advanceGame(resumed, 3);
  near(resumed.flaskCharges, 5);
  near(resumed.manaFlask.charges, 7.5);
  chargeManaFlask(resumed, stats, 100);
  assert.equal(resumed.manaFlask.charges, 42);
});

test('the 53802 recovery bonus applies to both natural and flask mana while active', () => {
  const s = build(53802);
  const stats = getStats(s);
  near(stats.manaRecoveryDuringManaFlaskPct, .15);
  starve(s);
  for(const active of equippedGemGroups(s).flatMap(group=>group.active)){
    gemRuntimeFor(s,active.instance.id).actionTimer=0;
  }
  const before = s.mana;
  const recovered = (stats.manaRegen + s.manaFlask.rate) * 1.15 / 4;
  advanceGame(s, .25);
  near(s.mana - before, recovered);
});

test('the conditional attack bonus on 25178 unlocks the first use before any flask event', () => {
  const s = build(25178);
  const stats = getStats(s);
  assert.equal(stats.flaskManaRecoveryPct, 0);
  assert.equal(stats.flaskManaRecoveryRatePct, 0);
  assert.equal(stats.manaFlaskChargesPer3s, 0);
  assert.equal(stats.manaRecoveryDuringManaFlaskPct, 0);
  assert.equal(s.recent.manaFlask, undefined);
  assert.equal(hasManaFlask(stats), true);
  // 通用规则：魔力满也能喝（判定层不拒绝），无条件词条时同样成立。
  const full = {level:100, elapsed:1, recent:{}, manaFlask:newManaFlask(100),
    playerHp:1, mana:stats.manaCap, recovery:0};
  assert.equal(drinkManaFlask(full, stats), true);
  const plain = {level:100, elapsed:1, recent:{}, manaFlask:newManaFlask(100),
    playerHp:1, mana:500, recovery:0};
  assert.equal(drinkManaFlask(plain, {flaskManaRecoveryPct:.3, manaCost:6, manaCap:500}), true);
  starve(s);
  assert.equal(s.manaFlask.uses, 1);
  assert.equal(getStats(reload(s)).attackManaOnHit, 0);
  // 近期用过魔力药剂时，攻击命中回魔折入 manaPerHit（基础 1 + 节点 4）。
  act(s, 'gem-unsocket', {slot:'weapon', index:0});
  const cleave = createGemInstance(s, 'cleave');
  act(s, 'gem-socket', {slot:'weapon', index:0, id:cleave.id});
  assert.equal(getStats(s).manaPerHit, 5);
});

test('ordinary and boss kills refill mana charges with the same gain modifier as life', () => {
  for (const isBoss of [false, true]) {
    const s = build(50690);
    const stats = getStats(s);
    s.flaskCharges = s.manaFlask.charges = 0;
    s.enemy.hp = 1;
    s.enemy.isBoss = isBoss;
    s.seed = 10000;
    armActiveSkills(s);
    advanceGame(s, .25);
    const gain = (isBoss ? 4 : 1) * (1 + stats.flaskChargeGainPct);
    near(s.flaskCharges, gain);
    near(s.manaFlask.charges, gain);
  }
});

test('fractional charge cost and the last partial tick retain the expected total recovery', () => {
  const s = {level:1, elapsed:1, recent:{}, manaFlask:newManaFlask(), playerHp:1, mana:0};
  const stats = {manaCost:6, manaCap:500, flaskManaRecoveryPct:.3, flaskManaRecoveryRatePct:.4,
    flaskDurationPct:.2, flaskChargeUsePct:.05, flaskEffectPct:.05, manaRecoveryDuringManaFlaskPct:.15, manaRegen:8};
  s.manaFlask.charges = 5.699;
  assert.equal(drinkManaFlask(s, stats), false);
  s.manaFlask.charges = 5.7;
  assert.equal(drinkManaFlask(s, stats), true);
  assert.equal(s.manaFlask.charges, 0);
  const duration = 3 * 1.2 / 1.4;
  near(s.manaFlask.remaining, duration);
  for (let i = 0; i < 11; i++) {
    s.elapsed += .25;
    s.mana += stats.manaRegen / 4;
    tickManaFlask(s, stats, .25);
  }
  assert.equal(s.manaFlask.remaining, 0);
  near(s.mana, 50 * 1.3 * 1.05 * 1.2 * 1.15 + 8 * (2.75 + duration * .15));
});

test('losing the last source cancels healing and lower charge caps apply immediately on level changes', () => {
  const s = build(21634);
  starve(s);
  act(s, 'refund-node', {nodeId:'pob-21634'});
  assert.equal(s.manaFlask.remaining, 0);
  assert.equal(s.manaFlask.rate, 0);
  const trial = {level:18, manaFlask:newManaFlask(17)};
  assert.equal(trial.manaFlask.charges, 36);
  syncManaFlask(trial, {});
  assert.equal(trial.manaFlask.charges, 30);
  validateManaFlask(trial, {});
});

test('paused, offline, fast-forward and quarter-second combat preserve the same flask state', () => {
  const s = build(53802);
  starve(s);
  assert.equal(s.manaFlask.uses, 1);
  s.running = false;
  const paused = structuredClone(s);
  advanceGame(s, 10);
  assert.deepEqual(s, paused);
  s.running = true;
  const fast = reload(s), offline = structuredClone(fast), stepped = structuredClone(fast);
  advanceGame(fast, 30);
  claimOffline(offline, 30);
  for (let i = 0; i < 120; i++) advanceGame(stepped, .25);
  assert.deepEqual(fast, stepped);
  assert.deepEqual(offline, stepped);
});

test('save validation rejects unsupported, overcharged, negative and inconsistent recovery states', () => {
  const s = build(21634);
  starve(s);
  for (const patch of [{charges:43}, {charges:-1}, {charges:.0001}, {remaining:31}, {remaining:-1},
    {rate:0}, {rate:-1}, {uses:0}, {uses:1.5}, {remaining:0}]) {
    assert.throws(() => reload({...s, manaFlask:{...s.manaFlask,...patch}}), /魔力药剂/);
  }
  assert.throws(() => reload({...s, recent:{}}), /魔力药剂/);
  const unsupported = build();
  unsupported.manaFlask = structuredClone(s.manaFlask);
  unsupported.recent.manaFlask = unsupported.elapsed;
  assert.throws(() => reload(unsupported), /魔力药剂/);
});
