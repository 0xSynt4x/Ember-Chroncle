import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARGE_TICK_SECONDS, chargeEvent, chargeSnapshot, grantSkillCharge, consumeCharges, createCharges,
  deserializeCharges, endChargeEncounter, fillCharges, orbGuard, orbStrike, restoreOrbs,
  serializeCharges, syncCharges, tickCharges, validateChargeSources, rollChargeEvent,
} from '../src/combat/charges.mjs';

test('feature is opt-in and disabled state leaves events and ticks inert', () => {
  const state = createCharges();
  assert.equal(state.enabled, false);
  chargeEvent(state, 'hit', { frenzy: 1 }); tickCharges(state, { boss: true });
  assert.equal(chargeSnapshot(state).stacks.frenzy, 0);
  assert.equal(chargeSnapshot(state).stats.hits, 0);
});

test('events grant capped timed stacks and quarter-second ticks expire them', () => {
  const state = createCharges({ enabled: true, duration: 1, cap: 2 });
  chargeEvent(state, 'hit', { frenzy: 3 });
  assert.equal(chargeSnapshot(state).stacks.frenzy, 2);
  for (let i = 0; i < 3; i++) tickCharges(state);
  assert.equal(chargeSnapshot(state).stacks.frenzy, 2);
  tickCharges(state); assert.equal(chargeSnapshot(state).stacks.frenzy, 0);
  assert.equal(CHARGE_TICK_SECONDS, 0.25);
  assert.equal(chargeSnapshot(state).stats.hits, 1);
});

test('spending stacks is bounded and recorded as a benefit cost', () => {
  const state = createCharges({ enabled: true });
  chargeEvent(state, 'kill', { power: 2, endurance: 1 });
  assert.equal(consumeCharges(state, 'power', 8), 2);
  assert.equal(consumeCharges(state, 'endurance'), 1);
  assert.equal(consumeCharges(state, 'frenzy'), 0);
  assert.equal(chargeSnapshot(state).stats.consumed, 3);
});

test('boss coverage measures ticks with any active charge', () => {
  const state = createCharges({ enabled: true });
  chargeEvent(state, 'boss-hit', { endurance: 1 });
  tickCharges(state, { boss: true }); tickCharges(state, { boss: true });
  assert.equal(chargeSnapshot(state).bossCoverage, 1);
  for (let i = 0; i < 14; i++) tickCharges(state, { boss: true });
  assert.equal(chargeSnapshot(state).bossCoverage, 15 / 16);
});

test('encounter policy either clears or retains stacks; save round-trips and validates', () => {
  const clear = createCharges({ enabled: true }); chargeEvent(clear, 'kill', { frenzy: 1 }); endChargeEncounter(clear);
  assert.equal(chargeSnapshot(clear).stacks.frenzy, 0);
  const retain = createCharges({ enabled: true, strategy: 'retain' }); chargeEvent(retain, 'kill', { frenzy: 1 }); endChargeEncounter(retain);
  assert.equal(chargeSnapshot(deserializeCharges(serializeCharges(retain))).stacks.frenzy, 1);
  const corrupt = JSON.parse(serializeCharges(retain)); corrupt.stacks.frenzy.push(-1);
  assert.throws(() => deserializeCharges(corrupt), /Invalid frenzy stacks/);
  assert.throws(() => createCharges({ strategy: 'carry-forever' }), /Invalid encounter strategy/);
});

test('warcry endurance is independent of the regular on-kill and on-damage source', () => {
  const c = createCharges({enabled: true, strategy: 'retain'});
  syncCharges(c, {warcry: true});
  chargeEvent(c, 'kill', {power: 1, endurance: 1});
  assert.equal(orbGuard(c, 100), 100);
  assert.equal(c.stats.generated, 0);
  // The engine grants Enduring Cry charges directly at cast time;
  // there is no chargeEvent('warcry') branch any more.
  assert.throws(() => chargeEvent(c, 'warcry', {endurance: 1}), /Unknown charge event/);
  for (let i = 0; i < 4; i++) grantSkillCharge(c, 'endurance');
  assert.deepEqual(c.stacks, {frenzy: [], power: [], endurance: [4, 4, 4]});
  assert.equal(c.stats.kills, 1);
  assert.equal(c.stats.hits, 0);
  assert.equal(orbGuard(c, 100), 70);
  assert.deepEqual(c.stacks.endurance, []);
  assert.equal(c.stats.generated, 3);
});

