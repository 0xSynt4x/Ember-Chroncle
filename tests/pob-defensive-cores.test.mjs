import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame, survivalReport,
} from '../src/core/engine.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const reload = state => deserializeGame(serializeGame(state));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

function activeGem(state) {
  const active = equippedGemGroups(state).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, 'expected an equipped active gem instance');
  return active;
}

function setActionTimer(state, value) {
  gemRuntimeFor(state, activeGem(state).instance.id).actionTimer = value;
}

function act(state, action, payload) {
  const result = perform(state, action, payload);
  assert.ok(result.ok, `${action} ${result.message}`);
}

function build(classId, ...ids) {
  const s = createGame(classId, 61);
  s.level = 100;
  for (const id of ids) act(s, 'allocate-path', {nodeId: `pob-${id}`});
  const stats = getStats(s);
  s.playerHp = stats.maxHp;
  s.mana = stats.manaCap;
  s.barrier = stats.barrierMax;
  s.autoFlask = false;
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e6, maxHp: 1e6, interval: 10, damage: 0});
  return s;
}

function refund(s, id) {
  const control = structuredClone(s);
  control.currency.regret = 1;
  act(control, 'refund-node', {nodeId: `pob-${id}`});
  return control;
}

function wound(s, damage, seed = 10003) {
  s.seed = seed;
  setActionTimer(s, 0);
  s.enemy.damage = damage;
  s.enemyTimer = s.enemy.interval;
  advanceGame(s, .25);
  if (s.lastWound) assert.equal(s.lastWound.at, s.elapsed);
  return s.lastWound;
}

test('Magebane replaces only the dexterity evasion bonus with suppression per full 15 dexterity', () => {
  const s = build('ranger', 56116, 32091);
  const control = refund(s, 56116);
  const base = getStats(control);
  near(base.suppression, .04);
  near(base.evasionRating, 20 * (1 + .12 + 102 * .002));
  for (const [id, dexterity, suppression] of [[null, 102, .10], [16167, 112, .11], [56589, 122, .12]]) {
    if (id) act(s, 'allocate-path', {nodeId: `pob-${id}`});
    const stats = getStats(reload(s));
    assert.equal(stats.dexterity, dexterity);
    near(stats.evasionRating, 20 * 1.12);
    near(stats.suppression, suppression);
  }
  // Find a seed whose suppression roll falls between the control's
  // 4% and Magebane's 12% (fixed seeds go stale when stats change).
  let normal, suppressed;
  for (let sample = 1; sample <= 400 && !suppressed; sample++) {
    const seed = (sample * 7919) >>> 0 || 1;
    const trialNormal = wound(refund(s, 56116), 80, seed);
    if (!trialNormal) continue;
    const trialSuppressed = wound(structuredClone(s), 80, seed);
    if (!trialSuppressed) continue;
    if (Math.abs(trialNormal.mitigated - trialSuppressed.mitigated -
        trialNormal.raw * .35 * .5) < 1e-8) {
      normal = trialNormal; suppressed = trialSuppressed;
    }
  }
  assert.ok(suppressed, 'a seed separates 4% from 12% suppression');
  near(normal.raw, suppressed.raw);
  near(normal.mitigated - suppressed.mitigated, normal.raw * .35 * .5);
});

for (const [mode, share] of [['mind', .4]]) {
  test(`Mind Over Matter diverts ${share * 100}% after shield absorption, limited by available mana`, () => {
    const s = build('witch', 34098, 57226);
    s.running = false;
    s.running = true;
    const stats = getStats(s);
    near(stats.manaBeforeLife, share);
    near(getStats(refund(s, 34098)).manaBeforeLife, share - .4);
    s.barrier = stats.barrierMax;
    s.playerHp = stats.maxHp;
    s.mana = stats.manaCap;
    // Isolate MoM from the starved-cast mana flask drink.
    s.manaFlask.charges = 0;
    for (const slot of s.flasks) slot.flask = null;
    const protectedHit = wound(reload(s), 5);
    near(protectedHit.absorbed, protectedHit.mitigated);
    assert.equal(protectedHit.diverted, 0);
    for (const mana of [stats.manaCap, 1]) {
      const target = reload({...s, mana});
      const hit = wound(target, stats.barrierMax + 150);
      const rest = hit.mitigated - stats.barrierMax;
      const available = Math.min(stats.manaCap, mana + stats.manaRegen * .25);
      assert.ok(rest > 0);
      near(hit.absorbed, stats.barrierMax);
      near(hit.diverted, Math.min(available, rest * share));
      near(target.mana, available - hit.diverted);
      near(target.playerHp, stats.maxHp - rest + hit.diverted);
      assert.deepEqual(reload(target).lastWound, hit);
    }
    const pool = stats.maxHp + stats.barrierMax + stats.manaCap;
    near(survivalReport(s).limits.physical, pool / (1 - stats.reduction));
  });
}

test('Void talent keeps its one-life pool alongside Mind Over Matter', () => {
  const s = build('witch');
  s.running = false;
  grantMechanicTalent(s, 'void');
  const stats = getStats(s);
  assert.equal(stats.maxHp, 1);
  assert.equal(stats.manaBeforeLife, 0);
  const report = survivalReport(reload(s));
  near(report.limits.physical, (stats.barrierMax + stats.maxHp) / (1 - stats.reduction));
  assert.equal(report.limits.chaos, Infinity);
});

test('Wicked Ward protects ongoing recharge for four seconds from its start, including across saves', () => {
  const s = build('witch', 23950, 7641);
  const rate = getStats(s).chargeRate;
  near(rate, getStats(refund(s, 23950)).chargeRate * .6);
  wound(s, 80);
  advanceGame(s, 1.75);
  assert.equal(s.barrier, 0);
  advanceGame(s, .25);
  near(s.barrier, rate * .25);
  const start = s.elapsed;
  advanceGame(s, 3.5);
  wound(s, 80);
  assert.equal(s.elapsed - start, 3.75);
  assert.equal(s.barrier, 0);
  const interrupted = reload(s), continuing = reload(s);
  const unprotected = reload(refund(s, 23950));
  advanceGame(unprotected, .25);
  assert.equal(unprotected.barrier, 0);
  advanceGame(continuing, .25);
  near(continuing.barrier, rate * .25);
  wound(interrupted, 80);
  assert.equal(interrupted.elapsed - start, 4);
  const offline = structuredClone(interrupted);
  advanceGame(interrupted, 1.75);
  assert.equal(interrupted.barrier, 0);
  advanceGame(interrupted, .25);
  near(interrupted.barrier, rate * .25);
  claimOffline(offline, 2);
  assert.deepEqual(offline, interrupted);
});

test('Wicked Ward loses protection as soon as recharge fills the shield', () => {
  const s = build('witch', 23950, 7641);
  const {barrierMax, chargeRate} = getStats(s);
  wound(s, 2);
  assert.ok(s.barrier < barrierMax);
  advanceGame(s, 2.5);
  assert.equal(s.barrier, barrierMax);
  const loaded = reload(s);
  wound(loaded, 80);
  advanceGame(loaded, 1.75);
  assert.equal(loaded.barrier, 0);
  advanceGame(loaded, .25);
  near(loaded.barrier, chargeRate * .25);
});
