import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, getStats, perform, ascTree} from '../src/core/engine.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';
import {passiveLineEffect} from '../src/game/passive-line-effects.mjs';
import {ASCENDANCY_TREES} from '../src/data/ascendancy-data.mjs';
import {ascLineStats} from '../src/game/ascendancy-effects.mjs';
import {createGround, applyGroundStats, CONSECRATED_DURATION} from '../src/game/ground-buffs.mjs';
import {linkBuffs, activeLinkCount} from '../src/skills/link-gems.mjs';
import {newAscSys, ascOnPlayerHit, ascSystemStats} from '../src/game/ascendancy-systems.mjs';

test('ascendancy can be changed after refunding all ascendancy points', () => {
  const s = createGame('warrior', 7);
  s.level = 80;
  assert.equal(perform(s, 'ascend', {id: 'juggernaut'}).ok, true);
  // Allocate one point, then changing must be refused.
  const start = ascTree(s).find(n => n.start);
  const first = ascTree(s).find(n => !n.start && n.connections.includes(start.id));
  assert.equal(perform(s, 'asc-allocate', {id: first.id}).ok, true);
  const refused = perform(s, 'ascend', {id: 'berserker'});
  assert.equal(refused.ok, false);
  assert.match(refused.message, /退光全部升华点/);
  assert.equal(s.ascendancy, 'juggernaut');
  // Refund costs 5 regret; then the change goes through.
  s.currency.regret = 5;
  assert.equal(perform(s, 'asc-allocate', {id: first.id}).ok, true);
  assert.equal(s.currency.regret, 0);
  assert.equal(s.ascAllocated.length, 0);
  const changed = perform(s, 'ascend', {id: 'berserker'});
  assert.equal(changed.ok, true, changed.message);
  assert.equal(s.ascendancy, 'berserker');
  assert.deepEqual(s.ascAllocated, []);
  // Same branch and other-class branch are refused.
  assert.equal(perform(s, 'ascend', {id: 'berserker'}).ok, false);
  assert.equal(perform(s, 'ascend', {id: 'occultist'}).ok, false);
});

test('passive unsupported lines: only Overprepared remains labelled', () => {
  const remaining = TREE_NODES.flatMap(n => n.unsupported || []);
  // Banner/valour lines map into the trap-mine-banner contract now.
  // Overprepared (+1 trap cooldown use) stays unsupported: the engine
  // has no stored-use recharge queue for non-Vaal skill cooldowns.
  // Doomsday (3.19 hex keystone) is wired through the Doom settlement
  // in curse-gems.mjs, so its lines no longer stay unsupported.
  assert.deepEqual(remaining,
    ['Skills which Throw Traps have +1 Cooldown Use']);
  // Generic curse/mark effect lines map to their own pools.
  assert.deepEqual(passiveLineEffect('3% increased Effect of your Curses').stats,
    {curseEffectPct: .03});
  assert.deepEqual(passiveLineEffect('10% increased Effect of your Marks').stats,
    {markEffectPct: .1});
});

test('passive line magnitudes parse from PoB text', () => {
  assert.deepEqual(passiveLineEffect('Curse Skills have 10% increased Cast Speed').stats,
    {curseCastSpeedPct: .1});
  assert.deepEqual(passiveLineEffect('Link Skills have 5% increased Buff Effect').stats,
    {linkBuffEffectPct: .05});
  assert.deepEqual(passiveLineEffect('20% increased Effect of Consecrated Ground you create').stats,
    {consecratedEffectPct: .2});
  assert.deepEqual(passiveLineEffect('10% chance to gain Phasing for 4 seconds on Kill').stats,
    {phasingOnKillChance: .1, phasingOnKillDuration: 4});
  assert.deepEqual(passiveLineEffect('Melee Hits which Stun have 10% chance to Fortify').stats,
    {fortifyOnMeleeStunChance: .1});
  // Withered expiring 10% slower is a duration multiplier of 1/0.9.
  const wither = passiveLineEffect('Withered you Inflict expires 10% slower').stats;
  assert.ok(Math.abs(wither.witherDurationPct - (1 / .9 - 1)) < 1e-12);
  // Brand damage is tag-scoped, stance damage is stance-scoped.
  assert.deepEqual(passiveLineEffect('12% increased Brand Damage').conditions,
    [{tags: ['烙印'], stats: {damagePct: .12}}]);
  assert.deepEqual(passiveLineEffect('20% increased Attack Damage while in Blood Stance').conditions,
    [{stance: 'blood', stats: {attackPct: .2}}]);
});