test('each colour has its own talent cap, duration and full-stack trigger', () => {
  const c = createCharges({enabled: true});
  const sources = {frenzy: true, power: true, endurance: true};
  const stats = {
    maxFrenzyCharges: 1, maxPowerCharges: 2, maxEnduranceCharges: 3,
    frenzyChargeDurationPct: .2, powerChargeDurationPct: .5, enduranceChargeDurationPct: .25,
  };
  syncCharges(c, sources, stats);
  chargeEvent(c, 'boss-hit', {frenzy: 3, power: 3, endurance: 3});
  assert.equal(orbStrike(c, true), 1.12);
  assert.equal(orbGuard(c, 100), 88);
  chargeEvent(c, 'boss-hit', {frenzy: 2, power: 2, endurance: 2});
  assert.deepEqual(chargeSnapshot(c).stacks, {frenzy: 4, power: 5, endurance: 6});
  assert.deepEqual(c.stacks.power, Array(5).fill(6));
  assert.deepEqual(c.stacks.endurance, Array(6).fill(5));
  const full = restoreOrbs(serializeCharges(c));
  validateChargeSources(full, sources, stats);
  assert.equal(orbStrike(full, false), 1.25);
  assert.equal(full.stats.consumed, 4);
  assert.equal(orbStrike(full, true), 1.25);
  assert.equal(orbGuard(full, 100), 70);
  assert.equal(full.stats.consumed, 15);
  assert.deepEqual(full.stacks, {frenzy: [], power: [], endurance: [5]});
  for (let i = 0; i < 19; i++) tickCharges(c);
  assert.equal(c.stacks.frenzy.length, 4);
  tickCharges(c);
  assert.deepEqual(chargeSnapshot(c).stacks, {frenzy: 0, power: 5, endurance: 0});
});

test('source changes prune only unavailable colours and shrinking limits never refresh older stacks', () => {
  const c = createCharges({enabled: true});
  const sources = {frenzy: true, power: true};
  syncCharges(c, sources);
  chargeEvent(c, 'hit', {frenzy: 1, power: 1});
  tickCharges(c);
  const stats = {maxPowerCharges: 1, powerChargeDurationPct: .5};
  syncCharges(c, sources, stats);
  chargeEvent(c, 'hit', {power: 3});
  assert.deepEqual(c.stacks.power, [3.75, 6, 6, 6]);
  const dummy = createCharges(c);
  fillCharges(dummy);
  assert.deepEqual(dummy.stacks, {frenzy: [4, 4, 4], power: [6, 6, 6, 6], endurance: []});
  assert.throws(() => validateChargeSources(c, {power: true}, stats), /三色球/);
  assert.throws(() => validateChargeSources(c, sources, {}), /三色球/);
  syncCharges(c, {power: true});
  assert.deepEqual(c.stacks, {frenzy: [], power: [3.75, 4, 4], endurance: []});
  assert.equal(c.stats.consumed, 0);
  syncCharges(c, {});
  assert.equal(c.enabled, false);
  assert.deepEqual(c.stacks.power, []);
});

