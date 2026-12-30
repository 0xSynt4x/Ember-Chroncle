import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARGE_DURATION, CHARGE_TICK_SECONDS, chargeEvent, chargeSnapshot, grantSkillCharge, consumeCharges,
  createCharges, deserializeCharges, fillCharges, frenzyDamageMultiplier, restoreOrbs,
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
  // Default duration is the original 10 seconds = 40 ticks; the charge
  // covers every boss tick except the tick on which it expires.
  assert.equal(CHARGE_DURATION, 10);
  for (let i = 0; i < 38; i++) tickCharges(state, { boss: true });
  assert.equal(chargeSnapshot(state).bossCoverage, 39 / 40);
  assert.equal(chargeSnapshot(state).stacks.endurance, 0);
});

test('kills never clear charges and there is no clear/retain strategy; save round-trips and validates', () => {
  const state = createCharges({ enabled: true });
  chargeEvent(state, 'kill', { frenzy: 1, power: 1, endurance: 1 });
  assert.deepEqual(state.stacks, {frenzy: [10], power: [10], endurance: [10]});
  assert.equal('strategy' in state, false);
  // A further kill (the old encounter boundary) leaves every timer alone.
  chargeEvent(state, 'kill');
  assert.deepEqual(state.stacks, {frenzy: [10], power: [10], endurance: [10]});
  assert.equal(state.stats.kills, 2);
  const restored = deserializeCharges(serializeCharges(state));
  assert.deepEqual(restored, state);
  assert.equal('strategy' in restored, false);
  const corrupt = JSON.parse(serializeCharges(state)); corrupt.stacks.frenzy.push(-1);
  assert.throws(() => deserializeCharges(corrupt), /Invalid frenzy stacks/);
  // A legacy strategy option is not carried into the state.
  assert.equal('strategy' in createCharges({ enabled: true, strategy: 'retain' }), false);
});

test('gaining a charge refreshes the whole type to 10 seconds, including at cap', () => {
  const c = createCharges({enabled: true});
  chargeEvent(c, 'hit', {frenzy: 2, power: 1});
  for (let i = 0; i < 8; i++) tickCharges(c);
  assert.deepEqual(c.stacks, {frenzy: [8, 8], power: [8], endurance: []});
  chargeEvent(c, 'hit', {frenzy: 1});
  // Existing frenzy timers refresh with the new charge; power is untouched.
  assert.deepEqual(c.stacks, {frenzy: [10, 10, 10], power: [8], endurance: []});
  for (let i = 0; i < 8; i++) tickCharges(c);
  assert.deepEqual(c.stacks.frenzy, [8, 8, 8]);
  const generated = c.stats.generated;
  chargeEvent(c, 'hit', {frenzy: 1});
  // At cap nothing is added, but the whole type still refreshes.
  assert.deepEqual(c.stacks.frenzy, [10, 10, 10]);
  assert.equal(c.stats.generated, generated);
  assert.equal(c.stats.consumed, 0);
});

test('warcry endurance is independent of the regular on-kill and on-damage source', () => {
  const c = createCharges({enabled: true});
  syncCharges(c, {warcry: true});
  chargeEvent(c, 'kill', {power: 1, endurance: 1});
  // Taking damage grants nothing by itself; only the cry grants endurance.
  assert.deepEqual(c.stacks, {frenzy: [], power: [], endurance: []});
  assert.equal(c.stats.generated, 0);
  // The engine grants Enduring Cry charges directly at cast time;
  // there is no chargeEvent('warcry') branch any more.
  assert.throws(() => chargeEvent(c, 'warcry', {endurance: 1}), /Unknown charge event/);
  for (let i = 0; i < 4; i++) grantSkillCharge(c, 'endurance');
  assert.deepEqual(c.stacks, {frenzy: [], power: [], endurance: [10, 10, 10]});
  assert.equal(c.stats.kills, 1);
  assert.equal(c.stats.hits, 0);
  // Full endurance is never auto-consumed by taking a hit.
  assert.deepEqual(c.stacks.endurance, [10, 10, 10]);
  assert.equal(c.stats.consumed, 0);
  assert.equal(c.stats.generated, 3);
});

