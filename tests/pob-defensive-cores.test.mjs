import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame, survivalReport,
} from '../src/core/engine.mjs';
import {cursePower} from '../src/skills/curses.mjs';
import {grantMechanicGem, grantMechanicTalent} from './mechanic-sources.mjs';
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

function wound(s, damage) {
  s.seed = 10003;
  setActionTimer(s, 0);
  s.enemy.damage = damage;
  s.enemyTimer = s.enemy.interval;
  advanceGame(s, .25);
  assert.equal(s.lastWound.at, s.elapsed);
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
  // The seeded enemy roll falls between the control's 4% and Magebane's 12%.
  const normal = wound(refund(s, 56116), 80), suppressed = wound(s, 80);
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

function hexBuild(...ids) {
  const s = build('witch', 43988, 6109);
  equipGemAttributes(s);
  for (const id of ids) {
    grantMechanicGem(s, 'curse', id);
  }
  return s;
}

function cast(s) {
  s.seed = 10000;
  setActionTimer(s, getStats(s).interval);
  advanceGame(s, .25);
  assert.equal(s.lastHit.at, s.elapsed);
  return s.lastHit;
}

const power = (s, id) => cursePower(s, s.enemy, id, getStats(s));

// Skipped: the curse-support-* gems were deleted and no original curse gem
// feeds the curse/mark system (socketable PoB curse gems do not apply
// s.curses), so Hex Master has no curse source left to exercise.
test.skip('Hex Master keeps a reduced hex on the same enemy while its reduced mark expires at six seconds', () => {
  const s = hexBuild('frailty', 'hunt');
  const effect = .12 * 1.05 * .8;
  assert.equal(power(s, 'frailty'), 0);
  assert.equal(power(s, 'hunt'), 0);
  const first = cast(s);
  near(first.amount, first.raw);
  const second = cast(s);
  near(second.amount, second.raw * (1 + effect) ** 2);
  for (let frame = 0; frame < 23; frame++) {
    setActionTimer(s, 0);
    advanceGame(s, .25);
  }
  near(power(s, 'hunt'), effect);
  near(power(s, 'frailty'), effect);
  advanceGame(s, .25);
  const loaded = reload(s);
  assert.equal(power(loaded, 'hunt'), 0);
  near(power(loaded, 'frailty'), effect);
  assert.equal(power(reload(refund(loaded, 43988)), 'frailty'), 0);
  const hit = cast(loaded);
  near(hit.amount, hit.raw * (1 + effect));
  near(power(loaded, 'hunt'), effect);
  loaded.enemy.hp = 1;
  cast(loaded);
  assert.equal(loaded.enemy, null);
  advanceGame(loaded, .25);
  assert.equal(power(loaded, 'frailty'), 0);
});

// Skipped: the curse-support-* gems were deleted and no original curse gem
// feeds the curse/mark system (socketable PoB curse gems do not apply
// s.curses), so Hex Master has no curse source left to exercise.
test.skip('Hex Master replaces the sourced mark while its lasting boss hex survives source removal', () => {
  const s = hexBuild('chains', 'hunt');
  const huntSource = equippedGemGroups(s).flatMap(group => group.supports)
    .find(member => member.definition?.id === 'curse-support-hunt')?.definition.id;
  assert.ok(huntSource, 'expected the linked Hunt support gem');
  s.enemy.isBoss = true;
  cast(s);
  near(power(s, 'chains'), .2 * 1.05 * .8 * .5);
  near(power(s, 'hunt'), .12 * 1.05 * .8);
  act(s, 'support', {id:huntSource});
  grantMechanicGem(s, 'curse', 'abyss');
  cast(s);
  assert.deepEqual(s.curses, ['chains', 'abyss']);
  near(power(s, 'chains'), .2 * 1.05 * .8 * .5);
  near(power(s, 'abyss'), .15 * 1.05 * .8);
  assert.equal(power(s, 'hunt'), 0);
  const withoutAbyss = reload(s);
  const abyssSource = equippedGemGroups(withoutAbyss).flatMap(group => group.supports)
    .find(member => member.definition?.id === 'curse-support-abyss')?.definition.id;
  assert.ok(abyssSource, 'expected the linked Abyss support gem');
  act(withoutAbyss, 'support', {id:abyssSource});
  assert.equal(getStats(withoutAbyss).mechanicAccess.curses.abyss, false);
  assert.equal(power(withoutAbyss, 'abyss'), .15 * 1.05 * .8);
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