test('minimum charges survive consumption, expiry and clear encounter boundaries while timed stacks do not', () => {
  const c = createCharges({enabled:true, strategy:'clear'});
  const sources = {power:true, endurance:true, minPowerCharges:1, minEnduranceCharges:1};
  const stats = {...sources, maxPowerCharges:1};
  syncCharges(c, sources, stats);
  assert.deepEqual(c.stacks, {frenzy:[], power:[0], endurance:[0]});
  assert.deepEqual(c.minimum, {frenzy:0, power:1, endurance:1});

  chargeEvent(c, 'kill', {power:2, endurance:2});
  assert.deepEqual(c.stacks.power, [0,4,4]);
  assert.deepEqual(c.stacks.endurance, [0,4,4]);
  assert.equal(consumeCharges(c, 'power', 9), 2);
  assert.equal(consumeCharges(c, 'endurance', 9), 2);
  assert.deepEqual(c.stacks, {frenzy:[], power:[0], endurance:[0]});
  assert.equal(c.stats.consumed, 4);

  chargeEvent(c, 'kill', {power:1, endurance:1});
  for (let i = 0; i < 16; i++) tickCharges(c);
  assert.deepEqual(c.stacks, {frenzy:[], power:[0], endurance:[0]});
  endChargeEncounter(c);
  assert.deepEqual(c.stacks, {frenzy:[], power:[0], endurance:[0]});
  const restored = deserializeCharges(serializeCharges(c));
  assert.deepEqual(restored, c);
  validateChargeSources(restored, sources, stats);
});

test('blocked attack and spell events combine matching chance sources once per charge', () => {
  const c = createCharges({enabled:true, strategy:'retain'});
  const sources = {
    frenzyChargeOnBlock:.25, frenzyChargeOnBlockAttack:.2,
    powerChargeOnBlock:.1, powerChargeOnBlockSpell:.2,
    enduranceChargeOnBlockAttack:.3,
  };
  syncCharges(c, sources, sources);
  let draws = 0;
  const roll = () => { draws++; return .4; };

  rollChargeEvent(c, ['blockAttack','blockSpell'], sources, roll);
  assert.deepEqual(c.stacks, {frenzy:[4],power:[],endurance:[]});
  assert.equal(draws, 3);

  rollChargeEvent(c, ['blockAttack','blockSpell'], sources, () => .29);
  assert.deepEqual(c.stacks, {frenzy:[4,4],power:[4],endurance:[4]});
  assert.deepEqual(restoreOrbs(serializeCharges(c)).stacks, c.stacks);
});

test('随机三色球击杀几率合并检定，成功后每次只选择一种球', () => {
  const chance = .12;
  const c = createCharges({enabled:true, strategy:'retain', sources:{randomChargeOnKillChance:chance}});
  let draws = 0;
  const rolls = [.119, .5];
  rollChargeEvent(c, 'kill', {randomChargeOnKillChance:chance}, () => {draws++; return rolls.shift();});
  assert.deepEqual(c.stacks, {frenzy:[], power:[4], endurance:[]});
  assert.equal(c.stats.generated, 1);
  assert.equal(draws, 2);

  const timed = createCharges({enabled:true, sources:{randomChargeOnKillChance:chance}});
  syncCharges(timed, {randomChargeOnKillChance:chance}, {powerChargeDurationPct:.5});
  const timedRolls = [0,.5];
  rollChargeEvent(timed, 'kill', {randomChargeOnKillChance:chance, powerChargeDurationPct:.5}, () => timedRolls.shift());
  assert.equal(timed.duration.power, 6);
  assert.deepEqual(timed.stacks, {frenzy:[], power:[6], endurance:[]});

  const failed = createCharges({enabled:true, sources:{randomChargeOnKillChance:chance}});
  draws = 0;
  rollChargeEvent(failed, 'kill', {randomChargeOnKillChance:.02}, () => {draws++; return .02;});
  assert.equal(draws, 1);
  assert.equal(failed.stats.generated, 0);
});