test('each colour has its own talent cap and duration; full stacks are not auto-consumed', () => {
  const c = createCharges({enabled: true});
  const sources = {frenzy: true, power: true, endurance: true};
  const stats = {
    maxFrenzyCharges: 1, maxPowerCharges: 2, maxEnduranceCharges: 3,
    frenzyChargeDurationPct: .2, powerChargeDurationPct: .5, enduranceChargeDurationPct: .25,
  };
  syncCharges(c, sources, stats);
  assert.deepEqual(c.cap, {frenzy: 4, power: 5, endurance: 6});
  assert.deepEqual(c.duration, {frenzy: 12, power: 15, endurance: 12.5});
  chargeEvent(c, 'boss-hit', {frenzy: 3, power: 3, endurance: 3});
  // Frenzy: 4% more damage per charge, linear per-charge (PoB), nothing spent.
  assert.equal(frenzyDamageMultiplier(c), 1 + .04 * 3);
  assert.equal(c.stats.consumed, 0);
  chargeEvent(c, 'boss-hit', {frenzy: 2, power: 2, endurance: 3});
  assert.deepEqual(chargeSnapshot(c).stacks, {frenzy: 4, power: 5, endurance: 6});
  assert.deepEqual(c.stacks.frenzy, Array(4).fill(12));
  assert.deepEqual(c.stacks.power, Array(5).fill(15));
  assert.deepEqual(c.stacks.endurance, Array(6).fill(12.5));
  const full = restoreOrbs(serializeCharges(c));
  validateChargeSources(full, sources, stats);
  assert.equal(frenzyDamageMultiplier(full), 1 + .04 * 4);
  // Hitting, critting or being hit at full stacks spends nothing.
  assert.equal(full.stats.consumed, 0);
  assert.deepEqual(full.stacks, c.stacks);
  for (let i = 0; i < 47; i++) tickCharges(c);
  assert.equal(c.stacks.frenzy.length, 4);
  tickCharges(c);
  assert.deepEqual(chargeSnapshot(c).stacks, {frenzy: 0, power: 5, endurance: 6});
  tickCharges(c); tickCharges(c);
  assert.deepEqual(chargeSnapshot(c).stacks, {frenzy: 0, power: 5, endurance: 0});
});

test('source changes prune only unavailable colours; gaining refreshes the whole type', () => {
  const c = createCharges({enabled: true});
  const sources = {frenzy: true, power: true};
  syncCharges(c, sources);
  chargeEvent(c, 'hit', {frenzy: 1, power: 1});
  tickCharges(c);
  const stats = {maxPowerCharges: 1, powerChargeDurationPct: .5};
  syncCharges(c, sources, stats);
  // Syncing alone does not refresh the running timer...
  assert.deepEqual(c.stacks.power, [9.75]);
  chargeEvent(c, 'hit', {power: 3});
  // ...but gaining power charges refreshes the whole type to 15 seconds.
  assert.deepEqual(c.stacks.power, [15, 15, 15, 15]);
  const dummy = createCharges(c);
  fillCharges(dummy);
  assert.deepEqual(dummy.stacks, {frenzy: [10, 10, 10], power: [15, 15, 15, 15], endurance: []});
  assert.throws(() => validateChargeSources(c, {power: true}, stats), /三色球/);
  assert.throws(() => validateChargeSources(c, sources, {}), /三色球/);
  syncCharges(c, {power: true});
  assert.deepEqual(c.stacks, {frenzy: [], power: [10, 10, 10], endurance: []});
  assert.equal(c.stats.consumed, 0);
  syncCharges(c, {});
  assert.equal(c.enabled, false);
  assert.deepEqual(c.stacks.power, []);
});

test('minimum charges survive consumption and expiry; kills do not clear timed stacks', () => {
  const c = createCharges({enabled:true});
  const sources = {power:true, endurance:true, minPowerCharges:1, minEnduranceCharges:1};
  const stats = {...sources, maxPowerCharges:1};
  syncCharges(c, sources, stats);
  assert.deepEqual(c.stacks, {frenzy:[], power:[0], endurance:[0]});
  assert.deepEqual(c.minimum, {frenzy:0, power:1, endurance:1});

  chargeEvent(c, 'kill', {power:2, endurance:2});
  assert.deepEqual(c.stacks.power, [0,10,10]);
  assert.deepEqual(c.stacks.endurance, [0,10,10]);
  assert.equal(consumeCharges(c, 'power', 9), 2);
  assert.equal(consumeCharges(c, 'endurance', 9), 2);
  assert.deepEqual(c.stacks, {frenzy:[], power:[0], endurance:[0]});
  assert.equal(c.stats.consumed, 4);

  chargeEvent(c, 'kill', {power:1, endurance:1});
  assert.deepEqual(c.stacks, {frenzy:[], power:[0,10], endurance:[0,10]});
  // Another kill is not an encounter boundary: timed stacks stay.
  chargeEvent(c, 'kill');
  assert.deepEqual(c.stacks, {frenzy:[], power:[0,10], endurance:[0,10]});
  for (let i = 0; i < 40; i++) tickCharges(c);
  assert.deepEqual(c.stacks, {frenzy:[], power:[0], endurance:[0]});
  const restored = deserializeCharges(serializeCharges(c));
  assert.deepEqual(restored, c);
  validateChargeSources(restored, sources, stats);
});