test('mapped passive stats reach getStats (curse/link/herald/brand nodes)', () => {
  const s = createGame('witch', 3);
  const nodeWith = key => TREE_NODES.find(n => n.stats[key]);
  for (const key of ['curseCastSpeedPct', 'linkBuffEffectPct', 'heraldReservationEfficiency',
    'arcaneSurgeEffectPct', 'corpseLifePct', 'additionalCurse']) {
    const node = nodeWith(key);
    assert.ok(node, key);
    s.allocated = [s.allocated[0], node.id];
    assert.ok(getStats(s)[key] > 0, key);
  }
});

test('consecrated ground effect scales regen and curse reduction', () => {
  // No 3.19 tree/ascendancy node grants consecratedEffectPct (the line
  // survives on uniques), so exercise the ground channel directly.
  const s = createGame('templar', 1);
  createGround(s, 'consecrated', CONSECRATED_DURATION, {});
  const result = {consecratedEffectPct: .25};
  applyGroundStats(s, result);
  assert.ok(Math.abs(result.lifeRegenPct - .06 * 1.25) < 1e-12);
  assert.ok(Math.abs(result.reducedCurseEffectOnPlayerPct - .5 * 1.25) < 1e-12);
});

test('link buff effect scales link buffs; link count is exposed', () => {
  const s = createGame('witch', 5);
  s.elapsed = 10;
  s.linkState = {'pob-destructive-link': {until: 20, startedAt: 10, duration: 10, level: 20, frigidBond: 0}};
  assert.equal(activeLinkCount(s), 1);
  const base = linkBuffs(s, {}).allyCritMultiBonus;
  assert.ok(base > 0);
  const scaled = linkBuffs(s, {linkBuffEffectPct: .2}).allyCritMultiBonus;
  assert.ok(Math.abs(scaled - base * 1.2) < 1e-9);
  // Past half duration, the after-half passive adds its share.
  s.elapsed = 16;
  const late = linkBuffs(s, {linkBuffEffectAfterHalfPct: .2}).allyCritMultiBonus;
  assert.ok(Math.abs(late - base * 1.2) < 1e-9);
});

test('ascendancy lines: mapped, labelled not-effective, or Path of X', () => {
  let total = 0, mapped = 0, labelled = 0, path = 0;
  for (const nodes of Object.values(ASCENDANCY_TREES))
    for (const node of nodes)
      for (const line of node.unsupported || []) {
        total++;
        if (ascLineStats(line)) mapped++;
        else if (/^Can Allocate Passives from the \w+'s starting point$/.test(line.trim())
            || /^Grants \d+ Passive Skill Points?$/.test(line.trim())) path++;
        else {
          labelled++;
          assert.ok((node.description || '').includes(
            '未生效：' + line.replace(/\s+/g, ' ')), line);
        }
      }
  assert.deepEqual({total, mapped, labelled, path},
    {total: 424, mapped: 395, labelled: 5, path: 24});
  assert.deepEqual(ascLineStats('30% increased Block Recovery'), {blockRecoveryPct: .3});
  assert.deepEqual(ascLineStats('20% increased Taunt Duration'), {tauntDurationPct: .2});
  assert.deepEqual(ascLineStats('Your Offerings have 50% reduced Effect on you'),
    {offeringEffectOnYouLessPct: .5});
});

test('defiance stacks gain on hit and are lost at maximum', () => {
  const s = {elapsed: 0, ascSys: newAscSys()};
  for (let i = 0; i < 9; i++) { ascOnPlayerHit(s, {defianceMax: 10}, false); s.elapsed += .31; }
  assert.equal(ascSystemStats(s, {defianceMax: 10}).defianceStacks, 9);
  ascOnPlayerHit(s, {defianceMax: 10}, false);
  assert.equal(s.ascSys.defiance, 0);
  assert.equal(ascSystemStats(s, {defianceMax: 10}).defianceStacks, undefined);
});

test('offering effect on you is scaled by the reduced-effect line', () => {
  const s = {elapsed: 0, ascSys: newAscSys(), allies: {offering: {skillId: 'flesh-offering', expiresAt: 99, attackSpeedPct: 10, castSpeedPct: 10, movementSpeedPct: 10}}};
  const out = ascSystemStats(s, {offeringAffectsYou: 1, offeringEffectOnYouLessPct: .5});
  assert.equal(out.attackSpeed, .05);
  assert.equal(out.castSpeed, .05);
});