test('随机三色球格挡几率在双重格挡时只合并检定一次', () => {
  const stats = {randomChargeOnBlockChance:1};
  const state = createCharges({enabled:true, sources:{randomChargeOnBlockChance:1}});
  const rolls = [.5];
  let draws = 0;
  rollChargeEvent(state, ['blockAttack','blockSpell'], stats, () => {draws++;return rolls.shift();});
  assert.deepEqual(state.stacks, {frenzy:[],power:[4],endurance:[]});
  assert.equal(state.stats.generated,1);
  assert.equal(draws,1);
  assert.deepEqual(deserializeCharges(serializeCharges(state)),state);

  const capped = createCharges({enabled:true, sources:{power:true,randomChargeOnBlockChance:1}, cap:1});
  chargeEvent(capped,'hit',{power:1});
  tickCharges(capped, {boss:false});
  rollChargeEvent(capped, ['blockAttack','blockSpell'], stats, () => .5);
  assert.deepEqual(capped.stacks, {frenzy:[],power:[4],endurance:[]});
  assert.equal(capped.stats.generated,1);
});

test('随机格挡获球概率边界、单类格挡与关闭球体遵循现有设置', () => {
  const cappedChance = createCharges({enabled:true, sources:{randomChargeOnBlockChance:1.4}});
  assert.equal(cappedChance.sources.randomChargeOnBlockChance,1);
  rollChargeEvent(cappedChance, ['blockSpell'], {randomChargeOnBlockChance:1.4}, () => .99);
  assert.deepEqual(cappedChance.stacks, {frenzy:[],power:[],endurance:[4]});

  const failed = createCharges({enabled:true, sources:{randomChargeOnBlockChance:.25}});
  let draws=0;
  rollChargeEvent(failed, ['blockAttack','blockSpell'], {randomChargeOnBlockChance:.25}, () => {draws++;return .25;});
  assert.equal(draws,1);
  assert.equal(failed.stats.generated,0);
  rollChargeEvent(createCharges(), ['blockAttack','blockSpell'], {randomChargeOnBlockChance:1}, () => {throw Error('unexpected RNG');});
});

test('随机选择在三种球之间均匀分布，选中满球种后不会重掷', () => {
  const counts = {frenzy:0, power:0, endurance:0};
  for (let i=0; i<300; i++) {
    const c = createCharges({enabled:true, sources:{randomChargeOnKillChance:1}, cap:1});
    rollChargeEvent(c, 'kill', {randomChargeOnKillChance:1}, () => (i + .5) / 300);
    const granted = Object.keys(counts).filter(type => c.stacks[type].length);
    assert.equal(granted.length, 1);
    counts[granted[0]]++;
  }
  assert.deepEqual(counts, {frenzy:100, power:100, endurance:100});

  const capped = createCharges({enabled:true, sources:{power:true, randomChargeOnKillChance:1}, cap:1});
  chargeEvent(capped, 'kill', {power:1});
  for (let i=0; i<8; i++) tickCharges(capped);
  assert.deepEqual(capped.stacks.power, [2]);
  let draws = 0;
  rollChargeEvent(capped, 'kill', {randomChargeOnKillChance:1}, () => {draws++; return .5;});
  assert.deepEqual(capped.stacks, {frenzy:[], power:[4], endurance:[]});
  assert.equal(capped.stats.generated, 1);
  assert.equal(draws, 1);
});

test('随机获球使用确定性随机状态并完整保存来源与球层', () => {
  const random = state => {
    let x = state.seed | 0;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    state.seed = x >>> 0 || 1;
    return state.seed / 4294967296;
  };
  const simulate = seed => {
    const rng = {seed};
    const c = createCharges({enabled:true, strategy:'retain', sources:{randomChargeOnKillChance:.12}});
    for (let i=0; i<100; i++) {
      chargeEvent(c, 'kill');
      rollChargeEvent(c, 'kill', {randomChargeOnKillChance:.12}, () => random(rng));
    }
    const restored = deserializeCharges(serializeCharges(c));
    assert.deepEqual(restored, c);
    return {seed:rng.seed, stacks:c.stacks, stats:c.stats};
  };
  assert.deepEqual(simulate(123456), simulate(123456));
});