test('blocked attack and spell events combine matching chance sources once per charge', () => {
  const c = createCharges({enabled:true});
  const sources = {
    frenzyChargeOnBlock:.25, frenzyChargeOnBlockAttack:.2,
    powerChargeOnBlock:.1, powerChargeOnBlockSpell:.2,
    enduranceChargeOnBlockAttack:.3,
  };
  syncCharges(c, sources, sources);
  let draws = 0;
  const roll = () => { draws++; return .4; };

  rollChargeEvent(c, ['blockAttack','blockSpell'], sources, roll);
  assert.deepEqual(c.stacks, {frenzy:[10],power:[],endurance:[]});
  assert.equal(draws, 3);

  rollChargeEvent(c, ['blockAttack','blockSpell'], sources, () => .29);
  assert.deepEqual(c.stacks, {frenzy:[10,10],power:[10],endurance:[10]});
  assert.deepEqual(restoreOrbs(serializeCharges(c)).stacks, c.stacks);
});

test('随机三色球击杀几率合并检定，成功后每次只选择一种球', () => {
  const chance = .12;
  const c = createCharges({enabled:true, sources:{randomChargeOnKillChance:chance}});
  let draws = 0;
  const rolls = [.119, .5];
  rollChargeEvent(c, 'kill', {randomChargeOnKillChance:chance}, () => {draws++; return rolls.shift();});
  assert.deepEqual(c.stacks, {frenzy:[], power:[10], endurance:[]});
  assert.equal(c.stats.generated, 1);
  assert.equal(draws, 2);

  const timed = createCharges({enabled:true, sources:{randomChargeOnKillChance:chance}});
  syncCharges(timed, {randomChargeOnKillChance:chance}, {powerChargeDurationPct:.5});
  const timedRolls = [0,.5];
  rollChargeEvent(timed, 'kill', {randomChargeOnKillChance:chance, powerChargeDurationPct:.5}, () => timedRolls.shift());
  assert.equal(timed.duration.power, 15);
  assert.deepEqual(timed.stacks, {frenzy:[], power:[15], endurance:[]});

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
  assert.deepEqual(state.stacks, {frenzy:[],power:[10],endurance:[]});
  assert.equal(state.stats.generated,1);
  assert.equal(draws,1);
  assert.deepEqual(deserializeCharges(serializeCharges(state)),state);

  const capped = createCharges({enabled:true, sources:{power:true,randomChargeOnBlockChance:1}, cap:1});
  chargeEvent(capped,'hit',{power:1});
  tickCharges(capped, {boss:false});
  assert.deepEqual(capped.stacks.power, [9.75]);
  rollChargeEvent(capped, ['blockAttack','blockSpell'], stats, () => .5);
  // Random gain landing on a full type refreshes it instead of adding.
  assert.deepEqual(capped.stacks, {frenzy:[],power:[10],endurance:[]});
  assert.equal(capped.stats.generated,1);
});

test('随机格挡获球概率边界、单类格挡与关闭球体遵循现有设置', () => {
  const cappedChance = createCharges({enabled:true, sources:{randomChargeOnBlockChance:1.4}});
  assert.equal(cappedChance.sources.randomChargeOnBlockChance,1);
  rollChargeEvent(cappedChance, ['blockSpell'], {randomChargeOnBlockChance:1.4}, () => .99);
  assert.deepEqual(cappedChance.stacks, {frenzy:[],power:[],endurance:[10]});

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
  assert.deepEqual(capped.stacks.power, [8]);
  let draws = 0;
  rollChargeEvent(capped, 'kill', {randomChargeOnKillChance:1}, () => {draws++; return .5;});
  assert.deepEqual(capped.stacks, {frenzy:[], power:[10], endurance:[]});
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
    const c = createCharges({enabled:true, sources:{randomChargeOnKillChance:.12}});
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
